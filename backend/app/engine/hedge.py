"""Hedge suggestions: concrete, engine-verified ways to cut the loss side of a strategy.

For each side that loses money in a realistic stress band (default NIFTY +/-7%), we try adding a
LONG option beyond that side (calls above, puts below) at nearby strikes and 1..max lots, price it at
the ask (+ slippage) from the live chain, or with Black-Scholes when no chain is available (labelled
MODEL), and re-run the exact payoff engine. We keep the hedge that removes the most stress loss per
rupee of minimum profit given up. Every number shown is recomputed, not estimated by rule of thumb.
"""
from __future__ import annotations

from datetime import datetime
from typing import Callable

import numpy as np

from app.core.models import CostConfig, FutureQuote, Leg, PriceBasis
from app.engine.bs import bs_price
from app.engine.hedge_plus import futures_hedge, pick_future, time_hedges
from app.engine.payoff import DEFAULT_IV, IST, PayoffEngine, years_to_expiry

QuoteFn = Callable[[object, float, str], "tuple[float | None, str] | None"]


def _metrics(eng: PayoffEngine, spot: float, a: float, b: float, band: float) -> dict:
    rng = eng.min_max_over(a, b)
    stress = eng.min_max_over(spot * (1 - band), spot * (1 + band))
    lo = float(eng.pnl([spot * (1 - band)])[0])
    hi = float(eng.pnl([spot * (1 + band)])[0])
    worst_dn = eng.min_max_over(spot * (1 - band), spot)["min"]
    worst_up = eng.min_max_over(spot, spot * (1 + band))["min"]
    ext = eng.extremes()
    return {"min_profit_in_range": round(rng["min"], 2), "worst_in_stress_band": round(stress["min"], 2),
            "worst_downside": round(worst_dn, 2), "worst_upside": round(worst_up, 2),
            "pnl_down_band": round(lo, 2), "pnl_up_band": round(hi, 2),
            "max_loss": None if ext["max_loss"] is None else round(ext["max_loss"], 2),
            "max_loss_unlimited": ext["max_loss_unlimited"], "pnl_at_zero": round(ext["pnl_at_zero"], 2)}


