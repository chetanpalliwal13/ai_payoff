"""Exact payoff engine.

Same-expiry strategies
    Expiry P&L is piecewise linear in the settlement price S with kinks only at strikes
    (premiums, intrinsic values and every percentage cost are linear in S between strikes).
    Minimum / maximum over any interval [a, b] is therefore attained at a, b or a strike
    inside (a, b). Breakevens are found exactly by solving each linear segment.

Mixed-expiry strategies (calendars / diagonals)
    Evaluated at the FIRST expiry: legs expiring then settle at intrinsic, later legs are
    valued with Black-Scholes using each leg's IV. Results are labelled MODEL and the
    curve is sampled densely; they are estimates, not exact settlements.

Interim MTM
    All legs valued with Black-Scholes at a chosen date. Always labelled ESTIMATE.

Index futures (right "F")
    A future's P&L is linear in S: units * (value - entry). At its own expiry value = S (exact).
    A future expiring after the first option expiry is valued at that date as S + basis, where the basis
    (futures-vs-index gap) follows the decaying gap model in engine/futures.py - still linear in S, so the
    strike-breakpoint method stays exact for the payoff shape; the gap is a stated MODEL assumption.
"""
from __future__ import annotations

from collections import Counter
from datetime import date, datetime, time, timedelta, timezone

import numpy as np

from app.core.models import CostConfig, Leg, PriceBasis
from app.engine.bs import bs_delta, bs_gamma, bs_price, bs_theta_per_day, bs_vega_per_pct
from app.engine.costs import close_costs_breakdown, close_costs_vec, entry_costs
from app.engine.futures import basis_points

IST = timezone(timedelta(hours=5, minutes=30))
EXPIRY_TIME = time(15, 30)
DEFAULT_IV = 0.13
# Finite max profit / max loss are measured for NIFTY within +/-30% of spot. Option payoffs of
# defined-risk structures are flat beyond the strikes; only turnover-based closing costs keep
# growing, so this keeps the figures meaningful. Naked downside is reported separately at S=0.
EXTREME_DOMAIN = 0.30
STRESS_PCTS = [-15, -10, -7, -5, -4, 4, 5, 7, 10, 15]


def stress_levels(down_pct: float, up_pct: float, extra: list[float] | None = None) -> list[float]:
    """Fixed stress moves + the user's own range: both edges, spot (0%) and the half-way points inside it."""
    mine = [down_pct, down_pct / 2, 0.0, up_pct / 2, up_pct]
    return sorted({round(float(p), 4) for p in STRESS_PCTS + list(extra or []) + mine})


class StrategyError(ValueError):
    pass


def years_to_expiry(expiry: date, now: datetime | None = None) -> float:
    now = now or datetime.now(IST)
    exp_dt = datetime.combine(expiry, EXPIRY_TIME, tzinfo=IST)
    return max((exp_dt - now).total_seconds(), 0.0) / (365.0 * 86400.0)


def validate_legs(legs: list[Leg], max_lots_per_strike: int | None = None,
                  limit_scope: str = "instrument") -> None:
    """Quantity rules (also used by the optimizer's tests).

    * Each instrument (expiry, strike, CE/PE) may appear ONCE with a signed net quantity.
      Duplicate entries are rejected so a limit cannot be bypassed by splitting a position.
    * limit_scope="instrument": |net lots| <= limit for each (expiry, strike, type).
      limit_scope="strike":     |CE lots| + |PE lots| <= limit for each (expiry, strike).
    """
    if not legs:
        raise StrategyError("Strategy has no legs.")
    counts = Counter(leg.key for leg in legs)
    dups = [k for k, n in counts.items() if n > 1]
    if dups:
        e, k, r = dups[0]
        name = f"{e} future" if r == "F" else f"{e} {k:g} {r}E"
        raise StrategyError(f"Duplicate instrument {name}. Each instrument must appear once "
                            "with a net quantity.")
    for leg in legs:
        if leg.lots == 0:
            raise StrategyError("A leg has zero lots.")
    if max_lots_per_strike:
        if limit_scope == "strike":
            per: dict = {}
            for leg in legs:
                if leg.is_future:
                    if abs(leg.lots) > max_lots_per_strike:
                        raise StrategyError(f"{abs(leg.lots)} lots on {leg.label} exceed the limit of {max_lots_per_strike}.")
                    continue
                per[(leg.expiry, leg.strike)] = per.get((leg.expiry, leg.strike), 0) + abs(leg.lots)
            for (e, k), n in per.items():
                if n > max_lots_per_strike:
                    raise StrategyError(f"{n} lots at strike {k:g} ({e}) exceed the limit of {max_lots_per_strike}.")
        else:
            for leg in legs:
                if abs(leg.lots) > max_lots_per_strike:
                    raise StrategyError(f"{abs(leg.lots)} lots on {leg.label} exceed the limit "
                                        f"of {max_lots_per_strike} per instrument.")


