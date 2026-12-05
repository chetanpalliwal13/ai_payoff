"""Payoff engine vs. independently hand-calculated examples."""
from datetime import date

import numpy as np
import pytest

from app.core.models import CostConfig, Leg
from app.engine.payoff import PayoffEngine, StrategyError, validate_legs

E = date(2030, 1, 1)
LOT = 65
ZERO = CostConfig(brokerage_open_per_order=0, brokerage_close_per_order=0, stt_sell_rate=0, stt_exercise_rate=0,
                  exchange_txn_rate=0, sebi_rate=0, ipft_rate=0, stamp_buy_rate=0, gst_rate=0, slippage_per_unit=0)


def leg(k, r, lots, px):
    return Leg(expiry=E, strike=k, right=r, lots=lots, entry_price=px)


def test_long_call_hand_calc():
    eng = PayoffEngine([leg(26000, "C", 1, 100)], LOT, ZERO, 26000)
    # at 26300: 65 * (300 - 100) = 13,000 ; at 25900: -65 * 100 = -6,500
    assert eng.pnl([26300])[0] == pytest.approx(13000)
    assert eng.pnl([25900])[0] == pytest.approx(-6500)
    assert eng.breakevens() == [26100.0]
    ext = eng.extremes()
    assert ext["max_profit_unlimited"] and ext["max_loss"] == pytest.approx(-6500)


def test_bull_put_spread_hand_calc_with_all_charges():
    c = CostConfig()  # defaults: Rs50/50 per order, STT 0.15% sell, exch 0.03503%, SEBI 1e-6, IPFT 5e-8, stamp 0.003%, GST 18%
    legs = [leg(25500, "P", -2, 120.0), leg(25300, "P", 2, 60.0)]
    eng = PayoffEngine(legs, LOT, c, 26000)
    S = 25400.0
    q = 2 * LOT  # 130 units
    reg = 0.0003503 + 0.000001 + 0.00000005
    # entry, short 25500P @120: turnover 15600
    e_short = 50 + reg * 15600 + 0.0015 * 15600 + 0.18 * (50 + reg * 15600)
    # entry, long 25300P @60: turnover 7800
    e_long = 50 + reg * 7800 + 0.00003 * 7800 + 0.18 * (50 + reg * 7800)
    # close at S=25400: short put intrinsic 100 -> buy back turnover 13000 (stamp); long put worthless -> turnover 0
    c_short = 50 + reg * 13000 + 0.00003 * 13000 + 0.18 * (50 + reg * 13000)
    c_long = 50 + 0.18 * 50
    gross = -q * (100 - 120) + q * (0 - 60)  # +2600 - 7800
    expected = gross - e_short - e_long - c_short - c_long
    assert eng.pnl([S])[0] == pytest.approx(expected, abs=1e-6)


def test_brokerage_is_per_order_not_per_lot():
    one = PayoffEngine([leg(26000, "C", 1, 100)], LOT, CostConfig(), 26000).cost_summary(26000)
    three = PayoffEngine([leg(26000, "C", 3, 100)], LOT, CostConfig(), 26000).cost_summary(26000)
    assert one["brokerage_total"] == three["brokerage_total"] == 100.0  # 50 open + 50 close, one order
    four_legs = PayoffEngine([leg(25000, "P", 3, 10), leg(25500, "P", -3, 30), leg(26500, "C", -3, 30),
                              leg(27000, "C", 3, 10)], LOT, CostConfig(), 26000).cost_summary(26000)
    assert four_legs["orders"] == 4 and four_legs["brokerage_total"] == 400.0


def test_range_min_equals_dense_bruteforce_random():
    rng = np.random.default_rng(1)
    for _ in range(200):
        n = rng.integers(1, 6)
        ks = rng.choice(np.arange(24000, 28001, 50), size=n, replace=False)
        legs = [leg(float(k), str(rng.choice(["C", "P"])), int(rng.choice([-3, -2, -1, 1, 2, 3])),
                    float(rng.uniform(1, 400))) for k in ks]
        eng = PayoffEngine(legs, LOT, CostConfig(), 26000)
        a, b = 26000 * 0.98, 26000 * 1.02
        exact = eng.min_max_over(a, b)["min"]
        dense = eng.pnl(np.linspace(a, b, 20001)).min()
        assert exact <= dense + 1e-6
        # a dense grid can only miss a kink by (max slope x grid step) ~ 15 lots*65*0.052 pts
        assert exact == pytest.approx(dense, abs=60.0)


