# Competitor platforms: broker connection and market data sourcing (India, as of Dec 2026)

Method note: Zerodha (zerodha.com, support.zerodha.com), Dhan (dhan.co) and Upstox help pages were blocked by the sandbox proxy for direct fetch; those facts come only from search-result snippets. No platform publicly documents its exact market-data vendor/licence. Anything not directly documented is marked INFERRED.

## (a) How users connect a broker

### Takeaway
Every platform that places orders uses a broker-authorised session (OAuth-style redirect for Zerodha/Upstox/Angel-type brokers; ID+password+TOTP+API key typed into the platform for others, e.g. Tradetron/AlgoTest). Opstra is tied to Definedge only; StockMock has no broker connection at all.

### Cited Findings
- Sensibull: login is via the broker; the user chooses a broker and authorises, with no separate Sensibull password; the Sensibull session ends when the broker session ends (per a competitor's review, AlgoTest, so treat as secondary) — [AlgoTest Sensibull review](https://algotest.in/blog/sensibull-review-2026-features-pricing-and-who-its-for/)
- Sensibull homepage lists integrated brokers: Zerodha, AngelOne, Upstox, ICICI Direct (via search summary of its homepage; Dhan and Fyers not confirmed) — [Sensibull](https://sensibull.com/); Fyers users were still asking for a Sensibull integration (undated) — [Fyers community](https://fyers.in/community/t/sensibull-integration-in-fyers/12543)
- Sensibull with Angel One: login directly using Angel One Client ID, OTP and MPIN, or via the app's External Services — [Angel One](https://www.angelone.in/news/product-updates/sensibull-is-now-free-for-all-our-customers)
- Sensibull with Upstox: user taps "Upstox" in the Sensibull app to log in — [Upstox help](https://upstox.com/help-center/t-257471/)
- Zerodha users log in to Sensibull with Kite credentials (user thread, anecdotal) — [Zerodha Z-Connect](https://zerodha.com/z-connect/featured/sensibull-is-now-free-for-all-our-customers) (via search snippet)
- Upstox developer flow: server-side exchange of authorization code for access_token usable on the user's behalf; a third-party source says the token is valid until next trading day — [Upstox developer docs](https://upstox.com/developer/api-documentation/authentication), [Upstox community](https://community.upstox.com/t/how-to-integrate-upstox-login-and-order-placement-in-my-app-like-sensibull/10148)
- Quantsapp: "Add Broker" under the Trade menu, select broker, authorise Quantsapp to access the broker account; Zerodha and Upstox shown — [Quantsapp](https://quantsapp.com/). A competitor review lists Zerodha, Upstox, Dhan, 5paisa, Motilal Oswal, Fyers, Choice, Nuvama, AliceBlue — [Strike.money](https://www.strike.money/?p=10212)
- Tradetron: broker-specific. Prostocks needs TOTP set up plus a 1-year API key; user enters user ID, password, API key and TOTP. Motilal Open API: client code, password, DOB, TOTP. Profitmart/Finvasia need a static IP bought via Tradetron; Fyers needs static IP — [Tradetron Prostocks](https://tradetron.tech/html-view/Configure-prostocks), [Motilal](https://tradetron.tech/html-view/Configure-Motilal-Oswal-OpenAPI), [Profitmart](https://help.tradetron.tech/en/article/profitmart-v4-9d6225/), [Fyers](https://help.tradetron.tech/en/article/fyers-1k7vmvv/)
- Tradetron + Zerodha: Zerodha PIN needed for auto-login; Zerodha reply: exchange mandates manual login at least once a day and "We don't recommend automating the login" — [Kite forum](https://kite.trade/forum/discussion/15546/unable-to-connect-through-tradetron-asking-for-zerodha-pin)
- AlgoTest: link broker, complete broker's algo requirements (static IP where required), confirm broker when clicking Algo Trade — [AlgoTest docs](https://docs.algotest.in/Signals-AI/Going-Live/Algo-Trade/); per-broker pages show token entry (Groww access token generated in broker settings, expires daily 6 AM; Kotak Neo needs MPIN) — [AlgoTest Groww](https://docs.algotest.in/broker/groww/), [Kotak Neo](https://docs.algotest.in/broker/kotakneo/)
- Streak (Zerodha-owned/Rainmatter-backed): alert-based, user confirms each order; built into Kite; FAQ (Jan 2026) said automation unsupported. Shutdown announced: notice 19 Nov 2026, closes 4 PM 10 Dec 2026 — [Marketcalls](https://www.marketcalls.in/?p=93863) (single secondary source, not verified against Zerodha notice)
- Opstra/Definedge: trades through Definedge Securities; full features require a Definedge demat account; no other broker integration described — [Strike.money Opstra review](https://www.strike.money/reviews/definedge-opstra) (competitor-published)
- StockMock: no live execution or broker connection; users trade separately — [AlgoTest StockMock review](https://algotest.in/blog/stockmock-review-and-alternatives/) (competitor-published)
- Dhan: free Trading API and paid Data API; Dhan's FAQ lists partner platforms (page not fetched) — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/which-platforms-can-i-trade-on-by-connecting-my-dhan-account/)

### Inferences
- INFERRED: Sensibull-style "login via broker" for Zerodha/Upstox is OAuth redirect built on the broker's partner API (Kite Connect / Upstox API); not explicitly documented for Sensibull's internals.
- INFERRED: Platforms with typed credentials (Tradetron, AlgoTest) store/replay user credentials or tokens server-side, which is why they need TOTP/PIN and static IPs.

### Gaps
- Sensibull's official support page on supported brokers and Kite Connect usage (not retrievable; proxy blocked Zerodha/Sensibull freshdesk).
- Current Fyers/Dhan status for Sensibull unconfirmed.

## (b) Where live market data comes from

### Takeaway
No platform publicly states its feed. Evidence is thin: Tradetron says its feed may differ from brokers'; Opstra uses unnamed third-party data and delays free users 15 min; Quantsapp claims real-time without naming a source. Per-user vs central feed is mostly inference.

### Cited Findings
- Tradetron help centre: participants source data differently, so Tradetron's feed may not match other platforms or brokers; provider not named — [Tradetron help](https://help.tradetron.tech/en/article/difference-in-data-feed-1unrj52)
- Opstra relies on unnamed third-party data providers; free plan refreshes every 15 minutes, PRO gives live/intraday — [Strike.money](https://www.strike.money/reviews/definedge-opstra) (competitor)
- Sensibull: its data feed is not stated in the reviewed article — [AlgoTest review](https://algotest.in/blog/sensibull-review-2026-features-pricing-and-who-its-for/)
- Quantsapp: advertises real-time option chain with live Greeks; source not named — [Quantsapp docs](https://iframe-doc.quantsapp.com/products/option-chain), [Strike.money](https://www.strike.money/?p=10212)
- AlgoTest live page says only that forward testing is on "live data"; source unnamed — [AlgoTest docs](https://docs.algotest.in/Signals-AI/Going-Live/Algo-Trade/)
- StockMock: provider unnamed; simulator data from Jan 2021 (third-party listing) — [AlgoTest](https://algotest.in/blog/stockmock-review-and-alternatives/)
- Kite Connect data API price: Marketcalls says cut to Rs 500/month in May 2025 (conflicts with QuantConnect's older Rs 2,000) — [Marketcalls](https://www.marketcalls.in/?p=93863), [QuantConnect](https://www.quantconnect.com/docs/v2/drafts/zerodhadataset.md). Marketcalls also claims "now-free Kite APIs" (Oct 2026), unverified
- Dhan Data API: Rs 499+GST/month, Pro Rs 999+GST; page updated 2026-11-23; earlier "free with trades" offer discontinued — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/what-are-the-available-api-subscription-plans-and-how-can-i-subscribe-to-them/) (snippet only)
- Zerodha's own Z-Connect recommends third-party vendor Global Data Feeds for live feeds — [Z-Connect](https://zerodha.com/z-connect/?p=5925) (snippet only)

### Inferences
- INFERRED: Platforms with option-chain-for-everyone and no broker login needed to view (Quantsapp free, Opstra free, Sensibull logged-out) must run a central feed (own licence or vendor); per-user broker sessions cannot serve non-logged-in or free users.
- INFERRED: Multi-user SaaS most likely use a central feed for analytics and per-user broker tokens only for orders/positions; cannot be proven from public docs.

### Gaps
- No exchange-vendor list match or engineering blog found for Sensibull, Quantsapp, Tradetron, AlgoTest.
- Whether Sensibull uses Kite Connect per user vs central feed: no evidence found.

## (c) Pricing model and whether the broker is needed only for orders/positions

### Takeaway
Pricing is subscription (freemium) or broker-subsidised. Sensibull is free for Zerodha and Angel One users and paid for others; broker login is the identity itself, so it is not optional for Sensibull.

### Cited Findings
- Sensibull free for Zerodha users (Rs 20/order brokerage still applies) — [Z-Connect](https://zerodha.com/z-connect/featured/sensibull-is-now-free-for-all-our-customers); Angel One: no extra charges — [Angel One](https://www.angelone.in/news/product-updates/sensibull-is-now-free-for-all-our-customers)
- Other brokers: free plan (8 features); Pro lists Rs 1,300/month (~Rs 800 discounted) — [AlgoTest review](https://algotest.in/blog/sensibull-review-2026-features-pricing-and-who-its-for/); an Upstox staff reply (2023) said the integration is via Sensibull's paid subscription — [Upstox community](https://community.upstox.com/t/sensibull-integration/2142)
- Opstra: free Basic (15-min delay), paid Rs 1,300/month, Rs 6,000/6 months, Rs 11,000/year + GST (review claim) — [Strike.money](https://www.strike.money/?p=10163)
- Quantsapp: free tier; PRO Rs 2,950/month incl. taxes (competitor review) — [Strike.money](https://www.strike.money/?p=10212)
- StockMock: free latest month backtest; Starter ~Rs 349/month + GST (third-party listing) — [AlgoTest](https://algotest.in/blog/stockmock-review-and-alternatives/)
- Streak free for Zerodha customers since 17 Jan 2024 — [Marketcalls](https://www.marketcalls.in/?p=93863)
- Sensibull "not a broker"; orders routed through user's broker — [AlgoTest review](https://algotest.in/blog/sensibull-review-2026-features-pricing-and-who-its-for/)

### Inferences
- INFERRED: Quantsapp, Opstra and StockMock allow use without broker connection (broker needed for order placement/sync only); Sensibull and Tradetron require it.
- INFERRED: Broker-subsidised free plans suggest revenue-share/commercial arrangements with the broker; not documented.

### Gaps
- Official pricing pages not fetched; figures are secondary and may be stale.

## (d) Partner status

### Takeaway
Sensibull and Streak are Zerodha Rainmatter-backed; formal Kite Connect partner listing was not found. Upstox has a 3rd-party app programme and an API for apps like Sensibull. SEBI/NSE data-vendor list matches not found.

### Cited Findings
- Zerodha/Rainmatter invested Rs 2.5 crore in Sensibull (Aug 2018); Zerodha lists Sensibull and Streak among early fintech investments — [YourStory](https://yourstory.com/2018/08/zerodha-makes-rs-2-5cr-investment-options-trading-startup-sensibull), [Z-Connect](https://zerodha.com/z-connect/rainmatter/approaching-a-decade)
- Streak: Rainmatter early investor; Zerodha-integrated — [Marketcalls](https://www.marketcalls.in/?p=93863)
- Upstox has a "3rd Party app" help section and community thread confirming Sensibull integration — [Upstox help](https://help.upstox.com/support/solutions/folders/277252), [Upstox community](https://community.upstox.com/t/sensibull-integration/2142)
- Dhan has "partner platforms" FAQ incl. costs when trading via partners — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/are-there-additional-costs-when-trading-via-dhan-s-partner-platforms/) (snippet only)
- Tradetron integrates many brokers (Zerodha, Fyers, Definedge, Motilal, Sharekhan, Finvasia, Prostocks, Profitmart) — [Tradetron help](https://help.tradetron.tech/en/article/sharekhan-v3-open-api-1uz3cyy/)

### Inferences
- INFERRED: Sensibull likely a privileged/commercial partner given Rainmatter and free-for-Zerodha pricing; not confirmed as a standard Kite Connect subscriber.

### Gaps
- Kite Connect partner/vendor list, SEBI/NSE data-vendor registrations for any platform: not found.
- Opstra, AlgoTest, StockMock, Quantsapp partner status: not found.

## Token expiry and re-login UX

### Takeaway
Daily re-login is universal for NSE/BSE brokers and is surfaced to users explicitly; platforms do not bypass it, and Zerodha discourages automating it.

### Cited Findings
- AlgoTest: "you must log in to your broker via AlgoTest every trading day" for NSE/BSE brokers; Delta Exchange (crypto) exempt — [AlgoTest docs](https://docs.algotest.in/Signals-AI/Going-Live/Algo-Trade/); forum: broker requires daily login so AlgoTest does too — [AlgoTest forum](https://algotest.in/forum/d/174-daily-activation-required)
- AlgoTest login windows for Alice Blue/Bigul 08:30-15:28 — [AlgoTest AliceBlue](https://docs.algotest.in/broker/aliceblue)
- Zerodha: manual login at least once a day; automation not recommended — [Kite forum](https://kite.trade/forum/discussion/15546/unable-to-connect-through-tradetron-asking-for-zerodha-pin)
- Upstox token valid until next trading day (third party) — [Upstox community](https://community.upstox.com/t/how-to-integrate-upstox-login-and-order-placement-in-my-app-like-sensibull/10148)
- Sensibull session ends with broker session — [AlgoTest review](https://algotest.in/blog/sensibull-review-2026-features-pricing-and-who-its-for/)

### Inferences
- INFERRED: Sensibull-style apps show a login redirect each morning; algo platforms (Tradetron, AlgoTest) require a daily connect step before strategies run, with TOTP/PIN auto-login only where broker permits.

### Gaps
- No engineering blog describing re-login UX or token-refresh architecture found.
