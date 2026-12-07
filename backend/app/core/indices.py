"""Supported index underlyings. Lot sizes and expiry rules change by exchange circular: the values here are
defaults the user must verify with their broker (the UI shows the lot size and lets it be overridden)."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class IndexSpec:
    code: str
    name: str
    exchange: str
    lot_size: int
    strike_step: float
    mock_spot: float          # base level for the synthetic (mock) feed only
    expiry_weekday: int       # 0=Mon .. 4=Fri
    weekly: bool              # False = monthly expiries only (last such weekday of the month)


INDICES: dict[str, IndexSpec] = {s.code: s for s in (
    IndexSpec("NIFTY", "Nifty 50", "NSE", 65, 50.0, 26000.0, 1, True),
    IndexSpec("BANKNIFTY", "Nifty Bank", "NSE", 30, 100.0, 64000.0, 1, False),
    IndexSpec("FINNIFTY", "Nifty Financial Services", "NSE", 60, 50.0, 28700.0, 1, False),
    IndexSpec("MIDCPNIFTY", "Nifty Midcap Select", "NSE", 120, 25.0, 13500.0, 1, False),
    IndexSpec("SENSEX", "BSE Sensex", "BSE", 20, 100.0, 83800.0, 3, True),
)}


def get_index(code: str) -> IndexSpec:
    spec = INDICES.get(code.strip().upper())
    if spec is None:
        raise ValueError(f"Unknown index '{code}'. Supported: {', '.join(INDICES)}")
    return spec
