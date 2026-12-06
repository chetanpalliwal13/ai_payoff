"""QuantDrift API (FastAPI)."""
from __future__ import annotations

import asyncio
import html
import io
import logging
from pathlib import Path
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from typing import Literal

import pandas as pd
from fastapi import Depends, FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import delete, select

from app.adapters.replay import record_snapshot
from app.core.config import get_settings
from app.core.models import CostConfig, Leg, PriceBasis
from app.db.models import AuditLog, HistoricalBar, SavedStrategy
from app.db.session import SessionLocal, init_db
from app.engine.analysis import analyze
from app.engine.bs import bs_price
from app.engine.hedge import suggest_hedges
from app.engine.repair import suggest_repairs
from app.engine.costs import execution_price
from app.engine.optimizer import RISK_PROFILES, OptimizeRequest, optimize
from app.engine.payoff import IST, PayoffEngine, StrategyError, stress_levels, validate_legs, years_to_expiry
from app.history.stats import full_report
from app.services import audit, get_costs, save_costs, service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
settings = get_settings()

DISCLAIMER = ("QuantDrift is a decision-support and education tool. It does not place orders and does not give "
              "investment advice. Options trading involves substantial risk of loss; SEBI studies show most "
              "individual F&O traders lose money. Payoffs, costs and margins are estimates; verify with your broker.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    st = await service().adapter.connect()
    logging.getLogger("quantdrift").info("data source %s: %s", service().adapter.name, st.message)
    yield
    await service().adapter.disconnect()


app = FastAPI(title="QuantDrift API", version="0.1.0", lifespan=lifespan,
              description="NIFTY options payoff engine, optimizer and market data (read-only).")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_methods=["*"], allow_headers=["*"])


async def require_token(request: Request):
    if settings.api_token and request.headers.get("X-QD-Token") != settings.api_token:
        raise HTTPException(401, "Missing or invalid X-QD-Token")


