# Plan: futures, equities and multi-asset plans

Status: proposal, nothing built. Written 2026-12-14 from a codebase read and a market survey.
Related: `docs/broker-integration-plan.md` (market data brokers, read-only), `docs/COMPLIANCE.md`.
Caveat: statutory rates, lot sizes and expiry rules below came from web snippets and memory. Re-check each against NSE and SEBI circulars before it goes into code.

## 1. The idea, and the verdict

**Idea:** the user fetches their real positions from a broker. The system searches for a plan that reduces their losses using several asset types (index options, index futures, stock options, stock futures, equities). The search covers only a bounded set of expiries and symbols, because checking everything is impossible.

**Verdict: the idea is right, and the bound is the correct instinct. Keep it as the end goal, but build it in a different order.** Positions are the hard, risky part (broker tokens, licensing, per-broker quirks). The hedge search does not need real broker positions to be useful. So:

1. Make the engine understand futures and equities on a single underlying first. That alone gives covered calls, collars, protective puts and "hedge with an index future", with no broker needed.
2. Let users enter positions by hand or by CSV. This is the position format the broker import will later fill in.
3. Add the multi-underlying scenario model and the bounded universe search.
4. Only then connect brokers for automatic position fetch.

This way each step ships something usable, and the broker work stays last, where licensing and token handling can be done properly.

## 2. What we know

**Competitors (market survey)**
- Sensibull covers index and stock F&O, groups options positions by underlying and imports orders into draft portfolios. No automated "hedge my portfolio" feature was found, and no equity holdings payoff.
- Dhan shows "Hedge Benefit" (margin saved) before execution. Opstra, Quantsapp, StockMock and AlgoTest are options-first, with backtesting and templates.
- IBKR Risk Navigator, thinkorswim and tastytrade show beta-weighted delta against one benchmark. None was found offering an automated hedge search.
- Conclusion: a bounded multi-asset hedge search looks like a differentiator, but demand is unproven. Tradetron, Streak, Fyers and Upstox could not be verified.

**Indian market facts that change the design**
- Stock F&O is physically settled. A stock hedge held into expiry can end in delivery, with much higher STT on ITM positions. The plan must flag or exclude it.
- The F&O stock list (roughly 180 to 215 names) and lot sizes change every month or two. Lot size must be stored per contract and date, never per symbol.
- Expiry rules differ: NIFTY has weeklies, other indices are monthly, stock derivatives are monthly. Expiry belongs to the instrument class, not a global setting.
- Margin is SPAN plus exposure minus a hedge benefit. We cannot replicate SPAN cheaply. Show an estimate labelled as such, and confirm the top few candidates through a broker margin API.
- Costs differ by instrument (futures, options, equity delivery, equity intraday). Rates change by circular and need a verified-on date.

**Codebase today**
- The whole stack assumes one scalar settlement price for one underlying. A leg has expiry, strike and CE or PE, with no instrument kind, no symbol and no per-leg lot size.
- A future or a stock is a straight line in price, which is simpler than an option. Adding them for one underlying is a small to medium change.
- Mixing underlyings (NIFTY options plus RELIANCE stock) is not incremental. It needs a scenario model, a per-leg instrument model, a universe and a new candidate generator.
- There is no position, holdings or portfolio code at all. The only adapters are IBKR (NIFTY data) and mock.
- The repair search (`engine/repair.py`) already adds legs to a base position on a shared price grid. Futures and equity candidates fit that structure, so it is the right extension point, not the optimizer.

## 3. Key decision: how to model several underlyings

The engine needs a way to say "if the market falls 5%, what happens to my RELIANCE stock and my NIFTY put?". Three options:

| Option | How it works | For | Against |
| --- | --- | --- | --- |
| A. Beta to one driver (recommended) | One driver, usually NIFTY. Each stock moves by beta times the driver, and the part beta cannot explain is shown as unhedged residual risk | Simple, explainable, matches IBKR and thinkorswim, one grid axis, reuses the current engine per underlying | Beta is unstable and ignores stock-specific events. Must be labelled an estimate |
| B. Independent shocks per underlying | Each underlying gets its own price move | No correlation assumption | Grid grows with every underlying, and it hides the fact that markets move together |
| C. Full correlation model | Correlated shocks from history | Most realistic | Needs history for every stock, heavy to explain and validate, easy to mislead |

**Recommendation: A for the first release.** Show a scenario table (driver moves such as -10, -5, 0, +5, +10 percent) plus a separate line for stock-specific risk that the plan does not hedge. Add C only if users ask for it.

## 4. How the search stays bounded

The search never scans the market. The user (or a default) defines a **universe**, and everything is capped:

