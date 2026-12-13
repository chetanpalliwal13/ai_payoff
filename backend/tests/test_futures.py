"""Index futures: payoff math, costs, risk structure, hedges and API pricing."""
import math
from datetime import date, datetime

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.core.models import CostConfig, Leg
from app.engine.analysis import analyze, classify
from app.engine.costs import entry_costs
from app.engine.futures import FUT_CARRY_RATE, carry_factor, futures_expiries, futures_expiry_covering
from app.engine.hedge import suggest_hedges
from app.engine.payoff import IST, PayoffEngine
from app.core.indices import get_index

E = date(2026, 12, 29)          # last Tuesday of Dec 2026: monthly expiry
LOT = 65
ZERO = CostConfig(brokerage_open_per_order=0, brokerage_close_per_order=0, stt_sell_rate=0, stt_exercise_rate=0,
                  exchange_txn_rate=0, sebi_rate=0, ipft_rate=0, stamp_buy_rate=0, gst_rate=0,
                  fut_stt_sell_rate=0, fut_exchange_txn_rate=0, fut_stamp_buy_rate=0)
NOW = datetime(2026, 12, 14, 10, 0, tzinfo=IST)


def fut(lots, px=26000.0, expiry=E):
    return Leg(expiry=expiry, strike=12345, right="F", lots=lots, entry_price=px)


def opt(strike, right, lots, px, expiry=E):
    return Leg(expiry=expiry, strike=strike, right=right, lots=lots, entry_price=px, iv=0.12)


def test_future_strike_is_ignored_and_labelled():
    lg = fut(1)
    assert lg.strike == 0.0 and lg.is_future and lg.label.endswith("FUT")


def test_long_and_short_future_payoff_is_linear_without_costs():
    for lots in (1, -2):
        eng = PayoffEngine([fut(lots)], LOT, ZERO, 26000, now=NOW)
        S = np.array([20000.0, 25000.0, 26000.0, 26500.0, 30000.0])
        assert np.allclose(eng.pnl(S), lots * LOT * (S - 26000.0))
        assert eng.breakevens() == [26000.0]
    eng = PayoffEngine([fut(1)], LOT, ZERO, 26000, now=NOW)
    ext = eng.extremes()
    assert ext["max_profit_unlimited"] and not ext["max_loss_unlimited"]
    assert ext["pnl_at_zero"] == pytest.approx(-26000.0 * LOT)
    assert eng.is_naked()   # a long future without a put loses all the way to zero


def test_future_costs_use_futures_rates_on_notional():
    c = CostConfig()
    buy = entry_costs(LOT, 26000.0, c, future=True)
    sell = entry_costs(-LOT, 26000.0, c, future=True)
    notional = LOT * 26000.0
    assert sell["stt"] == pytest.approx(0.0005 * notional)          # 0.05% STT on the sell side
    assert buy["stt"] == 0 and buy["stamp"] == pytest.approx(0.00002 * notional)
    assert buy["exchange_sebi_ipft"] == pytest.approx((0.0000173 + c.sebi_rate + c.ipft_rate) * notional)
    assert buy["brokerage"] == 50.0
    # full engine: P&L at the entry level = minus all charges (open + close). One NIFTY lot round trip is about
    # Rs 1,070: STT 845 on the closing sale, brokerage 100, exchange/SEBI/stamp/GST the rest.
    eng = PayoffEngine([fut(1)], LOT, c, 26000, now=NOW)
    pnl_flat = float(eng.pnl([26000.0])[0])
    assert -1150 < pnl_flat < -1000


def test_protective_put_caps_the_downside():
    legs = [fut(1, 26000.0), opt(25800, "P", 1, 60.0)]
    eng = PayoffEngine(legs, LOT, ZERO, 26000, now=NOW)
    assert not eng.is_naked()
    ext = eng.extremes()
    # max loss = (26000 - 25800 + 60) per unit
    assert ext["max_loss"] == pytest.approx(-(200 + 60) * LOT)
    assert ext["max_profit_unlimited"]
    assert classify(legs) == "Protective put (long future)"


def test_short_future_with_long_call_and_collar_names():
    assert classify([fut(-1), opt(26300, "C", 1, 50)]) == "Protective call (short future)"
    assert classify([fut(1), opt(25700, "P", 1, 50), opt(26300, "C", -1, 50)]) == "Collar (long future)"
    assert classify([fut(1), opt(26300, "C", -1, 50), opt(25700, "P", -1, 50)]).endswith("long future hedge")


