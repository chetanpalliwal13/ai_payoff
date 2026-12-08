import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Analysis, type Curve, type PricedLeg } from "../api";
import NumberFlow from "@number-flow/react";
import { GreekTiles } from "./Live";
import { useUnderlying } from "../lib/underlying";
import { daysTo, inr, lvl, pct } from "../lib/format";
import { interp, snapPct } from "../lib/interp";
import PayoffChart, { type Series } from "./PayoffChart";
import { Button, ErrorNote, Spinner } from "./ui";
import { chipCls } from "./plan/ExpiryPicker";

/** Toggle chip; shares its look with every other selected-state chip in the app. */
function QChip({ on, onClick, title, children }: { on?: boolean; onClick?: () => void; title?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} title={title} onClick={onClick} className={`${chipCls(!!on)} gap-1 border border-[var(--line)] ${on ? "!border-transparent" : ""}`}>
      {children}
    </button>
  );
}

const ZOOMS = [15, 10, 7, 5, 3, 2, 1];   // visible half-width in % (smaller = zoomed in)
const QUICK = [-10, -5, -3, -2, 0, 2, 3, 5, 10];
const QUICK_MAIN = [-5, -2, 0, 2, 5];
const LEG_COLORS = ["var(--series-3)", "var(--series-4)", "var(--series-5)", "var(--series-2)"];

export interface Summary { maxProfit: number | null; maxLoss: number | null; lossUnlimited: boolean; breakevens: number[]; net: number; margin: number | null }

interface Props {
  legs: PricedLeg[];
  reference: number;
  range?: [number, number] | null;
  sigma?: number | null;       // 1σ move in index points (implied vol): shown as bands on the chart
  compact?: boolean;
  lotSize?: number;            // static builder: lot size typed by the user
  summary?: Summary;           // Live page: at-a-glance strip above the chart tabs (only with `compact`)
  greeks?: Analysis["greeks"]; // enables the Greeks tab
  hero?: boolean;              // strategy screen: readouts as a compact strip above a taller chart, no leg table
}

