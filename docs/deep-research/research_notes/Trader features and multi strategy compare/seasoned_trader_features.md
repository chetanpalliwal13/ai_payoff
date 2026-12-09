# Advanced features seasoned options traders want (India NSE/BSE focus, as of Dec 2026)

Method note: 14 web searches/fetches. Several primary pages were blocked (Sensibull blog hit a network block page, Schwab IV page returned an authorization error, AlgoTest backtest doc 404). Much of the Indian-tool evidence comes from third-party review blogs of mixed quality. Items I could not source are in Gaps or Inferences, not Cited Findings.

## Volatility analytics (IV rank/percentile, IV vs RV, skew, term structure, cone, expected move, India VIX)

### Takeaway
IV rank/percentile and expected move are table stakes and cheap to compute once an IV history exists. Context (IV minus realised vol, skew, recent change) is what traders actually ask for. Sensibull and Opstra both offer an IV percentile chart, and Opstra is said to be stronger on IV analytics.

### Cited Findings
- IV Rank = (current IV - 52-week IV low) / (52-week high - low); tastytrade says it gives no direction and works best combined with other metrics — [tastyworks support](https://tastyworks.freshdesk.com/support/solutions/articles/43000539059-iv-rank-vs-iv-percentile); [tastylive](https://www.tastylive.com/definitions/iv-rank)
- Expected move is a one-standard-deviation range: price x IV x sqrt(DTE/365). tastylive ties short-strangle POP near 68% to the +/-1 SD range, and says its own studies show strangles are tested less when IV is high (firm backtests, with a disclosed brokerage marketing arrangement) — [tastylive](https://www.tastylive.com/news-insights/the-expected-move-and-the-normal-distribution)
- Schwab/thinkorswim: IV percentile is under Today's Options Statistics (sometimes called IV rank). High suggests short premium, low suggests long premium. Probability Analysis assumes a lognormal distribution and is theoretical. A Vol Index is shown in Probability Analysis and the Risk Profile — [Schwab/thinkorswim search results](https://www.schwab.com/learn/story/using-implied-volatility-percentiles); [thinkManual Analyze](https://toslc.thinkorswim.com/center/howToTos/thinkManual/Analyze.html)
- Sensibull's IV Percentile chart shows the percentile for the ATM strike of a selected expiry; its option chain has shown IV percentile since 2018 — [Sensibull blog 2018](https://blog.sensibull.com/2018/07/08/option-chain-with-iv-percentile); [Sensibull blog 2023](https://blog.sensibull.com/2023/01/13/live-options-charts-multi-straddle-strangle-charts/)
- A third-party guide says Opstra has an IV percentile chart (252-day history), an IV skew chart across strikes for an expiry, and per-strike IV history. It is promotional and unverified — [Opstra for Bank Nifty guide](https://bankniftyoptions-com.pages.dev/artigos/opstra-banknifty-tools)
- A comparison page says Opstra is stronger for IV analysis and Sensibull for strategy building and broker integration (third party) — [Sensibull review](https://equitiesindia.com/tools-directory/sensibull-review)
- TradingQnA thread: traders complain tools show price but not whether it is high or low versus its own history. One commenter looks at skew and recent IV changes alongside IVP. The app author uses IV minus realised vol (volatility risk premium), convexity and skew percentiles. The author calls Black-Scholes pricing "table stakes" — [TradingQnA](https://tradingqna.com/t/building-an-options-analytics-app-that-tells-you-if-an-option-is-low-or-high-priced-what-would-you-want-in-it/197568.md)
- Commenters also raised concern about expiry-day pricing integrity (anecdotal) — same thread.
- Expiry structure matters for term structure: NIFTY weekly expires Tuesday (NSE), SENSEX weekly Thursday (BSE) since Sept 2025; other indices are monthly only — [Business Standard](https://www.business-standard.com/markets/news/nse-bids-adieu-to-thursday-expiry-as-dates-swap-come-into-effect-explained-125082800635_1.html); [onetradejournal](https://onetradejournal.com/glossary/weekly-expiry)

### Inferences
- IV rank vs percentile, expected move, skew/smile and term structure from the current chain are cheap. IVR/IVP, cones and IV-RV need stored daily IV history, and that is the data moat.
- With weeklies only on NIFTY and SENSEX, term structure for BANKNIFTY, FINNIFTY, MIDCPNIFTY and BANKEX is a monthly curve. Weekly-event (expiry-day) IV handling is a differentiator.
- Showing IVP next to IV-RV and 25-delta skew answers the "is it expensive" complaint better than IVP alone.

### Gaps
- No primary source found for India VIX use in builders, volatility cone implementations, or IV-RV charts in Indian tools.
- Could not verify Opstra or Sensibull IV chart details from official docs.

## Positioning/flow analytics (OI, max pain, PCR, buildup, straddle charts, futures basis)

### Takeaway
OI/PCR/max pain are table stakes in India. Differentiators are multi-strike intraday OI, straddle/strangle premium charts with OI and IV overlaid, and buildup breadth scanners. Historical intraday OI storage is the hard part.

### Cited Findings
- Sensibull sells multi straddle/strangle charts, OI charts, IV and live options charts, a screener, FII/DII data and an options price calculator. OI and advanced chain analysis are in Pro — [Strike review](https://www.strike.money/reviews/sensibull)
- Opstra reportedly has a straddle chart (ATM straddle premium per day of the series) reached via Multi-Strike OI. A trader webinar describes a view combining call/put prices, straddle price, OI changes and IV — [Opstra guide](https://bankniftyoptions-com.pages.dev/artigos/opstra-banknifty-tools); [slides](https://www.slideshare.net/slideshow/optionsellingwebinar0321pdf/255110294)
- Groww 915 and FYERS also offer straddle charts and multi straddle/strangle — [915 by Groww](https://915.groww.in/straddle-chart); [FYERS](https://support.fyers.in/portal/en/kb/articles/what-is-multi-straddle-strangle-in-options-analytics)
- Quantsapp classifies buildup as Long, Long Unwinding, Short and Short Covering, with scrip/sector/breadth views. Price-OI Percentile and historical ban tools are premium — [Quantsapp](https://new.quantsapp.com/); [Strike review](https://www.strike.money/reviews/quantsapp)
- Quantsapp also offers embeddable modules (iframe) — [Quantsapp iframe docs](https://iframe-doc.quantsapp.com/products/synopsis)

### Inferences
- Straddle premium and PCR/max pain from the current chain are cheap. Intraday OI change and straddle history need a snapshot store.
- Embeddable modules suggest B2B/white-label demand.

### Gaps
- No source found for max pain methodology, futures basis, or PCR interpretation in Indian tools. I did not research them.

## Risk tooling (portfolio greeks, scenario matrix, stress, margin, hedges, rolls, POT, EV, RoM, breakeven drift)

### Takeaway
A risk profile with a date slider and IV shift is standard (thinkorswim). Margin what-if with hedge benefit is critical in India because of SPAN plus exposure and the sizeable benefit of defined-risk legs.

### Cited Findings
- thinkorswim Analyze: simulate a trade from the chain, then Risk Profile (P&L across prices at a selected date, with time and volatility changes) and Probability Analysis — [Schwab](https://www.schwab.com/learn/story/analyze-trades-using-risk-profile-on-thinkorswim); [thinkManual](https://toslc.thinkorswim.com/center/howToTos/thinkManual/Analyze.html)
- Zerodha margin = SPAN + exposure - spread benefit. In its Nifty call-spread example, separate-order margin was about Rs 2.32 lakh versus about Rs 50,344 once hedged. Basket margin distinguishes "required" from "final"; a user reported rejection when order sequence did not place the hedge first — [Zerodha support](https://support.zerodha.com/category/trading-and-markets/kite-features/basket-order/articles/final-margin-calculated-in-options-basket-orders); [Zerodha calculator](https://zerodha.com/z-connect/zerodha-trader-software-version/span-calculator)
- SEBI requires brokers to collect full SPAN + exposure margin for carry-forward F&O — [Zerodha](https://zerodha.com/z-connect/general/zerodha-span-calculator)
- Sensibull lists analysis of existing trades/positions and basket orders — [Strike review](https://www.strike.money/reviews/sensibull)
- Lot sizes changed over time (Nifty 75 to 65 per recent sources; a single source says SENSEX 20 to 25 from Jan 2027 expiry, unverified). Journals and what-ifs must store lot size at trade time — [onetradejournal](https://onetradejournal.com/fno-lot-size-expiry-calendar); [journalplus](https://journalplus.co/markets/indian-options-trading-journal)

### Inferences
- Greeks, scenario grids (spot x IV x days), POP/EV under lognormal, return on margin and breakeven drift are computed from the current chain and are cheap. They are credible differentiators when combined with a margin figure.
- Margin accuracy is the hard part: it needs exchange SPAN parameter files or a broker margin API, and sequence-dependence means two numbers (required vs final).
- Probability of touch is often approximated as about 2x delta/ITM probability; I did not find a source in a leading tool.

### Gaps
- No documented hedge/adjustment or roll assistants from sources, and nothing on probability of touch in thinkorswim.
- NSE SPAN file availability and SENSEX/BANKEX margin parameters not researched.

## Workflow tools (shortcuts, palette, layouts, templates, basket export, versioning, alerts, journal, backtest, paper, API)

### Takeaway
Templates, basket orders and paper/practice portfolios are table stakes in India. Backtesting (AlgoTest, Opstra) with re-entry/momentum logic and journals with per-leg Greek attribution are the differentiating features. No evidence found for command palettes or strategy diffing in any tool.

### Cited Findings
- Sensibull: strategy builder, strategy wizard, EasyOptions, basket orders, practice trades (draft portfolios), watchlist, events calendar. Pro-gated. Zerodha clients reportedly get access without the plan fee. Broker integrations include Zerodha, AngelOne, Upstox, ICICI Direct. The review did not mention backtesting, alerts or an API for Sensibull — [Strike review](https://www.strike.money/reviews/sensibull). Reported prices conflict (Rs 800 vs Rs 1,300 per month) across [Strike review](https://www.strike.money/reviews/sensibull) and [bankniftyoptions review](https://bankniftyoptions-com.pages.dev/artigos/sensibull-review-2026)
- Sensibull Verified P&L: a point-in-time snapshot of positions and P&L captured from the broker backend, with Sensibull stating it is a SEBI-registered RA — [Sensibull help](https://blog.sensibull.com/2022/11/09/verified-profit-and-loss-by-sensibull/)
- AlgoTest: backtests with Simple Momentum (points or percent offset from entry premium or spot), re-entry modes (RE ASAP, RE-MOMENTUM, reverse, caps on count), and re-entry on range breakout — [AlgoTest re-entry](https://docs.algotest.in/features/re-entry); [range breakout](https://docs.algotest.in/features/re-entry-on-range-breakout)
- AlgoTest publishes expiry-day calendars and testing guidance for all indices — [AlgoTest blog](https://algotest.in/blog/all-index-expiry-day/)
- Opstra reportedly has a backtester (free tier limited, paid for custom entry/exit); free tier limits (3/day) are from low-quality sites and unverified — [Opstra guide](https://bankniftyoptions-com.pages.dev/artigos/opstra-banknifty-tools)
- TradesViz claims win rate, expectancy, drawdown, MFE/MAE, multi-leg detection, and an options backtester (vendor claims) — [TradesViz](https://www.tradesviz.com/how-to-journal-vertical-spreads/)
- journalplus describes an Indian F&O journal with per-leg Greeks and P&L attribution to delta, theta, vega — [journalplus](https://journalplus.co/markets/indian-options-trading-journal)

### Inferences
- Table stakes: templates, payoff chart, basket export to broker, paper portfolio.
- Likely differentiators for a new tool: saved workspaces, keyboard-first operation/command palette, strategy version diff, notes/tags, greek/IV/P&L alerts, webhook/API. I found no cited competitor offering for these, which suggests whitespace, or just weak documentation.
- Backtests and trade analytics are hard and costly (historical option chains and tick data), unlike CSV/basket export.

### Gaps
- No evidence on command palettes, keyboard shortcuts, layouts, strategy versioning/diff, delta/IV alerts or webhook APIs in the named tools. The Sensibull blog block and the 404 on AlgoTest docs prevented direct checks.
- No data on Streak/Quantsapp/Opstra alert features.

## Table stakes vs differentiators; hard vs cheap (summary)

### Takeaway
Cheap from the live chain: Greeks, payoff, expected move, PCR, max pain, straddle price, POP/EV, scenario grids, templates, CSV/basket export. Needs stored history: IVR/IVP, IV-RV, cones, intraday OI/straddle charts, buildup breadth, backtests. Needs external dependencies: accurate margin (SPAN files/broker API), broker orders.

### Cited Findings
- Traders view pricing as commodity and want historical context — [TradingQnA](https://tradingqna.com/t/building-an-options-analytics-app-that-tells-you-if-an-option-is-low-or-high-priced-what-would-you-want-in-it/197568.md)
- The incumbent has gated advanced chain, OI and strategy features behind a paid tier, with free OI limited — [Strike review](https://www.strike.money/reviews/sensibull)
- Reported Sensibull weaknesses: cluttered mobile, screener cannot filter by risk/reward, email-only support — [Strike review](https://www.strike.money/reviews/sensibull)

### Inferences
- Priority order for a builder: (1) margin what-if with hedge benefit and required-vs-final distinction; (2) IV context panel (IVP, IV-RV, skew, expected move); (3) scenario matrix and POP/EV/RoM; (4) straddle premium + OI overlays; (5) workflow (workspaces, alerts, diff); (6) backtest and journal as later, data-heavy items.

### Gaps
- No quantitative demand data (usage or survey) for any feature; the ranking above is judgment.
