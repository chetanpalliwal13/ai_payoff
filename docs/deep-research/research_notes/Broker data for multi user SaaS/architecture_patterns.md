# Architecture patterns: multi-tenant market-data SaaS with broker-connected users (as of Dec 2026)

Scope note: ~15 tool calls. Web search was strong on Kite Connect and weak on Sensibull/Streak/Tickertape engineering blogs (none found). Several items are forum posts or blogs, flagged below.

## 1. Central shared feed vs per-user broker sessions (cost, rate limits, reliability, licensing)

### Takeaway
Broker APIs are licensed as execution APIs for the account holder, not as a redistribution feed. A central feed that shows one broker's data to many users is a licensing risk (Zerodha says so explicitly). The safest hybrid is: per-user broker sessions (the user's own key/token) for their own positions/orders AND for their own data, or a licensed exchange data vendor for any shared central feed.

### Cited Findings
- Kite staff forum posts: 3 WebSocket connections per API key, up to 3,000 instruments each, 9,000 per key; the older 1,000 figure is outdated; the limit is per API key, not per user; staff called 3 connections a recommendation that "may be blocked without intimation". Forum statements, not formal spec. — [Kite forum](https://kite.trade/forum/discussion/10382/limit-of-number-of-websockets), [forum comment](https://kite.trade/forum/discussion/comment/51588/)
- Kite REST rate limits: quote 1 req/s, historical 3 req/s, order placement and other endpoints 10 req/s; 400 orders/min, 5,000 orders/day per user/API key. — [Kite exceptions docs](https://kite.trade/docs/connect/v3/exceptions/)
- Zerodha terms: redistribution of Kite Connect data may lead to immediate termination; all end users of an API-enabled platform must be Zerodha clients. — [Kite terms](https://kite.trade/terms)
- Zerodha support FAQ: displaying/redistributing Kite Connect data on external platforms violates exchange data vending policies. — [Zerodha support](https://support.zerodha.com/category/trading-and-markets/kite-api/articles/can-i-use-historical-and-live-data-taken-from-kite-connect-api-on-other-platforms)
- Zerodha staff on forum: "A third-party app can't show our data"; public products need compliance approval; suggest an exchange-registered data vendor. — [Kite forum 9569](https://kite.trade/forum/discussion/9569/is-their-licensing-restriction-with-the-market-quote-and-historical-data-returned-by-the-api)
- Forum replies report clause restricting permanent databases/copies of content (single-user report; verify in terms). Free Personal plan has no live data or WebSocket; paid Connect plan was cited at Rs 500/month per key, but another staff reply cites Rs 2000 for historical add-on, so verify current pricing. — [Zerodha support FAQ](https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/kite-connect-api-faqs)
- NSE: real-time vendors may show 15-min-or-more delayed data on their own terminal/software without extra fee, but delivering delayed data as feeds to clients requires written consent/prior licence from NSE Data & Analytics; extra delivery channels add 50% of fixed fee; delays beyond 15 min are priced the same. Fee figures differ across NSE PDFs (Rs 1.10 lakh vs Rs 1.00 lakh per year for the 15-min tier). — [NSE 15-min delayed tariff](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Download_15mins_delayeddata_tariff.pdf), [NSE pricing file Mar 2026](https://nsearchives.nseindia.com//web/mediaattachment/2026-03/NSE_Pricing_file_-_Domestic_clients_20260309171343.pdf)
- SEBI/NSE retail algo framework (effective April 2026): individuals up to 10 orders/s need only a static IP dedicated to their API key; algo providers must partner with a broker and register with exchanges. Mostly secondary summaries; verify against circular. — [Angel One summary](https://www.angelone.in/news/market-updates/what-s-changing-in-angel-one-s-smartapi-access-from-april-1-2026), [Zerodha on NSE circular](https://zerodha.com/z-connect/general/a-comprehensive-overview-of-nses-circular-on-the-new-retail-algo-trading-framework)
- OpenAlgo (open source) is essentially single-user: separate local app session from broker session, up to 5 app sessions, one broker active per installation; tokens Fernet-encrypted. — [OpenAlgo docs](https://docs.openalgo.in/security/architecture), [session expiry design doc](https://docs.openalgo.in/developers/design-documentation/40-logout-and-session-expiry)

### Inferences
- A platform-owned single Kite session (3,000 x 3 = 9,000 instruments) is technically enough for NIFTY/BANKNIFTY/SENSEX chains but licensing-wise is the highest risk option unless the platform holds an NSE/BSE vendor agreement or a vendor feed (e.g. a licensed data vendor).
- Per-user sessions scale rate limits linearly (limits are per key/user) and keep each user's data under their own broker entitlement, but each user needs their own API key under Kite's model (an app key per user, or the platform's single Connect app with each user logging in; Kite's key-per-app plus 3-connection-per-key limit then bites on the shared key). Unverified whether one app key serving many users shares the 3-connection budget; forum says limit is per api_key.
- Recommended hybrid: (a) free tier = delayed (>=15 min) chain, which needs NSE written consent if delivered as feed to clients but not on a vendor's own display; (b) paid live tier = either licensed vendor feed centrally, or each user's own broker session feeding their own view; (c) positions/orders always per-user session.
- Obtain written compliance confirmation from the broker before launch; treat forum answers as non-binding.

### Gaps
- No official Kite doc page confirming the 3x3,000 limit was fetched (forum only).
- No primary data found on costs of licensed vendor feeds (TrueData, Global Datafeeds etc.) or on Upstox/Dhan/Angel policies; Upstox community page was blocked by a proxy.
- No Zerodha/Sensibull/Streak/Tickertape engineering posts describing multi-tenant feed design were found. Zerodha's "Scaling with common sense" exists but not read: [zerodha.tech](https://zerodha.tech/blog/scaling-with-common-sense/).

## 2. Option-chain caching across users

### Takeaway
One chain per (underlying, expiry) should be computed once and shared. Layer in-process single-flight, a Redis short-TTL snapshot, and Redis pub/sub for deltas, with snapshot-plus-sequence-number protocol over WebSocket/SSE.

### Cited Findings
- In-process coalescing yields one backend request per process; a Redis lock (SET NX) yields one worker overall; they are complementary; jittered TTLs add baseline protection. — [Upstash KB](https://upstash.com/kb/thundering-herd-problem-cache-stampede), [Redis cache stampede prevention](https://redis.antirez.com/fundamental/cache-stampede-prevention.html)
- Stale-while-revalidate with soft/hard TTL serves stale immediately while one refresh runs; unsafe for revoked tokens or sessions. — [Upstash KB](https://upstash.com/kb/thundering-herd-problem-cache-stampede)
- FastAPI provides only WebSocket transport; with multiple workers an in-memory connection manager breaks, so Redis pub/sub is the usual cross-worker fan-out layer; Redis PUBLISH fans out to every active subscriber of a channel. — [websocket.org FastAPI guide](https://websocket.org/guides/frameworks/fastapi/), [Redis pub/sub docs](https://redis.io/docs/latest/develop/use-cases/pub-sub/)
- Reference implementation: kuhl_haus market-data service bridges WebSocket to Redis, subscribing to channels on demand and serving a cached initial snapshot. — [kuhl_haus mdp](https://kuhl-haus-mdp.readthedocs.io/en/latest/_modules/kuhl_haus/mdp/components/widget_data_service.html)
- Delta updates reduce bandwidth versus publishing everything to every client. — [Diffusion](https://www.diffusiondata.com/beyond-pub-sub-why-scaling-real-time-delivery-is-harder-than-you-think/)
- Databento describes serving whole US options tick data from a single server (useful for sizing-by-design reference; not read in detail). — [Databento](https://databento.com/blog/real-time-tick-data)

### Inferences
- Instrument budget: a chain at +/-N strikes, CE+PE, is 2*(2N+1) tokens per expiry; e.g. N=30 gives 122 per expiry; 3 near expiries x 5 underlyings x 122 ~ 1,830, under one 3,000 socket. Full-strike chains plus weekly/monthly expiries across NIFTY, BANKNIFTY, SENSEX, FINNIFTY, MIDCPNIFTY will approach 3,000+; shard by underlying over the 3 sockets. (Calculation, not from a source.)
- Fit to the existing stack: put single-flight inside the service singleton around get_chain keyed by (underlying, expiry); add Redis as L2 with TTL 1-3 s for live and 15 min for free tier; keep MarketDataAdapter as the producer only; the feed worker (one process) writes to Redis and publishes; API workers only read/subscribe.
- Snapshot+delta protocol: client opens WS, server sends snapshot with seq N from Redis, then forwards deltas with seq > N; client resyncs on gap. Sequence handling is my design, not sourced.
- Because delayed data for free users is just a time-shifted cache (ring buffer of snapshots), it costs almost nothing extra.

### Gaps
- No source found on snapshot/delta sequencing or slow-consumer handling in this stack.
- No concrete figure for strikes per underlying/expiry on NSE/BSE from a primary source.

## 3. Token vault design

### Takeaway
Use envelope encryption (KMS-wrapped per-user data keys, AES-256-GCM with tenant/user bound as associated data). Never store broker passwords or TOTP seeds; store only access tokens (and refresh tokens where permitted) with expiry, and treat daily expiry as a normal state with a re-login prompt.

### Cited Findings
- Kite access_token expires at 6 AM next day (regulatory), or earlier on logout/master logout; request_token is valid a few minutes; checksum = SHA-256(api_key + request_token + api_secret); keep api_secret server-side; refresh_token only for approved platforms. — [Kite user docs](https://kite.trade/docs/connect/v3/user/)
- TokenException (403) means session expired/invalidated (including login on another Kite instance); advised: clear session and re-initiate login. — [Kite exceptions](https://kite.trade/docs/connect/v3/exceptions/)
- Envelope encryption: data key encrypts locally, KMS wraps the key; store wrapped key beside ciphertext; AES-256-GCM; do not reuse one DEK across users; random 96-bit nonce limit 2^32 per key; bind ciphertext via encryption context/AAD; use vetted SDK (Tink / AWS Encryption SDK). — [Google Cloud KMS envelope encryption](https://docs.cloud.google.com/kms/docs/data-encryption-keys), [WorkOS](https://workos.com/blog/envelope-encryption-explained)
- OpenAlgo encrypts broker tokens with Fernet; keeps app session alive after broker token lapse and prompts reconnect; a July 2026 fix stopped the daily rollover from revoking a token another device had already refreshed. — [OpenAlgo docs](https://docs.openalgo.in/security/architecture), [v2.0.1.5](https://docs.openalgo.in/change-log/release/version-2.0.1.5-released)
- Kite forum user advice: store token with Kite user ID and timestamp in Redis/Postgres; automated login (Selenium/TOTP) called "not advisable". Informal. — [Kite forum](https://kite.trade/forum/discussion/14236/handling-multiple-account-logins-and-access-token-issues-in-a-custom-webapp)

### Inferences
- Schema: broker_connections(user_id, broker, broker_user_id, ct, wrapped_dek, kek_id, issued_at, expires_at, status, last_error); expires_at computed as next 06:00 IST; a scheduler flips status to EXPIRED and notifies (email/push) before market open.
- OAuth state: sign a short-lived state cookie bound to the app user session (CSRF); PKCE is not offered by Kite (redirect flow with api_secret checksum), so state binding is the control. For brokers supporting OAuth2 use PKCE.
- Audit log: append-only table for connect/refresh/revoke/decrypt events (no token values). Revocation: call broker logout endpoint on disconnect and delete ciphertext.
- Fernet is acceptable (AES-128-CBC+HMAC) for a small deployment; KMS envelope with AES-GCM is better for per-tenant isolation. Start with a KEK from env/secret manager, design for KMS swap.

### Gaps
- No OAuth-specific refresh/rotation sources; Kite has no usable refresh token for ordinary apps.
- No evidence gathered on DPDP Act obligations for token storage.

## 4. App authentication and subscriptions

### Takeaway
Keep app identity (email/phone OTP, Google) completely separate from broker identity; entitlements (tier -> delayed/live, instrument count, WS connections, rate limits) are evaluated server-side per request. Razorpay Subscriptions supports cards, UPI Autopay and e-mandate.

### Cited Findings
- Razorpay Subscriptions supports Cards, UPI Autopay and eMandate; UPI Autopay listed with up to Rs 1,00,000 mandate-creation cap; per-debit AFA-free limit and mandate max vary by MCC. — [Razorpay supported payment methods](https://razorpay.com/docs/payments/subscriptions/supported-payment-methods?preferred-country=IN)
- Razorpay blog posts say AFA is waived for recurring debits up to Rs 15,000 (Rs 1 lakh for insurance/MF/credit-card bills); a ~Rs 20,000 daily aggregate claim is unconfirmed; blogs conflict, so check the official limits table. — [Razorpay blog](https://razorpay.com/blog/upi-autopay-vs-card-e-mandates/)
- OpenAlgo separates app session from broker session and an API-key layer, a template for two-layer auth. — [OpenAlgo API layer](https://docs.openalgo.in/developers/design-documentation/api-layer)

### Inferences
- Plan limits are far below Rs 15,000, so first and later debits are AFA-free-eligible; pre-debit notification rules apply (not verified here).
- Entitlement object in JWT claims or server lookup: {tier, live: bool, delay_s, max_ws, max_underlyings, rps}. Apply token-bucket per user in Redis; WebSocket connect checks tier. Webhook handler (idempotent, signature-verified) updates subscription state; GST invoicing via Razorpay or own invoicing (not researched).

### Gaps
- GST handling (18% on SaaS, invoice requirements), Razorpay webhook event names, and email/phone OTP provider choices were not researched.

## 5. Failure modes

### Takeaway
Design every failure as a degraded state visible in the UI: last-known snapshot with a staleness badge, rather than errors.

### Cited Findings
- TokenException on login elsewhere/logout/expiry: clear session and re-login. — [Kite exceptions](https://kite.trade/docs/connect/v3/exceptions/)
- Over-limit subscription returns an error without dropping the connection (forum). — [Kite forum](https://kite.trade/forum/discussion/comment/51588/)
- Stampede mitigation: coalescing, locks, jitter, SWR. — [Upstash KB](https://upstash.com/kb/thundering-herd-problem-cache-stampede)
- Background send tasks can leak after client disconnect. — [DEV Community FastAPI WS](https://dev.to/ayush_kumar_085a0f2c54e3f/fastapi-websockets-production-ready-setup-and-scaling-45pp)

### Inferences
- Broker outage: serve cached snapshot with `as_of` timestamp and status from MarketDataAdapter.status(); circuit-break after N failures.
- 9:15 herd: pre-warm caches at 9:00-9:14, pre-subscribe sockets, serve snapshots from Redis not broker, jitter client reconnects/backoff, cap WS connects per user.
- Noisy neighbour: per-user token buckets, bounded per-connection send queues that drop to latest snapshot for slow consumers, tier-based connection caps; one feed worker isolated from API workers.
- Token expiry mid-session: only the user's order/position calls fail; shared chain keeps flowing; show a re-login banner (daily ~6 AM expiry means pre-open re-auth reminder).

### Gaps
- No incident post-mortems from Indian broker APIs at 9:15 were found.