/** Interactive ±15% payoff explorer. Every number comes from the backend payoff engine. */
export default function Explorer({ legs, reference, range, sigma, compact, lotSize, hero, summary, greeks }: Props) {
  const u = useUnderlying();
  const [center, setCenter] = useState(reference);
  const [movePct, setMovePct] = useState(0);         // slider, relative to `center`
  const [zoom, setZoom] = useState<number>(15);
  const [showMtm, setShowMtm] = useState(true);
  const [showLegs, setShowLegs] = useState(false);
  const [mtmDays, setMtmDays] = useState(0);
  const [curve, setCurve] = useState<Curve | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [typed, setTyped] = useState("");
  const [view, setView] = useState<"payoff" | "table" | "greeks">("payoff");

  const legsKey = JSON.stringify(legs);
  const firstExpiry = useMemo(() => legs.map((l) => l.expiry).sort()[0], [legsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxDays = firstExpiry ? Math.floor(daysTo(firstExpiry)) : 0;

  useEffect(() => { setCenter(reference); setMovePct(0); }, [reference, legsKey]);

  // Open zoomed to the breakeven span (about 1.5x the farthest breakeven) instead of the full +/-15% window.
  const beKey = curve?.breakevens.join(",") ?? "";
  useEffect(() => {
    if (!curve?.breakevens.length) { setZoom(15); return; }
    const far = Math.max(...curve.breakevens.map((b) => Math.abs(b / reference - 1) * 100));
    setZoom(ZOOMS.slice().reverse().find((z) => z >= far * 1.5) ?? 15);
  }, [legsKey, beKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!legs.length) return;
    let cancel = false;
    setLoading(true);
    const t = setTimeout(() => {
      api.curve({ legs, reference_spot: reference, center, window_pct: 15, step_pct: 0.25, include_mtm: true, mtm_days_forward: mtmDays, lot_size: lotSize })
        .then((c) => { if (!cancel) { setCurve(c); setErr(null); } })
        .catch((e) => !cancel && setErr(String(e.message ?? e)))
        .finally(() => !cancel && setLoading(false));
    }, 120);
    return () => { cancel = true; clearTimeout(t); };
  }, [legsKey, reference, center, mtmDays, lotSize]); // eslint-disable-line react-hooks/exhaustive-deps

  const level = center * (1 + movePct / 100);
  const fromRef = (level / reference - 1) * 100;
  const atEdge = Math.abs(movePct) >= 15 - 1e-9;

  const chartBox = useRef<HTMLDivElement>(null);
  const zoomBy = (dir: 1 | -1) => setZoom((z) => {
    const i = ZOOMS.findIndex((v) => v <= z);
    const at = i < 0 ? ZOOMS.length - 1 : (ZOOMS[i] === z ? i : i - 1);
    return ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, at + dir))];
  });

  // Ctrl/⌘ + scroll (or pinch) zooms the chart; plain scrolling still scrolls the page
  useEffect(() => {
    const el = chartBox.current;
    if (!el) return;
    const f = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1); } };
    el.addEventListener("wheel", f, { passive: false });
    return () => el.removeEventListener("wheel", f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const goLevel = (x: number) => {
    const p = (x / center - 1) * 100;
    if (Math.abs(p) <= 15) setMovePct(snapPct(p));
    else { setCenter(x); setMovePct(0); }
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.25;
    if (e.key === "ArrowRight") { setMovePct((m) => Math.min(15, snapPct(m + step))); e.preventDefault(); }
    if (e.key === "ArrowLeft") { setMovePct((m) => Math.max(-15, snapPct(m - step))); e.preventDefault(); }
    if (e.key === "Home") { setCenter(reference); setMovePct(0); }
  };

  const series: Series[] = useMemo(() => {
    if (!curve) return [];
    const s: Series[] = [{ name: "At expiry", x: curve.x, y: curve.expiry, color: "var(--series-1)", primary: true, width: 2.25 }];
    if (showMtm && curve.mtm) s.push({ name: mtmDays ? `Est. MTM in ${mtmDays}d` : "Est. MTM today", x: curve.x, y: curve.mtm, color: "var(--series-2)", dashed: true });
    if (showLegs && curve.legs.length === legs.length) curve.legs.forEach((ys, i) => {
      const l = legs[i];
      s.push({ name: `${l.lots > 0 ? "Buy" : "Sell"} ${Math.abs(l.lots)}× ${l.strike} ${l.right}E`, x: curve.x, y: ys, color: LEG_COLORS[i % LEG_COLORS.length], width: 1, faint: true });
    });
    return s;
  }, [curve, showMtm, showLegs, mtmDays, legsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomDomain: [number, number] | undefined = curve
    ? (() => {
        const lo = curve.x[0], hi = curve.x[curve.x.length - 1];
        if (zoom >= 15) return [lo, hi];
        const half = center * zoom / 100;
        let a = level - half, b = level + half;
        if (a < lo) { b += lo - a; a = lo; }
        if (b > hi) { a -= b - hi; b = hi; }
        return [Math.max(a, lo), Math.min(b, hi)];
      })()
    : undefined;

  const expAt = curve ? interp(curve.x, curve.expiry, level) : null;
  const mtmAt = curve?.mtm ? interp(curve.x, curve.mtm, level) : null;

  const tile = "flex flex-col gap-0.5 rounded-md border border-[var(--line)] px-3 py-2";
  const pnlTile = `flex flex-col gap-0.5 rounded-md border px-3 py-2 ${expAt === null ? "border-[var(--line)]" : expAt < 0 ? "border-[var(--bad)]/30 bg-[var(--bad-fill)]" : "border-[var(--good)]/30 bg-[var(--good-fill)]"}`;
  const cap = "t-label";
  const tone = (v: number | null) => (v !== null && v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]");
  const [more, setMore] = useState(false);
  const step = (d: number) => setMovePct((m) => Math.max(-15, Math.min(15, snapPct(m + d))));

  return (
    <div className="flex flex-col gap-4" onKeyDown={onKey} title="Keyboard: ← / → move 0.25% (Shift = 1%), Home resets. Ctrl/⌘ + scroll zooms.">
      {err && <ErrorNote>{err}</ErrorNote>}

      {/* readout: what happens if the index ends at the marked level */}
      {hero ? (
        <div className="grid grid-cols-1 divide-y divide-[var(--line)] border-b border-[var(--line)] pb-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="flex flex-col gap-0.5 px-5 py-2 first:pl-0">
            <span className={cap}>{u} at expiry</span>
            <span className="num t-title">{lvl(level)}</span>
            <span className="num t-caption">{pct(fromRef)} from spot {lvl(reference)}</span>
          </div>
          <div className="flex flex-col gap-0.5 px-5 py-2">
            <span className={cap}>P&amp;L at expiry</span>
            <span className={`num t-display ${tone(expAt)}`}>{expAt === null ? "—" : inr(expAt, { sign: true })}</span>
            <span className="t-caption">{curve?.expiry_exact ? "After costs, exact settlement" : "After costs, model (mixed expiries)"}</span>
          </div>
          <div className="flex flex-col gap-0.5 px-5 py-2 first:pl-0">
            <span className={cap}>If it happened {mtmDays ? `in ${mtmDays}d` : "today"}</span>
            <span className={`num t-title ${tone(mtmAt)}`}>{mtmAt === null ? "—" : inr(mtmAt, { sign: true })}</span>
            <span className="t-caption">Est. mark-to-market</span>
          </div>
        </div>
      ) : (
      <div className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-3"}`}>
        <div className={tile}>
          <span className={cap}>{u} at expiry</span>
          <span className="num t-title">{lvl(level)}</span>
          <span className="num t-caption">{pct(fromRef)} from spot {lvl(reference)}</span>
        </div>
        <div className={pnlTile}>
          <span className={cap}>P&amp;L at expiry, after costs</span>
          <span className={`num t-display ${tone(expAt)}`}>{expAt === null ? "—" : inr(expAt, { sign: true })}</span>
          <span className="t-caption">{curve?.expiry_exact ? "Exact settlement value" : "Model value (mixed expiries)"}</span>
        </div>
        <div className={tile}>
          <span className={cap}>If it happened {mtmDays ? `in ${mtmDays}d` : "today"}</span>
          <span className={`num t-title ${tone(mtmAt)}`}>{mtmAt === null ? "—" : inr(mtmAt, { sign: true })}</span>
          <span className="t-caption">Estimated mark-to-market (model)</span>
        </div>
      </div>
      )}

      {compact && summary && <SummaryStrip s={summary} />}

      {/* chart views, like a trading terminal: Payoff chart or the same numbers as a P&L table */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Chart view" className="flex gap-1 rounded-xl bg-[var(--surface-2)] p-1">
          {([["payoff", "Payoff"], ["table", "P&L table"], ...(greeks ? [["greeks", "Greeks"]] : [])] as ["payoff" | "table" | "greeks", string][]).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={`h-8 rounded-lg px-3.5 text-[13px] font-medium transition-all ${view === v ? "bg-[var(--surface)] text-[var(--ink)] shadow-[0_0_0_1px_var(--line),0_1px_3px_rgba(16,24,40,.12)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}>{l}</button>
          ))}
        </div>
        <span className="num inline-flex h-8 items-center gap-2 rounded-full bg-[var(--surface-2)] px-3.5 text-[13px] shadow-[0_0_0_1px_var(--line)]">
          <span className="text-[var(--ink-2)]">Spot</span><b>{lvl(reference)}</b>
          {Math.abs(fromRef) > 0.004 && <><span className="text-[var(--ink-2)]">→ target</span><b className="text-[var(--warn-ink)]">{lvl(level)}</b><span className="text-[var(--ink-2)]">({pct(fromRef)})</span></>}
        </span>
      </div>

      {view === "greeks" && greeks && (
        <div className="flex flex-col gap-1.5"><GreekTiles g={greeks} className="sm:grid-cols-4" /><span className="t-caption">Model estimate (Black-Scholes), for the whole position.</span></div>
      )}

      {/* chart toolbar: zoom on the left, overlays on the right */}
      <div className={`${view === "greeks" ? "hidden" : "flex"} flex-wrap items-center justify-between gap-2`}>
        <div role="radiogroup" className="flex flex-wrap gap-1.5">
          {[15, 10, 5, 3, 1].map((z) => (
            <button key={z} role="radio" aria-checked={zoom === z} title={`Show ±${z}% around the level`} onClick={() => setZoom(z)}
              className={`num ${chipCls(zoom === z)}`}>±{z}%</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <QChip on={showMtm} onClick={() => setShowMtm((v) => !v)} title="Dashed line: estimated value before expiry">Value today</QChip>
          <QChip on={showLegs} onClick={() => setShowLegs((v) => !v)} title="Draw each leg on its own">Each leg</QChip>
          {loading && <Spinner />}
        </div>
      </div>

      {view === "table" && curve && (() => {
        const lv = [-10, -7, -5, -3, -2, -1, 0, 1, 2, 3, 5, 7, 10].map((q) => reference * (1 + q / 100));
        const maxAbs = Math.max(1, ...lv.map((x) => Math.abs(interp(curve.x, curve.expiry, x))));
        return (
          <div className="tbl-wrap is-flat max-h-[28rem] overflow-y-auto">
            <table className="tbl is-dense is-num">
              <thead><tr><th>{u} level</th><th>Move</th><th>At expiry</th><th>{mtmDays ? `In ${mtmDays}d (est.)` : "Today (est.)"}</th></tr></thead>
              <tbody>
                {lv.map((x) => {
                  const e = interp(curve.x, curve.expiry, x), m = curve.mtm ? interp(curve.x, curve.mtm, x) : null, mv = (x / reference - 1) * 100;
                  return (
                    <tr key={x} className={Math.abs(mv) < 1e-6 ? "bg-[var(--accent-soft)] font-semibold" : ""}>
                      <td className="num">{lvl(x)}</td><td className="num">{Math.abs(mv) < 1e-6 ? "Spot" : pct(mv, 0)}</td>
                      <td className={`${tone(e)}`}>
                        <span aria-hidden className="mr-2 hidden h-1.5 w-14 overflow-hidden rounded-full bg-[var(--surface-2)] align-middle sm:inline-block"><span className={`block h-full rounded-full ${e < 0 ? "ml-auto bg-[var(--bad)]" : "bg-[var(--good)]"}`} style={{ width: `${Math.max(4, (Math.abs(e) / maxAbs) * 100)}%`, opacity: 0.75 }} /></span>
                        {inr(e, { sign: true })}
                      </td>
                      <td className={m === null ? "" : tone(m)}>{m === null ? "—" : inr(m, { sign: true })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })()}

      <div className={`relative -mx-1 ${view !== "payoff" ? "hidden" : ""}`} ref={chartBox}>
        {curve && (
          <PayoffChart
            series={series} reference={reference} range={range} sigma={sigma} breakevens={curve.breakevens}
            marker={level} domain={zoomDomain} onPick={goLevel} height={compact ? 300 : hero ? 480 : 440}
          />
        )}
      </div>

      {/* move the marker: slider, one-tap levels, exact entry */}
      <div className={hero ? "flex flex-col gap-3 border-t border-[var(--line)] pt-4" : "flex flex-col gap-3 rounded-md bg-[var(--surface-2)] p-4"}>
        <div className="flex items-center gap-3 pt-6">
          <span className="num t-caption w-16 text-right">{lvl(center * 0.85)}</span>
          <div className="relative flex-1">
            <span aria-hidden className="num pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-[var(--warn)] px-1.5 py-0.5 text-[11px] font-bold text-[#3a2600] shadow-sm after:absolute after:left-1/2 after:top-full after:-ml-1 after:border-4 after:border-transparent after:border-t-[var(--warn)]" style={{ left: `calc(${((movePct + 15) / 30) * 100}% + ${(0.5 - (movePct + 15) / 30) * 16}px)` }}>{lvl(level)}</span>
            <input aria-label={`${u} target level`} type="range" min={-15} max={15} step={0.25} value={movePct}
              onChange={(e) => setMovePct(Number(e.target.value))} className="block h-2 w-full accent-[var(--warn)]" />
          </div>
          <span className="num t-caption w-16">{lvl(center * 1.15)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(more ? QUICK : QUICK_MAIN).map((q) => {
            const target = reference * (1 + q / 100);
            return <QChip key={q} on={Math.abs(level - target) < 0.5} onClick={() => goLevel(target)}><span className="num">{q > 0 ? `+${q}` : q}%</span></QChip>;
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" kind="ghost" onClick={() => setMore((v) => !v)} aria-expanded={more}>{more ? "Fewer controls" : "More controls"}</Button>
          {(center !== reference || movePct !== 0) && <Button size="sm" onClick={() => { setCenter(reference); setMovePct(0); }} title="Home">Reset</Button>}
          {atEdge && <Button kind="primary" size="sm" onClick={() => { setCenter(level); setMovePct(0); }} title="Open a new ±15% window around this level; the original spot stays marked">Recentre here</Button>}
        </div>
        {more && <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => step(-0.25)} title="−0.25% (←)">−0.25%</Button>
          <Button size="sm" onClick={() => step(0.25)} title="+0.25% (→)">+0.25%</Button>
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); const v = Number(typed); if (v > 0) goLevel(v); }}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Go to ${u} level`} inputMode="decimal" className="num t-body h-9 w-40 px-3" />
            <Button size="sm" type="submit">Go</Button>
          </form>
        </div>}
        {showMtm && maxDays > 0 && (
          <div className="flex items-center gap-3 pt-6">
            <span className="t-caption w-16 text-right">Today</span>
            <div className="relative flex-1">
              <span aria-hidden className="num pointer-events-none absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--warn)] px-1.5 py-0.5 text-[11px] font-bold text-[#3a2600] shadow-sm after:absolute after:left-1/2 after:top-full after:-ml-1 after:border-4 after:border-transparent after:border-t-[var(--warn)]" style={{ left: `calc(${(mtmDays / maxDays) * 100}% + ${(0.5 - mtmDays / maxDays) * 16}px)` }}>{mtmDays === 0 ? "Today" : `+${mtmDays}d`}</span>
              <input aria-label="Target date, days from today" type="range" min={0} max={maxDays} step={1} value={mtmDays} onChange={(e) => setMtmDays(Number(e.target.value))} className="block h-2 w-full accent-[var(--warn)]" />
            </div>
            <span className="t-caption w-16">Expiry {maxDays}d</span>
          </div>
        )}
        {center !== reference && (
          <p className="t-caption">Window recentred on {lvl(center)} ({pct((center / reference - 1) * 100)}). Percentages and the spot line still refer to the original spot {lvl(reference)}.</p>
        )}
      </div>

      {/* leg contributions */}
      {curve && !compact && !hero && curve.legs.length === legs.length && (   // skip while the curve for the new leg set is loading
        <div className="tbl-wrap is-flat">
          <table className="tbl is-dense">
            <thead><tr><th>Leg</th><th>Entry</th><th className="text-right">P&amp;L at {lvl(level)}</th></tr></thead>
            <tbody>
              {legs.map((l, i) => {
                const v = curve.legs[i] ? interp(curve.x, curve.legs[i], level) : NaN;
                return (
                  <tr key={i}>
                    <td><span className={l.lots > 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}>{l.lots > 0 ? "BUY" : "SELL"}</span> {Math.abs(l.lots)} lot{Math.abs(l.lots) > 1 ? "s" : ""} · {l.strike} {l.right}E · {l.expiry}</td>
                    <td>₹{l.entry_price.toFixed(2)}</td>
                    <td className={`text-right ${tone(v)}`}>{inr(v, { sign: true })}</td>
                  </tr>
                );
              })}
              <tr className="font-semibold [&>td]:border-t [&>td]:border-t-[var(--ink-2)]">
                <td>Portfolio, after all costs</td><td />
                <td className={`text-right ${tone(expAt)}`}>{inr(expAt, { sign: true })}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Max profit / max loss / break-evens / net / margin in one row, directly above the chart tabs. */
function SummaryStrip({ s }: { s: Summary }) {
  const money = (v: number, sign = false) => (
    <NumberFlow value={Math.abs(v)} locales="en-IN" prefix={sign ? (v < 0 ? "−₹" : "+₹") : "₹"} format={{ maximumFractionDigits: 0 }} transformTiming={{ duration: 400 }} />
  );
  const item = (label: string, body: React.ReactNode, tone?: string) => (
    <div className="flex min-w-0 shrink-0 flex-col px-3 py-1.5 first:pl-0 sm:px-4 sm:first:pl-0">
      <span className="text-xs text-[var(--ink-2)]">{label}</span>
      <span className={`num truncate text-[15px] font-semibold ${tone ?? ""}`}>{body}</span>
    </div>
  );
  return (
    <div className="no-scrollbar flex items-center divide-x divide-[var(--line)] overflow-x-auto border-b border-[var(--line)] pb-3" aria-label="Position summary">
      {item("Max profit", s.maxProfit === null ? "Unlimited" : money(s.maxProfit), "text-[var(--good-ink)]")}
      {item("Max loss", s.lossUnlimited || s.maxLoss === null ? "Unlimited" : money(-Math.abs(s.maxLoss), true), "text-[var(--bad-ink)]")}
      {item(s.breakevens.length > 1 ? "Break-evens" : "Break-even", s.breakevens.length ? s.breakevens.map((b) => lvl(b)).join(", ") : "none")}
      {item(s.net >= 0 ? "Net credit" : "Net debit", money(Math.abs(s.net)), s.net >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
      {item("Margin", s.margin === null ? "—" : money(s.margin))}
    </div>
  );
}
