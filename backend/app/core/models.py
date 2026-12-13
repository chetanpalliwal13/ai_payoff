"""Domain models shared by the engine, adapters and API."""
from __future__ import annotations

from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, model_validator

Right = Literal["C", "P", "F"]   # F = index future (strike unused, stored as 0)


class DataStatus(str, Enum):
    LIVE = "LIVE"            # real-time exchange data from the broker
    DELAYED = "DELAYED"      # broker delayed data (typically 15 min)
    FROZEN = "FROZEN"        # last available values while market is closed
    STALE = "STALE"          # live feed but not updated within the freshness window
    REPLAY = "REPLAY"        # recorded snapshot played back
    MOCK = "MOCK"            # synthetic, NOT market data
    UNAVAILABLE = "UNAVAILABLE"


class PriceBasis(str, Enum):
    BID_ASK = "BID_ASK"      # executable side of the book (sell at bid, buy at ask)
    LTP = "LTP"              # last traded price -> INDICATIVE only
    MID = "MID"              # mid price -> INDICATIVE only
    MODEL = "MODEL"          # theoretical value -> INDICATIVE only
    MANUAL = "MANUAL"        # user typed the price


class OptionQuote(BaseModel):
    expiry: date
    strike: float
    right: Right
    bid: float | None = None
    ask: float | None = None
    ltp: float | None = None
    bid_size: float | None = None
    ask_size: float | None = None
    volume: float | None = None
    open_interest: float | None = None
    iv: float | None = None           # annualised, decimal (0.12 = 12%)
    delta: float | None = None
    updated_at: datetime | None = None
    status: DataStatus = DataStatus.UNAVAILABLE

    @property
    def has_bid_ask(self) -> bool:
        return self.bid is not None and self.ask is not None and self.bid > 0 and self.ask > 0 and self.ask >= self.bid

    @property
    def mid(self) -> float | None:
        if self.has_bid_ask:
            return (self.bid + self.ask) / 2  # type: ignore[operator]
        return None

    @property
    def spread_pct(self) -> float | None:
        m = self.mid
        if m and m > 0:
            return (self.ask - self.bid) / m  # type: ignore[operator]
        return None


class FutureQuote(BaseModel):
    """Index future (one contract month). Prices are per index point; one lot = the index lot size."""
    underlying: str
    expiry: date
    bid: float | None = None
    ask: float | None = None
    ltp: float | None = None
    status: DataStatus = DataStatus.UNAVAILABLE
    updated_at: datetime | None = None
    source: str = ""
    contract: str | None = None       # human-readable contract name, e.g. "NIFTY DEC 2026 FUT"
    note: str | None = None

    @property
    def has_bid_ask(self) -> bool:
        return self.bid is not None and self.ask is not None and self.bid > 0 and self.ask > 0 and self.ask >= self.bid

    @property
    def mid(self) -> float | None:
        if self.has_bid_ask:
            return (self.bid + self.ask) / 2  # type: ignore[operator]
        return self.ltp


class OptionChain(BaseModel):
    underlying: str
    spot: float | None
    spot_status: DataStatus
    spot_updated_at: datetime | None = None
    expiry: date
    lot_size: int
    quotes: list[OptionQuote]
    source: str
    status: DataStatus
    as_of: datetime
    notes: list[str] = Field(default_factory=list)


class Leg(BaseModel):
    """One position in a strategy. `lots` is signed: +buy, -sell."""
    expiry: date
    strike: float
    right: Right
    lots: int
    entry_price: float = Field(ge=0, description="Per-unit execution price used for P&L (after slippage).")
    price_basis: PriceBasis = PriceBasis.BID_ASK
    iv: float | None = None
    quote_bid: float | None = None
    quote_ask: float | None = None
    quote_ltp: float | None = None

    @model_validator(mode="after")
    def _future_strike(self):
        if self.right == "F":
            self.strike = 0.0   # a future has no strike: one future position per expiry
        return self

    @property
    def is_future(self) -> bool:
        return self.right == "F"

    @property
    def key(self) -> tuple[date, float, str]:
        return (self.expiry, float(self.strike), self.right)

    @property
    def label(self) -> str:
        return f"{self.expiry:%d-%b} FUT" if self.is_future else f"{self.strike:g} {self.right}E"


class CostConfig(BaseModel):
    """Indian F&O charges. All rates are configurable and dated.

    Defaults reflect rules verified on 2026-12-05:
      * STT on options: 0.15% of premium on the SELL side (Union Budget 2026, effective 1-Apr-2026).
      * STT on exercised ITM options: 0.15% of intrinsic value (verify with your broker).
      * NSE exchange transaction charge, options: 0.03503% of premium (from 1-Oct-2024).
      * SEBI turnover fee: Rs 10 per crore (0.0001%).
      * NSE IPFT: Rs 0.50 per crore on options premium. (Small; configurable.)
      * Stamp duty: 0.003% on the BUY side.
      * GST: 18% on brokerage + exchange charges + SEBI fee + IPFT.
    Index futures (fut_* rates; same dated rules):
      * STT on futures: 0.05% of the SELL-side turnover (Union Budget 2026, effective 1-Apr-2026).
      * NSE exchange transaction charge, futures: 0.00173% of turnover (from 1-Oct-2024).
      * Stamp duty on futures: 0.002% on the BUY side.
      * SEBI fee, IPFT and GST as for options. Brokerage per order, same as options.
      * Held to expiry (close_mode="settle"): cash-settled at the final settlement price, no STT or
        closing brokerage assumed on settlement (verify with your broker).
    Brokerage is charged PER ORDER (one order per instrument), not per lot.
    """
    brokerage_open_per_order: float = 50.0
    brokerage_close_per_order: float = 50.0
    # square_off: every leg is closed by an order at expiry-day intrinsic value (close brokerage
    #             is charged per order even if the option expires worthless: conservative).
    # settle:     legs are held to expiry and cash-settled; no closing orders; STT on ITM longs.
    close_mode: Literal["square_off", "settle"] = "square_off"
    stt_sell_rate: float = 0.0015
    stt_exercise_rate: float = 0.0015
    exchange_txn_rate: float = 0.0003503
    sebi_rate: float = 0.000001
    ipft_rate: float = 0.00000005
    stamp_buy_rate: float = 0.00003
    gst_rate: float = 0.18
    fut_stt_sell_rate: float = 0.0005
    fut_exchange_txn_rate: float = 0.0000173
    fut_stamp_buy_rate: float = 0.00002
    fut_slippage_per_unit: float = 0.5
    # Futures-vs-index gap model (points): start = day after the previous monthly expiry, end = final week.
    fut_basis_start: float = Field(200.0, ge=0, le=1000)
    fut_basis_end: float = Field(25.0, ge=0, le=500)  # index futures: about one tick each side of a liquid book, in points
    slippage_per_unit: float = 0.25     # applied to entry: buy at ask+slip, sell at bid-slip
    rates_effective_date: str = "2026-04-01"
    rates_verified_on: str = "2026-12-05"


class StrategyIn(BaseModel):
    name: str | None = None
    legs: list[Leg]
    lot_size: int = 65
    spot: float
    costs: CostConfig = Field(default_factory=CostConfig)
