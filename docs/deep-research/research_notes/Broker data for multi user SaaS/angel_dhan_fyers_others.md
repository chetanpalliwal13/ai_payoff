# Indian broker APIs (Angel One, Dhan, Fyers, 5paisa, Groww) as foundations for a multi-user options analytics SaaS

Research caveats: several primary pages (docs.dhanhq.co auth/rate-limits/partners, fyers.in plans page, dhan.co support rate-limit page) could not be fetched directly (redirects/blocks). Many figures below come from search-result summaries of those pages, not full reads. Items marked [UNCERTAIN] need verification with the broker. Fyers rate-limit change dates in the sources are 2026; the Angel static-IP forum post has no visible date.

## 1. Auth flow and multi-user ("one platform app, many end-user accounts")

### Takeaway
Fyers (third-party app, OAuth2 auth-code) and Dhan (Partner consent flow) have explicit platform programmes where each end user logs in with their own broker credentials and the platform receives a per-user token. 5paisa has a vendor/partner-key OAuth web flow. Angel SmartAPI has a "Publisher Login" redirect flow, but Angel staff have discouraged multi-user platform use; Groww shows no public multi-user programme (only a per-user dashboard token or API key/secret+TOTP flow).

### Cited Findings
- Fyers: two app types. Individual apps call APIs for your own account; third-party apps are created by platform providers so other FYERS clients sign in with their own credentials — [Fyers third-party app docs](https://fyers.in/api-docs/v3/api/authentication/third-party-app/)
- Fyers third-party flow is OAuth 2.0 authorization code: user logs in, redirect to your redirect_uri with auth_code, exchanged for a per-user access token valid only for that approved application; keep app_secret server-side — [Fyers third-party app docs](https://fyers.in/api-docs/v3/api/authentication/third-party-app/); [OAuth 2.0 flow](https://fyers.in/api-docs/v3/api/authentication/third-party-app/oauth-2-0-flow/)
- Fyers third-party app access is reportedly obtained by emailing Fyers support (community post, not official policy) — [Fyers community: Multi-User login](https://fyers.in/community/t/multi-user-login-for-fyers-api/13534)
- Fyers individual-app flow: auth code validated with appIdHash = SHA-256(app_id + app_secret) — [Fyers individual app docs](https://fyers.in/api-docs/v3/api/authentication/individual-app/)
- Dhan: users are either individuals or Partners (platforms building on DhanHQ and serving their users); partners are onboarded offline and Dhan shares partner credentials (partner_id, partner_secret) — [Dhan auth docs (via search summary)](https://dhanhq.co/docs/v2/authentication/); partnership queries go to api@dhan.co — [docs.dhanhq.co](https://docs.dhanhq.co/partners)
- Dhan partner flow: (1) partner calls generate-consent with partner_id/secret headers -> consent ID; (2) user logs in via browser; redirect to `<partner-redirect-url>?tokenid=<tokenId>`; (3) partner calls consume-consent with tokenId -> access token plus user details (ClientId, UCC, PoA status) — [Dhan auth docs](https://dhanhq.co/docs/v2/authentication/)
- Dhan individual: user generates access token from web.dhan.co (or API key/secret flow); Dhan has "partner platforms" through which customers trade by connecting their Dhan account — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/which-platforms-can-i-trade-on-by-connecting-my-dhan-account/); [Dhan support: generate token](https://dhan.co/support/platforms/dhanhq-api/how-do-i-generate-an-access-token-for-using-api/)
- Angel One SmartAPI: publisher login redirects to the app's registered redirect URL with auth_token and feed_token query params; redirect must be public HTTPS; users report custom `state` is not passed back (problem for mapping logins to customers) and "Invalid API Key or App not found" for apps created under "My APIs (New)" — [SmartAPI forum](https://smartapi.angelone.in/smartapi/forum/post/18692); [forum](https://smartapi.angelone.in/topic/4666/trouble-on-the-login-flow-url/2)
- Angel: a robo-advisor asking about multi-user access via one SmartAPI setup was told Angel doesn't advise enabling multi-user access and placing orders that way; contact api@angelbroking.com — [SmartAPI forum: multiple users of our platform](https://smartapi.angelone.in/topic/1736/smart-api-for-multiple-users-of-our-platform/2) (reported via search snippet; direct fetch returned no content)
- Angel standard login is client code + PIN + TOTP with a per-user API key; Angel staff said there are no changes to the login process in the SEBI update — [SmartAPI forum SEBI update](https://smartapi.angelone.in/smartapi/forum/post/18412)
- 5paisa: TOTP login (client ID, email/mobile, TOTP, MPIN) returns a request token valid 30 sec; this endpoint accepts only User Key, "Vendor/Partner Key is not allowed"; the web OAuth login flow uses a vendor key (partner can use key provided to them, or user's own User Key); response returns client code — [5paisa login docs](https://xstream.5paisa.com/dev-docs/user-authentication-system/login); [OAuth login](https://xstream.5paisa.com/dev-docs/user-authentication-system/oauth-login)
- Groww: Trading API requires an active subscription; access token generated from dashboard expires daily 6:00 AM; separate TOTP flow with API key and secret reportedly has no expiry — [Groww API docs](https://groww.in/trade-api/docs/curl); [Groww python SDK docs](https://groww.in/trade-api/docs/python-sdk)

### Inferences
- A SaaS needing per-user broker links most cleanly fits Fyers third-party app, then Dhan Partner; both require broker approval. 5paisa vendor-key OAuth is plausible but terms unknown. Angel and Groww are effectively "user brings own API key/token" (BYO-credential) models.
- Fallback architecture for any broker: each user pastes their own API key/token into the SaaS (BYO), keeping per-user rate limits per user, but daily token refresh friction remains.

### Gaps
- No official Angel multi-user/publisher partner programme terms found (only forum staff replies).
- Dhan partner onboarding criteria, fees and partner-level rate limits not found (offline process).
- Fyers third-party onboarding criteria/timelines not confirmed from official docs.
- 5paisa vendor key onboarding terms not found. Groww: no multi-user programme found; none stated.
- Other brokers (Zerodha Kite Connect, Upstox, etc.) not covered in this note.

## 2. Token lifetime and refresh

### Takeaway
Tokens are effectively daily for Angel (midnight logout), Dhan (24h), 5paisa (day), Groww (6 AM expiry for dashboard token). Fyers access tokens are daily with a refresh token reportedly valid 15 days (confirm).

### Cited Findings
- Dhan access token validity updated to 24 hours — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/what-is-the-maximum-validity-of-an-api-access-token-in-dhan-apis/); a third-party review claims 30 days max (conflicts; treat as stale) — [Chittorgarh Dhan review](https://chittorgarh.com/broker/dhan/api-for-algo-trading-review/176)
- Angel: all users (old and new keys) are logged out daily at midnight — [SmartAPI forum](https://smartapi.angelone.in/smartapi/forum/post/18412). Angel refresh token existence is not confirmed in sources I read.
- Fyers refresh token remains valid 15 days and is used to generate a new access token — [Fyers support FAQ via search](https://support.fyers.in/portal/en/kb/fyers-api-integrations/fyers-api/general) [UNCERTAIN: current validity]
- 5paisa access token valid throughout a day — [5paisa access token docs](https://xstream.5paisa.com/dev-docs/user-authentication-system/access-token)
- Groww dashboard token expires daily 6:00 AM — [Groww docs](https://groww.in/trade-api/docs/curl)

### Inferences
- Plan for daily re-auth (user-interactive or automated TOTP) at all brokers; Fyers refresh token may reduce friction for a few days (PIN needed).

### Gaps
- Dhan token renewal endpoint details, Angel refresh-token lifetime not verified.

## 3. Cost, market data, option chain, websocket and rate limits

### Takeaway
Fyers and 5paisa APIs are free; Dhan trading APIs free but Data APIs ₹499+GST/mo (₹999 Pro); Groww ~₹499/mo (unconfirmed); Angel SmartAPI free (not re-verified here). Fyers tightened free-tier Data API limits sharply in Oct 2026.

### Cited Findings
- Dhan Data API plan ₹499 + GST/month (real-time prices, historical intraday, 20-level depth, option chain, expired options); Pro Traders ₹999 + GST/month adds 200-level depth — [Dhan support plans](https://dhan.co/support/platforms/dhanhq-api/what-are-the-available-api-subscription-plans-and-how-can-i-subscribe-to-them/)
- Dhan data subscription may be free with minimum monthly trades — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/is-the-dhanhq-data-api-subscription-free-if-i-execute-a-minimum-number-of-trades-every-month/) (conditions not read)
- Dhan websocket: 5,000 instruments per connection, up to 5 connections per user (25,000 total) — [Dhan support](https://dhan.co/support/platforms/dhanhq-api/how-many-instruments-can-i-track-using-dhan-s-live-market-feed/)
- Dhan Data APIs up to 5 req/sec; option chain reportedly 1 request per 3 seconds per unique request (user-reported/release notes) — [Dhan rate limits FAQ](https://dhan.co/support/platforms/dhanhq-api/what-are-the-api-rate-limits-for-dhan/); [Dhan releases](https://dhanhq.co/docs/v2/releases/) [UNCERTAIN]
- Fyers plans: Data socket 100 symbols (Standard) vs 5,000 (Prime); tick-by-tick 1 vs 15; Data API limits revised from 16 Oct 2026 (header also says 15 Oct): Standard 5/sec, 50/min, 5,000/day; Prime 10/sec, 500/min, 5,00,000/day; transaction/user-info limits unchanged — [Fyers plans & limits](https://fyers.in/api-docs/v3/getting-started/plans-and-limits/); [Fyers notice](https://fyers.in/notice-board/changes-to-fyers-api-rate-limits-and-usage). Older sources cite 50/200 symbols and 1 lakh/day — [Fyers support](https://support.fyers.in/portal/en/kb/articles/what-is-the-maximum-number-of-symbols-i-can-subscribe-to-in-the-data-websocket-20-11-2023). Prime eligibility/cost not captured [GAP].
- Fyers: exceeding per-minute limit more than 3 times a day has consequences — [Fyers support](https://support.fyers.in/portal/en/kb/articles/what-are-the-consequences-if-i-exceed-the-per-minute-rate-limit-more-than-three-times-in-a-day-20-11-2023)
- 5paisa: no fee beyond brokerage; 600 order requests/min, 50 requests/min for other APIs (increasable on request) — [5paisa developer API](https://www.5paisa.com/developerapi); [Chittorgarh 5paisa](https://chittorgarh.com/broker/5paisa/api-for-algo-trading-review/4)
- Angel: order requests capped at 9/sec (old and new keys) — [SmartAPI forum](https://smartapi.angelone.in/smartapi/forum/post/18412). Angel market-data websocket limits (e.g. 1000 tokens/connection, 3 connections) not verified here.
- Groww: ~₹499/month + taxes per third-party review (unconfirmed on Groww site); up to 1000 websocket subscriptions; rate limits applied per API type, figures not retrieved — [Chittorgarh Groww](https://www.chittorgarh.com/broker/groww/api-for-algo-trading-review/173/); [Groww docs](https://groww.in/trade-api/docs/python-sdk)

### Inferences
- With per-user tokens, rate limits are per user account, so a multi-user SaaS scales request budget with users; but free Fyers Standard (5,000 data calls/day, 100 symbols) is too thin for option-chain analytics per user, likely forcing Prime or Dhan data plan per user (who pays is open).
- Dhan Data plan being per-user subscription implies each user must hold it for the platform to read their data via partner token [UNCERTAIN].

### Gaps
- Instrument master/option-chain endpoint specifics for each broker not retrieved (Dhan has option chain API per above; Fyers/Angel option chain endpoints unverified).
- Angel and Groww exact limits; Fyers Prime price/eligibility.

## 4. Static IP whitelisting after SEBI/NSE retail algo framework; data-only exemption

### Takeaway
Static IP is required for order APIs (place/modify/cancel, GTT); data/market feed/historical/reports are reported as exempt at Angel, Kotak, Fyers. This is broker/exchange guidance, not explicit SEBI text.

### Cited Findings
- Angel: order placement/modify/cancel and GTT must come from whitelisted IP; other APIs like historical and market feeds do not require static IP; IPv4 only; one static IP cannot be linked to multiple accounts (raised, unanswered) — [SmartAPI forum](https://smartapi.angelone.in/smartapi/forum/post/18412)
- NSE FAQ: client static IP needed only for tech-savvy investors using API for placing orders — [NSE FAQ](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/FAQ_Retail_Algo_03112025_NSE.pdf)
- Fyers community reply: data can be fetched without static IP; orders need it — [Fyers community](https://fyers.in/community/t/sebis-new-algo-trading-rules-kick-in-on-april-1-here-is-what-changes-for-you/12267)
- Kotak Neo: only order APIs restricted to whitelisted IPs; data/reports/websocket unaffected; effective 1 April 2026 — [Kotak Neo](https://www.kotakneo.com/platform/kotak-neo-trade-api/static-ip-details/)
- Zerodha: purpose is to block unregistered money-management services placing orders for many via shared logins — [Zerodha explainer](https://zerodha.com/z-connect/business-updates/explaining-the-latest-sebi-algo-trading-regulations)
- Some blogs claim all API trading needs a static IP (commentary, conflicting) — [dev.to](https://dev.to/shaktitiwari/sebi-2026-static-ip-mandate-complete-compliance-guide-for-retail-traders-25ba)

### Inferences
- A read-only analytics SaaS (no order placement) should avoid static IP obligations, and avoids algo-provider empanelment questions. Adding order execution would trigger static IP, per-user IP issues (one IP cannot serve multiple accounts at Angel) and likely NSE/broker algo-provider registration.

### Gaps
- Primary SEBI circular text not read; Dhan/5paisa/Groww data-only static-IP treatment not verified; whether partner/platform flows have separate IP rules unknown.
