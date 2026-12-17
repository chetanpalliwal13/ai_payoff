"""Market-data adapter interface. Every broker / data vendor implements this.

Adapters are READ-ONLY. There is deliberately no order method in this interface;
execution will be a separate, feature-flagged module after the regulatory review
described in docs/COMPLIANCE.md.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date, datetime

from pydantic import BaseModel

from app.core.models import DataStatus, FutureQuote, OptionChain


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

    # Index codes this adapter can serve real data for. None = every index in the registry (mock).
    # Real-data adapters override this; enabling an index is a one-line change once its mapping is verified.
    supported_indices: frozenset[str] | None = None

    def supports(self, underlying: str) -> bool:
        return self.supported_indices is None or underlying.strip().upper() in self.supported_indices

    def unavailable_reason(self, underlying: str) -> str | None:
        """None when this adapter can serve `underlying`, else a human-readable reason for the UI."""
        if self.supports(underlying):
            return None
        return (f"Real-time data for {underlying.strip().upper()} is not wired to {self.name.upper()} yet; "
                "use MOCK.")

    def require_supported(self, underlying: str) -> None:
        reason = self.unavailable_reason(underlying)
        if reason:
            raise ValueError(reason)

    def require_nifty(self, underlying: str) -> None:  # backwards-compatible alias
        self.require_supported(underlying)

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

    async def get_futures(self, underlying: str = "NIFTY", n: int = 3) -> list[FutureQuote]:
        """Index futures for the next `n` contract months. Default: fair-value MODEL quotes from the spot
        (cost of carry), labelled so they are never treated as executable. Real adapters override this."""
        from app.core.indices import get_index
        from app.engine.futures import futures_expiries, model_future_quote
        from app.engine.payoff import IST
        spot, _, _ = await self.get_spot(underlying)
        if not spot:
            return []
        now = datetime.now(IST)
        spec = get_index(underlying)
        return [model_future_quote(spec.code, spot, e, now, DataStatus.UNAVAILABLE, "model")
                for e in futures_expiries(spec, now.date(), n)]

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
