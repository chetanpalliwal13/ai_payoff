import asyncio

import numpy as np
import pytest

from app.adapters.mock import MockAdapter
from app.core.models import Leg
from app.engine.optimizer import OptimizeRequest, optimize
from app.engine.payoff import PayoffEngine


@pytest.fixture(scope="module")
def chains():
    m = MockAdapter(frozen=True)
    exps = asyncio.run(m.get_expiries())[:3]
    return {e: asyncio.run(m.get_chain(e)) for e in exps}


@pytest.fixture(scope="module")
def result(chains):
    return optimize(chains, 26000.0, OptimizeRequest(), 65)


def _legs(c):
    return c["legs"]


def test_default_request_ranks_and_limits(result):
    slots = result["slots"]
    assert [s["rank"] for s in slots] == [1, 2, 3, 4, 5]
    seen = set()
    for s in slots:
        c = s["strategy"]
        if not c:
            assert s["empty_reason"]
            continue
        keys = [(l["expiry"], l["strike"], l["right"]) for l in _legs(c)]
        assert len(keys) == len(set(keys)), "duplicate instrument"
        assert all(l["lots"] <= 3 for l in _legs(c)), "lot limit"
        assert len(keys) <= 4
        sig = tuple(sorted((l["expiry"], l["strike"], l["right"], l["side"], l["lots"]) for l in _legs(c)))
        assert sig not in seen, "duplicate strategy in top five"
        seen.add(sig)
        if s["rank"] <= 4:
            assert not c["naked"], "naked strategy outside rank 5"
        if s["rank"] == 5:
            assert c["naked"] and s["flag"] == "HIGH_RISK"
        assert c["validation"]["consistent"]


def test_qualifying_strategies_pass_dense_validation(result, chains):
    for s in result["slots"]:
        c = s["strategy"]
        if not c or not c["meets_target"]:
            continue
        assert c["min_profit_in_range"] >= 10000
        legs = [Leg(expiry=l["expiry"], strike=l["strike"], right=l["right"],
                    lots=l["lots"] if l["side"] == "BUY" else -l["lots"], entry_price=l["entry_price"])
                for l in _legs(c)]
        eng = PayoffEngine(legs, 65, OptimizeRequest().costs, 26000.0)
        dense = eng.pnl(np.linspace(26000 * 0.98, 26000 * 1.02, 8001)).min()
        assert dense >= 10000 - 1e-6


def test_impossible_target_is_reported_honestly(chains):
    r = optimize(chains, 26000.0, OptimizeRequest(target_profit=5_00_00_000, auto_expiries=1), 65)
    assert r["found_qualifying"] is False
    s4 = r["slots"][3]
    assert s4["strategy"] is None or s4["flag"] == "TARGET_NOT_MET"
    assert all(s["strategy"] is None for s in r["slots"][:3])


def test_strike_scope_limit(chains):
    r = optimize(chains, 26000.0, OptimizeRequest(limit_scope="strike", auto_expiries=1), 65)
    for s in r["slots"]:
        c = s["strategy"]
        if c:
            per = {}
            for l in c["legs"]:
                per[(l["expiry"], l["strike"])] = per.get((l["expiry"], l["strike"]), 0) + l["lots"]
            assert max(per.values()) <= 3


def test_hedges_are_engine_verified(result):
    for s in result["slots"]:
        c = s["strategy"]
        if not c:
            continue
        h = c["hedges"]
        assert h["rules"]
        for sug in h["suggestions"]:
            assert sug["add_leg"]["lots"] <= 3
            assert sug["worst_after"] > sug["worst_before"]          # loss really reduced
            assert sug["stress_loss_reduced_by"] >= 1.2 * max(sug["min_profit_given_up"], 1.0)


def test_repairs_and_combos(result):
    from app.core.models import CostConfig  # noqa: F401
    n_combo = 0
    for s in result["slots"]:
        c = s["strategy"]
        if not c:
            continue
        r = c["repairs"]
        assert len(c.get("combos") or []) <= 2          # at most 3 combos per strategy (itself + 2)
        n_combo += len(c.get("combos") or [])
        for ids in [r["max_loss"], *r["levels"].values()]:
            assert len(ids) <= 5
            for i in ids:
                sg = r["pool"][i]
                # the target is never sacrificed: range profit stays at (or above) min(target, current)
                assert sg["after"]["min_profit_in_range"] >= r["floor"] - 1.0
                assert 1 <= len(sg["add_legs"]) <= 2
        for k, ids in r["levels"].items():
            for i in ids:     # every suggestion actually improves that level
                assert r["pool"][i]["after"]["levels"][k] > r["before"]["levels"][k]
        for x in c.get("combos") or []:
            assert x["name"] == c["name"] and x["meets_target"] == c["meets_target"]


def test_more_strategies_and_naked_past_limits(chains):
    # Tight capital: naked strategies are still shown (flagged), and up to 8 ranked strategies come back.
    r = optimize(chains, 26000.0, OptimizeRequest(num_strategies=8, capital=150000, max_loss=20000), 65)
    slots = r["slots"]
    assert [s["rank"] for s in slots][:5] == [1, 2, 3, 4, 5]
    assert len(slots) > 5 and len(slots) <= 8
    s5 = slots[4]["strategy"]
    assert s5 is not None and s5["naked"] and slots[4]["flag"] == "HIGH_RISK"
    assert s5["limit_warnings"], "naked past capital/max loss carries a warning instead of being hidden"
    sigs = [tuple(sorted((l["expiry"], l["strike"], l["right"], l["side"], l["lots"]) for l in s["strategy"]["legs"]))
            for s in slots if s["strategy"]]
    assert len(sigs) == len(set(sigs))
    for s in slots[5:]:
        assert s["strategy"] and (s["flag"] == "HIGH_RISK") == s["strategy"]["naked"]


def test_defined_risk_only_hides_naked_everywhere(chains):
    r = optimize(chains, 26000.0, OptimizeRequest(num_strategies=7, defined_risk_only=True), 65)
    assert all(not s["strategy"]["naked"] for s in r["slots"] if s["strategy"])


def test_num_strategies_bounds():
    with pytest.raises(Exception):
        OptimizeRequest(num_strategies=21)