def suggest_hedges(legs: list[Leg], lot_size: int, costs: CostConfig, spot: float, down_pct: float, up_pct: float,
                   quote: QuoteFn | None = None, max_lots: int = 3, step: float = 50.0, band_pct: float = 7.0,
                   r: float = 0.065, underlying: str = "NIFTY", futures: list[FutureQuote] | None = None,
                   later_expiries: list | None = None, iv_by_expiry: dict | None = None,
                   expiry_weekday: int = 1, advanced: bool = True, hedge_ratio: float = 0.95) -> dict:
    a, b = spot * (1 + down_pct / 100), spot * (1 + up_pct / 100)
    band = band_pct / 100
    base = PayoffEngine(legs, lot_size, costs, spot, r)
    before = _metrics(base, spot, a, b, band)
    expiry = PayoffEngine(legs, lot_size, costs, spot, r).first_expiry   # options' first expiry
    held = {(l.expiry, l.strike, l.right) for l in legs}
    T = years_to_expiry(expiry, datetime.now(IST))
    ivs = [l.iv for l in legs if l.iv and not l.is_future]
    iv = float(np.mean(ivs)) if ivs else DEFAULT_IV

    def price(strike: float, right: str) -> tuple[float | None, str]:
        if quote:
            q = quote(expiry, strike, right)
            if q and q[0]:
                return q
        p = float(bs_price(spot, strike, T, r, iv, right)) + costs.slippage_per_unit
        return (round(p, 2), "MODEL") if p > 0.05 else (None, "NONE")

    out: list[dict] = []
    for side, right, key in (("upside", "C", "worst_upside"), ("downside", "P", "worst_downside")):
        if before[key] >= 0:
            continue
        shorts = [l.strike for l in legs if l.right == right and l.lots < 0]
        if right == "C":   # a short future loses on the upside like a short call: anchor at spot
            shorts += [spot for l in legs if l.is_future and l.lots < 0]
        else:
            shorts += [spot for l in legs if l.is_future and l.lots > 0]
        anchor = (max(shorts) if right == "C" else min(shorts)) if shorts else (b if right == "C" else a)
        base_k = round(anchor / step) * step
        best = None
        for k in range(1, 13):
            strike = base_k + k * step if right == "C" else base_k - k * step
            if (expiry, strike, right) in held:
                continue
            px, basis = price(strike, right)
            if not px:
                continue
            for lots in range(1, max_lots + 1):
                hedge_leg = Leg(expiry=expiry, strike=strike, right=right, lots=lots, entry_price=px,
                                price_basis=PriceBasis.BID_ASK if basis == "BID_ASK" else PriceBasis.MODEL, iv=iv)
                eng = PayoffEngine(legs + [hedge_leg], lot_size, costs, spot, r)
                after = _metrics(eng, spot, a, b, band)
                saved = after[key] - before[key]
                given = before["min_profit_in_range"] - after["min_profit_in_range"]
                if saved <= max(0.10 * abs(before[key]), 500):
                    continue
                score = saved / max(given, 1.0)
                if score < 1.2:   # must remove clearly more loss than the profit it costs
                    continue
                if best is None or score > best["score"]:
                    best = {"score": score, "leg": hedge_leg, "after": after, "basis": basis, "saved": saved,
                            "given": given}
        if best:
            lg = best["leg"]
            out.append({
                "side": side,
                "title": f"Cap the {side}: BUY {lg.lots} lot{'s' if lg.lots > 1 else ''} {lg.strike:g} {right}E",
                "add_leg": {"expiry": str(lg.expiry), "strike": lg.strike, "right": right, "lots": lg.lots,
                            "price": lg.entry_price, "price_basis": best["basis"]},
                "hedge_cost": round(lg.entry_price * lg.lots * lot_size, 2),
                "stress_loss_reduced_by": round(best["saved"], 2),
                "worst_before": before[key], "worst_after": best["after"][key],
                "min_profit_given_up": round(best["given"], 2),
                "before": before, "after": best["after"],
                "still_meets_range_profit": best["after"]["min_profit_in_range"] >= 0,
                "pricing": "live ask + slippage" if best["basis"] == "BID_ASK" else
                           ("LTP (indicative)" if best["basis"] == "LTP" else "model estimate (Black-Scholes)"),
            })

    capped = not base.is_naked()
    no_hedge = None
    if not out:
        no_hedge = ("Both sides are already capped by long options; no extra option reduces the loss by clearly more than it "
                    "costs." if capped else "No single extra option reduced the stress loss by more than it costs.")
    rules = []
    ls = base.loss_start_levels(spot)
    if ls["lower"]:
        rules.append(f"Adjustment trigger: if NIFTY trades below {ls['lower']:,.0f} ({(ls['lower'] / spot - 1) * 100:+.2f}%), "
                     "the put side is losing at expiry. Consider closing or rolling the short put side down, or adding the put hedge above.")
    if ls["upper"]:
        rules.append(f"Adjustment trigger: if NIFTY trades above {ls['upper']:,.0f} ({(ls['upper'] / spot - 1) * 100:+.2f}%), "
                     "the call side is losing at expiry. Consider closing or rolling the short call side up, or adding the call hedge above.")
    if base.is_naked():
        rules.append("Uncovered shorts: a long option beyond each short strike turns this into a defined-risk spread and usually "
                     "cuts the margin needed as well.")
    rules.append("Set a stop: decide in advance the loss (for example 1.5-2x the premium collected) at which you close the position.")
    result = {"band_pct": band_pct, "before": before, "suggestions": out, "rules": rules, "no_hedge_reason": no_hedge,
            "note": "Each hedge was re-checked with the payoff engine. Hedge prices: " +
                    ("live chain" if quote else "Black-Scholes model (no live chain)") + "."}
    if advanced:
        def metrics(eng: PayoffEngine) -> dict:
            return _metrics(eng, spot, a, b, band)

        before = dict(before, _band=(spot * (1 - band), spot * (1 + band)), _range=(a, b))
        fut = pick_future(futures, expiry, underlying, spot, expiry_weekday)
        result["futures"] = futures_hedge(legs, lot_size, costs, spot, metrics, before, base, fut, max_lots, r,
                                          hedge_ratio, later_expiries)

        def iv_for(e) -> float:
            v = (iv_by_expiry or {}).get(e)
            return float(v) if v else iv

        if later_expiries is None:   # no chain list (static builder): a week later and the next monthly expiry
            from datetime import timedelta
            from app.engine.futures import futures_expiry_covering
            later_expiries = sorted({expiry + timedelta(days=7),
                                     futures_expiry_covering(expiry + timedelta(days=1), expiry_weekday)})
        result["time_hedges"] = time_hedges(legs, lot_size, costs, spot, metrics, before, base,
                                            list(later_expiries), quote, iv_for, step, max_lots, r)
    return result


def futures_plan(legs: list[Leg], lot_size: int, costs: CostConfig, spot: float, down_pct: float, up_pct: float,
                 futures: list[FutureQuote] | None = None, underlying: str = "NIFTY", expiry_weekday: int = 1,
                 later_expiries: list | None = None, hedge_ratio: float = 0.95, band_pct: float = 7.0,
                 max_lots: int = 3, r: float = 0.065) -> dict:
    """Only the weekly futures hedge plan (used when the user edits the gap model or the hedge ratio)."""
    a, b = spot * (1 + down_pct / 100), spot * (1 + up_pct / 100)
    band = band_pct / 100
    base = PayoffEngine(legs, lot_size, costs, spot, r)
    before = dict(_metrics(base, spot, a, b, band), _band=(spot * (1 - band), spot * (1 + band)), _range=(a, b))
    fut = pick_future(futures, base.first_expiry, underlying, spot, expiry_weekday)
    return futures_hedge(legs, lot_size, costs, spot, lambda e: _metrics(e, spot, a, b, band), before, base, fut,
                         max_lots, r, hedge_ratio, later_expiries)
