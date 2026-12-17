"""Loss-repair suggestions: ways to cut a strategy's loss at a given NIFTY level (or its maximum loss)
by ADDING one or two option legs, without letting the minimum profit inside the user's range drop
below the target.

Method
    Expiry P&L is a sum of per-leg terms (premium, intrinsic value and every cost are charged per leg /
    per order), so the P&L of "strategy + extra legs" is base P&L + each extra leg's own P&L. We evaluate
    every candidate extra leg (CE/PE, buy/sell, nearby strikes, 1..max lots) on one grid that holds every
    strike, the range ends, the stress levels and the +/-30% domain ends. On a piecewise-linear payoff that
    grid is exact. Pairs of extra legs are searched with numpy broadcasting. The suggestions finally shown
    are re-computed with the full PayoffEngine, so every number on screen is engine-verified.

Prices: live ask (+ slippage) for buys and bid (- slippage) for sells when a chain is available,
otherwise Black-Scholes at the strategy's IV (labelled MODEL).
"""
from __future__ import annotations

from datetime import datetime
from typing import Callable

import numpy as np

from app.core.models import CostConfig, Leg, PriceBasis
from app.engine.bs import bs_price
from app.engine.payoff import DEFAULT_IV, EXTREME_DOMAIN, IST, STRESS_PCTS, PayoffEngine, years_to_expiry

# quote(expiry, strike, right, signed_units) -> (price, basis) or None
SideQuoteFn = Callable[[object, float, str, int], "tuple[float | None, str] | None"]

MAX_SUGGESTIONS = 5


def _fmt(x: float) -> str:
    return ("-" if x < 0 else "") + "₹" + f"{abs(x):,.0f}"


