"""Advanced hedges, shown next to the classic same-expiry option hedge.

1. Futures hedge (every strategy): a weekly plan. The future offsets 0.95-1.0x of the strategy's index exposure;
   its value follows the decaying futures-vs-index gap model; options settle in cash on their expiries; charges
   are included. It is suggested only when it still cuts the worst loss after charges.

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

from datetime import date, datetime, timedelta
from typing import Callable

import numpy as np

from app.core.models import CostConfig, FutureQuote, Leg, PriceBasis
from app.engine.bs import bs_price
from app.engine.costs import close_costs_vec, entry_costs
from app.engine.futures import basis_points, cycle_days, futures_expiry_covering, model_future_quote
from app.engine.payoff import DEFAULT_IV, EXPIRY_TIME, IST, PayoffEngine, years_to_expiry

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
                  before: dict, base: PayoffEngine, future: FutureQuote, max_lots: int = 3, r: float = 0.065,
                  hedge_ratio: float = 0.95, weekly_dates: list[date] | None = None) -> dict:
    """Weekly futures hedge plan.

    * Size: the future offsets `hedge_ratio` (0.95 to 1.0) of the strategy's index exposure (delta), rounded to
      whole lots. When that rounds to zero, one lot against the side with the bigger stress loss is tested.
    * Path: checkpoints from today to the futures expiry, one per weekly step (about a quarter of the monthly
      cycle, so a 25-day cycle gives 6-day steps) plus every option expiry, where those options settle in cash.
    * At each checkpoint and index level the future is worth index + modelled gap (gap model in the cost
      settings); on its own expiry it settles in cash at the index. Opening and closing charges are included.
    * The hedge is recommended only if, after charges, it cuts the worst loss at the strategy's settlement by a
      clear margin. Otherwise a one-line reason is returned and no trade is suggested.
    """
    lot = lot_size
    now = datetime.now(IST)
    today = now.date()
    fexp = future.expiry
    a_rng, b_rng = before["_range"]
    lo_b, hi_b = before["_band"]
    delta_lots = base.greeks(spot)["delta_units"] / lot
    gap = lambda d: basis_points(fexp, d, costs.fut_basis_start, costs.fut_basis_end)  # noqa: E731
    cyc = cycle_days(fexp)

    # ---- entry price: live bid/ask when the feed is real, else index + today's modelled gap
    def entry(sign: int) -> tuple[float, str]:
        px, b = future_exec_price(future, sign, costs.fut_slippage_per_unit)
        if px and b == "BID_ASK":
            return px, b
        return round(spot + gap(today) + sign * costs.fut_slippage_per_unit, 2), (b if px else "MODEL")

    one_lot_px = entry(+1)[0]
    charges_lot = round(entry_costs(lot, one_lot_px, costs, True)["total"]
                        + float(close_costs_vec(lot, np.array([one_lot_px]), costs, True)[0]), 2)

    # ---- checkpoints
    opt_exps = sorted({l.expiry for l in legs if not l.is_future})
    settle = next((e for e in opt_exps if e <= fexp), fexp)       # when the strategy's first options settle
    step = max(4, round(cyc / 4))
    pts = {today + timedelta(days=step * k) for k in range(1, 12) if today + timedelta(days=step * k) < fexp}
    keep_exp = {e for e in opt_exps + list(weekly_dates or []) if today < e <= fexp} | {fexp}
    pts = {d for d in pts if all(abs((d - e).days) > 2 for e in keep_exp)} | keep_exp
    dates = sorted(set(sorted(pts)[:8]) | {settle, fexp})

    pcts = sorted({round((lo_b / spot - 1) * 100, 2), round((a_rng / spot - 1) * 100, 2), 0.0,
                   round((b_rng / spot - 1) * 100, 2), round((hi_b / spot - 1) * 100, 2)})
    levels = np.array([spot * (1 + p / 100) for p in pcts])
    in_rng = np.array([a_rng - 1e-6 <= x <= b_rng + 1e-6 for x in levels])

    def at(d: date) -> datetime:
        return datetime.combine(d, EXPIRY_TIME, tzinfo=IST)

    strat = {d: base.pnl_mtm(levels, at(d)) for d in dates}

    def hedge_pnl(n: int, px: float, d: date) -> np.ndarray:
        q = n * lot
        v = levels + gap(d)
        return q * (v - px) - entry_costs(q, px, costs, True)["total"] - close_costs_vec(q, v, costs, True)

    # ---- candidate sizes
    raw = -delta_lots * hedge_ratio
    cands = []
    if int(round(raw)):
        cands.append(int(np.clip(round(raw), -max_lots, max_lots)))
    s_key = strat[settle]
    toward = -1 if s_key[0] < s_key[-1] else 1     # short future if the fall hurts more, long if the rally does
    if toward not in cands:
        cands.append(toward)

    best = None
    for n in cands:
        px, b = entry(1 if n > 0 else -1)
        h = hedge_pnl(n, px, settle)
        w0, w1 = float(s_key.min()), float((s_key + h).min())
        r0 = float(s_key[in_rng].min()) if in_rng.any() else w0
        r1 = float((s_key + h)[in_rng].min()) if in_rng.any() else w1
        gain = w1 - w0
        if best is None or gain > best["gain"]:
            best = {"n": n, "px": px, "basis": b, "gain": gain, "w0": w0, "w1": w1, "r0": r0, "r1": r1}

    contract = {"expiry": str(fexp), "name": future.contract, "bid": future.bid, "ask": future.ask, "ltp": future.ltp,
                "status": future.status.value, "source": future.source,
                "basis_points": None if not future.mid else round(future.mid - spot, 2), "note": future.note}
    model = {"start": costs.fut_basis_start, "end": costs.fut_basis_end, "cycle_days": cyc,
             "gap_today": round(gap(today), 1), "step_days": step}
    common = {"contract": contract, "lot_size": lot, "delta_now_lots": round(delta_lots, 2), "hedge_ratio": hedge_ratio,
              "gap_model": model, "charges_per_lot": charges_lot,
              "scenarios": [{"pct": p, "level": round(float(x), 2)} for p, x in zip(pcts, levels)],
              "settle_date": str(settle)}
    assumptions = [
        f"Futures-vs-index gap: {costs.fut_basis_start:.0f} points the day after the previous monthly expiry, falling in "
        f"a straight line to {costs.fut_basis_end:.0f} in the final week and to 0 on expiry (cash settlement at the index). "
        f"This cycle has {cyc} days, so each weekly step is about {step} days. Edit the gap in the panel or in Data & costs.",
        f"Hedge size: the future offsets {hedge_ratio:.2f}x the strategy's index exposure (delta), rounded to whole lots.",
        f"Charges per lot, open and close: about {_inr(charges_lot)} at today's rates (STT {costs.fut_stt_sell_rate:.2%} on "
        "the sell side, exchange, stamp, SEBI, GST and Rs 50 brokerage per order). They are taken off every hedge result.",
        "Option legs are cash-settled at intrinsic value on their expiry; before that they are marked with "
        "Black-Scholes at today's IV (MODEL). Each column assumes the index has moved to that level by that date.",
    ]
    need = max(500.0, 0.10 * abs(best["w0"])) if best else 0
    if best is None or best["gain"] < need:
        why = ("No futures hedge: after charges of about "
               f"{_inr(charges_lot)} per lot it does not cut the worst loss at the {settle:%d-%b} settlement by enough.")
        return {**common, "recommended": None, "weeks": [], "no_hedge_reason": why, "assumptions": assumptions}

    n, px = best["n"], best["px"]
    weeks = []
    for d in dates:
        h = hedge_pnl(n, px, d)
        s0 = strat[d]
        tags = []
        if d in opt_exps:
            tags.append("options settle in cash")
        if d == fexp:
            tags.append("future settles in cash at the index")
        weeks.append({"date": str(d), "days_to_fut_expiry": (fexp - d).days, "gap": round(gap(d), 1),
                      "event": ", ".join(tags) or None, "is_settlement": d == settle,
                      "without": [round(float(x), 2) for x in s0], "hedge": [round(float(x), 2) for x in h],
                      "with": [round(float(x), 2) for x in s0 + h]})
    side = "BUY" if n > 0 else "SELL"
    title = f"{side} {abs(n)} lot{'s' if abs(n) > 1 else ''} {fexp:%d-%b} future"
    verdict = (f"At the {settle:%d-%b} settlement the worst loss across these levels goes from {_inr(best['w0'])} to "
               f"{_inr(best['w1'])} after {_inr(charges_lot * abs(n))} of charges.")
    if best["r1"] < best["r0"] - 1:
        verdict += f" Inside your range the minimum result drops from {_inr(best['r0'])} to {_inr(best['r1'])}."
    rec = {"lots": n, "title": title, "entry_price": px, "pricing": _pricing_text(best["basis"]),
           "add_leg": {"expiry": str(fexp), "strike": 0.0, "right": "F", "lots": n, "price": px,
                       "price_basis": best["basis"]},
           "worst_without": round(best["w0"], 2), "worst_with": round(best["w1"], 2),
           "loss_cut_after_charges": round(best["gain"], 2),
           "range_min_without": round(best["r0"], 2), "range_min_with": round(best["r1"], 2),
           "delta_after_lots": round(delta_lots + n, 2), "verdict": verdict,
           "close_note": (f"Close the future when the {settle:%d-%b} options settle, or keep it as the hedge of the next "
                          "week's position; held to its own expiry it settles in cash at the index.")}
    return {**common, "recommended": rec, "weeks": weeks, "no_hedge_reason": None, "assumptions": assumptions}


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
