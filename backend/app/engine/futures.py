"""Index futures helpers: contract months, fair (cost-of-carry) price and model quotes.

A long index future gains (S - F) per unit; one lot = the index lot size (same as its options).
At its own expiry a future settles at the final settlement price (= index level S), so its P&L is
exactly linear in S with no kink. When a future expires AFTER the options it is combined with, it is
valued at the option expiry with cost of carry: F(t) = S * exp(carry * days_left / 365). That is a
MODEL assumption (real basis moves with rates, dividends and demand), and every output says so.
"""
from __future__ import annotations

import math
from datetime import date, datetime, timedelta

from app.core.indices import IndexSpec, get_index
from app.core.models import DataStatus, FutureQuote

# Net cost of carry for index futures: about 6.5% funding minus about 1.2% index dividend yield.
# ASSUMPTION used for model prices and for valuing a later-month future at an earlier option expiry.
FUT_CARRY_RATE = 0.053
# Model bid/ask half-spread for mock / model futures quotes, in index points.
MODEL_HALF_SPREAD = 1.0


def _last_weekday_of_month(year: int, month: int, weekday: int) -> date:
    d = date(year + (month == 12), month % 12 + 1, 1) - timedelta(days=1)
    while d.weekday() != weekday:
        d -= timedelta(days=1)
    return d


def futures_expiries(spec: IndexSpec, today: date, n: int = 3) -> list[date]:
    """Next `n` monthly futures expiries: the last expiry weekday of each month (NSE: last Tuesday,
    BSE: last Thursday). Exchange holidays are not modelled; verify against the exchange calendar."""
    out: list[date] = []
    y, m = today.year, today.month
    while len(out) < n:
        d = _last_weekday_of_month(y, m, spec.expiry_weekday)
        if d >= today:
            out.append(d)
        y, m = y + (m == 12), m % 12 + 1
    return out


def futures_expiry_covering(d: date, expiry_weekday: int = 1) -> date:
    """The first monthly futures expiry on or after `d` (the natural hedge contract for an option expiry)."""
    y, m = d.year, d.month
    while True:
        e = _last_weekday_of_month(y, m, expiry_weekday)
        if e >= d:
            return e
        y, m = y + (m == 12), m % 12 + 1


def carry_factor(days: float, carry: float = FUT_CARRY_RATE) -> float:
    return math.exp(carry * max(days, 0.0) / 365.0)


def fair_future_price(spot: float, expiry: date, now: datetime, carry: float = FUT_CARRY_RATE) -> float:
    from app.engine.payoff import years_to_expiry   # local import: payoff imports this module
    return spot * math.exp(carry * years_to_expiry(expiry, now))


def contract_name(code: str, expiry: date) -> str:
    return f"{code} {expiry:%b %Y}".upper() + " FUT"


def model_future_quote(underlying: str, spot: float, expiry: date, now: datetime,
                       status: DataStatus = DataStatus.MOCK, source: str = "model") -> FutureQuote:
    """Synthetic quote at fair value +/- a small spread. Labelled MOCK or MODEL, never executable."""
    spec = get_index(underlying)
    fair = fair_future_price(spot, expiry, now)
    tick = 0.05 if spec.exchange == "NSE" else 0.05
    rnd = lambda x: round(round(x / tick) * tick, 2)  # noqa: E731
    return FutureQuote(underlying=spec.code, expiry=expiry, bid=rnd(fair - MODEL_HALF_SPREAD),
                       ask=rnd(fair + MODEL_HALF_SPREAD), ltp=rnd(fair), status=status, updated_at=now,
                       source=source, contract=contract_name(spec.code, expiry),
                       note=f"Fair value from spot with {FUT_CARRY_RATE:.1%} net cost of carry: not a market price.")