def suggest_repairs(legs: list[Leg], lot_size: int, costs: CostConfig, spot: float, down_pct: float, up_pct: float,
                    target: float | None, quote: SideQuoteFn | None = None, max_lots: int = 3,
                    step: float = 50.0, levels: list[float] | None = None, r: float = 0.065,
                    strike_window_pct: float = 9.0, max_debit: float = 100000.0) -> dict:
    levels = sorted(set(levels or STRESS_PCTS))
    a, b = spot * (1 + down_pct / 100), spot * (1 + up_pct / 100)
    base_eng = PayoffEngine(legs, lot_size, costs, spot, r)
    expiry = PayoffEngine(legs, lot_size, costs, spot, r).first_expiry   # options' first expiry
    held = {l.key for l in legs}
    T = years_to_expiry(expiry, datetime.now(IST))
    ivs = [l.iv for l in legs if l.iv]
    iv = float(np.mean(ivs)) if ivs else DEFAULT_IV
    max_lots = max(1, min(int(max_lots or 3), 3))

    # ------------------------------------------------------------ candidate single legs
    grid_step = max(step, 100.0) if spot > 5000 else step
    lo_k = np.ceil(spot * (1 - strike_window_pct / 100) / grid_step) * grid_step
    hi_k = np.floor(spot * (1 + strike_window_pct / 100) / grid_step) * grid_step
    strikes = list(np.arange(lo_k, hi_k + 1e-9, grid_step))

    def price(strike: float, right: str, sign: int) -> tuple[float | None, str]:
        if quote:
            q = quote(expiry, strike, right, sign)
            if q and q[0]:
                return float(q[0]), q[1]
            return None, "NONE"   # a live chain without a usable quote: do not invent a price
        p = float(bs_price(spot, strike, T, r, iv, right))
        p = p + costs.slippage_per_unit if sign > 0 else p - costs.slippage_per_unit
        return (round(p, 2), "MODEL") if p > 0.5 else (None, "NONE")

    singles: list[Leg] = []
    bases: list[str] = []
    for k in strikes:
        for right in ("C", "P"):
            if (expiry, float(k), right) in held:
                continue
            for sign in (+1, -1):
                px, basis = price(float(k), right, sign)
                if not px:
                    continue
                for n in range(1, max_lots + 1):
                    singles.append(Leg(expiry=expiry, strike=float(k), right=right, lots=sign * n, entry_price=px,
                                       price_basis=PriceBasis.BID_ASK if basis == "BID_ASK" else
                                       (PriceBasis.LTP if basis == "LTP" else PriceBasis.MODEL), iv=iv))
                    bases.append(basis)

    stress_S = [spot * (1 + p / 100) for p in levels]
    dom_lo = min(spot * (1 - EXTREME_DOMAIN), min(base_eng._kpts))
    dom_hi = max(spot * (1 + EXTREME_DOMAIN), max(base_eng._kpts))
    grid = sorted({round(x, 4) for x in [a, b, dom_lo, dom_hi, *stress_S, *base_eng.strikes, *strikes]
                   if dom_lo <= x <= dom_hi})
    G = np.array(grid)
    in_range = (G >= a - 1e-6) & (G <= b + 1e-6)
    lvl_idx = [int(np.argmin(np.abs(G - s))) for s in stress_S]

    base_v = base_eng.pnl(G)
    base_min = float(base_v[in_range].min())
    if target is None or base_min >= float(target):
        floor = base_min if target is None else float(target)
        if target is None:
            floor = base_min - max(500.0, 0.03 * abs(base_min))
    else:   # the strategy already misses the target: do not make the range result noticeably worse
        floor = base_min - max(500.0, 0.05 * abs(base_min))
    base_ext = base_eng.extremes()
    base_net = base_eng.net_lots()

    before = {"min_profit_in_range": round(base_min, 2),
              "max_loss": None if base_ext["max_loss"] is None else round(base_ext["max_loss"], 2),
              "max_loss_unlimited": base_ext["max_loss_unlimited"],
              "levels": {f"{p:g}": round(float(base_v[i]), 2) for p, i in zip(levels, lvl_idx)}}

    if not singles:
        return {"floor": round(floor, 2), "before": before, "pool": {}, "max_loss": [], "levels": {},
                "note": "No extra option could be priced, so no repairs were searched."}

    # contribution of each single leg on the grid (n x g)
    C = np.vstack([PayoffEngine([lg], lot_size, costs, spot, r).pnl(G) for lg in singles])
    calls = np.array([lg.lots if lg.right == "C" else 0 for lg in singles])
    puts = np.array([lg.lots if lg.right == "P" else 0 for lg in singles])
    lots_abs = np.array([abs(lg.lots) for lg in singles])
    keys = [lg.key for lg in singles]
    key_id = {k: i for i, k in enumerate(dict.fromkeys(keys))}
    kid = np.array([key_id[k] for k in keys])
    n = len(singles)
    prem = np.array([lg.entry_price * lg.lots * lot_size for lg in singles])   # >0 paid
    ml_base = float(base_v.min())
    base_unl = base_ext["max_loss_unlimited"]

    # store feasible candidates: (i, j or -1), feature rows
    cand_i: list[np.ndarray] = []
    cand_j: list[np.ndarray] = []
    feats: list[np.ndarray] = []   # columns: min_in_range, max_loss, levels..., lots, unlimited_flag

    def collect(i_idx: np.ndarray, j_idx: np.ndarray, V: np.ndarray, net_c: np.ndarray, tot_lots: np.ndarray,
                debit: np.ndarray):
        mins = V[:, in_range].min(axis=1)
        unl_all = (base_net["upside"] + net_c) < 0
        # never worsen the worst case, never turn a defined loss into an unlimited one, keep the debit sane
        ok = (mins >= floor - 0.5) & (V.min(axis=1) >= ml_base - max(1000.0, 0.04 * abs(ml_base))) & (debit <= max_debit) & (~unl_all | base_unl)
        if not ok.any():
            return
        V = V[ok]
        unl = (base_net["upside"] + net_c[ok]) < 0
        f = np.column_stack([mins[ok], V.min(axis=1), V[:, lvl_idx], tot_lots[ok], unl.astype(float), debit[ok]])
        cand_i.append(i_idx[ok]); cand_j.append(j_idx[ok]); feats.append(f)

    V1 = base_v[None, :] + C
    collect(np.arange(n), np.full(n, -1), V1, calls, lots_abs, prem)
    for i in range(n - 1):
        js = np.arange(i + 1, n)
        js = js[kid[js] != kid[i]]
        if not len(js):
            continue
        V2 = V1[i][None, :] + C[js]
        collect(np.full(len(js), i), js, V2, calls[i] + calls[js], lots_abs[i] + lots_abs[js], prem[i] + prem[js])

    if not feats:
        return {"floor": round(floor, 2), "before": before, "pool": {}, "max_loss": [], "levels": {},
                "note": f"No extra option(s) improve the loss without pulling the range profit below {_fmt(floor)}."}
    I = np.concatenate(cand_i); J = np.concatenate(cand_j); F = np.vstack(feats)
    nl = len(levels)
    col_min, col_ml, col_lots, col_unl, col_debit = 0, 1, 2 + nl, 3 + nl, 4 + nl

    pool: dict[str, dict] = {}

    def legs_of(row: int) -> list[Leg]:
        out = [singles[int(I[row])]]
        if J[row] >= 0:
            out.append(singles[int(J[row])])
        return out

    def describe(added: list[Leg]) -> dict:
        eng = PayoffEngine(legs + added, lot_size, costs, spot, r)
        ext = eng.extremes()
        vals = eng.pnl(np.array(stress_S))
        rng = eng.min_max_over(a, b)
        sid = "|".join(f"{l.lots:+d}{l.right}{l.strike:g}" for l in sorted(added, key=lambda l: (l.right, l.strike)))
        if sid in pool:
            return pool[sid]
        parts = [f"{'BUY' if l.lots > 0 else 'SELL'} {abs(l.lots)} lot{'s' if abs(l.lots) > 1 else ''} {l.strike:g} {l.right}E"
                 for l in added]
        premium = sum(l.entry_price * l.lots * lot_size for l in added)   # >0 paid, <0 received
        basis = "BID_ASK" if all(l.price_basis == PriceBasis.BID_ASK for l in added) else \
                ("MODEL" if any(l.price_basis == PriceBasis.MODEL for l in added) else "LTP")
        s = {
            "id": sid,
            "title": " + ".join(parts),
            "add_legs": [{"expiry": str(l.expiry), "strike": l.strike, "right": l.right, "lots": l.lots,
                          "price": l.entry_price, "price_basis": l.price_basis.value} for l in added],
            "premium": round(premium, 2),
            "after": {
                "min_profit_in_range": round(rng["min"], 2),
                "max_loss": None if ext["max_loss"] is None else round(ext["max_loss"], 2),
                "max_loss_unlimited": ext["max_loss_unlimited"],
                "levels": {f"{p:g}": round(float(v), 2) for p, v in zip(levels, vals)},
            },
            "pricing": {"BID_ASK": "live bid/ask + slippage", "LTP": "LTP (indicative)",
                        "MODEL": "model estimate (Black-Scholes)"}[basis],
        }
        pool[sid] = s
        return s

    def pick(score: np.ndarray, already_ok: np.ndarray, single_val: np.ndarray) -> list[str]:
        """Best first: reaching break-even with fewest lots, then the largest improvement. Diverse strikes."""
        # primary: loss remaining (0 when repaired); secondary: lots; tertiary: higher range profit
        remaining = np.minimum(score, 0.0)
        order = np.lexsort((F[:, col_lots], F[:, col_debit], -np.round(remaining / 500.0)))
        chosen: list[str] = []
        seen_shapes: set = set()
        for row in order[:4000]:
            if not already_ok[row]:
                continue
            if J[row] >= 0 and score[row] < max(single_val[I[row]], single_val[J[row]]) + max(300.0, 0.03 * abs(score[row])):
                continue   # a 2nd leg must add real value over its better half
            added = legs_of(int(row))
            shape = tuple(sorted((l.right, int(l.strike // 400), l.lots > 0) for l in added))   # distinct ideas, not 1-strike clones
            if shape in seen_shapes:
                continue
            seen_shapes.add(shape)
            s = describe(added)
            if s["after"]["min_profit_in_range"] < floor - 1:      # exact re-check
                continue
            chosen.append(s["id"])
            if len(chosen) >= MAX_SUGGESTIONS:
                break
        return chosen

    out_levels: dict[str, list[str]] = {}
    for li, p in enumerate(levels):
        b0 = float(base_v[lvl_idx[li]])
        if b0 >= 0:
            continue
        col = F[:, 2 + li]
        better = col > b0 + max(500.0, 0.05 * abs(b0))
        if better.any():
            out_levels[f"{p:g}"] = pick(col, better, V1[:, lvl_idx[li]])

    ml_before = float(base_v.min())
    ml_ids: list[str] = []
    if ml_before < 0:
        col = F[:, col_ml]
        better = (col > ml_before + max(500.0, 0.05 * abs(ml_before)))
        if base_ext["max_loss_unlimited"]:
            better = better | (F[:, col_unl] == 0)
        if better.any():
            # prefer turning unlimited into limited first
            score = col - (F[:, col_unl] * 1e9)
            ml_ids = pick(score, better, V1.min(axis=1))

    return {
        "floor": round(floor, 2),
        "before": before,
        "pool": pool,
        "max_loss": ml_ids,
        "levels": out_levels,
        "note": (f"Each suggestion adds 1-2 option legs and keeps the minimum profit in your range at or above "
                 f"{_fmt(floor)}. Every figure was re-computed with the payoff engine. Prices: "
                 + ("live chain." if quote else "Black-Scholes model (no live chain).")),
    }
