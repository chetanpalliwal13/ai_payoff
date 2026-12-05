# Connecting QuantDrift to Interactive Brokers TWS

QuantDrift talks to **TWS (Trader Workstation) or IB Gateway running on your PC** through the TWS API,
using the `ib_async` Python library. It connects **read-only**, so it cannot place orders, and it never
sees your IBKR password (TWS handles the login).

## 1. Enable the API in TWS
1. Log in to TWS (paper or live).
2. **File → Global Configuration → API → Settings** (on Mac: *TWS → Global Configuration*):
   - tick **Enable ActiveX and Socket Clients**
   - keep **Read-Only API** ticked (QuantDrift only reads data)
   - **Socket port**: 7497 for paper, 7496 for live (IB Gateway: 4002 paper, 4001 live)
   - **Trusted IPs**: add `127.0.0.1`
   - Docker users: either untick **Allow connections from localhost only**, or add the Docker host address
     (usually `172.17.0.1`; TWS shows a pop-up the first time; click *Accept*).
3. Click **Apply / OK**. Keep TWS open while you use QuantDrift.

## 2. Market data subscriptions (important for NSE)
Real-time NIFTY index and option quotes need the NSE subscriptions on your IBKR account
(IBKR India: *Account Management → Settings → Market Data Subscriptions*):
- **NSE Futures and Options Segment (F&O) Level I** for option bid/ask/last
- **NSE Capital Market Segment Level I** is useful for the index/equities

IBKR India lists these as free; check the current fee in your account
([IBKR India market data page](https://www.interactivebrokers.com/ibis/marketData.php)).
Without a subscription TWS returns errors 354 / 10089 / 10167 and QuantDrift shows **DELAYED** or **NO DATA**.
Strategies built on delayed data are labelled **INDICATIVE** and never “executable”.

Accounts outside IBKR India may not have access to NSE derivatives data at all. If the chain stays empty,
check the TWS messages shown on the **Connect** page.

## 3. Connect from QuantDrift
Open **Connect → IBKR TWS**, check host `127.0.0.1`, port and a **client id** that no other API app uses
(default 17), choose **Live** data, click **Connect**. The header badge should turn **LIVE** with the NIFTY level.

Or set it permanently in `backend/.env`:
```
QD_DATA_SOURCE=ibkr
QD_IBKR_PORT=7497
QD_IBKR_CLIENT_ID=17
```

## 4. How contracts are found
- Index: `Index("NIFTY50", "NSE", "INR")` (override with `QD_IBKR_INDEX_SYMBOL` if your TWS uses another symbol;
  search “NIFTY” in TWS to confirm).
- Options: `reqSecDefOptParams` on the index returns every NSE option series; each expiry keeps its own
  `tradingClass` and multiplier, so weekly and monthly series both work. Force one with `QD_IBKR_TRADING_CLASS`.
- Lot size: IBKR's contract multiplier is used when it is a lot size; otherwise `QD_LOT_SIZE` (65 from 30-Dec-2025).

## 5. Market-data line limit
IBKR allows ~100 simultaneous market-data lines by default. QuantDrift streams one expiry at a time,
**±24 strikes around ATM × CE/PE + the index = 97 lines**. Switching expiry cancels the previous lines first.
If you see error 101, lower `QD_IBKR_STRIKES_EACH_SIDE`. The optimizer fetches the selected expiries one after
another, so each chain carries its own timestamp.

## 6. Weekends and testing
- **Record snapshot for replay** (Connect page) saves the current chains to `backend/data/replay_snapshot.json`.
  Choose **Replay** later to analyse the same prices offline; everything is labelled REPLAY.
- **Mock** mode runs without TWS on synthetic data, labelled MOCK.

## Troubleshooting
| Symptom | Fix |
|---|---|
| “Could not connect to TWS” | TWS running? API enabled? Port matches paper/live? Client id not in use? |
| Connected, no NIFTY price | Market-data subscription missing, or try data type *Delayed* to test |
| Error 200 for options | Symbol / trading class mismatch; check `QD_IBKR_INDEX_SYMBOL`, leave `QD_IBKR_TRADING_CLASS` blank |
| Error 101 | Too many lines; reduce `QD_IBKR_STRIKES_EACH_SIDE` or close other API apps |
| Works natively, not in Docker | TWS Trusted IPs / “localhost only” setting (step 1) |
