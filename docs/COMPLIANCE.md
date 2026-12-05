# Data, security and compliance notes

- **No order execution.** There is no order code. The IBKR connection uses `readonly=True`. `QD_EXECUTION_ENABLED`
  only exists so the UI can show the state. Before any automated execution is added, SEBI's framework for retail
  algorithmic trading (Feb-2025 circular, phased in via exchanges/brokers) must be reviewed: broker-approved
  APIs, algo registration/IDs and order-rate limits apply.
- **Credentials.** IBKR needs none: TWS handles login. Future broker adapters (Angel One TOTP etc.) must keep
  secrets server-side only, never in the browser.
- **Network exposure.** The API and web UI bind to 127.0.0.1. If you expose them, set `QD_API_TOKEN` and use TLS.
- **Market data use.** IBKR data is for your personal use under your IBKR market-data agreement. QuantDrift stores
  history and snapshots locally and does not redistribute them. CSV imports should come from sources whose terms
  allow personal analysis (e.g. niftyindices.com downloads).
- **No fabricated data.** MOCK and SYNTHETIC data are labelled on every screen and in reports; missing quotes stay
  missing; LTP is never used as an execution price without an INDICATIVE label.
- **Audit log.** Connections, optimisations, saves, exports and setting changes are recorded (Connect page).
- **Risk disclosures.** Shown in the footer, in reports and beside every naked strategy. Historical coverage is never
  presented as a probability of profit.
- **Charges** (configurable, dated in Settings): STT 0.15% of sell-side premium from 1-Apr-2026 (Budget 2026),
  NSE options transaction charge 0.03503% (from 1-Oct-2024), SEBI ₹10/crore, stamp 0.003% on buys, GST 18%.
  Verify against your contract note; brokers differ in what they pass through.
