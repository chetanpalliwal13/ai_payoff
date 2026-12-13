"""Index futures helpers: contract months, the futures-vs-index gap (basis) model and model quotes.

A long index future gains (S - F) per unit; one lot = the index lot size (same as its options).
At its own expiry a future settles in cash at the final settlement price (= index level S), so its P&L
is exactly linear in S with no kink.

Basis model (from the trader's observation of NIFTY, editable in the cost settings):
    the day after the previous monthly expiry the next-month future trades about `start` points over the
    index (typically 130-220, default 200). The gap shrinks steadily, about a quarter of the start each week
    (200 -> 150 -> 100 -> 50), to about `end` points in the final week (0-50, default 25) and to zero at
    expiry, where the future settles at the index. In between it is interpolated on calendar days:
        basis(days_left) = end + (start - end) * days_left / cycle_days      (days_left > 0)
        basis(0) = 0
    cycle_days = days from the previous monthly expiry to this one (about 25 to 35).
A future that expires after the options it is combined with is valued at the option expiry as S + basis.
That is a MODEL assumption and every output says so.
"""
from __future__ import annotations

import math
from datetime import date, datetime, timedelta

from app.core.indices import IndexSpec, get_index
from app.core.models import DataStatus, FutureQuote

# Kept for reference only: the gap is modelled with the basis model below, not with carry.
FUT_CARRY_RATE = 0.053
BASIS_START = 200.0   # points over the index the day after the previous monthly expiry (typical 130-220)
BASIS_END = 25.0      # points over the index in the final week (typical 0-50)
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


def previous_futures_expiry(expiry: date) -> date:
    """The monthly expiry before `expiry` (same weekday, last of the previous month)."""
    y, m = (expiry.year, expiry.month - 1) if expiry.month > 1 else (expiry.year - 1, 12)
    return _last_weekday_of_month(y, m, expiry.weekday())


def cycle_days(expiry: date) -> int:
    return max((expiry - previous_futures_expiry(expiry)).days, 1)


def basis_points(expiry: date, on: date, start: float = BASIS_START, end: float = BASIS_END) -> float:
    """Futures minus index, in points, on date `on` for the contract expiring on `expiry` (0 on expiry day)."""
    left = (expiry - on).days
    if left <= 0:
        return 0.0
    cyc = cycle_days(expiry)
    return float(end + (start - end) * min(left, cyc) / cyc)


def fair_future_price(spot: float, expiry: date, now: datetime, start: float = BASIS_START,
                      end: float = BASIS_END) -> float:
    return spot + basis_points(expiry, now.date(), start, end)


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
                       note=(f"Model price: index plus a {basis_points(expiry, now.date()):.0f}-point gap (gap model "
                             f"{BASIS_START:.0f} after the last expiry, down to {BASIS_END:.0f} in the final week). "
                             "Not a market price."))
