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
from app.core.indices import INDICES, IndexSpec, get_index
from app.core.models import DataStatus, FutureQuote, OptionChain, OptionQuote
from app.engine.bs import bs_price
from app.engine.payoff import IST, years_to_expiry


def _round_tick(x: float, tick: float = 0.05) -> float:
    return round(round(x / tick) * tick, 2)


def _last_weekday_of_month(year: int, month: int, weekday: int) -> date:
    d = date(year + (month == 12), month % 12 + 1, 1) - timedelta(days=1)
    while d.weekday() != weekday:
        d -= timedelta(days=1)
    return d


def expiries_for(spec: IndexSpec, today: date, n: int = 6) -> list[date]:
    """Weekly indexes: next `n` expiry weekdays. Monthly-only indexes: next `n` last-weekday-of-month dates.
    Holidays are not modelled in the mock. An expiry day that is already past 15:30 IST is skipped."""
    now = datetime.now(IST)
    closed_today = now.hour * 60 + now.minute > 15 * 60 + 30
    out: list[date] = []
    if spec.weekly:
        d = today
        while len(out) < n:
            if d.weekday() == spec.expiry_weekday and not (d == now.date() and closed_today):
                out.append(d)
            d += timedelta(days=1)
        return out
    y, m = today.year, today.month
    while len(out) < n:
        d = _last_weekday_of_month(y, m, spec.expiry_weekday)
        if d > today or (d == today and not closed_today):
            out.append(d)
        y, m = y + (m == 12), m % 12 + 1
    return out


def nifty_weekly_expiries(today: date, n: int = 6, weekday: int = 1) -> list[date]:
    """NIFTY weekly options expire on Tuesday (weekday=1) since Sep-2025."""
    return expiries_for(get_index("NIFTY"), today, n)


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

    def _spec(self, underlying: str) -> tuple[IndexSpec, float, int, float]:
        """(spec, base level, lot size, strike step). NIFTY keeps the configured values; others use the registry."""
        spec = get_index(underlying)
        if spec.code == "NIFTY":
            return spec, self.base_spot, self.lot_size, self.step
        return spec, spec.mock_spot, spec.lot_size, spec.strike_step

    def _spot(self, underlying: str = "NIFTY") -> float:
        _, base, _, _ = self._spec(underlying)
        if self.frozen:
            return base
        t = datetime.now(IST).timestamp()
        ph = (sum(map(ord, underlying)) % 7) * 31.0     # different wiggle per index
        return round(base * (1 + 0.002 * math.sin((t + ph) / 300.0) + 0.0005 * math.sin((t + ph) / 17.0)), 2)

    async def get_index_quotes(self) -> list[dict]:
        out = []
        for code, spec in INDICES.items():
            px = self._spot(code)
            _, base, _, _ = self._spec(code)
            prev = round(base * 0.9965, 2)               # synthetic previous close
            out.append({"code": code, "name": spec.name, "spot": px, "prev_close": prev,
                        "change": round(px - prev, 2), "change_pct": round((px / prev - 1) * 100, 2),
                        "status": DataStatus.MOCK.value, "updated_at": datetime.now(IST).isoformat()})
        return out

    async def connect(self) -> AdapterStatus:
        self.connected = True
        return await self.status()

    async def disconnect(self) -> None:
        self.connected = False

    async def status(self) -> AdapterStatus:
        return AdapterStatus(adapter=self.name, connected=self.connected, status=DataStatus.MOCK,
                             message="MOCK data - synthetic, not market prices", spot=self._spot(),
                             spot_updated_at=datetime.now(IST), market_data_type="synthetic")

    async def get_spot(self, underlying: str = "NIFTY"):
        return self._spot(underlying), DataStatus.MOCK, datetime.now(IST)

    async def get_expiries(self, underlying: str = "NIFTY") -> list[date]:
        return expiries_for(get_index(underlying), datetime.now(IST).date())

    def iv_for(self, strike: float, spot: float, T: float) -> float:
        m = math.log(strike / spot)
        base = 0.115 + 0.01 * min(T * 12, 1.0)
        return max(base - 0.25 * m + 1.8 * m * m, 0.06)

    async def get_chain(self, expiry: date, underlying: str = "NIFTY") -> OptionChain:
        spec, _, lot_size, step = self._spec(underlying)
        spot = self._spot(underlying)
        now = datetime.now(IST)
        T = max(years_to_expiry(expiry, now), 1.0 / (365 * 24))
        rnd = random.Random(f"{self.seed}-{expiry}")
        atm = round(spot / step) * step
        quotes = []
        for k in range(-60, 61):
            strike = atm + k * step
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
                    bid_size=float(rnd.randint(1, 40) * lot_size), ask_size=float(rnd.randint(1, 40) * lot_size),
                    volume=float(int(oi * 3 * rnd.random())), open_interest=float(int(oi)),
                    iv=round(iv, 4), updated_at=now, status=DataStatus.MOCK,
                ))
        return OptionChain(underlying=spec.code, spot=spot, spot_status=DataStatus.MOCK, spot_updated_at=now,
                           expiry=expiry, lot_size=lot_size, quotes=quotes, source="mock",
                           status=DataStatus.MOCK, as_of=now,
                           notes=["MOCK: synthetic Black-Scholes prices with a volatility smile. Not market data."])

    async def get_futures(self, underlying: str = "NIFTY", n: int = 3) -> list[FutureQuote]:
        """MOCK futures: fair value with cost of carry, 1-point half spread. Synthetic, not market data."""
        from app.engine.futures import futures_expiries, model_future_quote
        spec, _, _, _ = self._spec(underlying)
        spot = self._spot(underlying)
        now = datetime.now(IST)
        out = []
        for e in futures_expiries(spec, now.date(), n):
            q = model_future_quote(spec.code, spot, e, now, DataStatus.MOCK, "mock")
            q.note = "MOCK: fair value from the synthetic spot with cost of carry. Not market data."
            out.append(q)
        return out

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
