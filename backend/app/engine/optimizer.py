"""Constraint-based strategy optimizer (mixed-integer linear programming, SciPy/HiGHS).

Why MILP is exact here
----------------------
For one expiry, the P&L at settlement price S of a strategy is

    PnL(S) = sum_i  b_i * LONG_i(S) + s_i * SHORT_i(S)  -  F * (number of orders)

where b_i / s_i are integer BUY / SELL lots of instrument i, LONG_i(S) and SHORT_i(S) are
the per-lot P&L of a long / short lot after premium, slippage and every percentage charge,
and F is the per-order brokerage (open + close) incl. GST. That is linear in the decision
variables for any fixed S, and PnL is piecewise linear in S with kinks only at strikes.
So "minimum profit over [a, b] >= target" is EXACTLY the finite set of linear constraints
PnL(S_j) >= t at S_j in {a, b} U {strikes in (a, b)}.

Quantity rules (netting)
------------------------
Each instrument (expiry, strike, CE/PE) has ONE net position: binaries zb_i, zs_i with
zb_i + zs_i <= 1 forbid buying and selling the same instrument, so a limit can never be
bypassed with duplicate legs. 1 <= lots <= max_lots_per_strike when used. With
limit_scope="strike", CE + PE lots at the same strike share the limit.

Brokerage per ORDER: one order per used instrument (zb_i + zs_i), independent of lots.

Index futures: when futures quotes are available, the covering future (first contract month on or after the
option expiry) is one more instrument. Its value at the option expiry is S + modelled gap (linear, no kink; exact when
it expires with the options, gap MODEL otherwise) and it is charged futures rates. In the netting rows
a future counts as upside exposure (+calls) and as downside exposure (-puts), so a defined-risk result can only
hold a future that long options cover (protective put, collar, short future + long call).

Candidates from several objectives (+ no-good cuts for alternatives) are re-validated by
the independent PayoffEngine; only engine-verified numbers are reported.
"""
from __future__ import annotations

import os
import time as _time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date

import numpy as np
from pydantic import BaseModel, Field
from scipy.optimize import Bounds, LinearConstraint, milp

from app.core.models import CostConfig, Leg, OptionChain, PriceBasis
from app.engine.analysis import analyze, legs_from_analysis, shape_signature, signature
from app.engine.hedge import suggest_hedges
from app.engine.payoff import stress_levels
from app.engine.repair import suggest_repairs
from app.engine.costs import execution_price, rates
from app.engine.futures import basis_points
from app.engine.hedge_plus import future_exec_price, pick_future
from app.engine.payoff import PayoffEngine, StrategyError, intrinsic, validate_legs

RISK_PROFILES = {
    # coverage = proposed historical percentile for the default range (computed from real data
    # by the history module; NOT a probability of profit). Only defaults; users can override.
    "conservative": {"coverage_pct": 85, "defined_risk_only": False, "max_legs": 4},
    "balanced": {"coverage_pct": 70, "defined_risk_only": False, "max_legs": 4},
    "aggressive": {"coverage_pct": 60, "defined_risk_only": False, "max_legs": 6},
    "custom": {},
}


class OptimizeRequest(BaseModel):
    underlying: str = "NIFTY"
    lot_size: int | None = Field(None, ge=1)   # None = the index default
    down_pct: float = -2.0
    up_pct: float = 2.0
    target_profit: float = 10000.0
    capital: float | None = 500000.0
    max_lots_per_strike: int = Field(3, ge=1, le=50)
    limit_scope: str = "instrument"          # instrument | strike
    max_total_lots: int | None = None
    max_legs: int = Field(4, ge=1, le=8)
    expiries: list[date] | None = None        # None = nearest `auto_expiries`
    auto_expiries: int = 3
    risk_profile: str = "balanced"
    max_loss: float | None = None             # rupees, positive number
    defined_risk_only: bool = False           # if True, no naked strategy anywhere (user's explicit choice)
    num_strategies: int = Field(5, ge=1, le=20)   # ranked strategies to return; 1-5 are the fixed slots
    require_bid_ask: bool = True              # False allows LTP-priced INDICATIVE results
    max_spread_pct: float = 0.35              # skip quotes whose spread > 35% of mid
    min_open_interest: float = 0.0
    strike_window_pct: float | None = None    # default: range + 3.5%
    stress_points: list[float] = Field(default_factory=list)
    costs: CostConfig = Field(default_factory=CostConfig)
    time_limit_per_solve: float = 1.5
    allow_futures: bool = True                # let the optimizer combine the index future with options


