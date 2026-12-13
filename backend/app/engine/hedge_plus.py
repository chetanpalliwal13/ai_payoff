"""Advanced hedges, shown next to the classic same-expiry option hedge.

1. Futures hedge (every strategy)
   * Delta-neutral: the number of index-future lots that brings today's position delta closest to zero.
   * Stress hedge: the long / short future (1..max lots) that most reduces the worst loss in the stress band.
   * Adjustment levels: the index levels at which the position's delta reaches about one futures lot, with the
     future to add there. All re-checked with the payoff engine; the trade-off (profit given up) is shown.

2. Next-expiry ("time") hedges
   A long option in a LATER expiry beyond the losing side. It decays slower (lower theta) than a same-expiry
   option, so it still has value when the near legs settle in cash and can be held, sold or reused as the hedge
   of the next expiry's position. Evaluation:
     * at the NEAR expiry: near legs settle at intrinsic (cash), the far option is valued with Black-Scholes at
       the far expiry's IV with the remaining days (MODEL);
     * held to its OWN expiry: realised near-expiry P&L plus the far option's settlement, assuming the index is at
       the same level on both dates (a simplification, stated in the output).
   Candidates: calendar-style (same strike as the short option) and strikes beyond it, 1..max lots, the next
   two later expiries. Kept only when the stress loss drops by clearly more than the profit given up.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Callable

import numpy as np

from app.core.models import CostConfig, FutureQuote, Leg, PriceBasis
from app.engine.bs import bs_price
from app.engine.futures import futures_expiry_covering, model_future_quote
from app.engine.payoff import DEFAULT_IV, IST, PayoffEngine, years_to_expiry

QuoteFn = Callable[[object, float, str], "tuple[float | None, str] | None"]
MetricsFn = Callable[[PayoffEngine], dict]


def _inr(x: float) -> str:
    return ("-" if x < 0 else "") + "₹" + f"{abs(x):,.0f}"


def _clean(d: dict) -> dict:
    return {k: v for k, v in d.items() if not k.startswith("_")}


def _basis(b: str) -> PriceBasis:
    return {"BID_ASK": PriceBasis.BID_ASK, "LTP": PriceBasis.LTP, "MANUAL": PriceBasis.MANUAL}.get(b, PriceBasis.MODEL)


def _pricing_text(b: str) -> str:
    return {"BID_ASK": "live bid/ask + slippage", "LTP": "LTP (indicative)", "MANUAL": "your price"}.get(
        b, "model estimate (fair value)")


# ====================================================================== futures
def pick_future(futures: list[FutureQuote] | None, first_expiry: date, underlying: str, spot: float,
                expiry_weekday: int = 1) -> FutureQuote:
    """The contract that covers the strategy: first futures expiry on or after the options' first expiry."""
    for f in sorted(futures or [], key=lambda f: f.expiry):
        if f.expiry >= first_expiry and (f.has_bid_ask or f.ltp):
            return f
    exp = futures_expiry_covering(first_expiry, expiry_weekday)
    from app.core.models import DataStatus
    return model_future_quote(underlying, spot, exp, datetime.now(IST), DataStatus.UNAVAILABLE, "model")


def future_exec_price(f: FutureQuote, sign: int, slip: float) -> tuple[float | None, str]:
    """Buy at ask + slip, sell at bid - slip. Model / mock quotes are never labelled executable."""
    live = f.source not in ("model", "mock") and f.status.value in ("LIVE", "DELAYED", "FROZEN", "STALE")
    if f.has_bid_ask:
        px = (f.ask + slip) if sign > 0 else (f.bid - slip)  # type: ignore[operator]
        return round(px, 2), ("BID_ASK" if live else "MODEL")
    if f.ltp:
        return round(f.ltp + slip * sign, 2), ("LTP" if live else "MODEL")
    return None, "NONE"


