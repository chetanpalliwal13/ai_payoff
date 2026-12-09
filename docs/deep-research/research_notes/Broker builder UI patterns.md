# Broker builder UI patterns (Indian options strategy builders), for QuantDrift Live builder

Method note: WebSearch worked; every WebFetch was redirected to a corporate network block page (172.16.17.3), so no vendor page, help-centre article or screenshot could be read in full. Findings below come from search-result summaries only. Layout/visual claims about products other than the user's Upstox screenshot are mostly INFERRED, not documented, and are labelled. Nobody I could reach documents typography, spacing or colour.

## 1. Common layout patterns, and which controls are always visible vs hidden

### Takeaway
Documented sources describe builders mostly as feature lists, not layouts. The two-pane "legs left, payoff and metrics right" model is shown only by the user's Upstox screenshot; for the others it is an inference. The clean builders keep a small always-visible core (legs, key metrics, payoff) and push everything else into tabs or secondary panels.

### Cited Findings
- Upstox: builder lets users create a strategy and place up to 4 orders at a time (2021 post); order-placement and square-off cut-off is 3:20 PM; Ready-made Option Strategies cover 7 strategies by market direction and risk profile, initially NIFTY/BANKNIFTY only, with risk/reward, potential return and max loss shown per strategy — [Upstox blog](https://upstox.com/market-talk/up-your-trading-game-with-options-strategy-builder), [Upstox community FAQ](https://community.upstox.com/t/faqs-on-upstox-pro-feature-ready-made-option-strategies-ros/7864), [Upstox help](https://upstox.com/help-center/252634)
- Dhan Options Trader: custom builder on web and mobile; shows max profit/loss, breakevens, POP, risk-reward, live Greeks, margin, payoff graph; fast-create 14 popular strategies; "Strategy Snaps" for adjustments; outlook-based strategy suggestions; save and compare up to 6 strategies on charts; basket execution; select multiple CE/PE strikes directly from the option chain into the builder; Quant Mode for parametric strategies; Save available — [Dhan options trader page](https://dhan.co/options-trader-web/option-strategy-builder), [Dhan feature blog](https://dhan.co/blog/option-trading/dhan-features-for-options-traders.md), [Dhan FAQ](https://dhan.co/support/platforms/options-trader/can-i-save-a-created-strategy/)
- Sensibull: target slider (older), payoff table across target levels on target date and expiry with a selector and manual entry, separate Target Date slider, OI / change-in-OI overlay on payoff graph (single or multi expiry, also on mobile), percentage return shown beside absolute, and (Dec 2025) a "Shift" control moving all legs up/down the strike ladder together — [payoff table](https://blog.sensibull.com/2023/07/06/payoff-table-on-strategy-builder-analyse-widgets/), [strike controls Dec 2025](https://blog.sensibull.com/2025/12/17/introducing-quicker-strike-controls/), [OI overlay](https://blog.sensibull.com/2022/10/17/see-oi-support-and-resistances-on-payoff-graph/), [% returns](https://blog.sensibull.com/2022/07/22/minor-update-on-sensibull-strategy-builder/)
- Zerodha: users reach Sensibull from inside Kite (no separate login); Streak is the no-code builder/backtest/deploy tool, free for Zerodha clients; Kite's own option chain is basic without Sensibull — [Zerodha z-connect](https://zerodha.com/z-connect/business-updates/view-option-strategy-charts-on-sensibull), [Strike.money roundup](https://www.strike.money/options/best-option-trading-platforms-apps-india)
- Fyers: Strategy Builder launched Jan 2026 under Options > Strategy builder; flow covers analyse, execute, schedule, automate — [Fyers notice](https://fyers.in/notice-board/strategy-builder-is-now-live/), [Fyers community](https://fyers.in/community/t/strategy-builder-build-visualise-execute-and-manage-options-strategies/12288)
- Angel One: builder added May 2024 with pre-defined or custom strategies; one review rates it less sophisticated than Sensibull or Fyers — [Angel One](https://www.angelone.in/news/product-updates/angel-one-options-strategy-builder), [Strike.money](https://www.strike.money/options/best-option-trading-platforms-apps-india)
- 5paisa: has a strategy builder; one review calls UI decent but not as smooth as Kite or Fyers. Groww: described as beginner-friendly, simpler options experience; no builder detail found — [Strike.money](https://www.strike.money/options/best-option-trading-platforms-apps-india)
- Opstra (Definedge): builder with real-time payoff, Greeks analysis, save to paper/custom portfolio, direct execution, basket orders; free tier has a basic builder, backtesting paid (~Rs 999/month as of Feb 2026) — [AlgoTest comparison (competitor)](https://algotest.in/blog/compare-option-strategy-builders-find-the-best-tool.md), [OptionX](https://optionx.trade/blogs/optionx-vs-opstra), [Fintrakk](https://app.fintrakk.com/software/opstra-review-an-app-to-build-options-trading-strategies)
- Quantsapp: payoff chart, breakevens, Greeks, an Optimizer scanning strategy combinations by market view, broker connect for execution; judged more advanced/dense than alternatives — [Quantsapp](https://new.quantsapp.com/), [App Store](https://apps.apple.com/app/id1395126069), [Strike.money](https://www.strike.money/reviews/quantsapp)
- Upstox screenshot (user-supplied, treated as primary): header strip (spot, futures, DTE, PCR, Max Pain, IV, VIX); left compact legs table with per-leg include checkbox, B/S toggle, CE/PE, lots stepper, expiry, strike stepper, price with Mkt toggle, delete; Add leg(s), Builder/Ready-made tabs, Reset prices, Clear all, bottom "Review strategy"; right metrics strip, Payoff/Greeks tabs, Graph/Table switch, Zoom in, Greeks row under chart, Days-to-expiry and IV sliders with numeric boxes.

### Inferences
- Pattern shared by the clean builders (INFERRED from feature lists plus screenshot): two panes, legs/inputs left, outcome right; one sticky metrics strip above the chart; chart tabs (Payoff / Greeks) rather than stacked panels; sliders directly under the chart so cause and effect sit together; one primary CTA pinned at the bottom of the legs pane.
- Always visible: legs table, metrics strip, chart, what-if sliders, primary CTA. Behind tabs or secondary: Greeks, table view, ready-made, saved, OI overlay, compare, margin detail (Upstox shows margin in the strip; Dhan lists it among metrics).
- Per-leg row density is achieved by steppers and toggles instead of dropdown-per-field forms (INFERRED from the screenshot).
- Review-before-order is a deliberate step (Upstox "Review strategy"; Fyers pairs analyse and execute; Dhan/Opstra offer basket) — documented as existing, exact screens not read.

### Gaps
- No vendor page, help article or screenshot was fetchable (network block), so exact layouts, control placement, empty states and mobile behaviour for Dhan, Fyers, Sensibull, Zerodha, Angel One, 5paisa, Groww are unverified.
- No sources found for Stratzy or Streak builder UI; Streak is no-code/backtest, mostly not a payoff-first builder, so low relevance.

## 2. Functions the clean builders keep that QuantDrift may lack or bury

### Takeaway
Everything in your list exists somewhere in the documented set: per-leg include and Mkt toggle, DTE and IV sliders, Greeks under chart, table view, zoom (all from the Upstox screenshot); target-date slider, payoff table, OI overlay, % return, strike Shift (Sensibull); save/compare, outlook suggestions, fast-create (Dhan); optimizer (Quantsapp).

### Cited Findings
- Table view of payoff across target levels is a documented Sensibull feature (2023) — [Sensibull](https://blog.sensibull.com/2023/07/06/payoff-table-on-strategy-builder-analyse-widgets/)
- Whole-strategy Shift along the strike ladder (Dec 2025) — [Sensibull](https://blog.sensibull.com/2025/12/17/introducing-quicker-strike-controls/)
- Compare up to 6 saved strategies on one chart (Dhan) — [Dhan](https://dhan.co/blog/option-trading/dhan-features-for-options-traders.md)
- Outlook/market-view driven suggestion list (Dhan); risk-profile and direction grouping of ready-made (Upstox) — [Dhan](https://dhan.co/blog/option-trading/dhan-features-for-options-traders.md), [Upstox](https://community.upstox.com/t/faqs-on-upstox-pro-feature-ready-made-option-strategies-ros/7864)
- Accuracy complaints about Sensibull target-date lines are individual forum reports, unconfirmed — [TradingQnA](https://tradingqna.com/t/sensibull-payoff-graphs-wrong-on-target-date/92019)

### Inferences
- Candidates QuantDrift should confirm it has and surfaces: per-leg include checkbox (what-if without deleting), Mkt toggle with editable price, DTE/IV sliders with numeric boxes beside the chart, Greeks row under chart, Graph/Table switch, Zoom, whole-strategy Shift, % return, strategy name plus view tag.
- Market-view tags and name: documented only as outlook filter (Dhan) and category grouping (Upstox); a name-plus-tags header on the legs panel is my suggestion, not an observed pattern.

### Gaps
- Could not verify QuantDrift's current feature set against this list; I did not read the project files (task limited to the notes file). Parent should diff against the Live builder.

## 3. Typography, density, colour, empty states, mobile

### Takeaway
Nothing documented in sources found. Treat all of the below as design judgement from the Upstox screenshot and general norms, not evidence.

### Cited Findings
- Sensibull overlays OI/change-in-OI and supports it on mobile, so the mobile app carries the payoff chart plus overlays — [Sensibull](https://blog.sensibull.com/2022/10/17/see-oi-support-and-resistances-on-payoff-graph/)
- Dhan ships the builder on web and mobile apps — [Dhan](https://dhan.co/options-trader-web/option-strategy-builder)
- Groww is characterised as simple/beginner-friendly versus Quantsapp as advanced — [Strike.money](https://www.strike.money/options/best-option-trading-platforms-apps-india)

### Inferences (all INFERRED)
- Clean = neutral surfaces, one brand accent for primary CTA and active tab only, green/red reserved for P&L and B/S sides, small tabular-number type (12-13px) in legs and metrics, larger numerals only for the 2-3 headline metrics.
- Empty state: Add leg(s) and Ready-made side by side, no chart until first leg (Upstox has Builder/Ready-made tabs).
- Mobile: legs and chart collapse into stacked tabs or bottom sheet with sticky CTA; Sensibull and Dhan mobile layouts not read.

### Gaps
- No documented colour, type scale, spacing, empty-state or mobile layout sources found.

## 4. Recommendations for QuantDrift Live builder (prioritised; all current functions kept)

### Takeaway
Reduce noise by tiering, not removing: one sticky summary strip, one compact legs table, one chart area with tabs, and everything else behind a single secondary rail or "More" tabs.

### Inferences (recommendations; derived from patterns above, effort not estimated)
1. Sticky metrics strip above chart: Max Profit, Max Loss, POP, Breakevens, R:R, Margin/Net debit, DTE. Move stress, costs and hedges out of the main flow (see 4 and 6).
2. Compact legs table: one row per leg with include checkbox, B/S toggle, CE/PE, lots stepper, expiry, strike stepper, price with Mkt toggle, delete. Option chain click-to-add stays as the fast path; "Add leg(s)" as one visible button.
3. Header strip (spot, futures, DTE, PCR, Max Pain, IV, VIX) as a single muted line, not cards.
4. Chart tabs: Payoff / Greeks, with Graph|Table switch and Zoom as small icon controls; payoff explorer target slider plus DTE and IV sliders directly under the chart with editable numeric boxes; Greeks row under chart.
5. Left panel tabs: Builder / Ready-made / Saved. Ready-made grouped by market view and risk profile (as Upstox/Dhan).
6. Secondary tabs below or beside chart: Stress, Hedges, Costs, OI overlay; collapsed by default, one open at a time (accordion), with a one-line summary visible when collapsed.
7. Bottom action bar pinned in the legs pane: Reset prices, Clear all (secondary), "Review strategy" (single primary), opening a review modal with legs, net debit/credit, margin, costs before any order; strategy name and view tags captured there or in the header.
8. Colour discipline: one accent for primary CTA/active tab; green/red only for P&L and Buy/Sell; neutral greys for chrome; reduce borders in favour of spacing.
9. Mobile: stacked order = summary strip, chart, legs (cards or compact rows), sticky Review CTA; sliders collapse into a "What-if" sheet.
10. Optional later: whole-strategy Shift, percent return, compare saved strategies (Dhan up to 6), OI overlay.

### Gaps
- No usability or analytics evidence on which of these affect conversion; recommendations rest on feature documentation and one screenshot. Verify visually by opening each product live (needs a network without the block) before committing to layout.
