import numpy as np
import pandas as pd

from app.history.stats import coverage_range, full_report, weekly_periods


def _daily(n_days=2000, seed=3):
    rng = np.random.default_rng(seed)
    dates = pd.bdate_range("2016-01-04", periods=n_days)
    px = 8000 * np.cumprod(1 + rng.normal(0.0003, 0.01, n_days))
    return pd.DataFrame({"date": dates.date, "open": px, "high": px * 1.005, "low": px * 0.995, "close": px})


def test_expiry_week_with_holiday_ends_on_previous_day():
    d = pd.DataFrame({"date": pd.to_datetime(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
                                              "2026-12-07", "2026-12-09"]).date,  # Tue 8-Dec is a 'holiday'
                      "open": [1, 2, 3, 4, 5, 6.0], "high": [1, 2, 3, 4, 5, 6.0], "low": [1, 2, 3, 4, 5, 6.0],
                      "close": [1, 2, 3, 4, 5, 6.0]})
    w = weekly_periods(d, "expiry", 1)
    # periods: (..1-Dec Tue) | (2-Dec .. 7-Dec Mon, because Tue 8 missing) | (9-Dec ..)
    assert str(w.iloc[0]["end"]) == "2026-12-07"
    assert w.iloc[0]["close_to_close"] == 5 / 1 - 1


def test_coverage_matches_target():
    w = weekly_periods(_daily(), "expiry", 1)
    cov = coverage_range(w, 70)
    assert abs(cov["observed_close_coverage_pct"] - 70) < 2.5
    assert cov["down_pct"] < 0 < cov["up_pct"]


def test_rolling_windows_flag_insufficient_history():
    rep = full_report(_daily(300), "test")
    assert rep["rolling"]["10y"]["available"] is False
    assert rep["all"]["available"]