def futures_hedge(legs: list[Leg], lot_size: int, costs: CostConfig, spot: float, metrics: MetricsFn,
                  before: dict, base: PayoffEngine, future: FutureQuote, max_lots: int = 3, r: float = 0.065) -> dict:
    lot = lot_size
    g0 = base.greeks(spot)
    delta_lots = g0["delta_units"] / lot
    buy_px, buy_b = future_exec_price(future, +1, costs.fut_slippage_per_unit)
    sell_px, sell_b = future_exec_price(future, -1, costs.fut_slippage_per_unit)
    held_f = [l for l in legs if l.is_future and l.expiry == future.expiry]
    contract = {"expiry": str(future.expiry), "name": future.contract, "bid": future.bid, "ask": future.ask,
                "ltp": future.ltp, "status": future.status.value, "source": future.source,
                "basis_points": None if not future.mid else round(future.mid - spot, 2),
                "note": future.note}

    def leg_for(n: int) -> Leg | None:
        px, b = (buy_px, buy_b) if n > 0 else (sell_px, sell_b)
        if not px:
            return None
        return Leg(expiry=future.expiry, strike=0.0, right="F", lots=n, entry_price=px, price_basis=_basis(b))

    def combine(n: int) -> list[Leg] | None:
        """Add n future lots; if the strategy already holds this contract, change its net lots instead."""
        if held_f:
            cur = held_f[0]
            new = cur.lots + n
            rest = [l for l in legs if l is not cur]
            if new == 0:
                return rest or None
            lg = leg_for(n)
            if lg is None:
                return None
            # weighted entry for the net position (same contract)
            px = (cur.entry_price * abs(cur.lots) + lg.entry_price * abs(n)) / (abs(cur.lots) + abs(n)) \
                if (cur.lots > 0) == (n > 0) else cur.entry_price
            return rest + [cur.model_copy(update={"lots": new, "entry_price": round(px, 2)})]
        lg = leg_for(n)
        return None if lg is None else legs + [lg]

    def describe(n: int, kind: str) -> dict | None:
        new_legs = combine(n)
        if not new_legs:
            return None
        eng = PayoffEngine(new_legs, lot, costs, spot, r)
        after = metrics(eng)
        g1 = eng.greeks(spot)
        px = buy_px if n > 0 else sell_px
        b = buy_b if n > 0 else sell_b
        side = "BUY" if n > 0 else "SELL"
        worst_b, worst_a = before["worst_in_stress_band"], after["worst_in_stress_band"]
        given = before["min_profit_in_range"] - after["min_profit_in_range"]
        parts = [f"Worst loss in the stress band {_inr(worst_b)} becomes {_inr(worst_a)}."]
        if given > 0:
            parts.append(f"Gives up {_inr(given)} of minimum profit inside your range.")
        elif given < 0:
            parts.append(f"Also adds {_inr(-given)} to the minimum profit inside your range.")
        if after["max_loss_unlimited"] and not before["max_loss_unlimited"]:
            parts.append("Warning: this makes the upside loss unlimited.")
        if after["pnl_at_zero"] < 0 and after["pnl_at_zero"] < before["pnl_at_zero"] - 1:
            parts.append(f"Warning: the loss if the index collapses grows to {_inr(after['pnl_at_zero'])}.")
        return {
            "kind": kind,
            "title": f"{side} {abs(n)} lot{'s' if abs(n) > 1 else ''} {future.expiry:%d-%b} future",
            "add_leg": {"expiry": str(future.expiry), "strike": 0.0, "right": "F", "lots": n, "price": px,
                        "price_basis": b},
            "notional": round(abs(n) * lot * (px or 0), 2),
            "delta_before_lots": round(delta_lots, 2), "delta_after_lots": round(g1["delta_units"] / lot, 2),
            "theta_after_per_day": g1["theta_per_day"],
            "before": _clean(before), "after": after,
            "worst_before": worst_b, "worst_after": worst_a,
            "stress_loss_reduced_by": round(worst_a - worst_b, 2),
            "min_profit_given_up": round(given, 2),
            "margin_after": eng.margin_estimate(spot)["estimate"],
            "verdict": " ".join(parts),
            "pricing": _pricing_text(b),
        }

    neutral = None
    n_neutral = -int(round(delta_lots))
    if n_neutral:
        n_neutral = int(np.clip(n_neutral, -max_lots * 3, max_lots * 3))
        neutral = describe(n_neutral, "delta_neutral")

    best = None
    for n in [k for k in range(-max_lots, max_lots + 1) if k]:
        d = describe(n, "stress")
        if not d:
            continue
        gain = d["stress_loss_reduced_by"]
        if gain <= max(0.10 * abs(before["worst_in_stress_band"]), 500):
            continue
        if best is None or d["worst_after"] > best["worst_after"] + 1 or (
                abs(d["worst_after"] - best["worst_after"]) <= 1 and abs(n) < abs(best["add_leg"]["lots"])):
            best = d
    if best and neutral and best["add_leg"]["lots"] == neutral["add_leg"]["lots"]:
        best = None   # same trade: show it once

    # Adjustment levels: where today's delta model says the position carries about one lot of index exposure.
    triggers = []
    pcts = np.arange(0.25, 10.01, 0.25)
    for direction in (-1, +1):
        for p in pcts:
            S = spot * (1 + direction * p / 100)
            d = base.greeks(S)["delta_units"] / lot
            if abs(d) >= 1.0 and abs(d) >= abs(delta_lots) + 0.75:
                n = -int(round(d))
                triggers.append({
                    "level": round(S, 2), "pct": round(direction * p, 2), "delta_lots": round(d, 2),
                    "action": f"{'BUY' if n > 0 else 'SELL'} {abs(n)} lot{'s' if abs(n) > 1 else ''} future",
                    "text": (f"If NIFTY {'falls' if direction < 0 else 'rises'} to {S:,.0f} ({direction * p:+.2f}%), "
                             f"the position carries about {d:+.1f} lots of index exposure: "
                             f"{'BUY' if n > 0 else 'SELL'} {abs(n)} lot{'s' if abs(n) > 1 else ''} of the future "
                             "to bring it back near zero."),
                })
                break

    if neutral is None and best is None:
        if abs(delta_lots) < 0.5:
            reason = (f"Delta is already near zero ({delta_lots:+.2f} lots) and no futures position cut the "
                      "stress-band loss by enough to be worth it.")
        else:
            reason = (f"Delta is {delta_lots:+.2f} lots, mostly from the future itself: offsetting it would simply close "
                      "the future, and no other futures position cut the stress-band loss by enough. Use the option "
                      "hedges instead.")
    else:
        reason = None
    return {
        "contract": contract, "lot_size": lot, "delta_now_lots": round(delta_lots, 2),
        "delta_neutral": neutral, "stress_hedge": best, "triggers": triggers, "no_hedge_reason": reason,
        "assumptions": [
            "Futures delta is about 1 per unit (exp(carry x time)); futures have no theta or vega.",
            "Futures are charged STT 0.05% on the sell side, exchange 0.00173%, stamp 0.002% on the buy side, "
            "plus brokerage per order, on full notional turnover.",
            "Delta and the adjustment levels use Black-Scholes with today's IV: they move when IV changes.",
            "A future that expires after the options is valued at the option expiry with cost of carry (MODEL).",
        ],
    }


