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

    @abstractmethod
    async def connect(self) -> AdapterStatus: ...

    @abstractmethod
    async def disconnect(self) -> None: ...

    @abstractmethod
    async def status(self) -> AdapterStatus: ...

    @abstractmethod
    async def get_spot(self) -> tuple[float | None, DataStatus, datetime | None]: ...

    @abstractmethod
    async def get_expiries(self) -> list[date]: ...

    @abstractmethod
    async def get_chain(self, expiry: date) -> OptionChain: ...

    async def get_history(self, years: int = 10) -> tuple[list[HistoryBar], str]:
        """Daily OHLC bars for the index plus a source/licence note."""
        return [], f"{self.name}: historical data not available from this adapter"
