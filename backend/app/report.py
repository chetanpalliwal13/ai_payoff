"""Self-contained, print-friendly HTML strategy report.

Green = profit, red = loss, amber = caution. No external assets: one HTML file with inline CSS and an inline SVG chart,
so it opens offline and prints / saves as PDF cleanly.
"""
from __future__ import annotations

import html
from typing import Any

e = html.escape


def _grp(n: int) -> str:
    """Indian digit grouping: 1234567 -> 12,34,567."""
    s = str(abs(int(n)))
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return ",".join(parts) + "," + tail


def inr(x: float | None, sign: bool = False) -> str:
    if x is None:
        return "&ndash;"
    v = round(x)
    neg = v < 0
    txt = f"&#8377;{_grp(v)}"
    if neg:
        return f"&minus;{txt}"
    return f"+{txt}" if sign and v > 0 else txt


def tone(x: float | None) -> str:
    if x is None or round(x) == 0:
        return "flat"
    return "gain" if x > 0 else "loss"


def num(x: float, d: int = 0) -> str:
    return f"{x:,.{d}f}"


def _chart(a: dict[str, Any], curve: dict[str, Any] | None) -> str:
    if not curve or not curve.get("x"):
        return ""
    xs, ys = curve["x"], curve["expiry"]
    mtm = curve.get("mtm")
    W, H, L, R, T, B = 920, 360, 74, 20, 24, 44
    x0, x1 = min(xs), max(xs)
    allv = list(ys) + (list(mtm) if mtm else [])
    y0, y1 = min(allv + [0.0]), max(allv + [0.0])
    pad = (y1 - y0) * 0.08 or 1.0
    y0, y1 = y0 - pad, y1 + pad

    def X(v: float) -> float:
        return L + (v - x0) / (x1 - x0) * (W - L - R)

    def Y(v: float) -> float:
        return T + (y1 - v) / (y1 - y0) * (H - T - B)

    zero = Y(0)
    pts = [(X(x), Y(y)) for x, y in zip(xs, ys)]
    line = " ".join(f"{px:.1f},{py:.1f}" for px, py in pts)

    def clip_area(color: str, above: bool) -> str:
        poly = f"{pts[0][0]:.1f},{zero:.1f} {line} {pts[-1][0]:.1f},{zero:.1f}"
        cid = "cg" if above else "cr"
        top, h = (T, zero - T) if above else (zero, H - B - zero)
        return (f"<clipPath id='{cid}'><rect x='{L}' y='{top:.1f}' width='{W - L - R}' height='{max(h, 0):.1f}'/></clipPath>"
                f"<polygon points='{poly}' fill='{color}' clip-path='url(#{cid})'/>")

    g = []
    # horizontal grid + y labels
    steps = 5
    for i in range(steps + 1):
        v = y0 + (y1 - y0) * i / steps
        yy = Y(v)
        g.append(f"<line x1='{L}' x2='{W - R}' y1='{yy:.1f}' y2='{yy:.1f}' stroke='#e6ebf2'/>")
        g.append(f"<text x='{L - 8}' y='{yy + 4:.1f}' text-anchor='end' class='ax'>{'&minus;' if v < 0 else ''}{_k(abs(v))}</text>")
    # x labels
    for i in range(7):
        v = x0 + (x1 - x0) * i / 6
        g.append(f"<text x='{X(v):.1f}' y='{H - B + 20}' text-anchor='middle' class='ax'>{num(v)}</text>")
    # selected range band
    rg = a.get("range") or {}
    if rg.get("low") is not None:
        lo, hi = max(rg["low"], x0), min(rg["high"], x1)
        g.append(f"<rect x='{X(lo):.1f}' y='{T}' width='{X(hi) - X(lo):.1f}' height='{H - T - B}' fill='#2f6fed' opacity='0.07'/>")
        g.append(f"<text x='{(X(lo) + X(hi)) / 2:.1f}' y='{T + 14}' text-anchor='middle' class='ax' fill='#2f6fed'>your range</text>")
    g.append(clip_area("rgba(22,163,74,0.22)", True))
    g.append(clip_area("rgba(220,38,38,0.20)", False))
    g.append(f"<line x1='{L}' x2='{W - R}' y1='{zero:.1f}' y2='{zero:.1f}' stroke='#64748b' stroke-width='1.2'/>")
    if mtm:
        mp = " ".join(f"{X(x):.1f},{Y(y):.1f}" for x, y in zip(xs, mtm))
        g.append(f"<polyline points='{mp}' fill='none' stroke='#f59e0b' stroke-width='2' stroke-dasharray='6 4'/>")
    g.append(f"<polyline points='{line}' fill='none' stroke='#1d4ed8' stroke-width='3' stroke-linejoin='round'/>")
    # spot marker
    sp = a.get("reference_spot")
    if sp and x0 <= sp <= x1:
        g.append(f"<line x1='{X(sp):.1f}' x2='{X(sp):.1f}' y1='{T}' y2='{H - B}' stroke='#0f172a' stroke-width='1.4' stroke-dasharray='3 3'/>")
        g.append(f"<text x='{X(sp) + 6:.1f}' y='{H - B - 8}' class='ax' font-weight='700' fill='#0f172a'>spot {num(sp)}</text>")
    # breakevens
    bes = [b for b in a.get("breakevens", []) if x0 <= b["level"] <= x1]
    for i, b in enumerate(bes):
        left = i == 0 and len(bes) > 1
        anchor, dx = ("end", -10) if left else ("start", 10) if len(bes) > 1 else ("middle", 0)
        g.append(f"<circle cx='{X(b['level']):.1f}' cy='{zero:.1f}' r='5.5' fill='#fff' stroke='#0f172a' stroke-width='2'/>")
        g.append(f"<text x='{X(b['level']) + dx:.1f}' y='{zero + 22:.1f}' text-anchor='{anchor}' class='ax' font-weight='700' fill='#0f172a'>BE {num(b['level'])}</text>")
    legend = ("<div class='legend'><span><i style='background:#1d4ed8'></i>P&amp;L at expiry</span>"
              + ("<span><i class='dash'></i>Estimated P&amp;L today</span>" if mtm else "")
              + "<span><i style='background:rgba(22,163,74,.5)'></i>Profit zone</span>"
                "<span><i style='background:rgba(220,38,38,.45)'></i>Loss zone</span></div>")
    return (f"<section class='card'><h2>Payoff chart</h2>"
            f"<svg viewBox='0 0 {W} {H}' width='100%' role='img' aria-label='Payoff at expiry'>{''.join(g)}</svg>{legend}</section>")