# ====================================================================== next-expiry hedges
def time_hedges(legs: list[Leg], lot_size: int, costs: CostConfig, spot: float, metrics: MetricsFn,
                before: dict, base: PayoffEngine, later_expiries: list[date], quote: QuoteFn | None,
                iv_for: Callable[[date], float], step: float, max_lots: int = 3, r: float = 0.065,
                window_pct: float = 10.0) -> dict:
    near = base.first_expiry
    later = [e for e in sorted(later_expiries) if e > near][:2]
    out: list[dict] = []
    if not later:
        return {"suggestions": [], "no_hedge_reason": "No later expiry is available to hedge with.",
                "assumptions": []}
    now = datetime.now(IST)
    shorts = {"C": [l.strike for l in legs if l.right == "C" and l.lots < 0],
              "P": [l.strike for l in legs if l.right == "P" and l.lots < 0]}
    held = {l.key for l in legs}

    def price(e: date, strike: float, right: str) -> tuple[float | None, str, float]:
        iv = iv_for(e)
        if quote:
            q = quote(e, strike, right)
            if q and q[0]:
                return float(q[0]), q[1], iv
        p = float(bs_price(spot, strike, years_to_expiry(e, now), r, iv, right)) + costs.slippage_per_unit
        return ((round(p, 2), "MODEL", iv) if p > 0.5 else (None, "NONE", iv))

    xs = np.array([spot * (1 + k / 100) for k in np.arange(-window_pct, window_pct + 1e-9, 0.25)])
    base_curve = base.pnl(xs)
    # Fast pre-screen grid: P&L is additive per leg, so "strategy + hedge" = base + the hedge leg's own P&L
    # (valued at the near expiry). Only the best few candidates are re-checked with the full engine.
    lo_b, hi_b = before["_band"]
    gx = np.unique(np.concatenate([np.linspace(lo_b, hi_b, 241), np.array(before["_range"]), np.array(base._kpts)]))
    gx = gx[(gx >= lo_b) & (gx <= hi_b)]
    g_base = base.pnl(gx)
    in_rng = (gx >= before["_range"][0] - 1e-6) & (gx <= before["_range"][1] + 1e-6)
    up_m, dn_m = gx >= spot, gx <= spot

    for side, right, key in (("upside", "C", "worst_upside"), ("downside", "P", "worst_downside")):
        if before[key] >= 0 and not shorts[right]:
            continue
        anchor = (max(shorts[right]) if right == "C" else min(shorts[right])) if shorts[right] else spot
        k0 = round(anchor / step) * step
        for e in later:
            best = None
            cands = []
            for k in range(0, 9):
                strike = k0 + k * step if right == "C" else k0 - k * step
                if (e, float(strike), right) in held:
                    continue
                px, b, iv = price(e, strike, right)
                if not px:
                    continue
                for n in range(1, max_lots + 1):
                    lg = Leg(expiry=e, strike=float(strike), right=right, lots=n, entry_price=px, price_basis=_basis(b),
                             iv=iv)
                    tmp = PayoffEngine(legs + [lg], lot_size, costs, spot, r)
                    v = g_base + tmp.leg_pnl_at_first_expiry(len(legs), gx)
                    side_mask = up_m if right == "C" else dn_m
                    saved_est = float(v[side_mask].min()) - before[key]
                    given_est = before["min_profit_in_range"] - float(v[in_rng].min())
                    if saved_est <= max(0.10 * abs(before[key]), 500):
                        continue
                    cands.append((saved_est / max(given_est, 1.0), lg, b))
            for _, lg, b in sorted(cands, key=lambda c: -c[0])[:4]:
                eng = PayoffEngine(legs + [lg], lot_size, costs, spot, r)
                after = metrics(eng)
                saved = after[key] - before[key]
                given = before["min_profit_in_range"] - after["min_profit_in_range"]
                if saved <= max(0.10 * abs(before[key]), 500):
                    continue
                score = saved / max(given, 1.0)
                if score < 1.2:
                    continue
                if best is None or score > best["score"]:
                    best = {"score": score, "leg": lg, "eng": eng, "after": after, "basis": b, "saved": saved,
                            "given": given}
            if not best:
                continue
            lg, eng = best["leg"], best["eng"]
            px = lg.entry_price
            Tn = years_to_expiry(lg.expiry, now)
            days_after = (lg.expiry - near).days
            g = PayoffEngine([lg], lot_size, costs, spot, r).greeks(spot)
            # Decay comparison with the same strike in the near expiry: theta as a share of the option's value per day.
            near_px = float(bs_price(spot, lg.strike, years_to_expiry(near, now), r, iv_for(near), right))
            same = Leg(expiry=near, strike=lg.strike, right=right, lots=lg.lots, entry_price=max(near_px, 0.05),
                       iv=iv_for(near))
            g_same = PayoffEngine([same], lot_size, costs, spot, r).greeks(spot)
            cost_far = lg.entry_price * lg.lots * lot_size
            cost_near = max(near_px, 0.05) * lg.lots * lot_size
            decay_far = abs(g["theta_per_day"]) / cost_far * 100 if cost_far else None
            decay_near = abs(g_same["theta_per_day"]) / cost_near * 100 if cost_near else None
            # Value left in the far option when the near legs settle, at unchanged index level.
            resid = float(bs_price(spot, lg.strike, max(days_after, 0) / 365.0, r, lg.iv or DEFAULT_IV, right))
            near_curve = eng.pnl(xs)
            # Held to its own expiry: near legs' realised P&L + far option settled at intrinsic (same S both dates).
            near_only = base_curve
            far_settle = PayoffEngine([lg], lot_size, costs, spot, r)   # alone: evaluated at its own expiry
            far_at_own = np.array([far_settle.leg_pnl_at_first_expiry(0, [x])[0] for x in xs])
            held_curve = near_only + far_at_own
            calendar = shorts[right] and abs(lg.strike - anchor) < 1e-6
            out.append({
                "side": side,
                "kind": "calendar" if calendar else "next_expiry_wing",
                "title": (f"{'Calendar' if calendar else 'Next-expiry'} hedge: BUY {lg.lots} lot{'s' if lg.lots > 1 else ''} "
                          f"{lg.strike:g} {right}E {lg.expiry:%d-%b}"),
                "add_leg": {"expiry": str(lg.expiry), "strike": lg.strike, "right": right, "lots": lg.lots,
                            "price": lg.entry_price, "price_basis": best["basis"]},
                "hedge_cost": round(lg.entry_price * lg.lots * lot_size, 2),
                "hedge_delta_units": g["delta_units"], "hedge_theta_per_day": g["theta_per_day"],
                "same_expiry_theta_per_day": g_same["theta_per_day"],
                "decay_pct_per_day": None if decay_far is None else round(decay_far, 2),
                "same_expiry_decay_pct_per_day": None if decay_near is None else round(min(decay_near, 100.0), 2),
                "days_to_hedge_expiry": round(Tn * 365, 1), "days_held_after_near_expiry": days_after,
                "residual_value_at_near_expiry": round(resid * lg.lots * lot_size, 2),
                "stress_loss_reduced_by": round(best["saved"], 2),
                "worst_before": before[key], "worst_after": best["after"][key],
                "min_profit_given_up": round(best["given"], 2),
                "before": _clean(before), "after": best["after"],
                "curve": {"x": [round(float(x), 2) for x in xs],
                          "without_hedge": [round(float(v), 2) for v in base_curve],
                          "at_near_expiry": [round(float(v), 2) for v in near_curve],
                          "held_to_hedge_expiry": [round(float(v), 2) for v in held_curve]},
                "roll_plan": (
                    f"On {near:%d-%b} the near legs settle in cash. The {lg.strike:g} {right}E {lg.expiry:%d-%b} has "
                    f"{days_after} days left and is worth about {_inr(resid * lg.lots * lot_size)} if NIFTY is unchanged "
                    "(model). Either sell it to recover that value, or keep it as the "
                    f"{side} hedge for a new position in the {lg.expiry:%d-%b} expiry."),
                "pricing": _pricing_text(best["basis"]),
            })
    reason = None if out else ("No later-expiry option reduced the stress loss by clearly more than it costs.")
    return {
        "near_expiry": str(near), "later_expiries": [str(e) for e in later], "suggestions": out,
        "no_hedge_reason": reason,
        "assumptions": [
            "At the near expiry the later-expiry option is valued with Black-Scholes at that expiry's IV "
            "(the chain's average IV, or the strategy's IV when there is no chain), IV unchanged: MODEL estimate.",
            "'Held to its own expiry' assumes the index is at the same level on the near and the far expiry dates.",
            "Every expiry settles in cash: near legs settle at intrinsic value on their expiry; nothing is "
            "physically delivered for index options.",
            "Closing costs of the far option are charged when it settles; rolling or selling it early costs one "
            "more order.",
        ],
    }
