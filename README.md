# QuantDrift

AI-assisted **NIFTY options payoff calculator and strategy optimizer**, with live prices from
**Interactive Brokers TWS** running on your own desktop. Decision support only: QuantDrift never
places orders.

> Options can lose much more than the premium. Every payoff, cost and margin shown is an estimate.
> Historical coverage is not a probability of profit.

## What it does

| Page | What you get |
|---|---|
| **Plan** | Tell it your range (e.g. −2% to +2%), minimum profit (₹10,000), capital and lot limits (3 per strike). A mixed-integer optimizer searches every strike, CE/PE, buy/sell and lot size across the nearest expiries and returns up to **five genuinely different, validated strategies**, ranked: best defined-risk, most capital-efficient, best balanced, closest alternative, and naked (only ever #5, clearly marked HIGH RISK). Each comes with a plain-English summary, orders table, costs, margin estimate and stress test. |
| **Static builder** | Type strikes, lots and premiums yourself (or fill Black-Scholes estimates) and get the full analysis, payoff chart and hedge ideas with no market connection. |
| **Live builder** | Option chain (bid/ask/LTP/IV/OI). Click a bid to sell, an ask to buy. Quick-start templates. Lot limit enforced as you click. Live re-evaluation. |
| **Explorer** (in every strategy) | ±15% payoff chart and slider with exact NIFTY level and %, 0.25% steps, quick points, direct level entry, zoom, recentre at the edge (original spot kept), reset, leg-by-leg contributions, expiry P&L vs. estimated MTM. |
| **History** | 10 years of NIFTY daily bars from IBKR (or your CSV) → weekly / expiry-week move distributions, percentiles (50–99), exceedance frequencies, MFE/MAE, rolling 1/3/5/10-year stats, volatility regime and suggested ranges per risk profile. |
| **Saved & compare** | Save strategies, overlay up to 3 payoffs, compare metrics, export an HTML report. |
| **Connect** | IBKR TWS connection (host, port, client id, live/delayed), MOCK and REPLAY modes, cost settings, audit log. |

## Quick start

### Option A: one command, no Docker (Windows)
1. Nothing else to install first. If you have Python 3.11+ it is used; if you only have an older Python
   (e.g. 3.8) the script downloads a private Python 3.12 into `.tools\` without touching your existing one
   (the IBKR library needs Python 3.10+). Node.js is optional: a prebuilt web app is included.
2. Unzip (right-click → **Extract All**; don't run it from inside the zip), then double-click `start-windows.bat`.
   The window stays open, shows each step, and explains any error (missing Python/Node, port in use).
3. Your browser opens http://127.0.0.1:8000. It starts in **MOCK** mode (synthetic prices).
4. Start TWS, enable the API ([docs/IBKR_SETUP.md](docs/IBKR_SETUP.md)), then **Connect → IBKR TWS → Connect**.

Linux/macOS: `./start.sh`.

### Option B: Docker Compose (PostgreSQL included)
```bash
cp backend/.env.example backend/.env      # set QD_DATA_SOURCE=ibkr if you like
docker compose up --build
# open http://127.0.0.1:8080
```
TWS runs on the host; the container reaches it at `host.docker.internal`. In TWS untick
“Allow connections from localhost only” or add the Docker address to Trusted IPs (see the setup doc).

### Developer mode (hot reload)
```bash
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt
cp .env.example .env && uvicorn app.main:app --reload            # http://127.0.0.1:8000/docs
cd frontend && npm install && npm run dev                        # http://127.0.0.1:5173
```

### Tests
```bash
cd backend && pytest -q      # 20 tests: hand-calculated payoffs, costs, limits, optimizer, history, API
cd frontend && npm test      # interpolation exactness
```

## Data modes (always labelled on screen)

| Badge | Meaning | Executable? |
|---|---|---|
| LIVE | Real-time IBKR data | Yes (bid/ask + slippage) |
| DELAYED / FROZEN | No real-time subscription, or market closed | No, indicative |
| STALE | Live feed not updated within 15 s | No, indicative |
| REPLAY | Snapshot you recorded from TWS | No |
| MOCK | Synthetic Black-Scholes prices for testing | No |

Strategies priced from LTP (no bid/ask) are always labelled INDICATIVE. LTP is never silently used as an execution price.

## Implemented vs pending

**Implemented (this release)**
- Exact expiry payoff engine (endpoints + every strike breakpoint), breakevens, max profit/loss, unlimited-risk detection
- Cost engine: brokerage per order (₹50 open + ₹50 close default), STT, NSE transaction charges, SEBI, IPFT, stamp, GST, slippage; configurable and dated
- MILP optimizer (SciPy/HiGHS) with per-instrument netting, lot limits (per instrument or per strike), legs, total lots, capital, max loss, defined-risk-only; independent re-validation of every result
- Ranking into 5 slots with diversity rules; honest “no qualifying strategy” handling
- Naked-strategy safety: loss-start levels and %, stress P&L at ±4/5/7/10/15% plus custom points, NIFTY→0 loss, unlimited upside flag, margin under ±5% moves, expiry vs. MTM
- IBKR TWS adapter (ib_async, read-only), MOCK and REPLAY adapters, WebSocket status/chain streaming, freshness and status labelling
- Historical intelligence (IBKR 10-year daily bars or CSV import), expiry-week and calendar-week conventions
- Saved strategies, compare, HTML report export, audit log, optional API token
- React + TypeScript + Tailwind UI, responsive, light/dark
- Docker Compose (PostgreSQL + Alembic) and no-Docker scripts (SQLite)

**Pending / next**
- Calendar & diagonal spreads in the optimizer (the engine already values mixed expiries with a labelled model)
- Exact broker margin (e.g. IBKR what-if margin or NSE SPAN files); today margin is a clearly labelled estimate
- Angel One SmartAPI and Zerodha adapters (interface ready in `backend/app/adapters/base.py`)
- NSE holiday calendar for mock expiries (live expiries come from IBKR)
- Order execution: intentionally absent; see [docs/COMPLIANCE.md](docs/COMPLIANCE.md)

## Docs
- [docs/IBKR_SETUP.md](docs/IBKR_SETUP.md): enabling the TWS API, ports, market-data subscriptions, troubleshooting
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): maths of the payoff engine and optimizer, ranking, UX design choices
- [docs/API.md](docs/API.md): endpoints with example requests (interactive docs at `/docs`)
- [docs/COMPLIANCE.md](docs/COMPLIANCE.md): data use, security, why execution is disabled
- [docs/schema_postgres.sql](docs/schema_postgres.sql): PostgreSQL schema generated from the Alembic migration