@dataclass
class Instrument:
    expiry: date
    strike: float
    right: str
    buy: float
    sell: float
    buy_basis: str
    sell_basis: str
    bid: float | None
    ask: float | None
    ltp: float | None
    iv: float | None
    spread_pct: float | None
    oi: float | None
    basis_add: float = 0.0    # futures only: value at the option expiry = S + modelled gap on that date
    fut_expiry: date | None = None

    @property
    def is_future(self) -> bool:
        return self.right == "F"


def build_universe(chain: OptionChain, spot: float, req: OptimizeRequest,
                   futures: list | None = None) -> tuple[list[Instrument], list[str]]:
    window = req.strike_window_pct or (max(abs(req.down_pct), abs(req.up_pct)) + 3.5)
    lo, hi = spot * (1 - window / 100), spot * (1 + window / 100)
    out, notes = [], []
    skipped_no_ba = skipped_spread = 0
    slip = req.costs.slippage_per_unit
    for q in chain.quotes:
        if not (lo <= q.strike <= hi):
            continue
        if req.require_bid_ask and not q.has_bid_ask:
            skipped_no_ba += 1
            continue
        if q.has_bid_ask and q.spread_pct is not None and q.spread_pct > req.max_spread_pct:
            skipped_spread += 1
            continue
        if req.min_open_interest and (q.open_interest or 0) < req.min_open_interest:
            continue
        bp, bb = execution_price(+1, q.bid, q.ask, q.ltp, slip)
        sp, sb = execution_price(-1, q.bid, q.ask, q.ltp, slip)
        if bp is None or sp is None:
            continue
        out.append(Instrument(chain.expiry, q.strike, q.right, bp, sp, bb, sb, q.bid, q.ask, q.ltp, q.iv,
                              q.spread_pct, q.open_interest))
    if req.allow_futures and futures is not None:
        f = pick_future(futures, chain.expiry, chain.underlying, spot)
        bp, bb = future_exec_price(f, +1, req.costs.fut_slippage_per_unit)
        sp, sb = future_exec_price(f, -1, req.costs.fut_slippage_per_unit)
        ok = bp is not None and sp is not None and (not req.require_bid_ask or (bb == "BID_ASK" and sb == "BID_ASK")
                                                     or f.source in ("mock", "model"))
        if ok:
            out.append(Instrument(chain.expiry, 0.0, "F", bp, sp, bb, sb, f.bid, f.ask, f.ltp, None, None, None,
                                  basis_points(f.expiry, chain.expiry, req.costs.fut_basis_start, req.costs.fut_basis_end),
                                  f.expiry))
        else:
            notes.append(f"{chain.expiry}: index future not used (no usable bid/ask).")
    if skipped_no_ba:
        notes.append(f"{chain.expiry}: {skipped_no_ba} quotes skipped (no live bid/ask).")
    if skipped_spread:
        notes.append(f"{chain.expiry}: {skipped_spread} quotes skipped (spread > {req.max_spread_pct:.0%} of mid).")
    return out, notes


