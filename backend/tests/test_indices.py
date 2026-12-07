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


def test_new_indexes_registered():
    nxt, bkx = get_index("NIFTYNXT50"), get_index("BANKEX")
    assert (nxt.exchange, nxt.lot_size, nxt.expiry_weekday, nxt.weekly) == ("NSE", 25, 1, False)
    assert (bkx.exchange, bkx.lot_size, bkx.expiry_weekday, bkx.weekly) == ("BSE", 30, 3, False)
    assert not nxt.popular and not bkx.popular
    assert {c for c, s in INDICES.items() if s.popular} == {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "SENSEX"}


def test_bankex_monthly_thursday_expiry():
    ex = expiries_for(get_index("BANKEX"), date(2026, 12, 7), 4)
    assert len(ex) == 4 and all(d.weekday() == 3 for d in ex)
    assert all((d + timedelta(days=7)).month != d.month for d in ex)   # last Thursday of month
    assert ex == sorted(ex) and len({(d.year, d.month) for d in ex}) == 4


def test_mock_quotes_include_new_indexes():
    import asyncio
    q = asyncio.run(MockAdapter(frozen=True).get_index_quotes())
    assert {"NIFTYNXT50", "BANKEX"} <= {x["code"] for x in q}


def test_adapter_support_per_adapter():
    from app.adapters.angelone import AngelOneAdapter
    from app.adapters.ibkr import IBKR_ENABLED_INDICES, IBKR_INDEX_MAP, IBKRAdapter
    from app.core.config import Settings
    m = MockAdapter(frozen=True)
    assert all(m.supports(c) for c in INDICES) and m.unavailable_reason("BANKEX") is None
    for ad in (IBKRAdapter(Settings()), AngelOneAdapter()):
        assert ad.supports("nifty") and not ad.supports("BANKEX")
        assert "BANKEX" in ad.unavailable_reason("BANKEX") and "MOCK" in ad.unavailable_reason("BANKEX")
        ad.require_supported("NIFTY")
        ad.require_nifty("NIFTY")  # backwards-compatible alias
        for fn in (ad.require_supported, ad.require_nifty):
            try:
                fn("BANKEX")
            except ValueError:
                pass
            else:
                raise AssertionError("expected ValueError")
    assert IBKR_ENABLED_INDICES <= set(IBKR_INDEX_MAP) and IBKR_INDEX_MAP["NIFTY"].symbol == "NIFTY50"


def test_api_indices_shape_mock_and_real(monkeypatch):
    import app.main as main
    from app.adapters.replay import ReplayAdapter
    with TestClient(app) as c:
        idx = {i["code"]: i for i in c.get("/api/indices").json()["indices"]}
        assert {"NIFTYNXT50", "BANKEX"} <= set(idx)
        assert all(i["available"] and i["unavailable_reason"] is None for i in idx.values())
        assert idx["BANKEX"]["group"] == "BSE" and idx["NIFTY"]["group"] == "NSE"
        assert idx["NIFTY"]["popular"] and not idx["BANKEX"]["popular"]
        svc = main.service()
        monkeypatch.setattr(svc, "adapter", ReplayAdapter("nonexistent.json"))
        idx = {i["code"]: i for i in c.get("/api/indices").json()["indices"]}
        assert idx["NIFTY"]["available"] and idx["NIFTY"]["unavailable_reason"] is None
        assert not idx["BANKEX"]["available"] and "BANKEX" in idx["BANKEX"]["unavailable_reason"]