- **Underlyings:** the ones in the user's positions, plus NIFTY and BANKNIFTY by default. Hard cap on how many (for example 10).
- **Expiries:** the nearest two monthlies, plus nearest weeklies for NIFTY only.
- **Strikes:** a window around spot (for example 5 to 8 strikes each side), with liquidity filters on spread and open interest.
- **Instruments per underlying:** long put, put spread, collar leg, short call only when the stock is already held, and futures.
- **Plan size:** at most 3 new legs, small lot caps, and a cap on total new margin.
- **Method:** score single candidates on the shared grid first, then try pairs and triples only among the top candidates. This keeps the work to hundreds of candidates, not millions.
- **Scoring:** show worst-case loss reduction against cost, round-trip charges and extra margin as separate numbers (best protection, cheapest, most margin-efficient), not one opaque score.
- **Honesty about limits:** the page says which universe was searched and what was left out. A symbol that left the F&O list is flagged, not silently dropped.

This matches the existing repair search, which already uses single legs, top pairs, a strike window and a lot cap. We extend it with a universe object instead of replacing it.

## 5. Phases

Effort: S is days, M is about a week, L is several weeks. Totals are rough.

### Phase A. Foundations (M)
- A leg gets a `kind` (option, future, equity), a `symbol` and its own lot size. Old saved data keeps loading because options stay the default.
- Costs split by instrument kind, with verified-on dates. Slippage becomes per kind (an absolute rupee value is wrong for a Rs 100 stock).
- One label helper on the frontend replaces every hard-coded "strike plus CE or PE" string. Engine text stops relying on the NIFTY find-and-replace.
- Fix the existing bug where saving a non-NIFTY strategy uses the NIFTY lot size.
- Done when: old strategies open unchanged, and a test leg of each kind prices and costs correctly.

### Phase B. Linear legs on one underlying (M to L)
- Payoff, greeks (delta 1, nothing else), unlimited-loss logic and margin estimate for futures and equity.
- Mock data for futures and a small stock set. Templates for covered call, protective put, collar, and futures plus option.
- Future-based delta hedge added to the hedge suggestions.
- Live builder: a leg-kind selector and linear-leg rows.
- Done when: a user can build a collar or a covered call, see payoff, risk and margin estimate, and hedge an options book with an index future.
- Ships value without brokers. About 2 to 3 weeks.

### Phase C. Positions in (M, then L per broker)
- Position format (instrument, quantity, average price, product type) and a review page. Entry by hand and by CSV first.
- A dated instrument master (symbol, lot, expiry, strike, type) from public NSE contract files, so lots and the F&O list are never hard-coded.
- Repair starts from the user's position as the base.
- Broker fetch comes afterwards, one broker at a time, read-only, per `broker-integration-plan.md`: tokens encrypted at rest, never logged, never storing passwords or TOTP seeds, and a token expiry that only disables the positions view.
- Done when: a user can load positions, see combined payoff and risk, and get repair suggestions on a single underlying.

### Phase D. Multi-underlying plan (L)
- Beta mapping (regression against NIFTY on 1 to 2 years of daily returns, shrunk toward 1) and a scenario grid.
- A `Universe` object with the caps above, and candidate generation per underlying.
- A portfolio view: beta-weighted delta, scenario table, netted margin estimate, and the unhedged-residual line.
- Physical-settlement flags and expiry-week margin warnings on stock hedges.
- Done when: given a mixed book, the system returns ranked plans within the universe, each with before and after payoff, cost, margin and its stated limits.
- About 3 to 5 weeks, and the largest unknown.

### Phase E. Margin accuracy (M to L, optional)
- Confirm the top candidates through a broker basket-margin API, and keep the estimate labelled until then.

## 6. Risks and how we handle them

| Risk | Handling |
| --- | --- |
| Beta and scenario results mislead | Label as model and estimate. Show the residual risk. Never imply a hedge is complete |
| Margin estimate is wrong, especially hedge offsets | Keep "estimate" wording. Confirm with broker margin API for the top few |
| Wrong lot size silently ruins the numbers | Dated per-contract instrument master. Refuse to price a contract with no known lot |
| Stock F&O list changes under the user | Version the universe by date. Flag a symbol that has left the list |
| Physical delivery surprise | Flag stock positions held into expiry. Exclude them from hedge candidates by default |
| Search blow-up | Hard caps on underlyings, expiries, strikes, legs and lots. Top-K before pairs |
| Old saved strategies break | New fields default to option. Bump the workspace storage version if needed |
| Data licensing for NSE and broker data | Per-user read-only broker connection for live data. Store only public contract files. Get written confirmation from NSE and brokers before a shared multi-user feed |
| Product boundary | Decision support only. No order placing. Add warnings, show max loss as prominently as max profit |

## 7. Open questions for you

1. Is the first audience traders holding a mix of index options and a few stocks, or equity investors who want a protective overlay? This changes whether Phase B templates (collar, covered call) or Phase D (beta hedge) comes first in the UI.
2. Which broker do you expect first for position fetch? The broker plan names Angel One. Zerodha and Dhan have different token and licensing rules.
3. Are you comfortable with beta to NIFTY as the first scenario model, with residual stock risk shown but not hedged?
4. Should cash equity holdings (delivery) be in scope in Phase B, or only futures and F&O stocks?

## 8. Not decided here

- Exact STT, stamp duty and exchange rates, and the expiry-week margin schedule. These must be verified at build time.
- Corporate-action handling (adjusted contracts, special dividends). Default is to exclude adjusted contracts from the search.
- Intraday equity rules.
