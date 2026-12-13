"""Runtime services: active market-data adapter, chain cache, audit, cost settings."""
from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime

from app.adapters.angelone import AngelOneAdapter
from app.adapters.base import AdapterStatus, MarketDataAdapter
from app.adapters.ibkr import IBKRAdapter
from app.adapters.mock import MockAdapter
from app.adapters.replay import ReplayAdapter
from app.core.config import Settings, get_settings
from app.core.indices import get_index
from app.core.models import CostConfig, DataStatus, OptionChain
from app.db.models import AuditLog, Setting
from app.db.session import SessionLocal
from app.engine.payoff import IST

log = logging.getLogger("quantdrift")


def audit(event: str, **detail) -> None:
    try:
        with SessionLocal() as s:
            s.add(AuditLog(event=event, detail=_jsonable(detail)))
            s.commit()
    except Exception as e:  # noqa: BLE001 - audit must never break a request
        log.warning("audit failed: %s", e)


def _jsonable(x):
    if isinstance(x, dict):
        return {k: _jsonable(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_jsonable(v) for v in x]
    if isinstance(x, (date, datetime)):
        return x.isoformat()
    return x


def get_costs() -> CostConfig:
    with SessionLocal() as s:
        row = s.get(Setting, "costs")
        return CostConfig.model_validate(row.value) if row else CostConfig()


def save_costs(c: CostConfig) -> CostConfig:
    with SessionLocal() as s:
        row = s.get(Setting, "costs")
        if row:
            row.value = c.model_dump()
        else:
            s.add(Setting(key="costs", value=c.model_dump()))
        s.commit()
    return c


class MarketService:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.adapter: MarketDataAdapter = self._make(settings.data_source, settings)
        self._cache: dict[tuple[str, date], tuple[OptionChain, float]] = {}
        self._locks: dict[tuple[str, date], asyncio.Lock] = {}
        self._lock = asyncio.Lock()

    @staticmethod
    def _make(source: str, s: Settings) -> MarketDataAdapter:
        if source == "ibkr":
            return IBKRAdapter(s)
        if source == "replay":
            return ReplayAdapter(s.replay_file)
        if source == "angelone":
            return AngelOneAdapter()
        return MockAdapter(spot=s.mock_spot, lot_size=s.lot_size, seed=s.mock_seed, step=s.strike_step,
                           r=s.risk_free_rate)

    @property
    def lot_size(self) -> int:
        return getattr(self.adapter, "lot_size", self.settings.lot_size)

    def lot_for(self, underlying: str) -> int:
        """Lot size for an index: the adapter's own value for NIFTY, the registry default otherwise."""
        spec = get_index(underlying)
        return self.lot_size if spec.code == "NIFTY" else spec.lot_size

    async def switch(self, source: str, overrides: dict | None = None) -> AdapterStatus:
        async with self._lock:
            await self.adapter.disconnect()
            s = self.settings.model_copy(update={k: v for k, v in (overrides or {}).items() if v is not None})
            self.settings = s
            self.adapter = self._make(source, s)
            self._cache.clear()
            st = await self.adapter.connect()
        audit("broker.connect", adapter=source, connected=st.connected, status=st.status.value, message=st.message,
              host=s.ibkr_host if source == "ibkr" else None, port=s.ibkr_port if source == "ibkr" else None,
              client_id=s.ibkr_client_id if source == "ibkr" else None)
        return st

    async def disconnect(self):
        await self.adapter.disconnect()
        self._cache.clear()
        audit("broker.disconnect", adapter=self.adapter.name)

    async def chain(self, expiry: date, max_age: float = 2.0, underlying: str = "NIFTY") -> OptionChain:
        key = (underlying.upper(), expiry)
        now = asyncio.get_event_loop().time()
        hit = self._cache.get(key)
        if hit and now - hit[1] < max_age:
            return hit[0]
        # one fetch per expiry at a time: IBKR streams a single expiry, so concurrent callers share the result
        lock = self._locks.setdefault(key, asyncio.Lock())
        async with lock:
            now = asyncio.get_event_loop().time()
            hit = self._cache.get(key)
            if hit and now - hit[1] < max_age:
                return hit[0]
            ch = await self.adapter.get_chain(expiry, underlying)
            self._cache[key] = (ch, asyncio.get_event_loop().time())
            return ch

    async def futures(self, underlying: str = "NIFTY", max_age: float = 2.0):
        """Index futures quotes (next contract months), cached briefly like chains."""
        key = ("FUT:" + underlying.upper(), None)
        now = asyncio.get_event_loop().time()
        hit = self._cache.get(key)  # type: ignore[arg-type]
        if hit and now - hit[1] < max_age:
            return hit[0]
        fs = await self.adapter.get_futures(underlying)
        # Model / mock quotes follow the gap model in the user's cost settings (editable start and end gap).
        from app.engine.futures import BASIS_END, BASIS_START, basis_points
        c = get_costs()
        today = datetime.now(IST).date()
        for f in fs:
            if f.source in ("mock", "model") and f.ltp:
                idx = f.ltp - basis_points(f.expiry, today, BASIS_START, BASIS_END)
                gap = basis_points(f.expiry, today, c.fut_basis_start, c.fut_basis_end)
                f.ltp = round(idx + gap, 2)
                f.bid, f.ask = round(f.ltp - 1.0, 2), round(f.ltp + 1.0, 2)
                f.note = (f"{'MOCK' if f.source == 'mock' else 'Model'} price: index plus a {gap:.0f}-point gap "
                          f"(gap model {c.fut_basis_start:.0f} points after the last expiry, {c.fut_basis_end:.0f} in the "
                          "final week). Not a market price.")
        self._cache[key] = (fs, asyncio.get_event_loop().time())  # type: ignore[index]
        return fs

    def cached_futures(self, underlying: str = "NIFTY"):
        hit = self._cache.get(("FUT:" + underlying.upper(), None))  # type: ignore[arg-type]
        return hit[0] if hit else None

    async def chains(self, expiries: list[date], underlying: str = "NIFTY") -> dict[date, OptionChain]:
        """IBKR streams one expiry at a time (market-data line limit), so expiries are fetched sequentially
        and each chain is a snapshot at its own `as_of` time."""
        out = {}
        for e in expiries:
            out[e] = await self.chain(e, max_age=30.0 if self.adapter.name != "ibkr" else 5.0, underlying=underlying)
        return out


_service: MarketService | None = None


def service() -> MarketService:
    global _service
    if _service is None:
        _service = MarketService(get_settings())
    return _service


def overall_status(st: AdapterStatus) -> str:
    return st.status.value if isinstance(st.status, DataStatus) else str(st.status)


def now_ist() -> datetime:
    return datetime.now(IST)