@app.exception_handler(StrategyError)
async def _strategy_error(_: Request, exc: StrategyError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


api = Depends(require_token)


# ---------------------------------------------------------------- system
@app.get("/api/health")
async def health():
    return {"ok": True, "app": settings.app_name, "execution_enabled": settings.execution_enabled,
            "time": datetime.now(IST).isoformat(), "disclaimer": DISCLAIMER}


@app.get("/api/meta", dependencies=[api])
async def meta():
    return {"lot_size": service().lot_size, "strike_step": settings.strike_step, "risk_profiles": RISK_PROFILES,
            "data_source": service().adapter.name, "execution_enabled": settings.execution_enabled,
            "disclaimer": DISCLAIMER, "costs": get_costs().model_dump()}


# ---------------------------------------------------------------- broker / data source
class ConnectIn(BaseModel):
    adapter: Literal["mock", "ibkr", "replay", "angelone"] = "ibkr"
    ibkr_host: str | None = None
    ibkr_port: int | None = None
    ibkr_client_id: int | None = None
    ibkr_market_data_type: int | None = Field(None, ge=1, le=4)


@app.get("/api/broker/status", dependencies=[api])
async def broker_status():
    return await service().adapter.status()


@app.post("/api/broker/connect", dependencies=[api])
async def broker_connect(body: ConnectIn):
    return await service().switch(body.adapter, body.model_dump(exclude={"adapter"}))


@app.post("/api/broker/disconnect", dependencies=[api])
async def broker_disconnect():
    await service().disconnect()
    return await service().adapter.status()


# ---------------------------------------------------------------- market data
@app.get("/api/market/spot", dependencies=[api])
async def market_spot():
    px, st, ts = await service().adapter.get_spot()
    return {"spot": px, "status": st, "updated_at": ts}


@app.get("/api/market/expiries", dependencies=[api])
async def market_expiries():
    return {"expiries": await service().adapter.get_expiries()}


@app.get("/api/market/chain", dependencies=[api])
async def market_chain(expiry: date):
    try:
        return await service().chain(expiry)
    except (ValueError, ConnectionError, NotImplementedError) as e:
        raise HTTPException(409, str(e)) from e


@app.post("/api/market/record", dependencies=[api])
async def market_record(expiries: int = 3):
    svc = service()
    exps = (await svc.adapter.get_expiries())[:expiries]
    chains = list((await svc.chains(exps)).values())
    px, _, _ = await svc.adapter.get_spot()
    res = record_snapshot(settings.replay_file, svc.adapter.name, px, chains)
    audit("market.record", **res)
    return res


@app.websocket("/ws/market")
async def ws_market(ws: WebSocket, expiry: str | None = None, token: str | None = None):
    if settings.api_token and token != settings.api_token:
        await ws.close(code=4401)
        return
    await ws.accept()
    tick = 0
    chain_task: asyncio.Task | None = None
    last_chain: dict | None = None
    last_err: str | None = None

    async def fetch_chain():
        nonlocal last_chain, last_err
        try:
            ch = await service().chain(date.fromisoformat(expiry))
            last_chain, last_err = ch.model_dump(mode="json"), None
        except Exception as e:  # noqa: BLE001
            last_err = str(e) or e.__class__.__name__

    try:
        while True:
            st = await service().adapter.status()
            msg = {"type": "status", "status": st.model_dump(mode="json")}
            if expiry:
                # chain loads in the background so status keeps flowing while TWS (re)subscribes an expiry
                if (chain_task is None or chain_task.done()) and tick % 2 == 0:
                    chain_task = asyncio.create_task(fetch_chain())
                if last_chain is not None:
                    msg["chain"], last_chain = last_chain, None
                if last_err:
                    msg["chain_error"] = last_err
            await ws.send_json(msg)
            tick += 1
            await asyncio.sleep(1.0)
    except (WebSocketDisconnect, RuntimeError):
        return
    finally:
        if chain_task and not chain_task.done():
            chain_task.cancel()


# ---------------------------------------------------------------- strategy evaluation
class LegIn(BaseModel):
    expiry: date
    strike: float
    right: Literal["C", "P"]
    lots: int
    price: float | None = None          # manual override (labelled MANUAL / indicative)


class EvaluateIn(BaseModel):
    legs: list[LegIn]
    down_pct: float = -2.0
    up_pct: float = 2.0
    target_profit: float | None = None
    reference_spot: float | None = None
    max_lots_per_strike: int | None = None
    limit_scope: str = "instrument"
    stress_points: list[float] = Field(default_factory=list)
    costs: CostConfig | None = None
    light: bool = False     # background scoring: cached prices only, no hedge/repair search, never touches the live feed


async def _price_legs(legs_in: list[LegIn], costs: CostConfig, cache_only: bool = False) -> tuple[list[Leg], list[str]]:
    svc = service()
    legs, notes = [], []
    for li in legs_in:
        q = None
        try:
            if cache_only:
                hit = svc._cache.get(li.expiry)
                ch = hit[0] if hit else None
            else:
                ch = await svc.chain(li.expiry, max_age=5.0)
            q = next((x for x in ch.quotes if x.strike == li.strike and x.right == li.right), None) if ch else None
        except Exception as e:  # noqa: BLE001
            notes.append(f"Could not load chain for {li.expiry}: {e}")
        if li.price is not None:
            px, basis = li.price, PriceBasis.MANUAL
        else:
            p, b = (execution_price(li.lots, q.bid, q.ask, q.ltp, costs.slippage_per_unit) if q else (None, None))
            if p is None:
                # Strike outside the streamed chain (or no usable quote): price with Black-Scholes, labelled MODEL,
                # instead of failing the whole analysis (e.g. a hedge leg mapped from a suggestion).
                spot_px = (await svc.adapter.get_spot())[0]
                if not spot_px:
                    raise HTTPException(409, f"No quote for {li.strike:g} {li.right}E {li.expiry}; enter a manual price.")
                ivs = [x.iv for x in (svc._cache.get(li.expiry)[0].quotes if svc._cache.get(li.expiry) else []) if x.iv]
                iv_ = float(sum(ivs) / len(ivs)) / (100.0 if ivs and sum(ivs) / len(ivs) > 3 else 1.0) if ivs else 0.13
                mp = float(bs_price(spot_px, li.strike, years_to_expiry(li.expiry), settings.risk_free_rate, iv_, li.right))
                mp = max(0.05, mp + (costs.slippage_per_unit if li.lots > 0 else -costs.slippage_per_unit))
                px, basis = round(mp, 2), PriceBasis.MODEL
                notes.append(f"{li.strike:g} {li.right}E is not in the live chain: priced by Black-Scholes model "
                             "(INDICATIVE). Enter a manual price to override.")
            else:
                px, basis = p, PriceBasis(b)
                if basis != PriceBasis.BID_ASK:
                    notes.append(f"{li.strike:g} {li.right}E priced from LTP (no bid/ask): INDICATIVE.")
        legs.append(Leg(expiry=li.expiry, strike=li.strike, right=li.right, lots=li.lots, entry_price=px,
                        price_basis=basis, iv=q.iv if q else None, quote_bid=q.bid if q else None,
                        quote_ask=q.ask if q else None, quote_ltp=q.ltp if q else None))
    return legs, notes


@app.post("/api/strategy/evaluate", dependencies=[api])
async def strategy_evaluate(body: EvaluateIn):
    costs = body.costs or get_costs()
    legs, notes = await _price_legs(body.legs, costs, cache_only=body.light)
    validate_legs(legs, body.max_lots_per_strike, body.limit_scope)
    px, st, _ = await service().adapter.get_spot()
    ref = body.reference_spot or px
    if not ref:
        raise HTTPException(409, "No reference spot available; enter one.")
    eng = PayoffEngine(legs, service().lot_size, costs, ref, settings.risk_free_rate)
    a = analyze(eng, ref, body.down_pct, body.up_pct, body.target_profit, body.stress_points, st.value)
    a["notes"] = notes
    a["priced_legs"] = [l.model_dump(mode="json") for l in legs]
    svc = service()
    if body.light:
        return a

    def quote(expiry, strike, right):
        hit = svc._cache.get(expiry)
        q = next((x for x in hit[0].quotes if x.strike == strike and x.right == right), None) if hit else None
        return execution_price(+1, q.bid, q.ask, q.ltp, costs.slippage_per_unit) if q else None

    a["hedges"] = suggest_hedges(legs, svc.lot_size, costs, ref, body.down_pct, body.up_pct, quote,
                                 body.max_lots_per_strike or 3)

    def side_quote(expiry, strike, right, sign):
        hit = svc._cache.get(expiry)
        q = next((x for x in hit[0].quotes if x.strike == strike and x.right == right), None) if hit else None
        return execution_price(sign, q.bid, q.ask, q.ltp, costs.slippage_per_unit) if q else None

    a["repairs"] = suggest_repairs(legs, svc.lot_size, costs, ref, body.down_pct, body.up_pct, body.target_profit,
                                   side_quote if svc._cache.get(min(l.expiry for l in legs)) else None,
                                   body.max_lots_per_strike or 3, levels=stress_levels(body.down_pct, body.up_pct, body.stress_points))
    return a


class StaticIn(BaseModel):
    """Static builder: every leg carries the premium you typed. No market data is used."""
    legs: list[Leg]
    reference_spot: float = Field(gt=0)
    lot_size: int = Field(65, ge=1)
    down_pct: float = -2.0
    up_pct: float = 2.0
    target_profit: float | None = None
    max_lots_per_strike: int | None = None
    stress_points: list[float] = Field(default_factory=list)
    costs: CostConfig | None = None
    light: bool = False     # background scoring: skip the hedge / repair search


@app.post("/api/strategy/analyze", dependencies=[api])
async def strategy_analyze_static(body: StaticIn):
    costs = body.costs or get_costs()
    legs = [l.model_copy(update={"price_basis": PriceBasis.MANUAL}) for l in body.legs]
    validate_legs(legs, body.max_lots_per_strike)
    eng = PayoffEngine(legs, body.lot_size, costs, body.reference_spot, settings.risk_free_rate)
    a = analyze(eng, body.reference_spot, body.down_pct, body.up_pct, body.target_profit, body.stress_points, "MANUAL")
    a["priced_legs"] = [l.model_dump(mode="json") for l in legs]
    if body.light:
        return a
    a["hedges"] = suggest_hedges(legs, body.lot_size, costs, body.reference_spot, body.down_pct, body.up_pct, None,
                                 body.max_lots_per_strike or 3)
    a["repairs"] = suggest_repairs(legs, body.lot_size, costs, body.reference_spot, body.down_pct, body.up_pct,
                                   body.target_profit, None, body.max_lots_per_strike or 3,
                                   levels=stress_levels(body.down_pct, body.up_pct, body.stress_points))
    return a


class CurveIn(BaseModel):
    legs: list[Leg]
    reference_spot: float
    center: float | None = None
    window_pct: float = Field(15.0, gt=0, le=50)
    step_pct: float = Field(0.25, gt=0, le=5)
    include_mtm: bool = True
    mtm_days_forward: float = 0.0
    lot_size: int | None = None
    costs: CostConfig | None = None


@app.post("/api/payoff/curve", dependencies=[api])
async def payoff_curve(body: CurveIn):
    eng = PayoffEngine(body.legs, body.lot_size or service().lot_size, body.costs or get_costs(), body.reference_spot,
                       settings.risk_free_rate)
    at = datetime.now(IST) + timedelta(days=body.mtm_days_forward)
    c = eng.curve(body.center or body.reference_spot, body.window_pct, body.step_pct, body.include_mtm, at)
    c["reference_spot"] = body.reference_spot
    c["center"] = body.center or body.reference_spot
    ext = eng.extremes()
    c["max_profit"], c["max_loss"] = ext["max_profit"], ext["max_loss"]
    c["max_profit_unlimited"], c["max_loss_unlimited"] = ext["max_profit_unlimited"], ext["max_loss_unlimited"]
    return c


# ---------------------------------------------------------------- optimizer
@app.post("/api/optimize", dependencies=[api])
async def run_optimize(req: OptimizeRequest):
    svc = service()
    px, st, ts = await svc.adapter.get_spot()
    if not px:
        raise HTTPException(409, "No NIFTY spot price available. Check the data connection.")
    if req.costs == CostConfig():
        req.costs = get_costs()
    exps = req.expiries or (await svc.adapter.get_expiries())[: req.auto_expiries]
    try:
        chains = await svc.chains(exps)
    except (ValueError, ConnectionError, NotImplementedError) as e:
        raise HTTPException(409, str(e)) from e
    statuses = {c.status for c in chains.values()}
    data_status = "/".join(sorted(s.value for s in statuses)) or st.value
    res = await asyncio.to_thread(optimize, chains, px, req, svc.lot_size, data_status)
    res["reference_spot"] = px
    res["spot_status"] = st
    res["spot_updated_at"] = ts
    res["data_status"] = sorted(s.value for s in statuses)
    res["chain_as_of"] = {str(e): c.as_of.isoformat() for e, c in chains.items()}
    res["request"] = req.model_dump(mode="json")
    res["disclaimer"] = DISCLAIMER
    audit("optimize", request=req.model_dump(mode="json"), spot=px, found=res["found_qualifying"],
          stats=res["stats"])
    return res


# ---------------------------------------------------------------- saved strategies
class SaveIn(BaseModel):
    name: str
    legs: list[Leg]
    reference_spot: float
    down_pct: float = -2.0
    up_pct: float = 2.0
    target_profit: float | None = None
    notes: str | None = None


@app.get("/api/strategies", dependencies=[api])
async def list_strategies():
    with SessionLocal() as s:
        rows = s.scalars(select(SavedStrategy).order_by(SavedStrategy.created_at.desc())).all()
        return [{"id": r.id, "name": r.name, "created_at": r.created_at, "reference_spot": r.reference_spot,
                 "data_source": r.data_source, "summary": r.analysis.get("summary"),
                 "strategy_name": r.analysis.get("name"), "min_profit_in_range": r.analysis.get("min_profit_in_range"),
                 "max_loss": r.analysis.get("max_loss"), "naked": r.analysis.get("naked")} for r in rows]


@app.post("/api/strategies", dependencies=[api])
async def save_strategy(body: SaveIn):
    costs = get_costs()
    eng = PayoffEngine(body.legs, service().lot_size, costs, body.reference_spot, settings.risk_free_rate)
    a = analyze(eng, body.reference_spot, body.down_pct, body.up_pct, body.target_profit)
    with SessionLocal() as s:
        row = SavedStrategy(name=body.name, reference_spot=body.reference_spot, data_source=service().adapter.name,
                            payload=body.model_dump(mode="json") | {"costs": costs.model_dump(), "lot_size": service().lot_size},
                            analysis=a, notes=body.notes)
        s.add(row)
        s.commit()
        audit("strategy.save", id=row.id, name=row.name)
        return {"id": row.id}


@app.get("/api/strategies/{sid}", dependencies=[api])
async def get_strategy(sid: int):
    with SessionLocal() as s:
        r = s.get(SavedStrategy, sid)
        if not r:
            raise HTTPException(404, "Not found")
        return {"id": r.id, "name": r.name, "created_at": r.created_at, "payload": r.payload, "analysis": r.analysis,
                "notes": r.notes}


@app.delete("/api/strategies/{sid}", dependencies=[api])
async def delete_strategy(sid: int):
    with SessionLocal() as s:
        s.execute(delete(SavedStrategy).where(SavedStrategy.id == sid))
        s.commit()
    audit("strategy.delete", id=sid)
    return {"ok": True}


class CompareIn(BaseModel):
    ids: list[int]
    window_pct: float = 15.0


@app.post("/api/strategies/compare", dependencies=[api])
async def compare(body: CompareIn):
    out = []
    with SessionLocal() as s:
        rows = [s.get(SavedStrategy, i) for i in body.ids]
    rows = [r for r in rows if r]
    if not rows:
        raise HTTPException(404, "No strategies")
    ref = rows[0].reference_spot
    for r in rows:
        p = r.payload
        legs = [Leg.model_validate(l) for l in p["legs"]]
        eng = PayoffEngine(legs, p.get("lot_size", service().lot_size), CostConfig.model_validate(p["costs"]),
                           r.reference_spot, settings.risk_free_rate)
        out.append({"id": r.id, "name": r.name, "analysis": r.analysis,
                    "curve": eng.curve(ref, body.window_pct, 0.25, include_mtm=False)})
    return {"reference_spot": ref, "items": out}


# ---------------------------------------------------------------- report export
class ReportIn(BaseModel):
    analysis: dict
    title: str = "QuantDrift strategy report"


@app.post("/api/report", dependencies=[api], response_class=HTMLResponse)
async def report(body: ReportIn):
    a = body.analysis
    e = html.escape

    def inr(x):
        return "-" if x is None else f"&#8377;{x:,.0f}"

    rows = "".join(
        f"<tr><td>{e(l['side'])}</td><td>{l['lots']}</td><td>{l['quantity']}</td><td>{e(l['expiry'])}</td>"
        f"<td>{l['strike']:g} {e(l['right'])}E</td><td>{l.get('bid') or '-'}</td><td>{l.get('ask') or '-'}</td>"
        f"<td>{l['entry_price']:.2f}</td><td>{e(l['price_basis'])}</td></tr>" for l in a["legs"])
    stress = "".join(f"<tr><td>{s['pct']:+g}%</td><td>{s['nifty']:,.0f}</td><td>{inr(s['expiry_pnl'])}</td>"
                     f"<td>{inr(s['mtm_now_pnl'])}</td></tr>" for s in a.get("stress", []))
    warn = (f"<div class='warn'><b>HIGH RISK - UNCOVERED.</b> {e(a['naked_safety']['warning'])}</div>"
            if a.get("naked") else "")
    doc = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>{e(body.title)}</title>
<style>body{{font-family:system-ui,Segoe UI,sans-serif;max-width:900px;margin:24px auto;color:#191919}}
table{{border-collapse:collapse;width:100%;margin:8px 0 20px}}td,th{{border-bottom:1px solid #e7e7e7;padding:6px;text-align:left;font-variant-numeric:tabular-nums}}
.warn{{border:2px solid #dc3c3d;padding:10px;margin:12px 0}}.muted{{color:#666}}</style></head><body>
<h1>{e(body.title)}</h1><p class="muted">Generated {datetime.now(IST):%d %b %Y %H:%M} IST &middot; data: {e(str(a.get('data_status')))} &middot; pricing: {e(a.get('pricing_label',''))}</p>
<h2>{e(a['name'])} &middot; {e(a['risk_label'])}</h2><p>{e(a['summary'])}</p>{warn}
<table><tr><th>Reference NIFTY</th><td>{a['reference_spot']:,.2f}</td><th>Range</th><td>{a['range']['low']:,.0f} - {a['range']['high']:,.0f}</td></tr>
<tr><th>Min profit in range</th><td>{inr(a['min_profit_in_range'])}</td><th>Net premium</th><td>{inr(a['net_premium'])}</td></tr>
<tr><th>Max profit</th><td>{'Unlimited' if a['max_profit_unlimited'] else inr(a['max_profit'])}</td><th>Max loss</th><td>{'Unlimited' if a['max_loss_unlimited'] else inr(a['max_loss'])}</td></tr>
<tr><th>Breakevens</th><td colspan=3>{', '.join(f"{b['level']:,.0f} ({b['pct']:+.2f}%)" for b in a['breakevens']) or 'none'}</td></tr>
<tr><th>Margin (estimate)</th><td colspan=3>{inr(a['margin']['estimate'])} &middot; {e(a['margin']['method'])}</td></tr>
<tr><th>Costs</th><td colspan=3>{a['costs']['orders']} orders, brokerage {inr(a['costs']['brokerage_total'])}, entry charges {inr(a['costs']['entry']['total'])}</td></tr></table>
<h3>Orders (manual execution)</h3><table><tr><th>Side</th><th>Lots</th><th>Qty</th><th>Expiry</th><th>Contract</th><th>Bid</th><th>Ask</th><th>Price used</th><th>Basis</th></tr>{rows}</table>
<h3>Stress test</h3><table><tr><th>Move</th><th>NIFTY</th><th>Expiry P&amp;L</th><th>MTM if today (est.)</th></tr>{stress}</table>
<p class="muted">{e(DISCLAIMER)}</p></body></html>"""
    audit("report.export", name=a.get("name"))
    return HTMLResponse(doc, headers={"Content-Disposition": 'attachment; filename="quantdrift-report.html"'})


# ---------------------------------------------------------------- history
def _store_bars(symbol: str, bars: list[dict], source: str) -> int:
    with SessionLocal() as s:
        s.execute(delete(HistoricalBar).where(HistoricalBar.symbol == symbol))
        for b in bars:
            s.add(HistoricalBar(symbol=symbol, date=b["date"], open=b["open"], high=b["high"], low=b["low"],
                                close=b["close"], source=source))
        s.commit()
    return len(bars)


@app.post("/api/history/fetch", dependencies=[api])
async def history_fetch(years: int = Query(10, ge=1, le=20)):
    svc = service()
    bars, source = await svc.adapter.get_history(years)
    if not bars:
        raise HTTPException(409, source)
    symbol = "NIFTY50" if svc.adapter.name == "ibkr" else "NIFTY50_SYNTHETIC"
    n = _store_bars(symbol, [b.model_dump() for b in bars], source)
    audit("history.fetch", symbol=symbol, bars=n, source=source)
    return {"symbol": symbol, "bars": n, "source": source}


class CsvIn(BaseModel):
    csv: str
    source: str = "CSV import (user-supplied, e.g. NSE Indices historical data download)"


@app.post("/api/history/import-csv", dependencies=[api])
async def history_import(body: CsvIn):
    df = pd.read_csv(io.StringIO(body.csv))
    df.columns = [c.strip().lower().replace("shares traded", "volume") for c in df.columns]
    need = {"date", "open", "high", "low", "close"}
    if not need <= set(df.columns):
        raise HTTPException(422, f"CSV needs columns {sorted(need)}; got {list(df.columns)}")
    df["date"] = pd.to_datetime(df["date"].astype(str).str.strip(), dayfirst=True, format="mixed").dt.date
    for c in ("open", "high", "low", "close"):
        df[c] = pd.to_numeric(df[c].astype(str).str.replace(",", "").str.strip(), errors="coerce")
    df = df.dropna(subset=["open", "high", "low", "close"])
    n = _store_bars("NIFTY50_CSV", df[["date", "open", "high", "low", "close"]].to_dict("records"), body.source)
    audit("history.import_csv", bars=n)
    return {"symbol": "NIFTY50_CSV", "bars": n}


@app.get("/api/history/stats", dependencies=[api])
async def history_stats(symbol: str | None = None, convention: Literal["expiry", "calendar"] = "expiry",
                        anchor_weekday: int = Query(1, ge=0, le=4)):
    with SessionLocal() as s:
        symbols = [symbol] if symbol else ["NIFTY50", "NIFTY50_CSV", "NIFTY50_SYNTHETIC"]
        for sym in symbols:
            rows = s.scalars(select(HistoricalBar).where(HistoricalBar.symbol == sym).order_by(HistoricalBar.date)).all()
            if rows:
                break
    if not rows:
        return {"available": False, "reason": "No historical data loaded yet. Fetch it from IBKR (needs TWS) or "
                                              "import a CSV downloaded from niftyindices.com."}
    df = pd.DataFrame([{"date": r.date, "open": r.open, "high": r.high, "low": r.low, "close": r.close} for r in rows])
    rep = full_report(df, rows[0].source, convention, anchor_weekday)
    rep["symbol"] = sym
    rep["synthetic"] = sym.endswith("SYNTHETIC")
    return rep


# ---------------------------------------------------------------- settings & audit
@app.get("/api/settings/costs", dependencies=[api])
async def costs_get():
    return get_costs()


@app.put("/api/settings/costs", dependencies=[api])
async def costs_put(c: CostConfig):
    audit("settings.costs", **c.model_dump())
    return save_costs(c)


@app.get("/api/audit", dependencies=[api])
async def audit_list(limit: int = 100):
    with SessionLocal() as s:
        rows = s.scalars(select(AuditLog).order_by(AuditLog.at.desc()).limit(limit)).all()
        return [{"at": r.at, "event": r.event, "detail": r.detail} for r in rows]


# ---------------------------------------------------------------- single-process mode (no Docker)
# If the frontend has been built (frontend/dist), serve it from the API so one command runs everything.
_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _DIST.exists():
    app.mount("/", StaticFiles(directory=_DIST, html=True), name="web")
