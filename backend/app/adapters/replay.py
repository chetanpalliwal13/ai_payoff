"""REPLAY adapter: plays back a chain snapshot recorded from a real adapter
(POST /api/market/record). Useful for weekends, demos and regression tests.
Everything is labelled REPLAY with the original recording time."""
from __future__ import annotations

import json
from datetime import date, datetime
from pathlib import Path

from app.adapters.base import AdapterStatus, MarketDataAdapter
from app.core.models import DataStatus, FutureQuote, OptionChain


class ReplayAdapter(MarketDataAdapter):
    name = "replay"
    supported_indices = frozenset({"NIFTY"})   # recordings are NIFTY-only

    def __init__(self, path: str):
        self.path = Path(path)
        self.data: dict | None = None
        self.connected = False

    async def connect(self) -> AdapterStatus:
        if not self.path.exists():
            return AdapterStatus(adapter=self.name, connected=False, status=DataStatus.UNAVAILABLE,
                                 message=f"Replay file not found: {self.path}. Record one first while connected to TWS.")
        self.data = json.loads(self.path.read_text())
        self.connected = True
        return await self.status()

    async def disconnect(self) -> None:
        self.connected = False

    async def status(self) -> AdapterStatus:
        if not self.connected or not self.data:
            return AdapterStatus(adapter=self.name, connected=False, status=DataStatus.UNAVAILABLE, message="Not loaded")
        return AdapterStatus(adapter=self.name, connected=True, status=DataStatus.REPLAY, spot=self.data["spot"],
                             spot_updated_at=datetime.fromisoformat(self.data["recorded_at"]),
                             message=f"REPLAY of {self.data.get('source')} data recorded at {self.data['recorded_at']}",
                             market_data_type="replay")

    async def get_spot(self, underlying: str = "NIFTY"):
        self.require_supported(underlying)
        return self.data["spot"], DataStatus.REPLAY, datetime.fromisoformat(self.data["recorded_at"])

    async def get_expiries(self, underlying: str = "NIFTY") -> list[date]:
        self.require_supported(underlying)
        return sorted(date.fromisoformat(c["expiry"]) for c in self.data["chains"])

    async def get_chain(self, expiry: date, underlying: str = "NIFTY") -> OptionChain:
        self.require_supported(underlying)
        for c in self.data["chains"]:
            if c["expiry"] == str(expiry):
                ch = OptionChain.model_validate(c)
                ch.status = DataStatus.REPLAY
                ch.spot_status = DataStatus.REPLAY
                for q in ch.quotes:
                    q.status = DataStatus.REPLAY
                ch.notes = [f"REPLAY: recorded {self.data['recorded_at']} from {self.data.get('source')}"] + ch.notes
                return ch
        raise ValueError(f"No recorded chain for {expiry}")

    async def get_futures(self, underlying: str = "NIFTY", n: int = 3) -> list[FutureQuote]:
        """Recorded futures quotes when the snapshot has them; otherwise fair-value MODEL quotes from the
        recorded spot (older recordings have no futures)."""
        self.require_supported(underlying)
        rec = (self.data or {}).get("futures") or []
        if rec:
            out = []
            for f in rec[:n]:
                q = FutureQuote.model_validate(f)
                q.status = DataStatus.REPLAY
                q.note = f"REPLAY: recorded {self.data['recorded_at']}"
                out.append(q)
            return out
        return await super().get_futures(underlying, n)


def record_snapshot(path: str, source: str, spot: float, chains: list[OptionChain],
                    futures: list[FutureQuote] | None = None) -> dict:
    payload = {"recorded_at": datetime.now().astimezone().isoformat(), "source": source, "spot": spot,
               "chains": [json.loads(c.model_dump_json()) for c in chains],
               "futures": [json.loads(f.model_dump_json()) for f in (futures or [])]}
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(payload))
    return {"path": str(p), "chains": len(chains), "recorded_at": payload["recorded_at"]}
