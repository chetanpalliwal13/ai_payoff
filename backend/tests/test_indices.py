from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.adapters.mock import MockAdapter, expiries_for
from app.core.indices import INDICES, get_index
from app.main import app


def test_registry_has_all_indexes():
    assert {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "SENSEX"} <= set(INDICES)
    assert get_index("banknifty").code == "BANKNIFTY"


def test_unknown_index_is_a_value_error():
    try:
        get_index("DOGE")
    except ValueError as e:
        assert "DOGE" in str(e)
    else:
        raise AssertionError("expected ValueError")


def test_weekly_and_monthly_expiries():
    today = date(2026, 12, 7)
    weekly = expiries_for(get_index("NIFTY"), today, 4)
    assert len(weekly) == 4 and all(d.weekday() == 1 for d in weekly)
    monthly = expiries_for(get_index("BANKNIFTY"), today, 3)
    assert len(monthly) == 3 and all(d.weekday() == 1 for d in monthly)
    assert all((d + timedelta(days=7)).month != d.month for d in monthly)  # last Tuesday of its month
    sensex = expiries_for(get_index("SENSEX"), today, 3)
    assert all(d.weekday() == 3 for d in sensex)


def test_mock_chain_uses_index_lot_and_step():
    import asyncio
    m = MockAdapter(frozen=True)
    spec = get_index("BANKNIFTY")
    exp = asyncio.run(m.get_expiries("BANKNIFTY"))[0]
    ch = asyncio.run(m.get_chain(exp, "BANKNIFTY"))
    assert ch.underlying == "BANKNIFTY" and ch.lot_size == spec.lot_size
    strikes = sorted({q.strike for q in ch.quotes})
    assert strikes[1] - strikes[0] == spec.strike_step


def test_api_indices_and_optimize_banknifty():
    with TestClient(app) as c:
        idx = c.get("/api/indices").json()["indices"]
        assert any(i["code"] == "SENSEX" for i in idx)
        q = c.get("/api/market/indices").json()["quotes"]
        assert {x["code"] for x in q} >= {"NIFTY", "BANKNIFTY"} and all(x["spot"] for x in q)
        exps = c.get("/api/market/expiries", params={"underlying": "BANKNIFTY"}).json()["expiries"]
        assert exps
        r = c.post("/api/optimize", json={"underlying": "BANKNIFTY", "auto_expiries": 1})
        assert r.status_code == 200, r.text
        assert r.json()["underlying"] == "BANKNIFTY"
        assert c.post("/api/optimize", json={"underlying": "DOGE"}).status_code == 422