class _Model:
    def __init__(self, inst: list[Instrument], spot: float, req: OptimizeRequest, lot: int, naked: bool,
                 require_future: bool = False):
        self.inst, self.spot, self.req, self.lot, self.naked = inst, spot, req, lot, naked
        self.require_future = require_future
        n = len(inst)
        self.n = n
        c = req.costs
        g = 1 + c.gst_rate
        reg = (c.exchange_txn_rate + c.sebi_rate + c.ipft_rate) * g
        a, b = spot * (1 + req.down_pct / 100), spot * (1 + req.up_pct / 100)
        strikes = sorted({i.strike for i in inst if not i.is_future})
        self.R = np.array(sorted({a, b} | {k for k in strikes if a < k < b}))
        if naked:
            wlo, whi = spot * 0.90, spot * 1.10
            self.W = np.array(sorted({wlo, whi} | {k for k in strikes if wlo < k < whi}))
        else:
            self.W = np.array(sorted({spot * 0.70, spot * 1.30} | set(strikes)))
        U = lot

        def coef(points):
            CB = np.zeros((n, len(points)))
            CS = np.zeros((n, len(points)))
            for k, it in enumerate(inst):
                v = intrinsic(points, it.strike, it.right) + it.basis_add
                reg_k, stt_k, stamp_k = rates(c, it.is_future)
                reg_k *= g
                if c.close_mode == "settle":
                    close_long = 0.0 if it.is_future else c.stt_exercise_rate * U * v
                    close_short = 0.0
                else:
                    close_long = U * v * (reg_k + stt_k)
                    close_short = U * v * (reg_k + stamp_k)
                CB[k] = U * (v - it.buy) - U * it.buy * (reg_k + stamp_k) - close_long
                CS[k] = U * (it.sell - v) - U * it.sell * (reg_k + stt_k) - close_short
            return CB, CS

        self.CBr, self.CSr = coef(self.R)
        self.CBw, self.CSw = coef(self.W)
        per_order = c.brokerage_open_per_order + (0 if c.close_mode == "settle" else c.brokerage_close_per_order)
        self.F = per_order * g
        # variable layout: b(0..n-1) s(n..2n-1) zb(2n..3n-1) zs(3n..4n-1) t(4n) w(4n+1)
        #                  ec(4n+2) ep(4n+3) = net uncovered short call / put lots (naked only)
        self.nv = 4 * n + 4
        self.exposure_per_lot = 0.02 * spot * lot
        self.cuts: list[list[int]] = []

    def _rows(self, target: float | None):
        n, L, req = self.n, self.req.max_lots_per_strike, self.req
        A, lb, ub = [], [], []

        def row():
            return np.zeros(self.nv)

        for j in range(len(self.R)):  # t - PnL_j <= 0
            r = row()
            r[0:n] = -self.CBr[:, j]
            r[n:2 * n] = -self.CSr[:, j]
            r[2 * n:4 * n] = self.F
            r[4 * n] = 1
            A.append(r); lb.append(-np.inf); ub.append(0)
        for j in range(len(self.W)):  # PnL_j + w >= 0
            r = row()
            r[0:n] = self.CBw[:, j]
            r[n:2 * n] = self.CSw[:, j]
            r[2 * n:4 * n] = -self.F
            r[4 * n + 1] = 1
            A.append(r); lb.append(0); ub.append(np.inf)
        for i in range(n):
            for var, z in ((i, 2 * n + i), (n + i, 3 * n + i)):
                r = row(); r[var] = 1; r[z] = -L; A.append(r); lb.append(-np.inf); ub.append(0)
                r = row(); r[z] = 1; r[var] = -1; A.append(r); lb.append(-np.inf); ub.append(0)
            r = row(); r[2 * n + i] = 1; r[3 * n + i] = 1; A.append(r); lb.append(0); ub.append(1)
        if req.limit_scope == "strike":
            by: dict = {}
            for i, it in enumerate(self.inst):
                by.setdefault(it.strike, []).append(i)
            for idx in by.values():
                if len(idx) > 1:
                    r = row()
                    for i in idx:
                        r[i] = 1; r[n + i] = 1
                    A.append(r); lb.append(0); ub.append(L)
        r = row(); r[2 * n:4 * n] = 1; A.append(r); lb.append(1); ub.append(req.max_legs)
        if req.max_total_lots:
            r = row(); r[0:2 * n] = 1; A.append(r); lb.append(0); ub.append(req.max_total_lots)
        for right, ev in (("C", 4 * n + 2), ("P", 4 * n + 3)):
            r = row()
            for i, it in enumerate(self.inst):
                if it.right == right:
                    r[i] = 1; r[n + i] = -1
                elif it.is_future:   # long future = upside exposure (+), downside exposure (-)
                    sgn = 1 if right == "C" else -1
                    r[i] = sgn; r[n + i] = -sgn
            if self.naked:   # e >= net short lots  ->  net_long + e >= 0
                r[ev] = 1
            A.append(r); lb.append(0); ub.append(np.inf)
        if self.naked and req.capital is not None:   # margin proxy: scan loss + exposure margin
            r = row(); r[4 * n + 1] = 1; r[4 * n + 2] = self.exposure_per_lot; r[4 * n + 3] = self.exposure_per_lot
            A.append(r); lb.append(-np.inf); ub.append(req.capital)
        if self.require_future:   # the futures-based plan: the index future must be one of the legs
            r = row()
            for i, it in enumerate(self.inst):
                if it.is_future:
                    r[2 * n + i] = 1; r[3 * n + i] = 1
            A.append(r); lb.append(1); ub.append(np.inf)
        for cut in self.cuts:
            r = row(); r[cut] = 1; A.append(r); lb.append(-np.inf); ub.append(len(cut) - 1)
        return LinearConstraint(np.array(A), np.array(lb), np.array(ub))

    def solve(self, objective: str, target: float | None):
        n, req = self.n, self.req
        c = np.zeros(self.nv)
        if objective == "max_min_profit":
            c[4 * n] = -1; c[4 * n + 1] = 1e-4
        elif objective == "min_risk":
            c[4 * n + 1] = 1; c[4 * n] = -1e-3
        elif objective == "efficiency":
            c[4 * n] = -1; c[4 * n + 1] = 0.35
        lo = np.zeros(self.nv)
        hi = np.concatenate([np.full(2 * n, req.max_lots_per_strike), np.ones(2 * n), [np.inf] * 4])
        lo[4 * n] = target if target is not None else -np.inf
        lo[4 * n + 1] = 0
        cap = min(x for x in (req.capital, req.max_loss, np.inf) if x is not None)
        hi[4 * n + 1] = cap
        if not self.naked:
            hi[4 * n + 2] = hi[4 * n + 3] = 0
        integrality = np.concatenate([np.ones(4 * n), [0, 0, 0, 0]])
        res = milp(c, constraints=[self._rows(target)], integrality=integrality, bounds=Bounds(lo, hi),
                   options={"time_limit": req.time_limit_per_solve, "mip_rel_gap": 0.01, "disp": False})
        if res.x is None:
            return None
        x = np.round(res.x[:4 * n]).astype(int)
        legs = []
        for i, it in enumerate(self.inst):
            lots = int(x[i] - x[n + i])
            if lots == 0:
                continue
            price = it.buy if lots > 0 else it.sell
            basis = it.buy_basis if lots > 0 else it.sell_basis
            if it.is_future:
                legs.append(Leg(expiry=it.fut_expiry or it.expiry, strike=0.0, right="F", lots=lots,
                                entry_price=round(price, 4), price_basis=PriceBasis(basis), quote_bid=it.bid,
                                quote_ask=it.ask, quote_ltp=it.ltp))
                continue
            legs.append(Leg(expiry=it.expiry, strike=it.strike, right=it.right, lots=lots, entry_price=round(price, 4),
                            price_basis=PriceBasis(basis), iv=it.iv, quote_bid=it.bid, quote_ask=it.ask,
                            quote_ltp=it.ltp))
        active = [2 * n + i for i in range(n) if x[2 * n + i]] + [3 * n + i for i in range(n) if x[3 * n + i]]
        self.cuts.append(active)
        return {"legs": legs, "milp_min_profit": float(res.x[4 * n]), "milp_worst_loss": float(res.x[4 * n + 1]),
                "status": res.message}