def _k(v: float) -> str:
    if v >= 100000:
        return f"{v / 100000:.1f}L"
    if v >= 1000:
        return f"{v / 1000:.0f}k"
    return f"{v:.0f}"


def _kpi(label: str, value: str, cls: str = "", sub: str = "") -> str:
    return (f"<div class='kpi {cls}'><div class='kl'>{label}</div><div class='kv'>{value}</div>"
            f"{f'<div class=ks>{sub}</div>' if sub else ''}</div>")


def render_report(a: dict[str, Any], title: str, curve: dict[str, Any] | None, generated: str, disclaimer: str,
                  capital: float | None = None) -> str:
    naked = bool(a.get("naked"))
    meets = a.get("meets_target")
    target = a.get("target")
    rg = a["range"]

    # ---- verdict banner
    if naked:
        verdict = (f"<div class='verdict warn'><b>HIGH RISK &mdash; UNCOVERED.</b> "
                   f"{e((a.get('naked_safety') or {}).get('warning', 'Loss can be far larger than the premium collected.'))}</div>")
    elif target is not None and meets:
        verdict = (f"<div class='verdict good'><b>&#10003; Meets your target.</b> Profit stays at or above "
                   f"<b>{inr(target)}</b> everywhere between {num(rg['low'])} and {num(rg['high'])} "
                   f"({rg['down_pct']:+g}% to {rg['up_pct']:+g}%).</div>")
    elif target is not None:
        verdict = (f"<div class='verdict bad'><b>&#10007; Does not meet your target of {inr(target)}</b> across the whole range. "
                   f"The lowest profit in range is <b>{inr(a['min_profit_in_range'])}</b>.</div>")
    else:
        verdict = ""

    mp = "Unlimited" if a.get("max_profit_unlimited") else inr(a.get("max_profit"))
    ml = "Unlimited" if a.get("max_loss_unlimited") else inr(a.get("max_loss"))
    net = a.get("net_premium")
    kpis = "".join([
        _kpi("Min profit in range", inr(a["min_profit_in_range"], True), tone(a["min_profit_in_range"]), f"at NIFTY {num(a['min_profit_at'])}"),
        _kpi("Max profit", mp, "gain"),
        _kpi("Max loss", ml, "loss"),
        _kpi("Net credit" if (net or 0) >= 0 else "Net debit", inr(abs(net) if net is not None else None), "gain" if (net or 0) >= 0 else "loss"),
        _kpi("Margin (estimate)", inr(a["margin"]["estimate"]), "neutral"),
        _kpi("Return on margin", f"{a['return_on_margin'] * 100:.1f}%" if a.get("return_on_margin") is not None else "&ndash;",
             tone(a.get("return_on_margin"))),
        _kpi("Reward : risk", f"1 : {1 / a['reward_risk']:.1f}" if a.get("reward_risk") else "&ndash;", "neutral"),
        _kpi("Orders / lots", f"{a['costs']['orders']} / {a['costs']['lots']}", "neutral"),
    ])

    be = " &nbsp;&middot;&nbsp; ".join(f"<b>{num(b['level'])}</b> <span class='mut'>({b['pct']:+.2f}%)</span>" for b in a["breakevens"]) or "none"
    ls = a.get("loss_start") or {}
    loss_bits = []
    if ls.get("lower"):
        loss_bits.append(f"below <b class='lossc'>{num(ls['lower'])}</b> ({ls['lower_pct']:+.2f}%)")
    if ls.get("upper"):
        loss_bits.append(f"above <b class='lossc'>{num(ls['upper'])}</b> ({ls['upper_pct']:+.2f}%)")
    loss_start = " and ".join(loss_bits) or "no loss within the modelled moves"

    # ---- orders
    leg_rows = ""
    for l in a["legs"]:
        buy = l["side"] == "BUY"
        bid = f"{l['bid']:.2f}" if l.get('bid') else '&ndash;'
        ask = f"{l['ask']:.2f}" if l.get('ask') else '&ndash;'
        leg_rows += (f"<tr><td><span class='tag {'buy' if buy else 'sell'}'>{e(l['side'])}</span></td>"
                     f"<td class='strong'>{'Index future (FUT)' if l['right'] == 'F' else str(format(l['strike'], 'g')) + ' ' + e(l['right']) + 'E'}</td><td>{e(l['expiry'])}</td>"
                     f"<td class='r'>{l['lots']}</td><td class='r'>{l['quantity']}</td>"
                     f"<td class='r'>{bid}</td><td class='r'>{ask}</td>"
                     f"<td class='r strong'>{l['entry_price']:.2f}</td><td>{e(l['price_basis'])}</td>"
                     f"<td class='r {tone(l.get('premium_cashflow'))}c'>{inr(l.get('premium_cashflow'), True)}</td></tr>")

    # ---- stress
    lo_pct, hi_pct = rg["down_pct"], rg["up_pct"]
    st = a.get("stress", [])
    use_cap = bool(capital and capital > 0)
    base = float(capital) if use_cap else float(a["margin"]["estimate"] or 0)
    base_lbl = "capital" if use_cap else "margin"

    def pc(v: float) -> str:
        if base <= 0:
            return "&ndash;"
        p = v / base * 100
        return f"{'&minus;' if p < 0 else '+' if p > 0 else ''}{abs(p):.1f}%"

    in_vals = [s["expiry_pnl"] for s in st if lo_pct - 1e-9 <= s["pct"] <= hi_pct + 1e-9] + [a["min_profit_in_range"]]
    worst_in, best_in = min(in_vals), max(in_vals + [a["max_profit_in_range"]])
    risk_strip = (f"<div class='riskstrip'><b>Risk on your {base_lbl} {inr(base)}</b>"
                  f"<span class='pill {tone(worst_in)}p'>{'worst' if worst_in < 0 else 'lowest'} in range {pc(worst_in)}</span>"
                  f"<span class='pill gainp'>best in range {pc(best_in)}</span>"
                  + ("" if a.get("max_loss") is None or a.get("max_loss_unlimited") else f"<span class='pill lossp'>absolute worst {pc(a['max_loss'])}</span>")
                  + ("<span class='pill lossp'>loss unlimited</span>" if a.get("max_loss_unlimited") else "")
                  + "</div>")
    mx = max([abs(s["expiry_pnl"]) for s in st] + [1])
    stress_rows = ""
    for s in st:
        inside = lo_pct - 1e-9 <= s["pct"] <= hi_pct + 1e-9
        edge = abs(s["pct"] - lo_pct) < 1e-6 or abs(s["pct"] - hi_pct) < 1e-6
        here = abs(s["pct"]) < 1e-9
        w = abs(s["expiry_pnl"]) / mx * 100
        side = "gainbar" if s["expiry_pnl"] >= 0 else "lossbar"
        badge = ("<span class='chip you'>YOU ARE HERE</span>" if here else "<span class='chip edge'>range edge</span>" if edge else "")
        stress_rows += (f"<tr class='{'in' if inside else ''} {'hl' if (here or edge) else ''}'>"
                        f"<td class='strong'>{s['pct']:+g}% {badge}</td><td class='r'>{num(s['nifty'])}</td>"
                        f"<td class='r strong {tone(s['expiry_pnl'])}c'>{inr(s['expiry_pnl'], True)}</td>"
                        f"<td class='r'><span class='pcpill {tone(s['expiry_pnl'])}p'>{pc(s['expiry_pnl'])}</span></td>"
                        f"<td class='barcell'><div class='bar {side}' style='width:{w:.0f}%'></div></td>"
                        f"<td class='r {tone(s['mtm_now_pnl'])}c'>{inr(s['mtm_now_pnl'], True)}</td></tr>")

    # ---- hedges
    hedge_html = ""
    hd = a.get("hedges") or {}
    if hd.get("suggestions"):
        cards = ""
        for h in hd["suggestions"]:
            al = h["add_leg"]
            cards += (f"<div class='hcard'><div class='hside'>{'If NIFTY falls' if h['side'] == 'downside' else 'If NIFTY rallies'}</div>"
                      f"<div class='htitle'>{e(h['title'])}</div>"
                      f"<div class='hrow'><span>Worst case</span><span><s class='lossc'>{inr(h['worst_before'])}</s> &rarr; <b class='{tone(h['worst_after'])}c'>{inr(h['worst_after'])}</b></span></div>"
                      f"<div class='hrow'><span>Hedge cost</span><b>{inr(h['hedge_cost'])}</b></div>"
                      f"<div class='hrow'><span>Loss reduced by</span><b class='gainc'>{inr(h['stress_loss_reduced_by'])}</b></div>"
                      f"<div class='mut small'>{al['lots']} lot &times; {'FUT ' + e(al['expiry']) if al['right'] == 'F' else format(al['strike'], 'g') + ' ' + e(al['right']) + 'E'} @ &#8377;{al['price']:.2f} ({e(al['price_basis'])})</div></div>")
        hedge_html = f"<section class='card'><h2>Hedge suggestions</h2><div class='hgrid'>{cards}</div></section>"
    fh = hd.get("futures") or {}
    if fh:
        rec = fh.get("recommended")
        c = fh.get("contract") or {}
        gm = fh.get("gap_model") or {}
        head = (f"<p class='mut small'>{e(c.get('name') or '')}: gap model {gm.get('start', 0):.0f} points after the last "
                f"expiry down to {gm.get('end', 0):.0f} in the final week, today {gm.get('gap_today', 0):.0f}. Charges about "
                f"{inr(fh.get('charges_per_lot'))} per lot, open and close.</p>")
        if not rec:
            body = f"<p class='mut small'>{e(fh.get('no_hedge_reason') or '')}</p>"
        else:
            sc = fh.get("scenarios") or []
            ths = "".join(f"<th class='r'>{s_['level']:,.0f}<br><span class='mut'>{s_['pct']:+.1f}%</span></th>" for s_ in sc)
            trs = ""
            for w in fh.get("weeks") or []:
                tds = "".join(f"<td class='r {tone(v)}c'>{inr(v, True)}<br><span class='mut'>without {inr(w0, True)}</span></td>"
                              for v, w0 in zip(w["with"], w["without"]))
                trs += f"<tr><td>{e(w['date'])}<br><span class='mut'>{e(w.get('event') or '')}</span></td><td class='r'>{w['gap']:.0f}</td>{tds}</tr>"
            body = (f"<div class='htitle'>{e(rec['title'])}</div><p class='small'>{e(rec['verdict'])} {e(rec['close_note'])}</p>"
                    f"<table><thead><tr><th>Date</th><th class='r'>Gap</th>{ths}</tr></thead><tbody>{trs}</tbody></table>")
        hedge_html += f"<section class='card'><h2>Futures hedge, week by week</h2>{head}{body}</section>"
    th = (hd.get("time_hedges") or {}).get("suggestions") or []
    if th:
        cards = ""
        for t in th:
            cards += (f"<div class='hcard'><div class='hside'>{'If NIFTY falls' if t['side'] == 'downside' else 'If NIFTY rallies'}</div>"
                      f"<div class='htitle'>{e(t['title'])}</div>"
                      f"<div class='hrow'><span>Worst case</span><span><s class='lossc'>{inr(t['worst_before'])}</s> &rarr; <b class='{tone(t['worst_after'])}c'>{inr(t['worst_after'])}</b></span></div>"
                      f"<div class='hrow'><span>Hedge cost</span><b>{inr(t['hedge_cost'])}</b></div>"
                      f"<div class='hrow'><span>Value left at near expiry</span><b>{inr(t['residual_value_at_near_expiry'])}</b></div>"
                      f"<div class='mut small'>{e(t['roll_plan'])}</div></div>")
        hedge_html += f"<section class='card'><h2>Next-expiry hedges</h2><div class='hgrid'>{cards}</div></section>"

    notes = "".join(f"<li>{e(n)}</li>" for n in (a.get("notes") or []))
    cs = a["costs"]
    status = e(str(a.get("data_status") or ""))
    chips = (f"<span class='chip {'riskhi' if naked else 'risklo'}'>{e(a['risk_label'])}</span>"
             f"<span class='chip data'>{status}</span>"
             f"<span class='chip'>{e(a.get('pricing_label', ''))}</span>")

    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)}</title>
