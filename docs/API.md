# QuantDrift API

Base URL `http://127.0.0.1:8000`. Interactive OpenAPI docs: `/docs`. If `QD_API_TOKEN` is set, send `X-QD-Token`.

| Method | Path | Purpose |
|---|---|---|
| GET | /api/health | Liveness, execution flag, disclaimer |
| GET | /api/meta | Lot size, strike step, cost settings |
| GET | /api/broker/status | Adapter, connection, data status, spot, TWS messages |
| POST | /api/broker/connect | `{"adapter":"ibkr","ibkr_port":7497,"ibkr_client_id":17,"ibkr_market_data_type":1}` |
| POST | /api/broker/disconnect | |
| GET | /api/market/spot | NIFTY spot with status and timestamp |
| GET | /api/market/expiries | Upcoming expiries |
| GET | /api/market/chain?expiry=YYYY-MM-DD | Option chain (bid/ask/LTP/IV/OI, per-quote status) |
| POST | /api/market/record | Save a replay snapshot |
| WS | /ws/market?expiry=YYYY-MM-DD | Status every 1 s, chain every 2 s |
| POST | /api/strategy/evaluate | Price legs from the chain and analyse |
| POST | /api/payoff/curve | Payoff curve for the ±15% explorer |
| POST | /api/optimize | Find up to 5 ranked strategies |
| GET/POST | /api/strategies | List / save |
| GET/DELETE | /api/strategies/{id} | |
| POST | /api/strategies/compare | `{"ids":[1,2]}` |
| POST | /api/report | HTML report from an analysis |
| POST | /api/history/fetch?years=10 | Daily bars from the active adapter (IBKR) |
| POST | /api/history/import-csv | `{"csv":"Date,Open,High,Low,Close\n..."}` |
| GET | /api/history/stats?convention=expiry | Weekly statistics |
| GET/PUT | /api/settings/costs | Cost configuration |
| GET | /api/audit | Audit log |

## Examples

Optimise with the spec's default configuration:
```bash
curl -X POST localhost:8000/api/optimize -H 'content-type: application/json' -d '{
  "down_pct": -2, "up_pct": 2, "target_profit": 10000, "capital": 500000,
  "max_lots_per_strike": 3, "max_legs": 4, "auto_expiries": 3
}'
```
Response (abridged):
```json
{"found_qualifying": true,
 "slots": [{"rank": 1, "title": "Best defined-risk", "strategy": {"name": "Iron condor",
   "min_profit_in_range": 10612.0, "max_loss": -30537.0, "meets_target": true, "naked": false,
   "legs": [{"side":"BUY","lots":2,"strike":25150,"right":"P","entry_price":34.45,"price_basis":"BID_ASK"}],
   "validation": {"engine_min_profit": 10612.0, "optimizer_min_profit": 10612.0, "consistent": true}}},
   {"rank": 5, "title": "Naked / uncovered - HIGH RISK", "strategy": null,
    "empty_reason": "No uncovered strategy meets the target within your capital/limits."}],
 "stats": {"candidates_validated": 15, "milp_solves": 30, "seconds": 6.1}}
```

Evaluate a hand-built strategy (prices from the live chain; add `"price"` to override, labelled MANUAL):
```bash
curl -X POST localhost:8000/api/strategy/evaluate -H 'content-type: application/json' -d '{
  "legs": [{"expiry":"2026-12-08","strike":26300,"right":"C","lots":-2},
           {"expiry":"2026-12-08","strike":26500,"right":"C","lots":2}],
  "down_pct": -2, "up_pct": 2, "target_profit": 5000, "max_lots_per_strike": 3}'
```
A duplicate instrument or a lot count above the limit returns **422** with the reason.
