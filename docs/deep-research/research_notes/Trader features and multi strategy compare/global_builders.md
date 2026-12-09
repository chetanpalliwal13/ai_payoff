# Global options strategy builders: multi-strategy and payoff analysis (as of Dec 2026)

Method note: many primary pages (thinkorswim Learning Center, IBKR Campus/guides, OptionStrat, Option Alpha blog, Dhan) returned 403 or proxy blocks to direct fetch. Findings below come mainly from search-result summaries of those pages plus the few pages fetched successfully (Delta Exchange blog, Deribit insights, OptionCharts blog). Anything not directly sourced is under Inferences. Several review sites are affiliate-driven. No dates on vendor docs were verified as 2026-current.

## 1. Which tools support multiple strategies/positions at once, and what is the UI pattern?

### Takeaway
Three distinct patterns exist. (a) Portfolio or combined-position risk graph, where every position or simulated trade is summed into one curve (thinkorswim, IBKR Risk Navigator what-if, TradeStation). (b) Explicit candidate compare, up to 5 to 6 slots (IBKR Option Strategy Lab, Dhan). (c) Single-trade-focused visual builders (OptionStrat, Deribit, Delta Exchange, Barchart) with little or no multi-strategy overlay. I found no evidence that any mainstream retail tool does a rich colour-coded overlay of several independent strategies with a metrics table, other than IBKR's comparison chart and Dhan's saved-strategy compare.

