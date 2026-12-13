"""Cost engine: brokerage (per ORDER), statutory charges and slippage.

All percentage charges are linear in the premium turnover, and closing turnover at
expiry is |qty| * intrinsic(S), so total costs are piecewise linear in the settlement
price S with kinks only at strikes. That property keeps the payoff engine exact when it
evaluates only endpoints and strike breakpoints.
"""
from __future__ import annotations

import numpy as np

from app.core.models import CostConfig


def _reg_rate(c: CostConfig, future: bool = False) -> float:
    """Exchange + SEBI + IPFT: charged on both sides, GST applies on top."""
    return (c.fut_exchange_txn_rate if future else c.exchange_txn_rate) + c.sebi_rate + c.ipft_rate


def rates(c: CostConfig, future: bool = False) -> tuple[float, float, float]:
    """(regulatory rate, STT on sell turnover, stamp on buy turnover) for options or index futures."""
    if future:
        return _reg_rate(c, True), c.fut_stt_sell_rate, c.fut_stamp_buy_rate
    return _reg_rate(c), c.stt_sell_rate, c.stamp_buy_rate


def entry_costs(units: int, price: float, c: CostConfig, future: bool = False) -> dict:
    """Costs to OPEN one instrument (one order). units is signed (+buy, -sell).
    For a future, `price` is the futures price, so turnover is the full notional."""
    n = abs(units)
    turnover = n * price
    reg_r, stt_r, stamp_r = rates(c, future)
    brokerage = c.brokerage_open_per_order if n else 0.0
    reg = reg_r * turnover
    stt = stt_r * turnover if units < 0 else 0.0
    stamp = stamp_r * turnover if units > 0 else 0.0
    gst = c.gst_rate * (brokerage + reg)
    return {
        "brokerage": brokerage, "exchange_sebi_ipft": reg, "stt": stt, "stamp": stamp, "gst": gst,
        "total": brokerage + reg + stt + stamp + gst,
    }


def close_costs_vec(units: int, close_value, c: CostConfig, future: bool = False) -> np.ndarray:
    """Costs to CLOSE at expiry as a function of the per-unit close value (array).

    square_off: an opposite order at intrinsic value; close brokerage per order always.
    settle:     no order; STT on exercised ITM long options.
    """
    v = np.asarray(close_value, dtype=float)
    n = abs(units)
    if n == 0:
        return np.zeros_like(v)
    turnover = n * v
    if c.close_mode == "settle":
        if future:   # cash-settled at the final settlement price: no STT / order assumed
            return np.zeros_like(v)
        return c.stt_exercise_rate * turnover if units > 0 else np.zeros_like(v)
    reg_r, stt_r, stamp_r = rates(c, future)
    brokerage = c.brokerage_close_per_order
    reg = reg_r * turnover
    stt = stt_r * turnover if units > 0 else 0.0     # closing a long = selling
    stamp = stamp_r * turnover if units < 0 else 0.0  # closing a short = buying
    gst = c.gst_rate * (brokerage + reg)
    return brokerage + reg + stt + stamp + gst


def close_costs_breakdown(units: int, v: float, c: CostConfig, future: bool = False) -> dict:
    n = abs(units)
    turnover = n * v
    if n == 0:
        return {"brokerage": 0, "exchange_sebi_ipft": 0, "stt": 0, "stamp": 0, "gst": 0, "total": 0}
    if c.close_mode == "settle":
        stt = c.stt_exercise_rate * turnover if (units > 0 and not future) else 0.0
        return {"brokerage": 0.0, "exchange_sebi_ipft": 0.0, "stt": stt, "stamp": 0.0, "gst": 0.0, "total": stt}
    reg_r, stt_r, stamp_r = rates(c, future)
    brokerage = c.brokerage_close_per_order
    reg = reg_r * turnover
    stt = stt_r * turnover if units > 0 else 0.0
    stamp = stamp_r * turnover if units < 0 else 0.0
    gst = c.gst_rate * (brokerage + reg)
    return {"brokerage": brokerage, "exchange_sebi_ipft": reg, "stt": stt, "stamp": stamp, "gst": gst,
            "total": brokerage + reg + stt + stamp + gst}


def execution_price(side_units: int, bid: float | None, ask: float | None, ltp: float | None,
                    slippage: float) -> tuple[float | None, str]:
    """Return (price, basis). Sell at bid - slip, buy at ask + slip.

    If the needed side of the book is missing we DO NOT silently use LTP; we return the
    LTP with basis 'LTP' so callers can label the result INDICATIVE / not executable.
    """
    if side_units > 0:
        if ask is not None and ask > 0:
            return ask + slippage, "BID_ASK"
    else:
        if bid is not None and bid > 0:
            return max(bid - slippage, 0.0), "BID_ASK"
    if ltp is not None and ltp > 0:
        return (ltp + slippage if side_units > 0 else max(ltp - slippage, 0.0)), "LTP"
    return None, "NONE"
