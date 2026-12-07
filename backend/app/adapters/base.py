"""Market-data adapter interface. Every broker / data vendor implements this.

Adapters are READ-ONLY. There is deliberately no order method in this interface;
execution will be a separate, feature-flagged module after the regulatory review
described in docs/COMPLIANCE.md.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date, datetime

from pydantic import BaseModel

from app.core.models import DataStatus, OptionChain


class AdapterStatus(BaseModel):
    adapter: str
    connected: bool
    status: DataStatus
    message: str = ""
    spot: float | None = None
    spot_updated_at: datetime | None = None
    market_data_type: str | None = None
    details: dict = {}


class HistoryBar(BaseModel):
    date: date
    open: float
    high: float
    low: float
    close: float


class MarketDataAdapter(ABC):
    name: str = "base"

    def require_nifty(self, underlying: str) -> None:
        if underlying.upper() != "NIFTY":
            raise ValueError(f"The {self.name} adapter only streams NIFTY so far. Use the Mock source to try {underlying}.")

    @abstractmethod
    async def connect(self) -> AdapterStatus: ...

    @abstractmethod
    async def disconnect(self) -> None: ...

    @abstractmethod
    async def status(self) -> AdapterStatus: ...

    @abstractmethod
    async def get_spot(self, underlying: str = "NIFTY") -> tuple[float | None, DataStatus, datetime | None]: ...

    @abstractmethod
    async def get_expiries(self, underlying: str = "NIFTY") -> list[date]: ...

    @abstractmethod
    async def get_chain(self, expiry: date, underlying: str = "NIFTY") -> OptionChain: ...

    async def get_index_quotes(self) -> list[dict]:
        """Quotes for the header ticker. Default: only the one index this adapter streams (NIFTY)."""
        px, st, ts = await self.get_spot()
        if not px:
            return []
        return [{"code": "NIFTY", "name": "Nifty 50", "spot": px, "prev_close": None, "change": None, "change_pct": None,
                 "status": st.value if hasattr(st, "value") else str(st), "updated_at": ts.isoformat() if ts else None}]

    async def get_history(self, years: int = 10) -> tuple[list[HistoryBar], str]:
        """Daily OHLC bars for the index plus a source/licence note."""
        return [], f"{self.name}: historical data not available from this adapter"