def _atm_iv(ch: OptionChain, spot: float) -> float | None:
    near = [q.iv for q in ch.quotes if q.iv and abs(q.strike / spot - 1) < 0.03]
    if not near:
        return None
    m = sum(near) / len(near)
    return m / 100.0 if m > 3 else m


def _pct_rank(vals: list[float]) -> list[float]:
    if len(vals) <= 1:
        return [1.0] * len(vals)
    order = np.argsort(np.argsort(vals))
    return [float(o) / (len(vals) - 1) for o in order]


def optimize(chains: dict[date, OptionChain], spot: float, req: OptimizeRequest, lot_size: int,
             data_status: str | None = None, hedge_ctx: dict | None = None) -> dict:
    t0 = _time.time()
    notes: list[str] = []
    expiries = req.expiries or sorted(chains)[: req.auto_expiries]
    candidates: dict[tuple, dict] = {}
    solves = 0

    def add(legs: list[Leg], source: str, milp_t: float | None):
        if not legs:
            return
        try:
            validate_legs(legs, req.max_lots_per_strike, req.limit_scope)
        except StrategyError as e:  # should never happen - recorded for audit
            notes.append(f"Rejected candidate ({source}): {e}")
            return
        sig = signature(legs)
        if sig in candidates:
            return
        eng = PayoffEngine(legs, lot_size, req.costs, spot)
        a = analyze(eng, spot, req.down_pct, req.up_pct, req.target_profit, req.stress_points, data_status)
        a["source"] = source
        a["validation"] = {
            "engine_min_profit": a["min_profit_in_range"],
            "optimizer_min_profit": None if milp_t is None else round(milp_t, 2),
            "consistent": milp_t is None or abs(a["min_profit_in_range"] - milp_t) < 1.0,
        }
        a["shape"] = shape_signature(legs)
        # Naked strategies are shown even past the capital or max-loss limits: taking that risk is the
        # trader's decision. The limit is reported on the strategy instead of hiding it.
        warn = []
        if req.capital is not None and a["margin"]["estimate"] > req.capital:
            warn.append("estimated capital/margin exceeds available capital")
        if req.max_loss is not None and (a["max_loss_unlimited"] or (a["max_loss"] is not None and -a["max_loss"] > req.max_loss)):
            warn.append("maximum loss exceeds your limit")
        if warn and not a["naked"]:
            a["excluded"] = warn[-1]
        a["limit_warnings"] = warn if a["naked"] else []
        candidates[sig] = a

    # 1) price universes per expiry
    tasks = []
    extra = max(0, req.num_strategies - 5)
    more = (extra + 2) // 3          # extra solves per plan when more than five strategies are asked for
    for e in expiries:
        ch = chains.get(e)
        if ch is None:
            notes.append(f"No chain for {e}.")
            continue
        inst, n2 = build_universe(ch, spot, req, (hedge_ctx or {}).get("futures"))
        notes += n2
        if len(inst) < 2:
            notes.append(f"{e}: not enough priced instruments to optimise.")
            continue
        plans = [(req, False, "min_risk", True, 3 + more, "defined/min_risk"),
                 (req, False, "efficiency", True, 2 + more, "defined/efficiency"),
                 (req, False, "max_min_profit", True, 1 + more, "defined/max_profit"),
                 (req, False, "max_min_profit", False, 2, "defined/closest")]
        if req.max_legs > 2:  # classic 2-leg spreads get a fair chance in the rankings
            plans.append((req.model_copy(update={"max_legs": 2}), False, "min_risk", True, 2, "defined/2-leg"))
        if not req.defined_risk_only:
            free = req.model_copy(update={"capital": None, "max_loss": None})
            plans.append((req, True, "min_risk", True, 2 + more, "naked/min_risk"))
            plans.append((free, True, "efficiency", True, 2 + more, "naked/max_return"))
            plans.append((free, True, "max_min_profit", False, 1, "naked/closest"))
        if any(i.is_future for i in inst):   # futures-based alternatives (future covered by long options)
            plans.append((req, False, "min_risk", True, 1, "futures/min_risk"))
            plans.append((req, False, "max_min_profit", False, 1, "futures/closest"))
        tasks += [(e, inst, p) for p in plans]

    # 2) each plan = one model + k solves with no-good cuts; plans run in parallel (HiGHS releases the GIL)
    def run_plan(task):
        e, inst, (r_, naked, obj, use_target, k, label) = task
        found, cnt = [], 0
        m = _Model(inst, spot, r_, lot_size, naked, require_future=label.startswith("futures/"))
        for _ in range(k):
            cnt += 1
            sol = m.solve(obj, req.target_profit if use_target else None)
            if sol is None:
                break
            found.append((sol["legs"], f"{e}/{label}", sol["milp_min_profit"]))
        return found, cnt

    workers = max(1, min(len(tasks), (os.cpu_count() or 2)))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(run_plan, tasks))
    for found, cnt in results:
        solves += cnt
        for legs, source, t in found:
            add(legs, source, t)

    ranked = rank(list(candidates.values()), req)
    book = {(e, q.strike, q.right): q for e, ch in chains.items() for q in ch.quotes}

    def quote(expiry, strike, right):
        q = book.get((expiry, strike, right))
        return execution_price(+1, q.bid, q.ask, q.ltp, req.costs.slippage_per_unit) if q else None

    def side_quote(expiry, strike, right, sign):
        q = book.get((expiry, strike, right))
        return execution_price(sign, q.bid, q.ask, q.ltp, req.costs.slippage_per_unit) if q else None

    def decorate(c: dict) -> None:
        lg = legs_from_analysis(c)
        ctx = dict(hedge_ctx or {})
        if not ctx.get("later_expiries"):
            ctx["later_expiries"] = sorted(chains)
        if not ctx.get("iv_by_expiry"):
            ctx["iv_by_expiry"] = {e: _atm_iv(ch, spot) for e, ch in chains.items()}
        c["hedges"] = suggest_hedges(lg, lot_size, req.costs, spot, req.down_pct, req.up_pct, quote,
                                     req.max_lots_per_strike, **ctx)
        c["repairs"] = suggest_repairs(lg, lot_size, req.costs, spot, req.down_pct, req.up_pct, req.target_profit,
                                       side_quote, req.max_lots_per_strike,
                                       levels=stress_levels(req.down_pct, req.up_pct, req.stress_points),
                                       max_debit=0.2 * (req.capital or 500000))

    ok_all = [c for c in candidates.values() if "excluded" not in c]
    for s in ranked["slots"]:
        c = s["strategy"]
        if not c:
            continue
        # up to 2 more combos of the SAME strategy type that reach the target the same way (min 1 = itself)
        same = [x for x in ok_all if x["name"] == c["name"] and x["naked"] == c["naked"]
                and signature_of(x) != signature_of(c) and x["meets_target"] == c["meets_target"]]
        same.sort(key=lambda x: (-(x["max_loss"] or -1e18), -x["min_profit_in_range"]))
        alts, seen = [], {signature_of(q["strategy"]) for q in ranked["slots"] if q["strategy"]}
        for x in same:
            if len(alts) >= 2:
                break
            sg = signature_of(x)
            if sg in seen:
                continue
            seen.add(sg)
            alts.append(x)
        for x in [c] + alts:
            decorate(x)
        c["combos"] = [dict(x, combos=None) for x in alts]
    # Best strategy that uses the index future (shown next to the ranked slots, never replacing them)
    with_f = [c for c in ok_all if any(l.get("instrument") == "FUT" for l in c["legs"])]
    with_f.sort(key=lambda x: (not x["meets_target"], -(x["max_loss"] or -1e18), -x["min_profit_in_range"]))
    fa = with_f[0] if with_f else None
    if fa:
        decorate(fa)
    ranked["futures_alternative"] = fa
    ranked["futures_alternative_note"] = (None if fa else
                                          "No futures-based strategy could be built within your limits.")
    ranked["notes"] = notes
    ranked["stats"] = {"candidates_validated": len(candidates), "milp_solves": solves,
                       "expiries_searched": [str(e) for e in expiries], "seconds": round(_time.time() - t0, 2)}
    return ranked


