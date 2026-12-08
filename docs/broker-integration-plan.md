# Broker integration plan (native, read-only first)

Status: research and design only. No code written. Written after reading the OpenAlgo source as a design
reference. OpenAlgo is AGPL-3.0: we copy none of its code. We use it to learn the problems brokers pose and
re-implement from each broker's own public API documentation. Every broker detail below must be re-verified
against the official docs at implementation time.

## 1. What OpenAlgo teaches us

| Problem | OpenAlgo's answer | What we take |
|---|---|---|
| One interface, many brokers | A folder per broker with auth, orders, data, funds, symbol mapping, streaming. Duck-typed, about 10 hand-edited registration points per broker | We already have `MarketDataAdapter`. Add a registry so a broker is one folder plus one registry line |
| Every broker names instruments differently | One `symtoken` table filled daily from each broker's instrument file: canonical symbol, broker symbol, token, exchange, expiry, strike, lot size, tick size | An `instrument` table and an `InstrumentMaster` service. This is the heart of the work |
| Index vs derivative venues | `NSE_INDEX` is read as `NSE` for quotes; options live on `NFO`, and BSE options (SENSEX, BANKEX) on `BFO` | Add a venue field to `IndexSpec` |
| Daily tokens | Token per day, stored encrypted, session ends about 03:00 IST | Credential vault with `expires_at`, and a clear "log in again" state |
| Rate limits are per account, shared by every caller | One process-wide limiter per endpoint family. Angel quote about 10 req/s, history about 3 req/s, paced below the ceiling, with backoff on 403 and 429 | One limiter per broker adapter, shared by the chain, spot and ticker paths |
| Ambiguous writes | No auto-retry of an order after a transport failure | Only relevant if orders are ever added |
| Messy master files | Per-segment price scaling, series suffixes, date formats | Mapper functions with fixture tests, one per broker |

What we leave out: its REST gateway, its web UI, per-user API keys, sandbox simulator, GTT, baskets, order
endpoints. QuantDrift stays read-only.

## 2. Target architecture in QuantDrift

```
backend/app/
  adapters/
    base.py            MarketDataAdapter (exists, read-only)
    registry.py        NEW  name -> factory, capabilities, config schema
    mock.py ibkr.py replay.py   (exist)
    brokers/
      common/
        http.py        NEW  shared async client, timeouts, retry on 429/5xx only for reads
        ratelimit.py   NEW  per-adapter token bucket, one bucket per endpoint family
        vault.py       NEW  encrypted credential and token storage (Fernet)
        master.py      NEW  InstrumentMaster: download, parse, store, look up
        chain.py       NEW  build OptionChain from instruments + quote batches
      angelone/        auth.py, client.py, master_parser.py, mapper.py, adapter.py
      zerodha/ upstox/ dhan/ fyers/   same five files each, added one at a time
  db/models.py         + Instrument, BrokerCredential tables (Alembic migration)
  core/indices.py      + derivative venue per index (NFO or BFO); lot size from the master, not hard-coded
```

Rule: each broker folder contains only what is broker-specific (login call, quote call, master parser,
response mapper). Everything reusable lives in `common/`. A new broker then needs about five files and one
registry entry.

### 2.1 Adapter contract

Keep the current abstract methods. Add, with defaults so existing adapters keep working:

- `capabilities`: `{chain, spot, history, streaming}` so the UI can hide what is unavailable.
- `login_state()`: `LOGGED_OUT | LOGGED_IN | EXPIRED | NEEDS_TOTP | NEEDS_REDIRECT` plus `expires_at`.
- `begin_login(params) -> LoginStep` and `complete_login(params)`: covers a TOTP form (Angel, Shoonya style)
  and a redirect callback (Zerodha, Upstox, Fyers style). Credentials never leave the server.
- `lot_size(underlying, expiry)`: from the instrument master. `IndexSpec.lot_size` becomes a fallback only.
- `get_chain` returns `OptionChain` exactly as today. `status` is set from market hours and quote
  timestamps, never assumed `LIVE`.

### 2.2 Instrument master

`Instrument(broker, canonical_symbol, broker_symbol, token, venue, underlying, expiry, strike, right,
lot_size, tick_size, as_of)`.

- Download once a day after the broker publishes (OpenAlgo uses a cutoff time; we do the same and skip if
  already loaded today). Store in the DB, cache in memory by `(underlying, expiry)`.
- Canonical symbol follows `NIFTY25AUG2624450CE` style, but internally we key on
  `(underlying, expiry, strike, right)`, which is what the payoff engine already uses.
- Parser tests use trimmed real master files as fixtures, because format drift is the most common breakage.
- Surface lot-size changes: if the master lot size differs from `IndexSpec`, log an audit event and use the
  master value. Wrong lot sizes silently wreck payoff numbers.

### 2.3 Credentials and tokens

- `BrokerCredential(broker, kind, ciphertext, expires_at, updated_at)`. Kinds: `app_key`, `app_secret`,
  `client_id`, `access_token`, `feed_token`. TOTP codes and PINs are never stored.
- Encrypt with Fernet. Key derived (PBKDF2) from an environment secret plus a per-install salt. Add
  `cryptography` to the dependencies. Support key rotation.
