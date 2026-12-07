"""Angel One SmartAPI adapter - PLANNED (not implemented in this release).

The adapter interface (app/adapters/base.py) is what it will implement. Planned approach,
to be re-verified against the official SmartAPI docs at implementation time:
  * login with client code + PIN + TOTP (credentials kept server-side only, encrypted at rest);
  * instrument master JSON for NIFTY option tokens; WebSocket 2.0 for live quotes;
  * respect the published per-endpoint rate limits.
"""
from __future__ import annotations

from app.adapters.base import AdapterStatus, MarketDataAdapter
from app.core.models import DataStatus


class AngelOneAdapter(MarketDataAdapter):
    name = "angelone"
    supported_indices = frozenset({"NIFTY"})   # until symbol-token mappings exist

    async def connect(self) -> AdapterStatus:
        return AdapterStatus(adapter=self.name, connected=False, status=DataStatus.UNAVAILABLE,
                             message="Angel One adapter is planned but not implemented yet. Use IBKR or MOCK.")

    async def disconnect(self) -> None:
        return None

    async def status(self) -> AdapterStatus:
        return await self.connect()

    async def get_spot(self, underlying: str = "NIFTY"):
        self.require_supported(underlying)
        return None, DataStatus.UNAVAILABLE, None

    async def get_expiries(self, underlying: str = "NIFTY"):
        self.require_supported(underlying)
        return []

    async def get_chain(self, expiry, underlying: str = "NIFTY"):
        self.require_supported(underlying)
        raise NotImplementedError("Angel One adapter not implemented yet")