def rank(cands: list[dict], req: OptimizeRequest) -> dict:
    ok = [c for c in cands if "excluded" not in c]
    defined = [c for c in ok if not c["naked"]]
    meets = [c for c in defined if c["meets_target"]]
    used_sig: set = set()
    used_shape: set = set()

    def pick(pool: list[dict], key, reverse=False):
        pool = sorted(pool, key=key, reverse=reverse)
        for c in pool:  # prefer a genuinely different shape
            if signature_of(c) not in used_sig and tuple(map(str, c["shape"])) not in used_shape:
                return c
        for c in pool:
            if signature_of(c) not in used_sig:
                return c
        return None

    def take(c):
        used_sig.add(signature_of(c))
        used_shape.add(tuple(map(str, c["shape"])))

    slots = []

    def slot(rank_no, title, c, reason_if_empty, flag=None):
        if c:
            take(c)
        slots.append({"rank": rank_no, "title": title, "strategy": c, "flag": flag,
                      "empty_reason": None if c else reason_if_empty})

    c1 = pick(meets, key=lambda c: (-(c["max_loss"] or -1e18), -c["min_profit_in_range"]))
    slot(1, "Best defined-risk", c1, "No defined-risk strategy meets the target within your constraints.")
    c2 = pick(meets, key=lambda c: -(c["return_on_margin"] or 0))
    slot(2, "Most capital-efficient", c2, "No other defined-risk strategy meets the target.")
    pool3 = [c for c in meets if signature_of(c) not in used_sig]
    if pool3:
        pr_p = _pct_rank([c["min_profit_in_range"] for c in pool3])
        pr_r = _pct_rank([c["max_loss"] or 0 for c in pool3])  # higher (less negative) is better
        pr_l = _pct_rank([-_liq(c) for c in pool3])
        pr_n = _pct_rank([-len(c["legs"]) for c in pool3])
        for c, a, b, l, nlegs in zip(pool3, pr_p, pr_r, pr_l, pr_n):
            c["balanced_score"] = round(0.4 * a + 0.35 * b + 0.15 * l + 0.10 * nlegs, 4)
    c3 = pick(pool3, key=lambda c: -c.get("balanced_score", 0))
    slot(3, "Best balanced profit / risk", c3, "No further distinct strategy meets the target.")
    not_met = [c for c in defined if not c["meets_target"]]
    rest = [c for c in pool3 if signature_of(c) not in used_sig]
    if not meets:
        c4 = pick(not_met, key=lambda c: -c["min_profit_in_range"])
        slot(4, "Closest achievable (target NOT met)", c4, "No alternative could be priced.",
             flag="TARGET_NOT_MET" if c4 else None)
    elif rest:
        c4 = pick(rest, key=lambda c: -c.get("balanced_score", 0))
        slot(4, "Alternative structure", c4, "No further distinct strategy.")
    else:
        c4 = pick(not_met, key=lambda c: -c["min_profit_in_range"])
        slot(4, "Closest alternative (target NOT met)", c4, "No further distinct strategy.",
             flag="TARGET_NOT_MET" if c4 else None)
    def ret(c):
        return c["return_on_margin"] or 0

    if req.defined_risk_only:
        slot(5, "Naked / uncovered", None, "Excluded: you chose defined-risk only.")
    else:
        naked_all = [c for c in ok if c["naked"]]
        within = [c for c in naked_all if c["meets_target"] and not c.get("limit_warnings")]
        c5 = (pick(within, key=lambda c: -ret(c))
              or pick([c for c in naked_all if c["meets_target"]], key=lambda c: -ret(c)))
        title = "Naked / uncovered - HIGH RISK"
        if c5 is None:
            c5 = pick(naked_all, key=lambda c: -c["min_profit_in_range"])
            title = "Naked / uncovered - HIGH RISK, target NOT met"
        slot(5, title, c5, "No uncovered strategy could be priced.", flag="HIGH_RISK" if c5 else None)
    # 6 and beyond: the next best by return, naked included (unless the user chose defined-risk only)
    rank_no = 6
    while rank_no <= req.num_strategies:
        pool = [c for c in ok if not (req.defined_risk_only and c["naked"])]
        met = [c for c in pool if c["meets_target"]]
        c = pick(met, key=lambda c: (-ret(c), -c["min_profit_in_range"]))
        if c is None:
            c = pick(pool, key=lambda c: -c["min_profit_in_range"])
        if c is None:
            break
        flag = "HIGH_RISK" if c["naked"] else ("TARGET_NOT_MET" if not c["meets_target"] else None)
        slot(rank_no, ("Next best return" + (" - HIGH RISK" if c["naked"] else "")
                       + ("" if c["meets_target"] else ", target NOT met")), c, "", flag=flag)
        rank_no += 1
    found = any(s["strategy"] and s["strategy"]["meets_target"] for s in slots)
    return {
        "found_qualifying": found,
        "headline": ("Found strategies that meet your target across the whole range."
                     if found else "No strategy meets your target with these constraints. "
                                   "The closest alternative is shown; consider a wider expiry, more legs, "
                                   "more lots per strike or a lower target."),
        "slots": slots,
        "excluded_count": len(cands) - len(ok),
    }


def signature_of(c: dict) -> tuple:
    return tuple(sorted((l["expiry"], l["strike"], l["right"], l["side"], l["lots"]) for l in c["legs"]))


def _liq(c: dict) -> float:
    sp = []
    for l in c["legs"]:
        if l["bid"] and l["ask"]:
            sp.append((l["ask"] - l["bid"]) / ((l["ask"] + l["bid"]) / 2))
        else:
            sp.append(1.0)
    return float(np.mean(sp)) if sp else 1.0
