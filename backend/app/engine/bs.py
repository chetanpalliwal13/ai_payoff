"""Black-Scholes valuation for European index options (NSE index options are European).

Used ONLY for interim mark-to-market estimates and for mixed-expiry strategies.
Expiry P&L of same-expiry strategies never uses this module.
"""
from __future__ import annotations

import math

import numpy as np
from scipy.optimize import brentq
from scipy.stats import norm


def bs_price(S, K: float, T: float, r: float, sigma: float, right: str, q: float = 0.0):
    S = np.asarray(S, dtype=float)
    if T <= 0 or sigma <= 0:
        return np.maximum(S - K, 0.0) if right == "C" else np.maximum(K - S, 0.0)
    Ssafe = np.maximum(S, 1e-9)
    sq = sigma * math.sqrt(T)
    d1 = (np.log(Ssafe / K) + (r - q + 0.5 * sigma * sigma) * T) / sq
    d2 = d1 - sq
    if right == "C":
        return Ssafe * math.exp(-q * T) * norm.cdf(d1) - K * math.exp(-r * T) * norm.cdf(d2)
    return K * math.exp(-r * T) * norm.cdf(-d2) - Ssafe * math.exp(-q * T) * norm.cdf(-d1)


def bs_delta(S: float, K: float, T: float, r: float, sigma: float, right: str) -> float:
    if T <= 0 or sigma <= 0:
        if right == "C":
            return 1.0 if S > K else 0.0
        return -1.0 if S < K else 0.0
    d1 = (math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * math.sqrt(T))
    return float(norm.cdf(d1)) if right == "C" else float(norm.cdf(d1) - 1.0)


def bs_theta_per_day(S: float, K: float, T: float, r: float, sigma: float, right: str) -> float:
    if T <= 0 or sigma <= 0:
        return 0.0
    sq = sigma * math.sqrt(T)
    d1 = (math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / sq
    d2 = d1 - sq
    first = -S * norm.pdf(d1) * sigma / (2 * math.sqrt(T))
    if right == "C":
        th = first - r * K * math.exp(-r * T) * norm.cdf(d2)
    else:
        th = first + r * K * math.exp(-r * T) * norm.cdf(-d2)
    return float(th / 365.0)


def bs_gamma(S: float, K: float, T: float, r: float, sigma: float) -> float:
    if T <= 0 or sigma <= 0:
        return 0.0
    sq = sigma * math.sqrt(T)
    d1 = (math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / sq
    return float(norm.pdf(d1) / (S * sq))


def bs_vega_per_pct(S: float, K: float, T: float, r: float, sigma: float) -> float:
    """Change in option value for a 1 percentage-point move in implied volatility."""
    if T <= 0 or sigma <= 0:
        return 0.0
    d1 = (math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * math.sqrt(T))
    return float(S * norm.pdf(d1) * math.sqrt(T) / 100.0)


def implied_vol(price: float, S: float, K: float, T: float, r: float, right: str) -> float | None:
    if price is None or price <= 0 or T <= 0:
        return None
    intrinsic = max(S - K, 0.0) if right == "C" else max(K - S, 0.0)
    if price < intrinsic - 1e-6:
        return None

    def f(sig):
        return float(bs_price(S, K, T, r, sig, right)) - price

    try:
        if f(0.005) > 0:
            return None
        return float(brentq(f, 0.005, 5.0, xtol=1e-6))
    except (ValueError, RuntimeError):
        return None
