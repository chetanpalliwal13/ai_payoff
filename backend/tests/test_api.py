from fastapi.testclient import TestClient

from app.main import app


def test_api_flow():
    with TestClient(app) as c:
        assert c.get("/api/health").json()["execution_enabled"] is False
        st = c.get("/api/broker/status").json()
        assert st["status"] == "MOCK"
        e = c.get("/api/market/expiries").json()["expiries"][0]
        legs = [{"expiry": e, "strike": 26300, "right": "C", "lots": -2},
                {"expiry": e, "strike": 26500, "right": "C", "lots": 2}]
        a = c.post("/api/strategy/evaluate", json={"legs": legs}).json()
        assert a["name"] == "Bear call spread" and a["executable"] is False  # MOCK is never executable
        dup = c.post("/api/strategy/evaluate", json={"legs": legs + [legs[0]]})
        assert dup.status_code == 422
        too_many = c.post("/api/strategy/evaluate", json={"legs": [{**legs[0], "lots": -5}], "max_lots_per_strike": 3})
        assert too_many.status_code == 422
        cur = c.post("/api/payoff/curve", json={"legs": a["priced_legs"], "reference_spot": a["reference_spot"]}).json()
        assert len(cur["x"]) == len(cur["expiry"]) and "mtm" in cur
        sid = c.post("/api/strategies", json={"name": "t", "legs": a["priced_legs"],
                                              "reference_spot": a["reference_spot"]}).json()["id"]
        cmp_ = c.post("/api/strategies/compare", json={"ids": [sid]}).json()
        assert cmp_["items"][0]["id"] == sid
        r = c.post("/api/report", json={"analysis": a})
        assert r.status_code == 200 and "Bear call spread" in r.text


def test_static_builder_needs_no_market_data():
    with TestClient(app) as c:
        legs = [{"expiry": "2030-01-01", "strike": 25500, "right": "P", "lots": -1, "entry_price": 100},
                {"expiry": "2030-01-01", "strike": 26500, "right": "C", "lots": -1, "entry_price": 100}]
        a = c.post("/api/strategy/analyze", json={"legs": legs, "reference_spot": 26000, "lot_size": 65}).json()
        assert a["name"] == "Short strangle" and a["naked"] and a["pricing_label"].startswith("INDICATIVE")
        # 200 points of credit, minus costs -> breakeven slightly inside 25,300
        assert 25300 < a["breakevens"][0]["level"] < 25320
        assert a["hedges"]["suggestions"], "naked strangle should get a hedge suggestion"


def test_static_repairs_cut_loss_without_hurting_target():
    from datetime import date, timedelta
    exp = str(date.today() + timedelta(days=20))
    with TestClient(app) as c:
        legs = [{"expiry": exp, "strike": 25500, "right": "P", "lots": -1, "entry_price": 100},
                {"expiry": exp, "strike": 26500, "right": "C", "lots": -1, "entry_price": 100}]
        a = c.post("/api/strategy/analyze", json={"legs": legs, "reference_spot": 26000, "lot_size": 65,
                                                  "target_profit": 5000}).json()
        r = a["repairs"]
        assert r["max_loss"], "unlimited-loss strangle should get max-loss suggestions"
        top = r["pool"][r["max_loss"][0]]
        assert not top["after"]["max_loss_unlimited"]
        assert top["after"]["min_profit_in_range"] >= r["floor"] - 1


def test_evaluate_prices_strikes_outside_the_chain_by_model():
    """A leg mapped from a suggestion may sit outside the streamed chain: it must not fail the whole analysis."""
    with TestClient(app) as c:
        e = c.get("/api/market/expiries").json()["expiries"][1]
        legs = [{"expiry": e, "strike": 26000, "right": "C", "lots": -1},
                {"expiry": e, "strike": 20000, "right": "P", "lots": 1}]
        r = c.post("/api/strategy/evaluate", json=legs and {"legs": legs})
        assert r.status_code == 200, r.text
        a = r.json()
        assert any("not in the live chain" in n for n in a["notes"])
        assert not a["executable"]


def test_save_uses_the_strategy_lot_size_not_niftys():
    """A saved strategy keeps the lot size of its own index (or the override it was built with)."""
    with TestClient(app) as c:
        legs = [{"expiry": "2030-01-01", "strike": 64000, "right": "C", "lots": 1, "entry_price": 100}]
        base = {"name": "bn", "legs": legs, "reference_spot": 64000}
        for extra, lot in (({"underlying": "BANKNIFTY"}, 30), ({"underlying": "BANKNIFTY", "lot_size": 45}, 45)):
            sid = c.post("/api/strategies", json=base | extra).json()["id"]
            saved = c.get(f"/api/strategies/{sid}").json()
            assert saved["payload"]["lot_size"] == lot
            assert saved["analysis"]["lot_size"] == lot
            assert saved["analysis"]["legs"][0]["quantity"] == lot
        assert c.post("/api/strategies", json=base | {"underlying": "NOPE"}).status_code == 422