def intrinsic(S, strike: float, right: str):
    """Per-unit settlement value: options at intrinsic, a future at the index level itself."""
    S = np.asarray(S, dtype=float)
    if right == "F":
        return S.copy()
    return np.maximum(S - strike, 0.0) if right == "C" else np.maximum(strike - S, 0.0)


class PayoffEngine:
    def __init__(self, legs: list[Leg], lot_size: int, costs: CostConfig, spot: float,
                 r: float = 0.065, now: datetime | None = None):
        validate_legs(legs)
        self.legs = legs
        self.lot_size = lot_size
        self.costs = costs
        self.spot = spot
        self.r = r
        self.now = now or datetime.now(IST)
        opt_exp = sorted({lg.expiry for lg in legs if not lg.is_future})
        self.expiries = sorted({lg.expiry for lg in legs})
        # Options decide the evaluation date; a futures-only strategy is evaluated at its first future expiry.
        self.first_expiry = (opt_exp or self.expiries)[0]
        # Futures are linear in S (no kinks), so they never make the expiry payoff curved.
        self.exact = len(opt_exp) <= 1
        self.has_futures = any(lg.is_future for lg in legs)
        # True when a future outlives the first option expiry: valued there with cost of carry (MODEL).
        self.futures_carry_model = any(lg.is_future and lg.expiry > self.first_expiry for lg in legs)
        self.strikes = sorted({float(lg.strike) for lg in legs if not lg.is_future})
        self._kpts = self.strikes or [float(spot)]    # anchor levels for domains when there are no options
        self._entry = [entry_costs(lg.lots * lot_size, lg.entry_price, costs, lg.is_future) for lg in legs]

    # ------------------------------------------------------------------ core P&L
    def basis(self, fut_expiry, on) -> float:
        """Futures-vs-index gap (points) on date `on` from the gap model in the cost settings."""
        return basis_points(fut_expiry, on, self.costs.fut_basis_start, self.costs.fut_basis_end)

    def units(self, leg: Leg) -> int:
        return leg.lots * self.lot_size

    def leg_pnl_at_first_expiry(self, i: int, S) -> np.ndarray:
        leg = self.legs[i]
        q = self.units(leg)
        S = np.asarray(S, dtype=float)
        if leg.is_future:
            v = S + self.basis(leg.expiry, self.first_expiry)
        elif leg.expiry == self.first_expiry:
            v = intrinsic(S, leg.strike, leg.right)
        else:  # later expiry: model value at first expiry -> estimate
            T = max((leg.expiry - self.first_expiry).days, 0) / 365.0
            v = bs_price(S, leg.strike, T, self.r, leg.iv or DEFAULT_IV, leg.right)
            v = np.asarray(v, dtype=float)
        return q * (v - leg.entry_price) - self._entry[i]["total"] - close_costs_vec(q, v, self.costs, leg.is_future)

    def leg_pnl_mtm(self, i: int, S, at: datetime, iv_shift: float = 0.0) -> np.ndarray:
        leg = self.legs[i]
        q = self.units(leg)
        T = years_to_expiry(leg.expiry, at)
        if leg.is_future:   # index plus the modelled gap on that date; IV does not move a future
            v = np.asarray(S, dtype=float) + self.basis(leg.expiry, at.date())
            return q * (v - leg.entry_price) - self._entry[i]["total"] - close_costs_vec(q, v, self.costs, True)
        v = np.asarray(bs_price(S, leg.strike, T, self.r, max((leg.iv or DEFAULT_IV) + iv_shift, 0.01), leg.right))
        # Closing at the model value; close costs estimated on that value.
        return q * (v - leg.entry_price) - self._entry[i]["total"] - close_costs_vec(q, v, self.costs)

    def pnl(self, S) -> np.ndarray:
        S = np.asarray(S, dtype=float)
        return sum((self.leg_pnl_at_first_expiry(i, S) for i in range(len(self.legs))), np.zeros_like(S))

    def pnl_mtm(self, S, at: datetime | None = None, iv_shift: float = 0.0) -> np.ndarray:
        S = np.asarray(S, dtype=float)
        at = at or self.now
        return sum((self.leg_pnl_mtm(i, S, at, iv_shift) for i in range(len(self.legs))), np.zeros_like(S))

    # ------------------------------------------------------------------ evaluation points
    def _points(self, a: float, b: float) -> np.ndarray:
        pts = [a, b] + [k for k in self.strikes if a < k < b]
        if not self.exact:  # model-valued legs are curved: sample densely as well
            pts += list(np.linspace(a, b, 601))
        return np.array(sorted(set(pts)))

    def min_max_over(self, a: float, b: float) -> dict:
        pts = self._points(a, b)
        vals = self.pnl(pts)
        i, j = int(np.argmin(vals)), int(np.argmax(vals))
        return {"min": float(vals[i]), "min_at": float(pts[i]), "max": float(vals[j]), "max_at": float(pts[j]),
                "points_checked": [float(p) for p in pts] if self.exact else None,
                "method": "exact: endpoints + strike breakpoints" if self.exact else "model: dense sampling"}

    def _domain(self) -> np.ndarray:
        hi = max(self._kpts + [self.spot]) * 3.0
        return self._points(0.0, hi)

    def tail_slopes(self) -> tuple[float, float]:
        kmin, kmax = min(self._kpts), max(self._kpts)
        lo = (self.pnl([kmin]) - self.pnl([max(kmin - 100.0, 0.0)]))[0] / min(100.0, kmin)
        hi = (self.pnl([kmax + 100.0]) - self.pnl([kmax]))[0] / 100.0
        return float(lo), float(hi)

    def breakevens(self) -> list[float]:
        xs = self._domain()
        ys = self.pnl(xs)
        out: list[float] = []
        for k in range(len(xs) - 1):
            y0, y1 = ys[k], ys[k + 1]
            if y0 == 0:
                out.append(float(xs[k]))
            elif y0 * y1 < 0:
                out.append(float(xs[k] - y0 * (xs[k + 1] - xs[k]) / (y1 - y0)))
        # tail beyond 3 x max strike (linear): solve if it crosses because of option exposure
        _, hi_slope = self.tail_slopes()
        if self.net_lots()["upside"] != 0 and ys[-1] != 0 and (ys[-1] < 0) == (hi_slope > 0):
            out.append(float(xs[-1] - ys[-1] / hi_slope))
        if self.futures_carry_model:
            # Keep realistic levels only when a later-month future is valued with the gap model.
            lo, hi = self.spot * (1 - EXTREME_DOMAIN), self.spot * (1 + EXTREME_DOMAIN)
            out = [x for x in out if lo <= x <= hi]
        return sorted({round(x, 2) for x in out})

    def extremes(self) -> dict:
        # Unlimited-ness is decided by net call exposure (option payoff), not by the tiny drift that
        # turnover-based closing costs add far beyond the strikes. Finite extremes are measured on
        # [0, 3 x highest strike], which covers every realistic NIFTY settlement.
        lo = min(self.spot * (1 - EXTREME_DOMAIN), min(self._kpts))
        hi = max(self.spot * (1 + EXTREME_DOMAIN), max(self._kpts))
        xs = self._points(lo, hi)
        ys = self.pnl(xs)
        # Exposure far above the strikes: net calls plus net futures (a long future is like a long call there).
        net_calls = self.net_lots()["upside"]
        max_profit = None if net_calls > 0 else float(ys.max())
        max_loss = None if net_calls < 0 else float(ys.min())
        return {
            "max_profit": max_profit, "max_profit_unlimited": net_calls > 0,
            "max_loss": max_loss, "max_loss_unlimited": net_calls < 0,
            "max_loss_at": None if max_loss is None else float(xs[int(np.argmin(ys))]),
            "pnl_at_zero": float(self.pnl([0.0])[0]),
            "domain": [round(lo, 2), round(hi, 2)],
        }

    # ------------------------------------------------------------------ risk structure
    def net_lots(self) -> dict:
        """calls / puts / futures are signed net lots. upside = calls + futures (exposure as S rises without
        limit); downside = puts - futures (protection as S falls: a long future loses like a short put)."""
        calls = sum(lg.lots for lg in self.legs if lg.right == "C")
        puts = sum(lg.lots for lg in self.legs if lg.right == "P")
        futs = sum(lg.lots for lg in self.legs if lg.is_future)
        return {"calls": calls, "puts": puts, "futures": futs, "upside": calls + futs, "downside": puts - futs}

    def is_naked(self) -> bool:
        """Uncovered = loss grows without a long option behind it: net short calls / short futures not covered by
        long calls (unlimited upside loss), or net short puts / long futures not covered by long puts (loss grows
        to S=0)."""
        n = self.net_lots()
        return n["upside"] < 0 or n["downside"] < 0

    def uncovered_units(self) -> int:
        n = self.net_lots()
        return (max(-n["upside"], 0) + max(-n["downside"], 0)) * self.lot_size

    def margin_estimate(self, spot: float | None = None, scan_pct: float = 0.10,
                        exposure_pct: float = 0.02) -> dict:
        spot = spot or self.spot
        if not self.is_naked():
            ext = self.extremes()
            est = max(-(ext["max_loss"] or 0.0), 0.0)
            method = "Defined risk: capital at risk = maximum loss after costs (brokers' hedged margin is usually close to this)."
        else:
            a, b = spot * (1 - scan_pct), spot * (1 + scan_pct)
            worst = self.min_max_over(a, b)["min"]
            exposure = exposure_pct * spot * self.uncovered_units()
            est = max(-worst, 0.0) + exposure
            method = (f"Naked: worst expiry loss within +/-{scan_pct:.0%} of spot plus {exposure_pct:.0%} exposure "
                      "margin on uncovered notional. SPAN-like approximation, NOT broker margin.")
        return {"estimate": round(est, 2), "method": method, "label": "ESTIMATE - verify in TWS / broker before trading"}

    # ------------------------------------------------------------------ helpers for display
    def net_premium(self) -> float:
        """Option premium only. Positive = net credit received, negative = net debit paid (after slippage).
        Futures are excluded: no premium changes hands, the futures price is the entry level."""
        return float(sum(-self.units(lg) * lg.entry_price for lg in self.legs if not lg.is_future))

    def cost_summary(self, at_price: float) -> dict:
        entry = {k: sum(e[k] for e in self._entry) for k in self._entry[0]}
        closes = [close_costs_breakdown(self.units(lg), float(intrinsic(at_price, lg.strike, lg.right)), self.costs,
                                        lg.is_future) for lg in self.legs]
        close = {k: sum(c[k] for c in closes) for k in closes[0]}
        orders = len(self.legs)
        return {
            "orders": orders,
            "lots": int(sum(abs(lg.lots) for lg in self.legs)),
            "entry": {k: round(v, 2) for k, v in entry.items()},
            "close_at_reference": {k: round(v, 2) for k, v in close.items()},
            "close_reference_price": at_price,
            "brokerage_total": round(entry["brokerage"] + close["brokerage"], 2),
            "slippage_total": round(sum(abs(self.units(lg)) * (self.costs.fut_slippage_per_unit if lg.is_future
                                                                 else self.costs.slippage_per_unit)
                                        for lg in self.legs), 2),
            "note": "Brokerage is per order (one order per instrument), not per lot. "
                    "Slippage is already inside the entry prices."
                    + (" Futures are charged on full notional turnover (futures STT, exchange and stamp rates)."
                       if self.has_futures else ""),
        }

    def greeks(self, spot: float | None = None) -> dict:
        """Option Greeks from Black-Scholes; a future adds delta 1 per unit (the gap does not move with the index)."""
        S = spot or self.spot
        delta = theta = gamma = vega = 0.0
        for lg in self.legs:
            T = years_to_expiry(lg.expiry, self.now)
            if lg.is_future:   # delta 1 per unit; no gamma, theta or vega
                delta += self.units(lg)
                continue
            sig = lg.iv or DEFAULT_IV
            delta += self.units(lg) * bs_delta(S, lg.strike, T, self.r, sig, lg.right)
            theta += self.units(lg) * bs_theta_per_day(S, lg.strike, T, self.r, sig, lg.right)
            gamma += self.units(lg) * bs_gamma(S, lg.strike, T, self.r, sig)
            vega += self.units(lg) * bs_vega_per_pct(S, lg.strike, T, self.r, sig)
        return {"delta_units": round(delta, 2), "theta_per_day": round(theta, 2), "gamma_units": round(gamma, 4), "vega_per_pct": round(vega, 2), "label": "MODEL estimate (Black-Scholes)"}

    def executable(self) -> bool:
        return all(lg.price_basis == PriceBasis.BID_ASK for lg in self.legs)

    def loss_start_levels(self, center: float) -> dict:
        bes = self.breakevens()
        pc = float(self.pnl([center])[0])
        lower = upper = None
        for be in sorted(bes, reverse=True):
            if be <= center and float(self.pnl([max(be - 1.0, 0.0)])[0]) < 0:
                lower = be
                break
        for be in sorted(bes):
            if be >= center and float(self.pnl([be + 1.0])[0]) < 0:
                upper = be
                break
        return {"lower": lower, "upper": upper, "loss_at_center": pc < 0}

    def stress_table(self, ref_spot: float, pcts: list[float] | None = None) -> list[dict]:
        pcts = sorted(set((pcts or []) + STRESS_PCTS))
        xs = np.array([ref_spot * (1 + p / 100.0) for p in pcts])
        exp = self.pnl(xs)
        mtm = self.pnl_mtm(xs)
        mtm_vol = self.pnl_mtm(xs, iv_shift=0.05)
        return [{"pct": p, "nifty": round(float(x), 2), "expiry_pnl": round(float(e), 2),
                 "mtm_now_pnl": round(float(m), 2), "mtm_now_iv_plus5": round(float(mv), 2)}
                for p, x, e, m, mv in zip(pcts, xs, exp, mtm, mtm_vol)]

    def curve(self, center: float, window_pct: float = 15.0, step_pct: float = 0.25,
              include_mtm: bool = True, mtm_at: datetime | None = None) -> dict:
        n = int(round(window_pct / step_pct))
        grid = [center * (1 + k * step_pct / 100.0) for k in range(-n, n + 1)]
        lo, hi = grid[0], grid[-1]
        bes = [b for b in self.breakevens() if lo <= b <= hi]
        xs = np.array(sorted(set([round(x, 4) for x in grid] + [k for k in self.strikes if lo <= k <= hi] + bes)))
        legs = [self.leg_pnl_at_first_expiry(i, xs) for i in range(len(self.legs))]
        total = np.sum(legs, axis=0)
        out = {
            "x": [round(float(x), 2) for x in xs],
            "expiry": [round(float(v), 2) for v in total],
            "legs": [[round(float(v), 2) for v in arr] for arr in legs],
            "breakevens": bes,
            "kinks": [k for k in self.strikes if lo <= k <= hi],
            "expiry_exact": self.exact,
            "interpolation": "linear between points is EXACT for expiry P&L" if self.exact
                             else "model-valued: linear interpolation is approximate",
        }
        if include_mtm:
            at = mtm_at or self.now
            out["mtm"] = [round(float(v), 2) for v in self.pnl_mtm(xs, at)]
            out["mtm_as_of"] = at.isoformat()
        return out
