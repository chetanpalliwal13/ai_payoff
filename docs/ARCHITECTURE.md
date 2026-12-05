# Architecture

```
frontend/ (React 19 + TypeScript + Vite + Tailwind 4)        backend/ (FastAPI, NumPy, SciPy/HiGHS, pandas, SQLAlchemy)
  Plan · Build · History · Saved · Connect                     app/engine/payoff.py      exact payoff engine
  components/PayoffChart (SVG), Explorer (±15%)                app/engine/costs.py       brokerage per order + statutory charges
  hooks/useMarket (WebSocket, auto-reconnect)    ── /api ──▶   app/engine/optimizer.py   MILP optimizer + ranking
                                                 ── /ws  ──▶   app/engine/analysis.py    metrics, naked safety, summaries
                                                               app/adapters/             ibkr (TWS) · mock · replay · angelone (planned)
                                                               app/history/stats.py      weekly movement intelligence
                                                               app/db/                   SQLite (local) / PostgreSQL (Docker) + Alembic
```

## Payoff engine (same expiry: exact)
Per leg with signed units q = lots × lot size, entry price p (bid − slippage for sells, ask + slippage for buys),
settlement S and intrinsic v(S):

    leg P&L(S) = q·(v(S) − p) − entry costs − closing costs(v(S))

Every charge is a rate × turnover, and closing turnover is |q|·v(S), so total P&L is **piecewise linear in S with
kinks only at strikes**. Therefore:
- min/max over a range [a, b] = min/max over {a, b} ∪ {strikes in (a, b)}: exact, no sampling;
- breakevens are solved exactly on each linear segment;
- the explorer's linear interpolation between returned points is exact (all strikes are included).

Unlimited loss/profit is decided by net call exposure (net short calls ⇒ unlimited upside loss). Finite max loss and
profit are measured for NIFTY within ±30% of spot, because closing costs grow with intrinsic value far beyond strikes.
Naked downside is also reported at NIFTY = 0.

Mixed expiries (calendars/diagonals) are valued at the first expiry with Black-Scholes for later legs and labelled
MODEL. Interim MTM (dashed line, stress “if today” columns) is always Black-Scholes and labelled an estimate.

## Costs
Brokerage is charged **per order** (one order per instrument, any number of lots): ₹50 to open and ₹50 to close by
default. “Square off” mode charges the closing order on every leg (conservative); “settle” mode charges no closing
order and STT on exercised ITM longs. Statutory rates are configurable and dated.

## Optimizer (mixed-integer linear programme)
Decision variables per instrument i (expiry, strike, CE/PE): integer buy lots bᵢ, sell lots sᵢ ∈ [0, L], binaries
zbᵢ, zsᵢ with zbᵢ + zsᵢ ≤ 1 (one net position per instrument: duplicates cannot bypass the limit) and
1 ≤ lots ≤ L when used. For each evaluation point S_j the P&L is linear:

    PnL_j = Σ bᵢ·LONGᵢ(S_j) + sᵢ·SHORTᵢ(S_j) − F·Σ(zbᵢ + zsᵢ)

where LONG/SHORT include premium, slippage and every percentage charge, and F is brokerage per order (open + close)
incl. GST. Constraints: t ≤ PnL_j at the range points (so t is the exact minimum profit), t ≥ target, w ≥ −PnL_j at
the wide points (worst loss), w ≤ capital and max loss, legs ≤ max legs, optional total lots, optional per-strike
scope (CE + PE share the limit), defined risk ⇔ net calls ≥ 0 and net puts ≥ 0. Naked runs add uncovered exposure
variables so scan loss + 2% exposure margin ≤ capital.

Several objectives (minimum risk, efficiency, maximum minimum-profit, closest-to-target, 2-leg spreads, naked) are
solved per expiry, each with no-good cuts to produce alternatives; plans run in parallel. **Every candidate is then
re-evaluated by the independent payoff engine**; only engine numbers are shown, and the optimizer/engine agreement is
displayed as a validation check.

## Ranking (up to five distinct strategies)
1. Best defined-risk meeting the target: lowest maximum loss.
2. Most capital-efficient: highest minimum profit ÷ estimated margin.
3. Best balanced: percentile score of min profit (40%), max loss (35%), liquidity/spread (15%), fewer legs (10%).
4. Alternative structure, or **Closest achievable (target NOT met)** when nothing qualifies.
5. Naked/uncovered only, HIGH RISK, only if it meets the target within capital.
Slots prefer a different payoff *shape* (classification + lot pattern) so the five are not near-duplicates. If nothing
qualifies, the headline says so.

## Margin
Labelled estimate. Defined risk: maximum loss after costs. Naked: worst expiry loss within ±10% plus 2% exposure on
uncovered notional (SPAN-like). Exact SPAN/broker margin is a planned improvement.

## UX design: what we kept and what we fixed
Patterns we studied in popular tools (OptionStrat, Opstra, Option Alpha) and the choices made here:
- **Start from the trader's view, not from legs.** Most builders expect you to pick a strategy first. QuantDrift starts
  with “where will NIFTY be, how much do you want to make, what can you risk” and returns validated structures.
- **Plain-English answers.** Each strategy has a one-paragraph summary: profit floor across your range, where losses
  start (level and %), worst case. Numbers sit next to the sentence, not hidden in tables.
- **Honesty built into the UI.** Data badges (LIVE / DELAYED / MOCK …) everywhere, “Indicative” pills on cards, a
  validation line under each result, “Target NOT met” instead of a silent near-miss, naked strategies boxed in red and
  only at #5. No green success badges on unvalidated items.
- **One explorer everywhere.** The same ±15% slider, quick points, keyboard control, zoom and recentre in the planner,
  builder and saved views, with expiry vs. MTM always distinguished (solid vs. dashed).
- **Indian-market defaults.** ₹ with lakh grouping, NIFTY lot 65, per-order brokerage, STT/GST/stamp breakdown,
  Tuesday expiry weeks in history.
- **Fewer clicks in the chain.** Bid = sell, ask = buy; repeated clicks add lots up to your limit; quick-start
  templates centred on ATM.
- **Accessible charts.** Profit/loss zones carry text labels, not colour alone; tooltips on hover; light and dark
  themes from a colour-blind-checked palette; responsive down to phone width.