def test_breakevens_are_zeros():
    legs = [leg(25500, "P", -1, 80), leg(26500, "C", -1, 90), leg(25000, "P", 1, 20), leg(27000, "C", 1, 25)]
    eng = PayoffEngine(legs, LOT, CostConfig(), 26000)
    bes = eng.breakevens()
    assert len(bes) == 2
    for be in bes:
        assert abs(eng.pnl([be])[0]) < 5  # rounded to 0.01 point -> < 65*0.01 + cost slope


def test_short_strangle_naked_levels_and_stress():
    legs = [leg(26500, "C", -1, 100), leg(25500, "P", -1, 100)]
    eng = PayoffEngine(legs, LOT, ZERO, 26000)
    assert eng.is_naked()
    assert eng.breakevens() == [25300.0, 26700.0]
    ls = eng.loss_start_levels(26000)
    assert ls["lower"] == 25300.0 and ls["upper"] == 26700.0
    # +5% -> 27300: call intrinsic 800; P&L = 65*(200 - 800) = -39,000
    row = next(r for r in eng.stress_table(26000) if r["pct"] == 5)
    assert row["expiry_pnl"] == pytest.approx(-39000)
    # -10% -> 23400: put intrinsic 2100; P&L = 65*(200-2100) = -123,500
    row = next(r for r in eng.stress_table(26000) if r["pct"] == -10)
    assert row["expiry_pnl"] == pytest.approx(-123500)
    ext = eng.extremes()
    assert ext["max_loss_unlimited"]
    assert ext["pnl_at_zero"] == pytest.approx(65 * (200 - 25500))


def test_iron_condor_is_defined_risk_and_max_loss():
    legs = [leg(25400, "P", 1, 10), leg(25500, "P", -1, 20), leg(26500, "C", -1, 20), leg(26600, "C", 1, 10)]
    eng = PayoffEngine(legs, LOT, ZERO, 26000)
    assert not eng.is_naked()
    # width 100, credit 20 -> max loss 65*80 = 5,200; max profit 65*20 = 1,300
    ext = eng.extremes()
    assert ext["max_loss"] == pytest.approx(-5200) and ext["max_profit"] == pytest.approx(1300)


def test_duplicate_instrument_rejected_and_limits():
    with pytest.raises(StrategyError):
        validate_legs([leg(26000, "C", 2, 10), leg(26000, "C", 2, 10)], 3)
    with pytest.raises(StrategyError):
        validate_legs([leg(26000, "C", 4, 10)], 3)
    validate_legs([leg(26000, "C", 3, 10), leg(26000, "P", -3, 10)], 3)  # instrument scope ok
    with pytest.raises(StrategyError):
        validate_legs([leg(26000, "C", 3, 10), leg(26000, "P", -3, 10)], 3, "strike")


def test_curve_exact_interpolation_and_recenter_keeps_reference():
    legs = [leg(25500, "P", -1, 80), leg(26500, "C", -1, 90), leg(25000, "P", 1, 20), leg(27000, "C", 1, 25)]
    eng = PayoffEngine(legs, LOT, CostConfig(), 26000)
    c = eng.curve(26000, 15, 0.25, include_mtm=False)
    xs, ys = np.array(c["x"]), np.array(c["expiry"])
    probe = np.linspace(xs[0], xs[-1], 997)
    assert np.allclose(np.interp(probe, xs, ys), eng.pnl(probe), atol=0.02)
    assert 26500 in c["kinks"]
    # recentred window around +15% still computed against same legs/reference
    c2 = eng.curve(26000 * 1.15, 15, 0.25, include_mtm=False)
    assert min(c2["x"]) == pytest.approx(26000 * 1.15 * 0.85, rel=1e-6)
    assert eng.spot == 26000


def test_mixed_expiry_is_labelled_model():
    l1 = Leg(expiry=E, strike=26000, right="C", lots=-1, entry_price=100, iv=0.12)
    l2 = Leg(expiry=date(2030, 1, 29), strike=26000, right="C", lots=1, entry_price=250, iv=0.12)
    eng = PayoffEngine([l1, l2], LOT, ZERO, 26000)
    assert not eng.exact
    assert eng.min_max_over(25500, 26500)["method"].startswith("model")