### Cited Findings
- thinkorswim Analyze > Risk Profile can show multiple positions in the same stock, stock plus multi-leg spreads, or several expirations in a single visual display; hypothetical trades sit in "Positions and Simulated Trades" below the graph. — [Schwab learn](https://www.schwab.com/learn/story/analyze-trades-using-risk-profile-on-thinkorswim)
- thinkorswim: the dropdown in "Positions and Simulated Trades" defaults to Single Symbol and can be switched to "Portfolio, Beta Weighted" to show how the combined positions respond to price moves of the beta-weighted symbol across price and time slices. — [thinkorswim FAQ Analyze](https://toslc.thinkorswim.com/center/faq/Analyze)
- thinkorswim "compare trades": two trades (e.g. a vertical and a butterfly) both added under Positions and Simulated Trades; Risk Profile shows hypothetical P/L of each. Sources differ on how it is drawn (one search summary says as one line, TD Ameritrade-era tutorial title is "compare trades analyze thinkorswim"). — [TD Ticker Tape](https://tickertape.tdameritrade.com/tools/compare-trades-analyze-thinkorswim-15012) (page could not be fetched; claim from search summary). Line-colour descriptions across tutorials are inconsistent (magenta/cyan vs purple), so UI may have changed after the Schwab migration.
- I could not confirm an include/exclude checkbox per position in thinkorswim's Risk Profile. — search of thinkorswim Learning Center summaries
- IBKR Option Strategy Lab: enter a price or volatility forecast; returns a ranked list of single and multi-leg strategies with potential profit/loss and risk/return ratio, filterable by premium, delta, strike, expiry. Up to five strategies can be compared at once in a Performance Comparison chart that toggles between P&L and Greeks (delta, gamma, vega, theta, rho). — [IBKR Campus: Option Strategy Lab](https://www.interactivebrokers.com/campus/traders-insight/securities/options/ibkr-toolbox-using-the-option-strategy-lab-in-tws/) and [IBKR FAQ compare strategy performance](https://www.interactivebrokers.com/support/faq/content/compare-strategy-performance-option-strategy-60330462) (via search summary; direct fetch 403)
- IBKR Performance Profile can put the Mosaic Portfolio window into what-if mode, adding or removing hypothetical positions to see effect on P&L, Greeks and VaR. — [IBKR Campus Performance Profile](https://www.interactivebrokers.com/campus/trading-lessons/performance-profile-for-options-2/)
- IBKR Risk Navigator: build an editable hypothetical "What-If" portfolio and change price, date and volatility variables for custom scenarios; works on a real or theoretical portfolio. The what-if portfolio sums the two sets of positions into a new integrated portfolio. — [IBKR Campus custom scenarios](https://www.interactivebrokers.com/campus/trading-lessons/using-custom-scenarios-on-a-portfolio/), [IBKR TWS guide What-if](https://www.interactivebrokers.co.uk/en/software/tws.bak/usersguidebook/algos/view_what-if_risk_in_the_ib_risk_navigatorsm.htm)
- tastytrade Analysis Mode: opened from Trade tab (Curve then Analyze) or a position's quick actions; analyses whatever is on the order ticket, and you choose which legs to analyze in the Analysis Controls tab. Shows P/L at expiration and P/L on the day. — [tastytrade support](https://tastyworks.freshdesk.com/support/solutions/articles/43000435210) (via search summary)
- OptionNet Explorer: desktop software for options analysis and portfolio simulation, with portfolio consolidation and Monte Carlo cited in a review; risk profile chart on right with Greeks histogram below. I found no doc confirming a what-if mode. — [Bullish Bears review](https://bullishbears.com/optionnet-explorer-review/), [Options Trading IQ](https://optionstradingiq.com/optionnet-explorer-review/)
- OptionStrat: only compare-like feature found officially is "compare changes before saving" (edited vs saved strategy); third-party sources say it analyses individual trades rather than how multiple positions interact and does not maintain a persistent record of positions (that source sells a competitor). Saved-strategy tracking is a Live Tools tier feature. — [OptionStrat blog](https://optionstrat.com/blog/options-calculator-improvements) (via search summary), [AllInvestView](https://www.allinvestview.com/articles/optionstrat-vs-allinvestview)
- Deribit Position Builder builds portfolios and shows a portfolio P/L chart; needs API authorisation to your account. — [Deribit Insights](https://insights.deribit.com/market-research/deribit-position-builder-primer-on-basic-option-strategies/)
- Delta Exchange Strategy Builder: pick BTC/ETH and expiry, add legs, click "Analyse payoff", see Greeks table (delta, gamma, theta, vega per leg and strategy), margin, then place all legs as one basket order. — [Delta Exchange blog](https://www.delta.exchange/blog/guide-to-using-delta-exchange-strategy-builder-for-custom-crypto-options-trades)
- Dhan (India, comparator): Strategy Chart lets you save and compare up to six strategies; theoretical payoff via Black-Scholes. — [Dhan](https://dhan.co/options-trader-web/option-strategy-builder) (search summary)
- Option Alpha: can combine multiple backtests into one P/L curve and has "compare multiple backtests" blog; also lists Portfolio Builder and AI Strategy Optimizer. — [Option Alpha blog](https://optionalpha.com/blog/combine-multiple-backtests-into-one-portfolio-curve), [vs Whispertrades](https://optionalpha.com/compare/option-alpha-vs-whispertrades-backtesting-automated-options-trading)
- TradeStation OptionStation Pro 2D graph: risk graph or sensitivity graph for a combination of simulated spreads plus current positions. — [TradeStation help](https://help.tradestation.com/10_00/eng/tsoptionpro/topics/twod_graph.htm)

### Inferences
- Pattern A (shared "simulated trades" list appended to real positions, one summed curve) is the most common concrete pattern; Pattern B (slots, max 5 to 6, with metrics) is rarer and mainly in IBKR Strategy Lab and Indian broker tools. Inferred from the above.
- Exact colour coding/legend design of IBKR compare chart and Dhan compare was not verified.

### Gaps
- No direct fetch of thinkorswim, IBKR, OptionStrat, Option Alpha docs succeeded (403/blocks); UI details (checkboxes, legend, tab names) are unverified.
- OptionNet Explorer official docs not found; Option Alpha's compare-backtests UI not read.
- Barchart/Market Chameleon: no multi-strategy overlay found.

## 2. Payoff chart features (time slider, IV, zoom, probability, breakevens, Greeks, tables)

### Takeaway
The standard kit is T+0 and expiry curves, a date control, IV shift, breakevens, Greeks views, and a probability layer. thinkorswim is deepest (date slices, up to four IV lines, price slices with probabilities, separate Probability Analysis cone); tastytrade offers date slider plus bell curve and cumulative percent; OptionStrat adds a premium probability-distribution overlay and volume overlay.

### Cited Findings
- thinkorswim: changing date in Positions and Simulated Trades changes the date used for Greeks and P/L on the Risk Profile (the time-scrubbed line); up to four extra lines for IV changes (steps of 5%); Lines menu can add expiration line (e.g. +1 @ Expiration); Price Slices pane shows projected P/L at hypothetical price changes, slices drawn on graph with calculated probability at expiration. — [TD Ticker Tape risk profile](https://tickertape.tdameritrade.com/trading/thinkorswim-options-risk-profile-tool-18671), [thinkorswim Analyze manual](https://toslc.thinkorswim.com/center/howToTos/thinkManual/Analyze)
- thinkorswim Probability Analysis subtab: Y axis is underlying price, X axis days from now, i.e. projected price range (cone), not a P/L curve. Schwab notes results are theoretical. — [Schwab: Analyzing Probabilities](https://www.schwab.com/learn/story/analyzing-probabilities-on-thinkorswim-desktop)
- tastytrade: Advanced option shows a cumulative percent line and a P/L bell curve; cumulative line shows likelihood of reaching a given profit/loss or greater; a red date slider moves the analysis date and shows the bell curve flattening and POP rising. POP defined as theoretical probability of making at least $0.01; ePoP also exists. Desktop help warns P/L Theo is an analysis tool and may differ from P/L Open. — [tastytrade support](https://tastyworks.freshdesk.com/support/solutions/articles/43000435210), [POP & ePoP](https://tastyworks.freshdesk.com/support/solutions/articles/43000530527-probability-of-profit-pop-epop-)
- tastytrade IV slider: I found no confirmation. — search summary
- OptionStrat: premium members see a blue probability distribution overlay for the selected date, plus a volume overlay of the most active strikes; drag strikes/expiry to see P&L change; IV held constant unless changed, entry defaults to bid-ask mid, fees excluded, per-leg IV adjustment reportedly limited; prices with Bjerksund-Stensland 2002. — [OptionStrat](https://optionstrat.com), [Modest Money review](https://www.modestmoney.com/optionstrat-review/)
- OptionCharts P&L chart (comparator): IV slider all legs or per leg, dual-line (pre-expiry vs expiry), fractional DTE (0.5 DTE), multiple breakevens, range sliders for date, IV and strike range, hover for leg contract details and Greeks. — [OptionCharts blog](https://optioncharts.io/blog/profit-loss-chart-major-update)
- Barchart P&L chart: opens from a stock's Options tab; hover readouts, a Greeks tab, summary of max profit/loss, risk/reward and probability of profit, expected move, Next/Previous to step through trades. Vendor self-description. — [Barchart](https://www.barchart.com/story/news/32652315/how-to-visualize-options-trades-with-barcharts-p-l-chart-tool)
- Deribit Position Builder: time-to-expiry bar (drag to Expiry for pure payoff); display menu toggles PnL in USD vs BTC; premium shown unhedged affects slopes. Other controls not confirmed. — [Deribit Insights](https://insights.deribit.com/market-research/deribit-position-builder-primer-on-basic-option-strategies/)
- Delta Exchange: payoff at expiry with breakevens, max profit and loss marked, Greeks table, margin shown. — [Delta Exchange blog](https://www.delta.exchange/blog/guide-to-using-delta-exchange-strategy-builder-for-custom-crypto-options-trades)
- IBKR Strategy Lab comparison chart switches between P&L and Greeks; Risk Navigator scenarios vary underlying price, date, IV (example: a 15% IV drop lowers a long call's value). — IBKR sources above.
- Option Alpha: backtests over 3 years of 1-minute data per vendor; vendor-stated. — [Option Alpha backtester](https://optionalpha.com/backtester)

### Inferences
- A P&L grid/heatmap by price and date is not explicitly documented for most tools in my sources; thinkorswim "price slices" and IBKR scenario matrices are closest. Treat heatmap prevalence as unverified.

### Gaps
- No verified detail on OptionNet Explorer chart controls or Market Chameleon payoff charts (it appears to be a screener/backtest tool rather than payoff visualiser, per reviews).
- Lognormal shading specifics beyond OptionStrat's "probability distribution overlay" and tastytrade's bell curve not found.

## 3. Trade comparison, ranking and idea generation

### Takeaway
Ranking/generation exists at IBKR (Strategy Lab ranked by forecast), OptionStrat (Optimizer), Deribit (Option Wizard) and Option Alpha (Trade Ideas, Optimizer). The OptionStrat optimizer is criticised for misleading default metrics.

### Cited Findings
- OptionStrat Optimizer: input target price and expiration; ranks strategies by best return, best chance, or mix via a slider; searches thousands of trades. — [OptionStrat optimizer tutorial](https://optionstrat.com/tutorials/strategy-optimizer) (search summary)
- Reviewer: the card's "Profit" is profit if stock lands on target, not max profit; sliding to "Max Chance" surfaces far-OTM trades (example risking $5,050 to make $11); free plan hides chance numbers it sorts by. — [agenttrading.ai review](https://agenttrading.ai/blog/optionstrat-review) (via search summary; single reviewer)
- IBKR Strategy Lab scanner shows P/L and risk/return ratio and can enter trades directly. — IBKR Campus above.
- Deribit Option Wizard suggests strategies from a price view and shows expected ROI, max loss and a PnL chart. — [Deribit Insights](https://insights.deribit.com/?p=951) (search summary)
- Option Alpha Trade Ideas uses probabilities to find trades with filter/sort; Option Alpha says it calculates EV and probabilities; label "POP" unverified. — [Option Alpha trade ideas](https://optionalpha.com/tools/trade-ideas)
- Pricing (reported, may be dated): OptionStrat Free (15-min delay) / Live Tools $39.99 / Live Flow $99.99 per month; Market Chameleon about $69 to $99; OptionNet 12-month about $680. Conflicting across sites. — [FindTradingTools](https://findtradingtools.com/tools/optionstrat/), [Modest Money MC](https://www.modestmoney.com/market-chameleon-review)

### Inferences
- A compare table with max profit, max loss, return on risk, POP, capital is implied by IBKR and Barchart summaries but no single tool was confirmed to show all five side by side.

### Gaps
- OptionStrat Flow internals not researched in detail; Market Chameleon "compare candidates" not found.

## 4. Adjustment, roll, hedge assistants and "what changed" diffs

### Takeaway
Little evidence of dedicated adjustment/roll assistants in these tools' P&L views; the main pattern is what-if portfolio (add/remove hypothetical trades) rather than guided adjustment.

### Cited Findings
- IBKR Performance Profile what-if: add or remove hypothetical positions to see effect on P&L, Greeks, VaR (effectively a hedge test). — [IBKR Campus](https://www.interactivebrokers.com/campus/trading-lessons/performance-profile-for-options-2/)
- OptionStrat "compare changes before saving" shows an edited strategy versus its saved version (a diff-like view). — [OptionStrat blog](https://optionstrat.com/blog/options-calculator-improvements) (search summary)
- Delta Exchange: after execution, real-time P&L tracking, Greeks monitoring, per-leg stop-losses, Close All. — [Delta Exchange blog](https://www.delta.exchange/blog/guide-to-using-delta-exchange-strategy-builder-for-custom-crypto-options-trades)

### Inferences
- Roll/adjust assistants likely exist in broker order tickets (tastytrade roll, thinkorswim) but I did not research or verify them.

### Gaps
- No sources on tastytrade roll tools, thinkorswim adjustments, or OptionNet adjustment diffs.

## 5. Design lessons: praise and criticism

### Takeaway
Praised: instant visual P&L with drag-to-edit (OptionStrat), per-trade risk profile (thinkorswim), power/backtesting (OptionNet). Criticised: opacity of optimizer defaults, constant-IV assumptions, dated UI and steep learning curve, theoretical P/L not matching live.

### Cited Findings
- Praise: OptionStrat worth paying for to see profit, loss, Greeks and chance of profit on live prices before placing; strong for sellers. — [Modest Money](https://www.modestmoney.com/optionstrat-review/)
- Criticism OptionStrat: not a backtester, no execution, IV constant unless changed, fees excluded, limited per-leg IV, one paid user reported instability while another saw no incorrect prices; sites may be affiliate-driven. — [agenttrading.ai](https://agenttrading.ai/blog/optionstrat-review), [findtradingtools](https://findtradingtools.com/tools/optionstrat/)
- OptionNet Explorer: steep learning curve, outdated interface, data costs extra, no mobile/cloud; Trustpilot reviews sharply critical on support and billing. — [Bullish Bears](https://bullishbears.com/optionnet-explorer-review/), [Trustpilot](https://ie.trustpilot.com/review/www.optionnetexplorer.com)
- thinkorswim: a G2 reviewer praised showing the risk profile of every trade; chart-based traders tend to prefer thinkorswim vs systematic premium sellers preferring tastytrade (blog opinion). — [G2](https://g2.com/survey_responses/thinkorswim-review-6844495), [Meta Trading Club](https://www.metatradingclub.com/?p=21444)
- tastytrade: warns theoretical P/L may differ from open P/L (design honesty). — [tastytrade support](https://tastyworks.freshdesk.com/support/solutions/articles/43000435210)

### Inferences
- Design lessons: label what each metric means (target-price profit vs max profit); surface IV assumption and per-leg IV control; keep optimizer from defaulting to lottery tickets; label theoretical vs actual; keep comparison to a small number of slots (5 to 6) with a metrics table. These are inferences from the criticisms above.

### Gaps
- No actual Reddit/Elite Trader threads were retrieved; sentiment is from review sites and secondhand summaries. Elite Trader thread on comparing stock vs option P/L on a single chart exists ([link](https://test.elitetrader.com/et/threads/is-there-a-tool-for-comparing-p-l-for-stock-vs-option-on-a-single-chart.378412/)) but was not read, suggesting unmet demand for overlay comparison (inference).
