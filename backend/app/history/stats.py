"""Historical NIFTY weekly-movement intelligence.

Weekly periods are built from ACTUAL trading days in the data, so exchange holidays are
handled naturally (a week simply has fewer bars, and an expiry that moves to the previous
trading day closes the period on that day).

Conventions
  calendar : Monday-Friday weeks.
  expiry   : periods end on the expiry weekday (NIFTY weekly expiry is Tuesday since Sep-2025;
             configurable via `anchor_weekday`, 0=Mon ... 4=Fri).

Definitions (prev_close = previous period's last close)
  close_to_close = close / prev_close - 1
  open_to_close  = close / first open of the period - 1
  up_excursion   = period high / prev_close - 1   (maximum favourable excursion for a long)
  down_excursion = period low  / prev_close - 1   (maximum adverse excursion for a long)

Historical coverage is the share of past periods whose move stayed inside a range. It is NOT
a probability of profit and is never presented as one.
"""
from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

PCTS = [50, 60, 70, 80, 90, 95, 99]
THRESHOLDS = [1, 2, 3, 4, 5, 7, 10]


def weekly_periods(daily: pd.DataFrame, convention: str = "expiry", anchor_weekday: int = 1) -> pd.DataFrame:
    df = daily.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").drop_duplicates("date")
    if convention == "calendar":
        key = df["date"] - pd.to_timedelta(df["date"].dt.day_of_week, unit="D")
    else:
        wd = df["date"].dt.day_of_week
        days_ahead = (anchor_weekday - wd) % 7
        key = df["date"] + pd.to_timedelta(days_ahead, unit="D")
    df["period"] = key.dt.date
    g = df.groupby("period", sort=True)
    w = pd.DataFrame({
        "start": g["date"].first().dt.date, "end": g["date"].last().dt.date,
        "open": g["open"].first(), "high": g["high"].max(), "low": g["low"].min(), "close": g["close"].last(),
        "trading_days": g["date"].count(),
    }).reset_index(drop=True)
    w["prev_close"] = w["close"].shift(1)
    w = w.dropna(subset=["prev_close"]).copy()
    w["close_to_close"] = w["close"] / w["prev_close"] - 1
    w["open_to_close"] = w["close"] / w["open"] - 1
    w["up_excursion"] = w["high"] / w["prev_close"] - 1
    w["down_excursion"] = w["low"] / w["prev_close"] - 1
    return w


def _pcts(x: np.ndarray) -> dict:
    if len(x) == 0:
        return {str(p): None for p in PCTS}
    return {str(p): round(float(np.percentile(x, p)) * 100, 3) for p in PCTS}


def summarize(w: pd.DataFrame) -> dict:
    if len(w) < 10:
        return {"available": False, "reason": f"Only {len(w)} periods - too few for statistics."}
    c = w["close_to_close"].to_numpy()
    up = c[c > 0]
    dn = -c[c < 0]
    absc = np.abs(c)
    ue = w["up_excursion"].to_numpy()
    de = -w["down_excursion"].to_numpy()
    exceed = {}
    for t in THRESHOLDS:
        exceed[f"{t}"] = {
            "close_abs": round(float(np.mean(absc > t / 100)) * 100, 2),
            "close_up": round(float(np.mean(c > t / 100)) * 100, 2),
            "close_down": round(float(np.mean(c < -t / 100)) * 100, 2),
            "intraperiod_up": round(float(np.mean(ue > t / 100)) * 100, 2),
            "intraperiod_down": round(float(np.mean(de > t / 100)) * 100, 2),
        }
    return {
        "available": True,
        "periods": int(len(w)),
        "from": str(w["start"].iloc[0]), "to": str(w["end"].iloc[-1]),
        "mean_pct": round(float(c.mean()) * 100, 3),
        "std_pct": round(float(c.std(ddof=1)) * 100, 3),
        "annualised_vol_pct": round(float(c.std(ddof=1) * np.sqrt(52)) * 100, 2),
        "up_weeks": int(len(up)), "down_weeks": int(len(dn)),
        "percentiles": {
            "abs_close_to_close": _pcts(absc),
            "up_moves": _pcts(up), "down_moves": _pcts(dn),
            "up_excursion": _pcts(np.maximum(ue, 0)), "down_excursion": _pcts(np.maximum(de, 0)),
            "open_to_close_abs": _pcts(np.abs(w["open_to_close"].to_numpy())),
        },
        "exceedance_pct_of_weeks": exceed,
    }


