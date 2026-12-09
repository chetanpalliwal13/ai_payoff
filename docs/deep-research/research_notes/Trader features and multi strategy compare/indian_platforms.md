# Indian options strategy/analytics platforms: features, UX, multi-strategy support, complaints, pricing (as of Dec 2026)

Source caveat: most comparison material is written by competitors (AlgoTest blog, Strike.money). Vendors' own pages (sensibull.com blog, dhan.co support) were partly blocked by the fetch proxy, so some claims come via search-result snippets. No Reddit threads were retrieved (search returned none); complaint evidence is TradingQnA, Fyers community, review aggregators. Everything marked "Inferred" is my reasoning, not documented.

## Strategy builder features (multi-leg, payoff, target date, IV, POP, greeks, margin, basket, optimizer, backtest, paper trading)

### Takeaway
Sensibull is the benchmark builder (multi-leg, payoff with target-day vs expiry, POP, margin, basket execution, wizard, draft portfolios); Opstra and Quantsapp go deeper on analytics/backtest; Dhan and Upstox/Fyers offer free builders without backtesting; AlgoTest/StockMock/Tradetron are backtest/automation tools, not payoff-first builders; Streak is not a multi-leg payoff tool. A documented IV-change slider in Sensibull's builder was NOT found.

### Cited Findings
- Sensibull: builder constructs multi-leg positions, shows payoff, breakevens, Greeks; also max profit/loss, margin required, probability of profit — [Strike.money review](https://www.strike.money/reviews/sensibull); [AlgoTest Sensibull review](https://algotest.in/blog/sensibull-review-2026-features-pricing-and-who-its-for/)
- Sensibull payoff table (July 2023) shows strategy P&L on Target Day and Expiry Day, with a Target Date slider (date and time), target selector, and P&L for various % moves; available in Strategy Builder, Option Chain Analyse widget, and Advanced Positions page — [Sensibull blog](https://blog.sensibull.com/2023/07/06/payoff-table-on-strategy-builder-analyse-widgets/)
- User complaint that Sensibull target-date payoff graphs were wrong/stale — [TradingQnA](https://tradingqna.com/t/sensibull-payoff-graphs-wrong-on-target-date/92019) (user claim, headline only seen in search)
- Sensibull Strike Controls (Dec 2025) speeds manual strike adjustment in the builder, on mobile too — [Sensibull blog](https://blog.sensibull.com/2025/12/17/introducing-quicker-strike-controls/)
- Sensibull has strategy wizard (suggests strategies from market view), basket orders, single-click execution, options price calculator, side-by-side option comparison, virtual trading — [Strike.money review](https://www.strike.money/reviews/sensibull)
- Sensibull help docs reportedly state no backtesting or historical options simulator — via search snippet citing Sensibull help, [Strike.money/TradingQnA results](https://tradingqna.com/t/sensibull-the-options-trading-platform/38762?page=15)
- Opstra: builder with pre-built strategies (iron condor, straddle), detailed Greeks, volatility surface/IV charts, OI analytics, intraday replay simulator, backtesting from 2016 (marked "Partial"), paid for full features — [AlgoTest builders comparison](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md)
- Opstra: strategies can be saved to paper or custom portfolios; simulator steps in 5-minute increments, Pro-only; backtesting in PRO — [Strike.money Opstra alternatives](https://www.strike.money/reviews/definedge-opstra-alternatives); [AlgoTest Opstra vs Sensibull](https://algotest.in/blog/opstra-vs-sensibull/)
- Quantsapp: "Architect" builds payoff chart/breakevens for custom strategies; "Optimizer" finds suitable strategies; Strategy Chart overlays multi-leg strategy on underlying price chart; strategy builder/optimizer, backtesting, what-if analysis, IV/Greeks/multi-strike OI charts are Pro-only — [Quantsapp App Store](https://apps.apple.com/app/id1395126069); [Strike.money Quantsapp](https://www.strike.money/reviews/quantsapp)
- Quantsapp: historical Greeks and strategy premium charts praised by a trader; backtesting credited to Quantsapp and Opstra — [TradingQnA tools compared](https://tradingqna.com/t/option-trading-tools-in-india-compared/98753)
- AlgoTest: no-code multi-leg builder, Greeks and payoff heatmaps, multi-expiry view, fixed/floating IV skew, 7.5+ yrs backtest data, Monte Carlo, forward/paper testing, 60+ broker integrations — [AlgoTest builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md) (vendor claim)
- StockMock: expiry-based backtesting/simulation, historical replay (from Jan 2021), multi-leg building, Greeks, payoff graphs; no live algo execution; from ~Rs349/month — [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/); [AlgoTest vs StockMock](https://algotest.in/blog/algotest-vs-stockmock/) (competitor-written)
- Tradetron: no-code, marketplace of creator algos (often "black box"), backtest, paper trading with virtual money, live automated execution; paid from ~Rs300/month — [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/)
- Dhan Options Trader: drag-and-drop builder, real-time payoff, basket order, trailing SL, OCO, 14 popular strategies fast-create, "Strategy Snaps" for adjustment, outlook-based suggestions, "Quant Mode"; no backtesting — [Dhan search results](https://dhan.co/options-trader-web/option-strategy-builder); [Dhan community](https://community.dhan.co/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969); [AlgoTest builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md)
- Dhan Position Analyzer aggregates F&O positions with strategy metrics and interactive payoff diagrams, opened from Positions tab — [Dhan blog](https://dhan.co/blog/feature-updates/position-analyzer-by-dhan.md)
- Zerodha Streak: Zerodha's Streak 3.0 beta post said options were unsupported due to time decay; later third-party sources list index/stock options; OptionX says Streak cannot natively build butterflies/iron condors; backtests bound by data limits — [Zerodha Streak 3.0](https://zerodha.com/z-connect/streak/launching-the-all-new-streak-3-0-beta); [Chittorgarh Streak](https://www.chittorgarh.com/article/zerodha-streak-review-algo-trading-for-retail-investors/516/); [OptionX](https://optionx.trade/blogs/best-backtesting-software-india-fno). Conflicting sources.
- Upstox and Fyers also have free builders (Upstox: payoff, basic Greeks; Fyers: Strategy Builder with execution/management) — [AlgoTest builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md); [Fyers](https://fyers.in/community/t/strategy-builder-build-visualise-execute-and-manage-options-strategies/12288)

### Inferences
- Inferred: payoff "today vs expiry" overlay is standard (Sensibull target day vs expiry documented); IV-shift what-if appears to be a differentiator the Indian tools document poorly (TradingView and OptionStrat document IV +/-10% scenarios; no Indian equivalent confirmed).
- Inferred: POP in Sensibull is model-based (IV-driven), not historical.

### Gaps
- No official confirmation of an IV-change slider or spot slider in Sensibull, Opstra, Quantsapp, Dhan builders.
- Margin calc and alerts/journaling details per platform not found (Sensibull verified P&L is a free feature per Strike.money; no journal details).
- Official Opstra, StockMock, Tradetron, Dhan help pages could not be fetched (proxy block / not searched).

## Multiple strategies, side-by-side comparison, overlays, combined portfolio payoff

### Takeaway
Holding many named strategies is documented in Sensibull (Positions grouping, MyStrategies, Draft Portfolios), Opstra (paper/custom portfolios) and Dhan ("save & compare up to 6 strategies on charts", one source). A documented combined cross-strategy portfolio payoff or true side-by-side payoff overlay was found only for Dhan's claim (unverified detail) and Sensibull's per-group/underlying analysis; nothing confirmed for Quantsapp. Kite lacks position grouping.

### Cited Findings
- Sensibull Positions: options positions auto-grouped by stock/index; users can group into custom-named strategies, see P&L, exit all legs together or individually; each group has an Analyse widget — [Sensibull Positions blog (2022)](https://blog.sensibull.com/2022/09/02/trade-better-with-sensibull-positions-page/) (snippet via search; page fetch blocked)
- Sensibull 2018 "MyStrategies": group strategies, name them, add multiple legs, track pair trades, scenario analysis — [Sensibull blog](https://blog.sensibull.com/2018/09/17/new-feature-mystrategies/)
- Sensibull Draft Portfolios (virtual positions tracking price, P&L, Greeks) are Pro-only; positions page is free — [Strike.money](https://www.strike.money/reviews/sensibull); [AlgoTest Opstra vs Sensibull](https://algotest.in/blog/opstra-vs-sensibull/) (neither states a strategy-count limit)
- Opstra: save strategy to paper or custom portfolio — [Strike.money Opstra](https://www.strike.money/?p=10163); no source confirmed a combined multi-strategy payoff
- Dhan: "save & compare up to 6 strategies on charts" — one search-result summary of Dhan pages ([Dhan strategy builder](https://dhan.co/options-trader-web/option-strategy-builder)); exact mechanics (overlay vs table) not verified
- Zerodha Kite: user asked for Sensibull-style position grouping (6 legs across iron condor + hedge in one list); no workaround, only a "following" reply — [TradingQnA](https://tradingqna.com/t/portfolio-or-grouping-positions-in-zerodha/106903)
- Sensibull cons list "no screening by risk/reward"; 2020 request for name-based search (e.g. all iron condors) and strike-exclude filter, which Sensibull said was planned — [Strike.money](https://www.strike.money/reviews/sensibull); [TradingQnA](https://tradingqna.com/t/features-required-on-sensibull/79225)
- Quantsapp optimizer "compares combinations" of strategy legs for one underlying; no portfolio-level view described — [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/); [Strike.money Quantsapp](https://www.strike.money/reviews/quantsapp)
- AlgoTest has multi-expiry strategy view (single strategy spanning expiries) — [AlgoTest builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md)

### Inferences
- Inferred: the market gap is a first-class "N strategies with overlaid and summed payoff curves and what-if on shared spot/IV/date" view; grouping exists (Sensibull, Dhan) but side-by-side comparison of alternative candidate strategies is weakly documented.
- Inferred: Sensibull's per-group Analyse implies combined payoff per group, and per-underlying position analysis gives combined payoff for all legs on one underlying, but cross-underlying portfolio payoff is not documented.

### Gaps
- Whether Sensibull Analyse can overlay two groups' payoffs: not found.
- Dhan "compare 6 strategies" mechanics; Quantsapp portfolio features; Opstra multi-strategy combined payoff: unconfirmed.
- Strategy-count limits on Draft Portfolios: not found.

## Novice vs advanced features

### Takeaway
Sensibull is positioned as the beginner tool (education, strategy wizard, virtual trading); Opstra/Quantsapp/MyFNO for advanced analytics (IV surface/skew, multi-strike OI, historical Greeks); AlgoTest/StockMock for backtest-driven traders.

### Cited Findings
- Sensibull free tier: option chain, verified P&L, learning content, events calendar, FII/DII data, positions, expiry trades; Pro adds strategy builder, EasyOptions, screener, advanced OI/IV charts, multi-strike straddle/strangle charts — [Strike.money](https://www.strike.money/reviews/sensibull)
- Sensibull described as best for beginners/education; Opstra and Quantsapp for analytics — [AlgoTest comparison](https://algotest.in/blog/best-option-trading-app-india/); [TradingQnA](https://tradingqna.com/t/option-trading-tools-in-india-compared/98753)
- Opstra: IV surface, skew charts, multi-strike OI chart, replay simulator; "not beginner-friendly" — [AlgoTest builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md); [TradingQnA](https://tradingqna.com/t/option-trading-tools-in-india-compared/98753)
- Quantsapp claims 25 free and 44 premium tools (one source), "over 100 tools" (another) — conflicting: [AlgoTest comparison](https://algotest.in/blog/best-option-trading-app-india/); [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/)
- Sensibull review says it "requires some options knowledge" and gives little hand-holding — [Strike.money](https://www.strike.money/reviews/sensibull)

### Inferences
- Inferred: plain-language strategy descriptions and risk warnings are thin in the documented material; none of the sources describes guided "explain my payoff" flows or keyboard shortcuts.

### Gaps
- Keyboard shortcuts, scalping tools, max pain, term structure per platform: not found.
- Quality of Sensibull's in-app learning flows: not verified.

## User complaints and feature requests

### Takeaway
Recurring themes: cost vs value, mobile lag/clutter (Sensibull), support and reliability (Quantsapp), no backtest in Sensibull, no grouping on Kite, builder filters missing.

### Cited Findings
- Sensibull Google Play 4.1/5 (~41K reviews) with UI issues and lag on tab switching; App Store 4.8/5 (~12K); MouthShut ~2.25/5 (8 votes) citing inaccurate analytics, slow charts; Trustpilot 3.6 (1 review) — [Strike.money](https://www.strike.money/reviews/sensibull) (competitor; tiny samples)
- 2020 TradingQnA: option chain lacks volume/writing detail vs Opstra/myFNO, basic screeners, basic mobile app, no rollover analysis/ban list; user found it poor value vs Quantsapp, myFNO, Opstra — [TradingQnA](https://tradingqna.com/t/features-required-on-sensibull/79225)
- Requests: percentage P&L view, target-profit square-off, strike exclusion filter in wizard, basket orders, streaming spread prices — [TradingQnA](https://tradingqna.com/t/multi-leg-options-strategies-by-sensibull-feedback-and-feature-requests/40737/25); [TradingQnA](https://tradingqna.com/t/features-required-on-sensibull/79225)
- Sensibull described as costly with basic features, some Pro labels misleading, missing futures data — [TradingQnA tools compared](https://tradingqna.com/t/option-trading-tools-in-india-compared/98753)
- Fyers users repeatedly requested Sensibull integration; Fyers InstaOptions lacks payoff graphs for open positions and strategy-wise P&L (Fyers said working on it) — [Fyers community](https://fyers.in/community/t/sensibull-integration-in-fyers/12543)
- Quantsapp: Trustpilot 1.6/5 (24 reviews) citing outages in market hours, weak support, course upselling, advisory "scam" claims (author did not verify); Play 4.4/5 (~31.7K), App Store 4.7/5 — [Strike.money Quantsapp](https://www.strike.money/reviews/quantsapp) (competitor)
- Zerodha: requests for Sensibull-style position grouping — [TradingQnA](https://tradingqna.com/t/portfolio-or-grouping-positions-in-zerodha/106903)
- Tradetron marketplace strategies often "black box" — [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/) (competitor)

### Inferences
- Inferred: many complaints are dated (2020-2022); current status unverified. Strike.money's app ratings (e.g. 4.8 App Store) conflict with complaint volume, so treat as noisy.

### Gaps
- No Reddit (r/IndiaInvestments, r/IndianStreetBets, r/Zerodha) or X evidence retrieved; no 2026 TradingQnA threads for Opstra/StockMock/AlgoTest/Dhan complaints found.

## Pricing tiers and paywalls

### Takeaway
Prices are inconsistent across sources and brokers; treat as indicative. Sensibull builder is Pro-gated unless via a broker deal; Dhan/Upstox/Fyers builders are free with an account.

### Cited Findings
- Sensibull: Free (positions, option chain, FII/DII, learning); Pro Rs1,300/month standard, promo yearly as low as Rs392/month; Pro gates builder, EasyOptions, draft portfolios, screener, advanced OI/IV, multi-strike straddle charts — [Strike.money](https://www.strike.money/reviews/sensibull)
- Conflicting: Rs800/month (Rs640 longer billing) — [AlgoTest Opstra vs Sensibull](https://algotest.in/blog/opstra-vs-sensibull/); Motilal Oswal sells Pro at Rs1,300/1 month, Rs7,800/6 months plus 18% GST — [Motilal PDF](https://mostguide.motilaloswal.com/pdf/client-sensibull/Sensibull_PPT_for_Users.pdf); free for Zerodha and Angel One users per AlgoTest ([builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md)); sensibull.com login page reportedly shows Pro at Rs0 for some brokers
- Opstra: free tier plus PRO ~Rs800/month or ~Rs8,000/year (AlgoTest); plan features may depend on Definedge account — [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/)
- Quantsapp: Pro Rs2,950/month incl. taxes (Strike.money) vs Rs3,250/month (official site per search, AlgoTest "Prime") vs Rs1,350 / Pro+ Rs2,500 billed annually (one vendor table, unverified) — conflicting
- StockMock from ~Rs349/month, simulator paid, free limited to latest month; Tradetron free (virtual money) and ~Rs300+/month; AlgoTest free tier (25 backtests/week per one post, 100/month per another — conflicting) — [AlgoTest alternatives](https://algotest.in/blog/sensibull-alternatives-india/); [AlgoTest vs StockMock](https://algotest.in/blog/algotest-vs-stockmock/); [AlgoTest builders](https://algotest.in/blog/best-strategy-builders-for-options-trading-in-india.md)
- Dhan builder free with Dhan account (older post said free for "super traders") — [Dhan](https://dhan.co/options-trader-web/option-strategy-builder); Streak free for Zerodha users with fair-use limits — [Chittorgarh](https://www.chittorgarh.com/article/zerodha-streak-review-algo-trading-for-retail-investors/516/)

### Inferences
- Inferred: Indian market splits into broker-subsidised free builders (Dhan, Upstox, Fyers, Zerodha-Sensibull) and Rs800-3,250/month standalone analytics; willingness to pay is high only for backtest/analytics depth.

### Gaps
- Current official price pages for all vendors not directly verified (December 2026).
