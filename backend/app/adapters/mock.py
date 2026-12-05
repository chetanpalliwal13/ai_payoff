"""MOCK adapter: synthetic option chain for development and tests.

Everything this adapter returns is labelled DataStatus.MOCK. Prices come from a
Black-Scholes model with a volatility smile; they are NOT market prices and must never
be used for trading decisions.
"""
from __future__ import annotations

import math
import random
from datetime import date, datetime, timedelta

from app.adapters.base import AdapterStatus, HistoryBar, MarketDataAdapter
from app.core.models import DataStatus, OptionChain, OptionQuote
from app.engine.bs import bs_price
from app.engine.payoff import IST, years_to_expiry


def _round_tick(x: float, tick: float = 0.05) -> float:
    return round(round(x / tick) * tick, 2)


def nifty_weekly_expiries(today: date, n: int = 6, weekday: int = 1) -> list[date]:
    """NIFTY weekly options expire on Tuesday (weekday=1) since Sep-2025. Holidays not modelled in mock."""
    d = today
    out = []
    now = datetime.now(IST)
    while len(out) < n:
        if d.weekday() == weekday and not (d == now.date() and now.hour * 60 + now.minute > 15 * 60 + 30):
            out.append(d)
        d += timedelta(days=1)
    return out


class MockAdapter(MarketDataAdapter):
    name = "mock"

    def __init__(self, spot: float = 26000.0, lot_size: int = 65, seed: int = 7, step: float = 50.0,
                 r: float = 0.065, frozen: bool = False):
        self.base_spot = spot
        self.lot_size = lot_size
        self.seed = seed
        self.step = step
        self.r = r
        self.frozen = frozen  # tests use frozen=True for deterministic prices
        self.connected = False

    def _spot(self) -> float:
        if self.frozen:
            return self.base_spot
        t = datetime.now(IST).timestamp()
        return round(self.base_spot * (1 + 0.002 * math.sin(t / 300.0) + 0.0005 * math.sin(t / 17.0)), 2)

    async def connect(self) -> AdapterStatus:
        self.connected = True
        return await self.status()

    async def disconnect(self) -> None:
        self.connected = False

    async def status(self) -> AdapterStatus:
        return AdapterStatus(adapter=self.name, connected=self.connected, status=DataStatus.MOCK,
                             message="MOCK data - synthetic, not market prices", spot=self._spot(),
                             spot_updated_at=datetime.now(IST), market_data_type="synthetic")

    async def get_spot(self):
        return self._spot(), DataStatus.MOCK, datetime.now(IST)

    async def get_expiries(self) -> list[date]:
        return nifty_weekly_expiries(datetime.now(IST).date())

    def iv_for(self, strike: float, spot: float, T: float) -> float:
        m = math.log(strike / spot)
        base = 0.115 + 0.01 * min(T * 12, 1.0)
        return max(base - 0.25 * m + 1.8 * m * m, 0.06)

    async def get_chain(self, expiry: date) -> OptionChain:
        spot = self._spot()
        now = datetime.now(IST)
        T = max(years_to_expiry(expiry, now), 1.0 / (365 * 24))
        rnd = random.Random(f"{self.seed}-{expiry}")
        atm = round(spot / self.step) * self.step
        quotes = []
        for k in range(-60, 61):
            strike = atm + k * self.step
            for right in ("C", "P"):
                iv = self.iv_for(strike, spot, T)
                theo = float(bs_price(spot, strike, T, self.r, iv, right))
                dist = abs(k)
                if theo < 0.05:
                    theo = 0.05
                half = max(0.05, theo * (0.006 + 0.0008 * dist), 0.05 * (1 + dist / 10))
                bid = _round_tick(max(theo - half, 0.0))
                ask = _round_tick(theo + half)
                no_book = dist > 50 and rnd.random() < 0.5  # thin far strikes: no bid/ask
                oi = max(0.0, 2_000_000 * math.exp(-dist / 12.0) * (0.6 + 0.8 * rnd.random()))
                quotes.append(OptionQuote(
                    expiry=expiry, strike=strike, right=right,
                    bid=None if no_book or bid <= 0 else bid, ask=None if no_book else ask,
                    ltp=_round_tick(theo * (1 + 0.01 * (rnd.random() - 0.5))),
                    bid_size=float(rnd.randint(1, 40) * self.lot_size), ask_size=float(rnd.randint(1, 40) * self.lot_size),
                    volume=float(int(oi * 3 * rnd.random())), open_interest=float(int(oi)),
                    iv=round(iv, 4), updated_at=now, status=DataStatus.MOCK,
                ))
        return OptionChain(underlying="NIFTY", spot=spot, spot_status=DataStatus.MOCK, spot_updated_at=now,
                           expiry=expiry, lot_size=self.lot_size, quotes=quotes, source="mock",
                           status=DataStatus.MOCK, as_of=now,
                           notes=["MOCK: synthetic Black-Scholes prices with a volatility smile. Not market data."])

    async def get_history(self, years: int = 10):
        """Synthetic GBM history, explicitly labelled SYNTHETIC. Only for UI development."""
        rnd = random.Random(self.seed)
        bars = []
        d = datetime.now(IST).date() - timedelta(days=int(365.25 * years))
        px = self.base_spot / 2.4
        while d <= datetime.now(IST).date():
            if d.weekday() < 5:
                ret = rnd.gauss(0.0004, 0.0105)
                o = px * (1 + rnd.gauss(0, 0.002))
                c = px * (1 + ret)
                h = max(o, c) * (1 + abs(rnd.gauss(0, 0.004)))
                l = min(o, c) * (1 - abs(rnd.gauss(0, 0.004)))
                bars.append(HistoryBar(date=d, open=o, high=h, low=l, close=c))
                px = c
            d += timedelta(days=1)
        return bars, "SYNTHETIC (mock adapter) - random walk, NOT real NIFTY history"
