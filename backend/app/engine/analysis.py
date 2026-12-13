"""Full strategy analysis: combines payoff, costs, margin, naked-risk safety and a
plain-language summary. Used by the optimizer, the builder and the explorer."""
from __future__ import annotations

from app.core.models import Leg
from app.engine.payoff import PayoffEngine, stress_levels


def _fmt_inr(x: float) -> str:
    s = f"{abs(x):,.0f}"
    return ("-" if x < 0 else "") + "₹" + s


def classify(legs: list[Leg]) -> str:
    futs = [l for l in legs if l.is_future]
    opts = [l for l in legs if not l.is_future]
    if not futs:
        return _classify_options(opts)
    net_f = sum(l.lots for l in futs)
    if not opts:
        return ("Long future" if net_f > 0 else "Short future") if len(futs) == 1 else "Futures calendar spread"
    calls = [l for l in opts if l.right == "C"]
    puts = [l for l in opts if l.right == "P"]
    if len(futs) == 1 and len(opts) <= 2:
        lc = [l for l in calls if l.lots > 0]; sc = [l for l in calls if l.lots < 0]
        lp = [l for l in puts if l.lots > 0]; sp = [l for l in puts if l.lots < 0]
        if net_f > 0:
            if len(opts) == 1 and lp:
                return "Protective put (long future)"
            if len(opts) == 1 and sc:
                return "Covered call (long future)"
            if len(opts) == 2 and lp and sc:
                return "Collar (long future)"
        else:
            if len(opts) == 1 and lc:
                return "Protective call (short future)"
            if len(opts) == 1 and sp:
                return "Covered put (short future)"
            if len(opts) == 2 and lc and sp:
                return "Collar (short future)"
    return f"{_classify_options(opts)} + {'long' if net_f > 0 else 'short'} future hedge"


def _classify_options(legs: list[Leg]) -> str:
    if not legs:
        return "Empty"
    calls = sorted([l for l in legs if l.right == "C"], key=lambda l: l.strike)
    puts = sorted([l for l in legs if l.right == "P"], key=lambda l: l.strike)
    n = len(legs)
    if n == 1:
        l = legs[0]
        return f"{'Long' if l.lots > 0 else 'Short'} {'call' if l.right == 'C' else 'put'}"

    def two_same(ls, right):
        lo, hi = ls
        ratio = abs(lo.lots) != abs(hi.lots)
        if lo.lots * hi.lots > 0:
            return f"{'Long' if lo.lots > 0 else 'Short'} {right} pair"
        if right == "call":
            name = "Bull call spread" if lo.lots > 0 else "Bear call spread"
        else:
            name = "Bull put spread" if hi.lots < 0 else "Bear put spread"
        return ("Ratio " + name.lower()) if ratio else name

    if n == 2:
        if len(calls) == 2:
            return two_same(calls, "call")
        if len(puts) == 2:
            return two_same(puts, "put")
        c, p = calls[0], puts[0]
        if c.lots < 0 and p.lots < 0:
            return "Short straddle" if c.strike == p.strike else "Short strangle"
        if c.lots > 0 and p.lots > 0:
            return "Long straddle" if c.strike == p.strike else "Long strangle"
        return "Risk reversal" if c.strike != p.strike else "Synthetic future"
    if n == 3 and (len(calls) == 3 or len(puts) == 3):
        ls = calls or puts
        a, b, c = ls
        if a.lots > 0 and c.lots > 0 and b.lots < 0 and abs(b.lots) == a.lots + c.lots and a.lots == c.lots:
            w1, w2 = b.strike - a.strike, c.strike - b.strike
            return "Butterfly" if w1 == w2 else "Broken-wing butterfly"
        return "Ratio / custom 3-leg " + ("calls" if calls else "puts")
    if n == 4 and len(calls) == 2 and len(puts) == 2:
        pl, ph = puts
        cl, ch = calls
        if pl.lots > 0 and ph.lots < 0 and cl.lots < 0 and ch.lots > 0:
            if ph.strike == cl.strike:
                return "Iron butterfly"
            if (ph.strike - pl.strike) != (ch.strike - cl.strike) or abs(pl.lots) != abs(ch.lots):
                return "Broken-wing iron condor"
            return "Iron condor"
        if pl.lots < 0 and ph.lots > 0 and cl.lots > 0 and ch.lots < 0:
            return "Reverse iron condor"
    kinds = ("calls" if calls else "") + (" + " if calls and puts else "") + ("puts" if puts else "")
    return f"Custom {n}-leg ({kinds})"