def coverage_range(w: pd.DataFrame, coverage_pct: float) -> dict:
    """Central range [lo, hi] of close-to-close moves containing `coverage_pct`% of past periods.
    Also reports how many of those periods stayed inside intraperiod (stricter)."""
    c = w["close_to_close"].to_numpy()
    p = coverage_pct / 100
    lo = float(np.quantile(c, (1 - p) / 2))
    hi = float(np.quantile(c, (1 + p) / 2))
    inside_close = float(np.mean((c >= lo) & (c <= hi)))
    inside_intra = float(np.mean((w["down_excursion"] >= lo) & (w["up_excursion"] <= hi)))
    return {"coverage_target_pct": coverage_pct, "down_pct": round(lo * 100, 2), "up_pct": round(hi * 100, 2),
            "observed_close_coverage_pct": round(inside_close * 100, 1),
            "observed_intraperiod_coverage_pct": round(inside_intra * 100, 1),
            "note": "Share of past periods whose close-to-close move stayed in this range. NOT a probability of profit."}


def full_report(daily: pd.DataFrame, source: str, convention: str = "expiry", anchor_weekday: int = 1) -> dict:
    w = weekly_periods(daily, convention, anchor_weekday)
    if w.empty:
        return {"available": False, "reason": "No data", "source": source}
    last = pd.to_datetime(w["end"].iloc[-1])
    rolling = {}
    for yrs in (1, 3, 5, 10):
        cut = (last - timedelta(days=int(365.25 * yrs))).date()
        sub = w[w["end"] > cut]
        span = (pd.to_datetime(w["end"].iloc[-1]) - pd.to_datetime(w["start"].iloc[0])).days / 365.25
        if span + 0.05 < yrs:
            rolling[f"{yrs}y"] = {"available": False, "reason": f"Data covers only {span:.1f} years."}
        else:
            rolling[f"{yrs}y"] = summarize(sub)
    recent = w.tail(13)["close_to_close"].std(ddof=1)
    long = w["close_to_close"].std(ddof=1)
    ratio = float(recent / long) if long else None
    regime = None if ratio is None else ("HIGH" if ratio > 1.25 else "LOW" if ratio < 0.8 else "NORMAL")
    profiles = {name: coverage_range(w, cov) for name, cov in (("conservative", 85), ("balanced", 70), ("aggressive", 60))}
    return {
        "available": True,
        "source": source,
        "methodology": {"convention": convention, "anchor_weekday": anchor_weekday,
                        "definition": __doc__.split("Definitions")[1].split("Historical coverage")[0].strip()},
        "all": summarize(w),
        "rolling": rolling,
        "regime": {"recent_13w_std_pct": round(float(recent) * 100, 3), "long_std_pct": round(float(long) * 100, 3),
                   "ratio": None if ratio is None else round(ratio, 2), "label": regime},
        "profiles": profiles,
        "recent_weeks": [
            {"start": str(r.start), "end": str(r.end), "close_to_close_pct": round(r.close_to_close * 100, 2),
             "up_excursion_pct": round(r.up_excursion * 100, 2), "down_excursion_pct": round(r.down_excursion * 100, 2)}
            for r in w.tail(26).itertuples()
        ],
        "histogram": _histogram(w["close_to_close"].to_numpy()),
    }


def _histogram(c: np.ndarray) -> list[dict]:
    edges = np.arange(-0.08, 0.0801, 0.005)
    cl = np.clip(c, edges[0] + 1e-9, edges[-1] - 1e-9)
    counts, _ = np.histogram(cl, bins=edges)
    return [{"from_pct": round(edges[i] * 100, 2), "to_pct": round(edges[i + 1] * 100, 2), "count": int(n)}
            for i, n in enumerate(counts)]
