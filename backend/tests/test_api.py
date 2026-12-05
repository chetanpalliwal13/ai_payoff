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