def test_future_delta_is_one_per_unit_and_offsets_options():
    eng = PayoffEngine([fut(-1)], LOT, ZERO, 26000, now=NOW)
    g = eng.greeks()
    assert g["delta_units"] == pytest.approx(-LOT, rel=0.01)
    assert g["theta_per_day"] == 0 and g["vega_per_pct"] == 0


def test_later_future_valued_with_carry_at_option_expiry():
    near = date(2026, 12, 22)
    legs = [opt(26000, "C", -1, 100.0, near), fut(1, 26100.0, E)]
    eng = PayoffEngine(legs, LOT, ZERO, 26000, now=NOW)
    assert eng.first_expiry == near and eng.futures_carry_model and eng.exact
    k = carry_factor(7)
    S = 25000.0
    expected = -LOT * (0 - 100.0) + LOT * (S * k - 26100.0)
    assert float(eng.pnl([S])[0]) == pytest.approx(expected)
    assert k == pytest.approx(math.exp(FUT_CARRY_RATE * 7 / 365))


def test_futures_expiry_calendar():
    spec = get_index("NIFTY")
    assert futures_expiries(spec, date(2026, 12, 13), 2) == [date(2026, 12, 29), date(2027, 1, 26)]
    assert futures_expiry_covering(date(2026, 12, 30), spec.expiry_weekday) == date(2027, 1, 26)


def test_analysis_reports_futures_legs():
    legs = [fut(1, 26000.0), opt(25800, "P", 1, 60.0)]
    a = analyze(PayoffEngine(legs, LOT, CostConfig(), 26000, now=NOW), 26000, -2, 2)
    f = [l for l in a["legs"] if l["instrument"] == "FUT"][0]
    assert f["notional"] == pytest.approx(26000.0 * LOT) and a["has_futures"] and not a["naked"]


def test_hedges_include_futures_and_next_expiry_sections():
    legs = [opt(26100, "C", -3, 120.0, date(2026, 12, 22)), opt(25700, "P", -1, 75.0, date(2026, 12, 22))]
    h = suggest_hedges(legs, LOT, CostConfig(), 26000, -2, 2, later_expiries=[E, date(2027, 1, 5)])
    f = h["futures"]
    assert f["contract"]["expiry"] == str(E)
    # 3 near short calls vs 1 short put: net short delta -> the delta-neutral hedge buys futures
    assert f["delta_now_lots"] < -0.5 and f["delta_neutral"]["add_leg"]["lots"] > 0
    assert f["delta_neutral"]["add_leg"]["right"] == "F"
    assert abs(f["delta_neutral"]["delta_after_lots"]) < abs(f["delta_now_lots"])
    t = h["time_hedges"]
    assert t["suggestions"], t["no_hedge_reason"]
    s0 = t["suggestions"][0]
    assert s0["add_leg"]["expiry"] in (str(E), "2027-01-05")
    assert s0["worst_after"] > s0["worst_before"]
    assert len(s0["curve"]["x"]) == len(s0["curve"]["at_near_expiry"]) == len(s0["curve"]["held_to_hedge_expiry"])
    assert s0["decay_pct_per_day"] < s0["same_expiry_decay_pct_per_day"]   # the longer option decays slower


def test_api_prices_future_legs_and_lists_contracts():
    from app.main import app
    with TestClient(app) as c:
        fs = c.get("/api/market/futures").json()
        assert fs["lot_size"] == 65 and len(fs["futures"]) == 3 and fs["futures"][0]["status"] == "MOCK"
        e = c.get("/api/market/expiries").json()["expiries"][0]
        legs = [{"expiry": fs["futures"][0]["expiry"], "right": "F", "lots": 1},
                {"expiry": e, "strike": 25800, "right": "P", "lots": 1}]
        a = c.post("/api/strategy/evaluate", json={"legs": legs}).json()
        fl = [l for l in a["priced_legs"] if l["right"] == "F"][0]
        assert fl["entry_price"] == pytest.approx(fs["futures"][0]["ask"] + 0.5, abs=50)
        assert "futures" in a["hedges"] and "time_hedges" in a["hedges"]
        rep = c.post("/api/report", json={"analysis": a})
        assert rep.status_code == 200 and "Futures hedge" in rep.text and "Index future (FUT)" in rep.text
        s = c.post("/api/strategy/analyze", json={"legs": [
            {"expiry": "2026-12-29", "strike": 0, "right": "F", "lots": -1, "entry_price": 26050},
            {"expiry": "2026-12-29", "strike": 26300, "right": "C", "lots": 1, "entry_price": 70}],
            "reference_spot": 26000, "lot_size": 65}).json()
        assert s["name"] == "Protective call (short future)" and s["naked"] is False