<style>
:root{{--ink:#0f172a;--mut:#64748b;--line:#e2e8f0;--bg:#f1f5f9;--gain:#15803d;--gainbg:#dcfce7;--loss:#b91c1c;--lossbg:#fee2e2;--brand:#1d4ed8;--warn:#b45309;--warnbg:#fef3c7}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 -apple-system,"Segoe UI",Inter,Roboto,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.wrap{{max-width:1000px;margin:0 auto;padding:0 20px 40px}}
header.top{{background:linear-gradient(120deg,#1e3a8a 0%,#1d4ed8 45%,#0d9488 100%);color:#fff;padding:34px 0 64px}}
header.top .wrap{{padding-bottom:0}}
.brand{{font-weight:700;letter-spacing:.3px;opacity:.9;font-size:14px;text-transform:uppercase}}
h1{{margin:6px 0 4px;font-size:32px;line-height:1.15;letter-spacing:-.5px}}
.sub{{opacity:.85;font-size:13px}}
.chips{{margin-top:14px;display:flex;flex-wrap:wrap;gap:8px}}
.chip{{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);color:#fff}}
main{{margin-top:-44px}}
.card{{background:#fff;border:1px solid var(--line);border-radius:18px;padding:22px 24px;margin:0 0 18px;box-shadow:0 6px 24px rgba(15,23,42,.06)}}
h2{{margin:0 0 14px;font-size:19px;letter-spacing:-.2px}}
.verdict{{border-radius:14px;padding:14px 18px;margin:0 0 18px;font-size:16px;border:2px solid}}
.verdict.good{{background:var(--gainbg);border-color:#4ade80;color:#14532d}}
.verdict.bad{{background:var(--lossbg);border-color:#f87171;color:#7f1d1d}}
.verdict.warn{{background:var(--warnbg);border-color:#f59e0b;color:#78350f}}
.summary{{font-size:16px;margin:0}}
.kgrid{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:16px}}
.kpi{{border-radius:14px;padding:14px 16px;background:#f8fafc;border:1px solid var(--line);border-left:6px solid #94a3b8}}
.kpi.gain{{background:var(--gainbg);border-color:#bbf7d0;border-left-color:#16a34a}}
.kpi.loss{{background:var(--lossbg);border-color:#fecaca;border-left-color:#dc2626}}
.kpi.neutral{{border-left-color:var(--brand)}}
.kl{{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:var(--mut)}}
.kv{{font-size:24px;font-weight:800;letter-spacing:-.5px;font-variant-numeric:tabular-nums;margin-top:2px}}
.kpi.gain .kv{{color:var(--gain)}}.kpi.loss .kv{{color:var(--loss)}}
.ks{{font-size:12px;color:var(--mut)}}
.facts{{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;margin-top:18px;font-size:14px}}
.facts div{{padding:8px 0;border-top:1px solid var(--line)}}
.facts .k{{display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:var(--mut)}}
table{{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}}
th{{font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--mut);text-align:left;padding:8px 8px;border-bottom:2px solid var(--line)}}
td{{padding:9px 8px;border-bottom:1px solid var(--line)}}
.r{{text-align:right}}th.r{{text-align:right}}
.strong{{font-weight:700}}
.tag{{display:inline-block;min-width:52px;text-align:center;font-weight:800;font-size:12px;padding:3px 8px;border-radius:8px;color:#fff}}
.tag.buy{{background:#16a34a}}.tag.sell{{background:#dc2626}}
.gainc{{color:var(--gain);font-weight:700}}.lossc{{color:var(--loss);font-weight:700}}.flatc{{color:var(--mut)}}
.mut{{color:var(--mut)}}.small{{font-size:12px}}
tr.in td{{background:#f8fafc}}
tr.hl td{{background:#eff6ff;border-bottom-color:#bfdbfe}}
.chip.you{{background:var(--brand);border-color:var(--brand);color:#fff;font-size:10px;margin-left:6px}}
.chip.edge{{background:#dbeafe;border-color:#93c5fd;color:#1e40af;font-size:10px;margin-left:6px}}
.chip.risklo{{background:#dcfce7;border-color:#86efac;color:#14532d}}
.chip.riskhi{{background:#fee2e2;border-color:#fca5a5;color:#7f1d1d}}
.barcell{{width:22%}}
.riskstrip{{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:0 0 14px;font-size:14px}}
.pill,.pcpill{{border-radius:8px;padding:2px 9px;font-weight:800}}.pcpill{{display:inline-block;min-width:64px;text-align:right;font-size:13px}}
.gainp{{background:var(--gainbg);color:var(--gain)}}.lossp{{background:var(--lossbg);color:var(--loss)}}.flatp{{background:#e2e8f0;color:var(--mut)}}
.bar{{height:10px;border-radius:6px}}.gainbar{{background:linear-gradient(90deg,#4ade80,#16a34a)}}.lossbar{{background:linear-gradient(90deg,#fca5a5,#dc2626)}}
.hgrid{{display:grid;grid-template-columns:1fr 1fr;gap:14px}}
.hcard{{border:2px solid var(--line);border-radius:14px;padding:14px 16px}}
.hside{{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:var(--brand)}}
.htitle{{font-weight:800;font-size:16px;margin:2px 0 8px}}
.hrow{{display:flex;justify-content:space-between;padding:4px 0;border-top:1px dashed var(--line);font-size:14px}}
svg{{display:block}}.ax{{font-size:12px;fill:#475569}}
.legend{{display:flex;gap:18px;flex-wrap:wrap;font-size:12px;color:var(--mut);margin-top:8px}}
.legend i{{display:inline-block;width:18px;height:8px;border-radius:3px;margin-right:6px;vertical-align:middle}}
.legend i.dash{{background:repeating-linear-gradient(90deg,#f59e0b 0 6px,transparent 6px 10px);height:3px}}
ul.notes{{margin:0;padding-left:20px;color:#334155}}
footer{{font-size:12px;color:var(--mut);padding:6px 4px}}
@media(max-width:760px){{.kgrid{{grid-template-columns:1fr 1fr}}.facts,.hgrid{{grid-template-columns:1fr}}h1{{font-size:25px}}}}
@media print{{body{{background:#fff}}.card{{box-shadow:none;break-inside:avoid}}header.top{{padding:20px 0 50px}}}}
</style></head><body>
<header class="top"><div class="wrap"><div class="brand">QuantDrift &middot; strategy report</div>
<h1>{e(a['name'])}</h1>
<div class="sub">Generated {e(generated)} &middot; NIFTY reference {num(a['reference_spot'], 2)} &middot; expiry {e(', '.join(a.get('expiries', [])))}</div>
<div class="chips">{chips}</div></div></header>
<div class="wrap"><main>
<section class="card">{verdict}<p class="summary">{e(a['summary'])}</p>
<div class="kgrid">{kpis}</div>
<div class="facts">
<div><span class="k">Breakevens at expiry</span>{be}</div>
<div><span class="k">Losses start</span>{loss_start}</div>
<div><span class="k">Your range</span>{num(rg['low'])} &ndash; {num(rg['high'])} ({rg['down_pct']:+g}% / {rg['up_pct']:+g}%)</div>
<div><span class="k">Margin</span>{e(a['margin']['method'])}<br><span class="mut small">{e(a['margin']['label'])}</span></div>
</div></section>
{_chart(a, curve)}
<section class="card"><h2>Orders to place (manually)</h2>
<table><tr><th>Side</th><th>Contract</th><th>Expiry</th><th class="r">Lots</th><th class="r">Qty</th><th class="r">Bid</th><th class="r">Ask</th><th class="r">Price used</th><th>Basis</th><th class="r">Premium</th></tr>{leg_rows}</table>
<p class="mut small">QuantDrift never places orders. Sell legs are priced at the bid and buy legs at the ask, plus slippage. Positive premium = money received, negative = money paid.</p></section>
<section class="card"><h2>Costs</h2>
<div class="facts" style="margin-top:0">
<div><span class="k">Entry charges</span>{inr(cs['entry']['total'])}</div>
<div><span class="k">Brokerage ({cs['orders']} orders, open + close)</span>{inr(cs['brokerage_total'])}</div>
<div><span class="k">Slippage (already in prices)</span>{inr(cs.get('slippage_total'))}</div>
<div><span class="k">Close-out charges at spot</span>{inr(cs.get('close_at_reference', {}).get('total'))}</div></div></section>
<section class="card"><h2>Stress test</h2>{risk_strip}
<table><tr><th>NIFTY move</th><th class="r">NIFTY</th><th class="r">P&amp;L at expiry</th><th class="r">% of {base_lbl}</th><th></th><th class="r">If it happened today (est.)</th></tr>{stress_rows}</table>
<p class="mut small">Shaded rows are inside your selected range. Expiry P&amp;L is exact after costs; &ldquo;today&rdquo; is a Black-Scholes estimate.</p></section>
{hedge_html}
{f"<section class='card'><h2>Notes</h2><ul class='notes'>{notes}</ul></section>" if notes else ""}
<footer>{e(disclaimer)}</footer>
</main></div></body></html>"""