- `/api/broker/status` never returns secrets. Audit login and logout through the existing `audit()`.
- Once any real credential exists, make the `X-QD-Token` header mandatory.
- Daily expiry: when `expires_at` passes, the adapter reports `UNAVAILABLE` with the reason "session
  expired, log in again". The UI shows a login prompt, not a generic error.

### 2.4 Chain building and rate limits

A chain of 40 strikes is 80 option quotes. Brokers cap quotes per request and requests per second, so:

1. Pick the strikes around the spot from the instrument master (no broker call).
2. Batch the quotes to the broker's per-request limit.
3. Pace the batches through the shared limiter.
4. Cache the chain per `(underlying, expiry)` for a few seconds. The `service()` cache with its per-key lock
   already does this, so the optimizer's multi-expiry calls cannot stampede the broker.
5. Where the broker supports streaming, subscribe to the strikes near the money and serve the chain from the
   live book. That is milestone M4, not the first one.

## 3. Angel One, read from OpenAlgo's implementation (verify against SmartAPI docs)

- Login: POST `loginByPassword` with client code, PIN and TOTP, and the app key in the `X-PrivateKey` header.
  The response gives a JWT and a feed token.
- Instruments: one large JSON file (`OpenAPIScripMaster.json`). Indices
  appear as index instruments on NSE or BSE; options are `OPTIDX` rows whose symbol ends in CE or PE. Strike
  and price scaling need care, and OpenAlgo has per-segment special cases for currency and commodity rows.
  We only need the index option rows.
- Quotes: a market-quote endpoint taking tokens grouped by exchange, up to about 50 per request, in a full
  mode that includes depth and open interest. Limit about 10 requests a second per client, so pace near 6 to
  7 a second. History is limited to about 3 a second and wants about 2.
- Streaming: SmartAPI WebSocket 2.0 using the feed token.
- Index token quirk: the index uses `NSE` for the quote call but is labelled `NSE_INDEX` in the master.

Other brokers (Zerodha, Upstox, Dhan, Fyers) follow the same five-file shape. The differences to verify, one
broker at a time: redirect versus TOTP login, quote batch size, whether the broker returns a native option
chain, and how the instrument file is published.

## 4. Milestones

| | Scope | Done when |
|---|---|---|
| M0 | `registry.py`, `common/http.py`, `ratelimit.py`, `vault.py`, DB tables and migration, `login_state` in `AdapterStatus`, mandatory API token | Existing MOCK and IBKR still work; vault round-trip and expiry tests pass |
| M1 | `InstrumentMaster` and the Angel parser, with fixture tests | Resolve any NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY option to a token; lot sizes match the master |
| M2 | `AngelOneAdapter`: login (TOTP form in the Connect page), `get_spot`, `get_expiries`, `get_chain` for NIFTY | Live NIFTY chain in Live builder and Plan, status `LIVE`, expiry handled as a clear state |
| M3 | Enable BANKNIFTY, FINNIFTY, MIDCPNIFTY, then SENSEX and BANKEX on BFO, one at a time | Each index passes a payoff-versus-broker-quote sanity check |
| M4 | Streaming for near-money strikes, header ticker from live quotes | Chain refresh without polling; reconnect and token-expiry tests |
| M5 | Second broker (Dhan or Upstox or Zerodha) using only the five-file shape | A new broker takes days, not weeks. If it does not, fix `common/` |

## 5. Tests

- Mapper and parser unit tests on recorded broker responses and master-file excerpts (no network).
- Adapter tests against a fake HTTP server that replays recorded responses, including 429, expired token,
  empty chain and partial-quote cases.
- Contract test: any adapter's chain passes the same checks (monotonic strikes, bid not above ask,
  put-call parity within a tolerance, IV in decimals).
- Never test against a live account in CI.

## 6. Risks

- Licence: do not copy OpenAlgo code. Work from broker docs.
- Broker and exchange rules on redistributing real-time data, and the API-registration rules (static IP,
  algo registration). See `docs/COMPLIANCE.md` and re-check before shipping.
- Daily token expiry breaks unattended runs. The UI must say so plainly.
- Master-file drift and wrong lot sizes. Fixture tests plus a master-versus-registry diff alert.
- Credential leakage through logs or status endpoints. Redact in the logger and test for it.
- Per-account rate limits shared with the user's other tools using the same API key.
- A multi-expiry optimizer run can spike request volume. Keep the per-key cache and limiter in the path.

## 7. If orders are ever added

Separate `ExecutionAdapter`, behind a feature flag, only after the regulatory review. It would need
idempotent client order ids, no auto-retry of ambiguous writes, per-symbol locks, pre-trade checks using the
existing cost and margin engine, a kill switch, per-order confirmation, a paper mode first, and stronger
authentication than the shared header token.

## 8. Open questions for the product owner

1. Which broker do your users hold first? That decides M2.
2. Should QuantDrift hold broker credentials at all, or should the user paste a fresh token each day?
   (Vault is cheaper to build but makes us a credential custodian.)
3. Is streaming required for launch, or is a 2 to 5 second polled chain enough?
