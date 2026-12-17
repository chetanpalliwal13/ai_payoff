# Index futures and the extra hedge types

## Futures as a leg
- A leg with `right: "F"` is one index future. It has no strike (stored as 0). One lot = the index lot size (NIFTY 65, BANKNIFTY 30, and so on).
- P&L = quantity x (value - entry price). At its own expiry the value is the index level (cash settled, exact). If the future expires after the first option expiry, it is valued at that date as index + gap (MODEL, see Futures gap model).
- Greeks: delta 1 per unit, no gamma, theta or vega.
- Risk structure: upside exposure = net calls + net futures, downside protection = net puts - net futures. A long future without a long put, or a short future without a long call, is labelled uncovered.
- Premium shown in the UI is option premium only. A future's price is its entry level, not a premium.

## Futures charges (defaults in `CostConfig`, editable)
- STT 0.05% of sell-side turnover (Budget 2026, from 1-Apr-2026).
- NSE exchange transaction charge 0.00173% of turnover.
- Stamp duty 0.002% on the buy side.
- SEBI fee, IPFT, GST and brokerage (Rs 50 per order to open, Rs 50 to close) as for options.
- Slippage 0.5 index points per unit on futures.
- Held to expiry with `close_mode = "settle"`: no STT or closing order assumed on settlement. Verify with your broker.
- One NIFTY lot round trip at 26,000 costs about Rs 1,070 (STT about Rs 845 of it).

## Futures gap model (replaces cost of carry, 13 Dec 2026)
- Gap = futures price minus index. Default: 200 points the day after the previous monthly expiry, falling in a straight line by calendar days to 25 points in the final days, and 0 on the future's own expiry (cash settled at the index).
- `gap(days_left) = end + (start - end) x min(days_left, cycle) / cycle`, cycle = days from the previous monthly expiry to this one. A 35-day cycle gives 200, 165, 130, 95, 60 at weekly steps.
- Start and end are editable in Data & costs (`fut_basis_start`, `fut_basis_end`) and in the hedge panel. Typical observed start: 130 to 220.
- Used everywhere a future is valued: payoff, MTM, optimizer, MOCK and MODEL quotes, the static builder's model price.

## Prices
- MOCK: synthetic spot + gap, plus or minus 1 point. Never executable.
- REPLAY: recorded futures quotes when the recording has them, otherwise fair-value MODEL prices.
- IBKR: `reqContractDetails(Future(symbol=NIFTY50, exchange=NSE))`, nearest 3 contract months. UNVERIFIED against a live TWS session: if TWS returns nothing, the app falls back to labelled MODEL prices.

## Hedge types shown for every strategy
1. Same-expiry option hedge (unchanged).
2. Futures hedge, week by week: size = position delta x hedge ratio (default 0.95, editable 0.95 to 1.0) rounded to lots, or 1 lot toward the worse stress side when delta is near zero. Checkpoints every max(4, cycle/4) days plus each option and weekly expiry up to the future's expiry. At each checkpoint and for 5 index levels (-band, range low, today, range high, +band) the table shows the strategy P&L (options cash-settled at intrinsic after their expiry), the hedge P&L (lots x lot size x (index + gap on that date - entry) minus round-trip charges) and the net. It is recommended only if it cuts the worst loss at the option settlement by at least max(Rs 500, 10% of that loss) after charges; otherwise one line says why and nothing else is shown. Endpoint: `POST /api/hedge/futures-plan`.
3. Next-expiry hedge: a long option in the next two later expiries (calendar-style at the short strike, or beyond it). At the near expiry the near legs settle in cash and the far option is valued with Black-Scholes at that expiry's average near-the-money IV (MODEL). The card shows decay per day as a share of the hedge cost against the same strike in the near expiry, the value left when the near legs settle, and a roll plan. The "held to its own expiry" curve assumes the index is at the same level on both dates.

## Optimizer
- The covering future (first contract month on or after the option expiry) is one more instrument. In defined-risk searches it can only appear when long options cover it (protective put, collar, short future plus long call).
- A separate futures-based search fills "Futures-based alternative", shown below the five ranked strategies, never instead of them.