def signature(legs: list[Leg]) -> tuple:
    return tuple(sorted((str(l.expiry), l.strike, l.right, l.lots) for l in legs))


def shape_signature(legs: list[Leg]) -> tuple:
    """Shape without exact strikes - used to keep the top five genuinely different."""
    return (classify(legs), tuple(sorted((l.right, 1 if l.lots > 0 else -1, abs(l.lots)) for l in legs)))


def analyze(eng: PayoffEngine, ref_spot: float, down_pct: float, up_pct: float,
            target: float | None = None, extra_stress: list[float] | None = None,
            data_status: str | None = None) -> dict:
    a, b = ref_spot * (1 + down_pct / 100.0), ref_spot * (1 + up_pct / 100.0)
    rng = eng.min_max_over(a, b)
    ext = eng.extremes()
    bes = eng.breakevens()
    margin = eng.margin_estimate(ref_spot)
    naked = eng.is_naked()
    loss_start = eng.loss_start_levels(ref_spot)
    meets = target is not None and rng["min"] >= target
    bidask = eng.executable()
    executable = bidask and (data_status is None or data_status == "LIVE")
    if not bidask:
        pricing_label = "INDICATIVE - no full bid/ask, not executable"
    elif data_status and data_status != "LIVE":
        pricing_label = f"INDICATIVE - {data_status} data, not executable"
    else:
        pricing_label = "EXECUTABLE ESTIMATE - live bid/ask + slippage"
    legs_out = []
    for i, lg in enumerate(eng.legs):
        q = eng.units(lg)
        legs_out.append({
            "expiry": str(lg.expiry), "strike": lg.strike, "right": lg.right,
            "side": "BUY" if lg.lots > 0 else "SELL", "lots": abs(lg.lots), "quantity": abs(q),
            "bid": lg.quote_bid, "ask": lg.quote_ask, "ltp": lg.quote_ltp,
            "entry_price": round(lg.entry_price, 2), "price_basis": lg.price_basis.value,
            "premium_cashflow": 0.0 if lg.is_future else round(-q * lg.entry_price, 2),
            "entry_costs": round(eng._entry[i]["total"], 2),
            "iv": lg.iv,
            "instrument": "FUT" if lg.is_future else "OPT",
            "notional": round(abs(q) * lg.entry_price, 2) if lg.is_future else None,
        })

    def pct(x):
        return None if x is None else round((x / ref_spot - 1) * 100, 3)

    max_profit = ext["max_profit"]
    max_loss = ext["max_loss"]
    rom = (rng["min"] / margin["estimate"]) if margin["estimate"] > 0 else None
    rr = (max_profit / -max_loss) if (max_profit is not None and max_loss is not None and max_loss < 0) else None

    # Plain-language summary (the main UX difference vs. other tools)
    parts = []
    if rng["min"] >= 0:
        parts.append(f"Makes at least {_fmt_inr(rng['min'])} after all costs if NIFTY expires anywhere between "
                     f"{a:,.0f} ({down_pct:+.2f}%) and {b:,.0f} ({up_pct:+.2f}%).")
    else:
        parts.append(f"Can lose up to {_fmt_inr(-rng['min'])} inside your range ({a:,.0f} to {b:,.0f}); "
                     f"the worst point is NIFTY {rng['min_at']:,.0f}.")
    if loss_start["lower"]:
        parts.append(f"Losses start below {loss_start['lower']:,.0f} ({pct(loss_start['lower']):+.2f}%).")
    if loss_start["upper"]:
        parts.append(f"Losses start above {loss_start['upper']:,.0f} ({pct(loss_start['upper']):+.2f}%).")
    if ext["max_loss_unlimited"]:
        parts.append("Upside loss is theoretically UNLIMITED.")
    elif max_loss is not None:
        parts.append(f"Worst case at expiry: {_fmt_inr(max_loss)}.")

    out = {
        "name": classify(eng.legs),
        "summary": " ".join(parts),
        "legs": legs_out,
        "expiries": [str(e) for e in eng.expiries],
        "valuation": "EXACT_EXPIRY" if eng.exact else "MODEL_FIRST_EXPIRY",
        "has_futures": eng.has_futures,
        "futures_note": (None if not eng.has_futures else
                         ("A future that expires after the options is valued at the option expiry as the index plus "
                          f"the modelled futures gap ({eng.costs.fut_basis_start:.0f} points after the last expiry, "
                          f"{eng.costs.fut_basis_end:.0f} in the final week): MODEL, the real gap can differ."
                          if eng.futures_carry_model else
                          "Futures settle in cash at the index level on their expiry: their P&L is exact.")),
        "reference_spot": ref_spot,
        "range": {"down_pct": down_pct, "up_pct": up_pct, "low": round(a, 2), "high": round(b, 2)},
        "min_profit_in_range": round(rng["min"], 2),
        "min_profit_at": rng["min_at"],
        "max_profit_in_range": round(rng["max"], 2),
        "range_check": {"method": rng["method"], "points_checked": rng["points_checked"]},
        "meets_target": meets,
        "target": target,
        "max_profit": None if max_profit is None else round(max_profit, 2),
        "max_profit_unlimited": ext["max_profit_unlimited"],
        "max_loss": None if max_loss is None else round(max_loss, 2),
        "max_loss_unlimited": ext["max_loss_unlimited"],
        "pnl_if_nifty_zero": round(ext["pnl_at_zero"], 2),
        "breakevens": [{"level": be, "pct": pct(be)} for be in bes],
        "loss_start": {"lower": loss_start["lower"], "lower_pct": pct(loss_start["lower"]),
                       "upper": loss_start["upper"], "upper_pct": pct(loss_start["upper"]),
                       "loss_at_reference": loss_start["loss_at_center"]},
        "net_premium": round(eng.net_premium(), 2),
        "costs": eng.cost_summary(ref_spot),
        "margin": margin,
        "return_on_margin": None if rom is None else round(rom, 4),
        "reward_risk": None if rr is None else round(rr, 3),
        "naked": naked,
        "risk_label": "HIGH RISK - UNCOVERED" if naked else "DEFINED RISK",
        "net_lots": eng.net_lots(),
        "executable": executable,
        "pricing_label": pricing_label,
        "data_status": data_status,
        "greeks": eng.greeks(ref_spot),
        "lot_size": eng.lot_size,
        "stress": eng.stress_table(ref_spot, stress_levels(down_pct, up_pct, extra_stress)),
    }
    if naked:
        stressed = []
        for p in (-5, 5):
            m = eng.margin_estimate(ref_spot * (1 + p / 100))
            stressed.append({"pct": p, "margin_estimate": m["estimate"]})
        out["naked_safety"] = {
            "warning": ("Uncovered short options or futures. " if eng.has_futures else "Uncovered short options. ")
                       + "Losses can far exceed the premium received. "
                       + ("Upside loss is unlimited. " if ext["max_loss_unlimited"] else "")
                       + "Margin can rise sharply on adverse moves or volatility spikes. Interim MTM losses "
                         "can be larger than expiry P&L suggests.",
            "max_downside_loss_if_nifty_zero": round(ext["pnl_at_zero"], 2),
            "upside_unlimited": ext["max_loss_unlimited"],
            "margin_if_market_moves": stressed,
            "expiry_vs_mtm_note": "Expiry P&L assumes held to expiry. 'MTM now' columns estimate the P&L if the "
                                  "move happened today (Black-Scholes, current IV and IV +5 pts).",
        }
    return out


def legs_from_analysis(a: dict) -> list[Leg]:
    from app.core.models import PriceBasis
    return [Leg(expiry=l["expiry"], strike=l["strike"], right=l["right"],
                lots=l["lots"] if l["side"] == "BUY" else -l["lots"], entry_price=l["entry_price"],
                price_basis=PriceBasis(l["price_basis"]), iv=l.get("iv"), quote_bid=l.get("bid"),
                quote_ask=l.get("ask"), quote_ltp=l.get("ltp")) for l in a["legs"]]
