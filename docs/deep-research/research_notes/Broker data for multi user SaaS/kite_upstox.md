# Zerodha Kite Connect and Upstox API as foundations for a multi-user options analytics SaaS

Research caveat: the Upstox official docs (upstox.com/developer, community.upstox.com) and support.zerodha.com were blocked by the research environment's web proxy when fetched directly. Upstox facts below come from web-search snippets of official pages and community staff replies, not full page reads. They are marked "unverified" where only a snippet was seen. Kite docs (kite.trade) and Kite terms were read directly.

## 1. Auth model (flow, token validity, app-level key vs per-user login)

### Takeaway
Both use an OAuth-like redirect: the SaaS holds an app-level api_key/secret and each end user logs in through the broker's login page, giving a per-user access token. Kite tokens die at 6 AM IST daily with no refresh; Upstox standard tokens expire at 3:30 AM IST daily (unverified, staff posts), but Upstox offers a 1-year read-only "extended token" and a 1-year "Analytics token".

### Cited Findings
- Kite: send the user to the Kite login URL with api_key. After login Kite redirects to the redirect URL registered for that key, with a one-time request_token (valid only a few minutes). The server exchanges it via POST /session/token with checksum = SHA-256(api_key + request_token + api_secret) and header X-Kite-Version: 3. — [Kite Connect user docs](https://kite.trade/docs/connect/v3/user/)
- Kite: later requests use `Authorization: token api_key:access_token`. Token expires at 6 AM the next day (stated as a regulatory requirement) unless invalidated earlier by DELETE /session/token or a user master logout from Kite web. Logout does not log the user out of Kite web/mobile. api_secret must never be in client-side code. — [Kite Connect user docs](https://kite.trade/docs/connect/v3/user/)
- Kite: login URL supports `redirect_params` that are passed back to the redirect URL (useful to carry your internal user/session id). — [Kite Connect user docs](https://kite.trade/docs/connect/v3/user/)
- Kite terms: the APIs work only with Zerodha client accounts; credentials are for the registrant's use only and must be kept confidential. — [Kite terms](https://kite.trade/terms)
- Upstox: standard access token lasts until 3:30 AM the following day regardless of generation time; staff say refresh tokens are not supported for compliance reasons so the token must be regenerated each day (unverified, community posts). — [Upstox community: access token validity](https://community.upstox.com/t/access-token-validity/4646)
- Upstox: "extended token" is for prolonged use, read-only endpoints (e.g. positions, holdings, order book/history), valid 1 year; announcement says it is now available for all apps (previously multi-client apps only). Generate Access Token has an optional `refresh_extended_token` flag (default false keeps the existing one). — [Upstox extended tokens announcement](https://upstox.com/developer/api-documentation/announcements/extended-tokens-all-apps); [Upstox community: extended token](https://community.upstox.com/t/extended-token-for-read-only-access/10702/2)
- Upstox: "Analytics Token" needs no authorization redirect, is generated on the Developer Apps page, valid 1 year, GET APIs only in supported categories. This is a single-owner token (the developer's own), not per end user. — [Upstox analytics token](https://upstox.com/developer/api-documentation/analytics-token/)
- Upstox: auth code from the login redirect expires within ~5 minutes (thread title); redirect_uri must match the one set at app creation. — [Upstox community: auth code expires](https://community.upstox.com/t/authorization-code-expires-within-5-minutes/6533); [Upstox auth docs copy (Scribd)](https://www.scribd.com/document/804586716/Authentication-Upstox-Developer-API)

### Inferences
- A SaaS can run one registered app (api_key/secret) and have each user do the redirect login; the server must store per-user access tokens and force re-login every morning (Kite 6 AM, Upstox 3:30 AM IST). A scheduler/notification for daily re-auth is needed.
- Upstox's analytics token could power a platform-owned, user-independent data feed, but see terms caveats below on commercial data use.

### Gaps
- Upstox token-exchange details (client_secret handling) not confirmed from official docs (blocked).
- Whether Kite supports concurrent logins of the same user across multiple apps/devices without invalidating: not confirmed by docs; see section 5.

## 2. Pricing, who pays, per-user app vs multi-user, redistribution terms

### Takeaway
Kite: paid Connect plan is Rs 500/month per API key (includes live and historical data); free "Personal" tier has no data. Whether one platform app can serve many users under a single key is tolerated technically (login flow is per-user) but Zerodha terms bar sublicensing, public display of live data and redistribution, and require exchange approvals to offer a platform to other clients; no public partner/vendor programme found. Upstox: APIs are free; multi-client apps require manual creation by Upstox ("Uplink Business"), and Upstox staff have said they do not provide market data for commercial purposes.

### Cited Findings
- Kite Connect: Personal API (free) = orders, GTT, alerts, margins, portfolio; no live or historical data. Connect = Rs 500/month per API key, includes live market data and historical data. — [Zerodha support: charges](https://support.zerodha.com/category/trading-and-markets/kite-api/articles/what-are-the-charges-for-kite-apis); [Zerodha update 24 Apr 2025](https://zerodha.com/z-connect/updates/free-personal-apis-from-kite-connect)
- Historical data add-on (formerly Rs 2,000) became free with the base Connect subscription effective 8 Feb 2025. — [Kite forum](https://kite.trade/forum/discussion/14806/historical-data-is-now-free-with-base-kite-connect-subscription)
- Kite "developer credits" scheme from Nov 2026 (500 credits if Rs 500+ brokerage in a month): single secondary-source claim, not confirmed on Zerodha pages. — [marketcalls / third-party pricing pages via search](https://www.marketcalls.in/fintech/zerodha-makes-trading-api-free-for-personal-use-bundles-historical-data-with-connect-api.html) (UNCERTAIN)
- Kite terms: live market data "cannot be displayed to the public at large" (2a); no reverse engineering; no use for virtual/mock trading apps; no sublicensing of the APIs (4a); content may not be scraped, stored in databases or cached copies for redistribution, sold or publicly displayed (4b); redistribution attempts can cause immediate termination. — [Kite terms](https://kite.trade/terms)
- Kite terms: a platform built for other Zerodha clients may be offered only after obtaining the required exchange approvals; APIs meant for building trading platforms or personal use; Zerodha may charge at its discretion, may offer revenue share for referrals; use limited to India; fully automated trades need exchange approval (2e). — [Kite terms](https://kite.trade/terms)
- Zerodha support says Kite Connect data cannot be shown on other platforms and the API is an execution suite, not a data vending service. — [Zerodha support: can I use data on other platforms](https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/can-i-use-historical-and-live-data-taken-from-kite-connect-api-on-other-platforms)
- Kite forum: a developer asked how a centrally-keyed commercial app showing derived analytics (live options chain) from users' data could be licensed; no Zerodha staff answer was given, only a pointer to email. — [Kite forum 16326](https://kite.trade/forum/discussion/16326/can-a-third-party-app-show-derived-insights-from-a-user-s-kite-data-without-its-own-nse-data-licence)
- Kite forum reply (unidentified role, appears moderator): SEBI norms on sharing real-time data with third parties do not apply; the Kite Connect terms define permitted use and violations lead to account suspension. — [Kite forum 14068](https://kite.trade/forum/discussion/14068/will-sebi-new-norms-for-sharing-real-time-share-price-data-with-third-parties-affect-us)
- Upstox: official pages say trading and data APIs are free; developers pay normal brokerage on executed orders. Promotional Rs 10 flat per-order rates cited with conflicting end dates (31 Dec 2025 / 31 Mar 2026 / 30 Sep 2026): unreliable. — [Upstox trading API](https://upstox.com/trading-api/); [apis.io pricing](https://apis.io/plans/upstox/upstox-plans-pricing/) (UNCERTAIN on fee dates)
- Upstox: staff say for apps where many users log in with their own Upstox accounts, a multi-client app is created manually by the Upstox team and integrated with "Uplink Business"; order placement/modification/cancel go through separate exchange-approved flows; other endpoints available. Request via api@upstox.com / partner form; developers report slow or no response. No public pricing for Uplink Business. — [Uplink business API](https://upstox.com/uplink/business-trading-api); [Upstox community multi-client threads](https://community.upstox.com/t/request-for-uplink-business-multi-client-api-access/14024); [thread](https://community.upstox.com/t/i-am-developing-a-multi-client-trading-application-where-users-will-log-in-using-their-individual-upstox-accounts-and-place-buy-sell-orders-through-the-uplink-business-confirmation-flow/12522) (unverified, snippets)
- Upstox: one staff reply says they do not provide market data for commercial purposes (unverified, snippet). — [Upstox community multi-client search results](https://community.upstox.com/t/upstocks-api-pricing/4760)
- Upstox community: a subscription-fee waiver for three algo platforms exists, suggesting a "Plus" paid pack for some users. — [Upstox community: fee waiver post](https://community.upstox.com/t/we-have-worked-with-these-3-algo-platforms-to-get-the-subscription-fees-waived-for-you/13779); [Plus pack T&C](https://upstox.com/files/terms-and-condition/plus-pack.pdf) (unverified; details not read)

### Inferences
- Under Kite, each user needs a Zerodha account; whether the platform or each user pays the Rs 500 is not defined. With a platform-owned key the platform pays once, but data fetched via users' sessions is arguably subject to the no-redistribution rule. A bring-your-own-key model (each user creates their own Connect app, pays Rs 500, pastes key/secret) fits the terms most cleanly but is high-friction.
- Strictly, serving one user's own data back to that user is likely tolerated; storing/redistributing or pooling one user's ticks to serve others is likely prohibited. This is an inference, not an official statement.
- Neither broker publishes a self-serve vendor/partner tier for analytics-only SaaS. Upstox's Uplink Business multi-client route is the closest documented path; Kite has none found.

### Gaps
- Official Zerodha answer on whether a central-key commercial app showing derived analytics is allowed: none found.
- Upstox Uplink Business pricing and data-use terms: not found.
- Upstox official terms on redistributing data: not read (site blocked).

## 3. Market data: websocket, REST quote limits, option chain, instruments, rate limits

### Takeaway
Kite: websocket 3 connections per API key x 3,000 instruments each, modes ltp/quote/full; no option-chain endpoint (build from instruments dump + quote). Rate limits are per API key/user: quote 1 req/s, historical 3 req/s, others 10 req/s. Upstox: has a dedicated option chain REST endpoint (per underlying+expiry) and Greeks stream, but websocket limits are inconsistently reported and REST limits are unconfirmed.

### Cited Findings
- Kite websocket: up to 3 connections per API key, 3,000 instruments per connection. Modes: ltp (8 bytes), quote (44 bytes, no depth), full (184 bytes, with 5-level depth, OI, OI day high/low). Prices in paise. — [Kite websocket docs](https://kite.trade/docs/connect/v3/websocket/)
- Kite REST rate limits: quote 1 req/s; historical candle 3 req/s; order placement 10 req/s; all other 10 req/s. Orders: 400/min, 5,000/day per user/API key; 25 modifications per order. — [Kite exceptions/limits docs](https://kite.trade/docs/connect/v3/exceptions/)
- Kite quote endpoints: /quote up to 500 instruments per call; /quote/ohlc and /quote/ltp up to 1,000 each. — [Kite market quotes docs](https://kite.trade/docs/connect/v3/market-quotes/)
- Kite instruments: GET /instruments (or /instruments/:exchange) returns a gzipped CSV generated once daily (fetch about 8:30 AM); columns include instrument_token, tradingsymbol, name, expiry, strike, lot_size, instrument_type, segment, exchange. Use exchange+tradingsymbol as the key since derivative tokens can be reused. — [Kite market quotes docs](https://kite.trade/docs/connect/v3/market-quotes/)
- Kite option chain: no dedicated endpoint found in the docs I read; chain must be assembled from the instruments dump plus quote/websocket (my reading of the docs; the task brief also states this).
- Kite SEBI-era order rate limit: 10 orders/s per Kite client ID (not per app); >10/s requires strategy registration with the exchange. — [Kite forum: SEBI retail algo prep](https://www.kite.trade/forum/discussion/comment/52157)
- Upstox option chain: single-instrument GET returning the full chain for one underlying and expiry; staff say polling faster than about every 30 seconds hits rate limits (anecdotal; one user hit limits at 10 s); staff suggest the websocket feed for real-time. No separate F&O limit. — [Upstox community: option chain rate limit](https://community.upstox.com/t/option-chain-rate-limit/12564); [recommended real-time chain](https://community.upstox.com/t/what-is-the-recommended-way-to-get-option-chain-on-real-time-basis/6807) (unverified, snippets)
- Upstox instruments: BOD JSON files, e.g. https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz (exact complete.json.gz name unconfirmed). — [Upstox instruments page](https://upstox.com/developer/api-documentation/instruments/); [community](https://community.upstox.com/t/what-is-the-recommended-way-to-get-option-chain-on-real-time-basis/6807)
- Upstox websocket (Market Data Feed V3) figures conflict: staff replies of 2 connections per user, or 3 connections x 100 instruments (older); Plus announcement raises to 5 connections per user; one thread cites a combined cap of 1,500 instruments across all connections (Plus), another staff reply says up to 2,000 supported; full_d30 (30-depth) max 50 instruments per user. Modes include ltpc, full, option_greeks, full_d30. — [Upstox websocket plus announcement](https://upstox.com/developer/api-documentation/announcements/websocket-plus); [community: connection limits](https://community.upstox.com/t/websocket-connection-limits-and-scrip-subscription-cap/8459); [community: 3 or 5 connections](https://community.upstox.com/t/parallel-maximum-websocket-connections-clarity-3-or-5/12819); [community: D30](https://community.upstox.com/t/market-depth-30-increase-limit-for-more-than-50-instruments/13398) (UNCERTAIN, conflicting)
- Upstox REST rate limits: staff say limits are the same for all APIs and Free and Plus users have the same limits; no per-user custom limits or paid tier; no daily cap but repeated breaches can suspend API access. Figures seen: 25/s and 250/min (one forum post), and 50/s, 500/min, 2000 per 30 min (third-party review, order APIs 10/s, 500/min): none confirmed from Upstox's rate-limiting page. — [Upstox community: API usage limits](https://community.upstox.com/t/api-usage-limits-calculation/6213); [chittorgarh review](https://www.chittorgarh.com/broker/upstox/api-for-algo-trading-review/33/) (UNCERTAIN)
- Upstox: per-user vs per-app limit semantics not officially confirmed; a community post on multi-user order placement flags its own limit guesses as needing official confirmation. — [Upstox community multi-user thread](https://community.upstox.com/t/clarification-on-multi-user-access-api-usage-and-algo-vendor-registration-requirements/13377) (UNCERTAIN)

### Inferences
- Kite quote REST at 1 req/s per key is a hard bottleneck for a shared app key; websocket (3 x 3,000 = 9,000 instruments max per key) is the viable path. Because the connection cap is per api_key, a central-key SaaS pooling many users' subscriptions hits the 3-connection ceiling quickly, whereas per-user sessions with the user's own access token might get separate quotas. Not confirmed whether the 3-connection cap is per api_key or per user token (docs say per API key); this is the key architectural risk.
- Upstox's ready-made option chain and option_greeks stream reduce build effort versus Kite, where Greeks/IV must be computed in-house.

### Gaps
- Official Upstox rate-limit table, websocket limits (current), and per-user vs per-app scope: could not read official pages.
- Kite: whether rate limits apply per api_key or per user_id for quote/historical: docs list limits without scope; the SEBI-era order limit is stated per client ID.

## 4. Static IP requirement (SEBI retail algo framework)

### Takeaway
From 1 April 2026 Zerodha requires a registered static IP for order-placement API calls; data, order book and positions endpoints are not validated. Data-only use needs no static IP. Vendor platforms are treated differently and need exchange-approved/vendor routes.

### Cited Findings
- Zerodha help: from 1 April 2026 a static IP is required for API order placement under NSE/SEBI algo rules; the registered IP is for the user and immediate family only. — [Zerodha support: static IP](https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/static-ip) (from search snippet; page blocked)
- Kite forum (Zerodha staff replies): only order endpoints are validated; data, order book, positions work from any IP; IP is set in the developer profile "IP Whitelist"; family members may share an IP; 10 orders/s per client ID; market protection mandatory for market/SL-M orders; Kite Publisher is exempt. — [Kite forum: SEBI retail algo rules](https://www.kite.trade/forum/discussion/comment/52157)
- Kite terms: you may not let a third party, including an algo provider, use your registered static IP or API credentials to place orders for you (13c). — [Kite terms](https://kite.trade/terms)
- Forum/Z-Connect comments: vendors need their own static IP to connect to brokers; surveillance may suspend access if unrelated people share IPs (secondary, forum). — [Z-Connect](https://zerodha.com/z-connect/?p=412673); [Kite forum](https://www.kite.trade/forum/discussion/comment/48981/) (UNCERTAIN)
- Overview of the NSE retail algo circular: [Zerodha Z-Connect overview](https://zerodha.com/z-connect/general/a-comprehensive-overview-of-nses-circular-on-the-new-retail-algo-trading-framework)
- Upstox: static IP requirements and algo-vendor registration were discussed in community; I could not retrieve official Upstox statements. A community post on algo-vendor registration mentions higher API rate limits for registered vendors (unverified). — [Upstox community](https://community.upstox.com/t/clarification-on-multi-user-access-api-usage-and-algo-vendor-registration-requirements/13377) (UNCERTAIN)

### Inferences
- An analytics-only SaaS (read data, no orders) avoids the static IP rule on Kite. If the SaaS ever places orders for users it runs into the 13c clause and exchange approval/empanelment rules; do not plan on this.

### Gaps
- Official Upstox position on static IP for data-only and order APIs and on vendor registration.
- Exact SEBI/NSE circular text on data-only API apps: not found.

## 5. Gotchas (forums)

### Takeaway
Daily forced re-login is the main operational reality (Kite 6 AM, Upstox 3:30 AM IST); beyond that, enforcement and semantics on static IP, concurrent sessions and limits are inconsistently documented.

### Cited Findings
- Kite access token expires at 6 AM next day by regulation, or on logout/master logout; request_token is single-use and short-lived. — [Kite user docs](https://kite.trade/docs/connect/v3/user/)
- Kite instrument tokens for derivatives may be reused after expiry; key on exchange+tradingsymbol; instruments dump refreshed once daily. — [Kite market quotes docs](https://kite.trade/docs/connect/v3/market-quotes/)
- Kite: static IP enforcement reported as inconsistent at launch; validation skipped if the IP field is empty (staff). — [Kite forum](https://www.kite.trade/forum/discussion/comment/52157)
- Upstox: no refresh tokens; extended token only for read endpoints (not market data feed by default; one thread requests enabling Market Data Feed V3 read scope for an app). — [Upstox community](https://community.upstox.com/t/request-enable-market-data-feed-v3-read-scope-for-app-upstoxlivemonitor/12489) (unverified)
- Upstox: websocket handshake 403 and "too many requests" reports at documented limits. — [community 403](https://community.upstox.com/t/handshake-status-403-forbidden/12998); [community 429](https://community.upstox.com/t/when-i-fetch-only-ltp-its-give-me-error-too-many-request-but-in-documentation-per-second-25-requests-limit/3668) (anecdotal)

### Inferences
- Concurrent login / session invalidation behaviour (e.g. a new login invalidating earlier tokens for the same user+app) is not confirmed here; test empirically.

### Gaps
- Kite behaviour on multiple concurrent sessions per user: not found in sources read.
- Upstox gotchas largely rest on snippets; verify on the official docs and the Upstox rate-limiting page.
