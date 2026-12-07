import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Curve, type PricedLeg } from "../api";
import { useUnderlying } from "../lib/underlying";
import { daysTo, inr, lvl, pct } from "../lib/format";
import { interp, snapPct } from "../lib/interp";
import PayoffChart, { type Series } from "./PayoffChart";
import { Button, ErrorNote, Segmented, Spinner, Toggle } from "./ui";

const ZOOMS = [15, 10, 7, 5, 3, 2, 1];   // visible half-width in % (smaller = zoomed in)
const QUICK = [-15, -10, -7, -5, -3, -2, 0, 2, 3, 5, 7, 10, 15];
const LEG_COLORS = ["var(--series-3)", "var(--series-4)", "var(--series-5)", "var(--series-2)"];

interface Props {
  legs: PricedLeg[];
  reference: number;
  range?: [number, number] | null;
  compact?: boolean;
  lotSize?: number;            // static builder: lot size typed by the user
}

/** Interactive ±15% payoff explorer. Every number comes from the backend payoff engine. */
export default function Explorer({ legs, reference, range, compact, lotSize }: Props) {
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

  const legsKey = JSON.stringify(legs);
  const firstExpiry = useMemo(() => legs.map((l) => l.expiry).sort()[0], [legsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxDays = firstExpiry ? Math.floor(daysTo(firstExpiry)) : 0;

  useEffect(() => { setCenter(reference); setMovePct(0); }, [reference, legsKey]);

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

  return (
    <div className="flex flex-col gap-3" onKeyDown={onKey}>
      {err && <ErrorNote>{err}</ErrorNote>}

      {/* readout */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-[var(--surface-2)] p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--ink-2)]">{u} at expiry</div>
          <div className="num text-xl font-semibold">{lvl(level)}</div>
          <div className="num text-xs text-[var(--ink-2)]">{pct(fromRef)} from spot {lvl(reference)}</div>
        </div>
        <div className="rounded-lg bg-[var(--surface-2)] p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--ink-2)]">P&amp;L at expiry (after costs)</div>
          <div className={`num text-xl font-semibold ${expAt !== null && expAt < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>
            {expAt === null ? "—" : `${expAt < 0 ? "▼" : "▲"} ${inr(expAt, { sign: true })}`}
          </div>
          <div className="text-xs text-[var(--ink-2)]">{curve?.expiry_exact ? "Exact settlement value" : "Model value (mixed expiries)"}</div>
        </div>
        <div className="rounded-lg bg-[var(--surface-2)] p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--ink-2)]">If it happened {mtmDays ? `in ${mtmDays}d` : "today"}</div>
          <div className="num text-xl font-semibold">{mtmAt === null ? "—" : inr(mtmAt, { sign: true })}</div>
          <div className="text-xs text-[var(--ink-2)]">Estimated MTM · Black-Scholes</div>
        </div>
        <div className="rounded-lg bg-[var(--surface-2)] p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--ink-2)]">Max profit / max loss</div>
          <div className="num text-sm font-semibold">
            <span className="text-[var(--good-ink)]">{curve?.max_profit_unlimited ? "Unlimited" : inr(curve?.max_profit)}</span>
            {" / "}
            <span className="text-[var(--bad-ink)]">{curve?.max_loss_unlimited ? "Unlimited" : inr(curve?.max_loss)}</span>
          </div>
          <div className="num text-xs text-[var(--ink-2)]">BE: {curve?.breakevens.length ? curve.breakevens.map(lvl).join(" · ") : "none in window"}</div>
        </div>
      </div>

      {/* chart */}
      <div className="relative" ref={chartBox}>
        <div className="absolute left-24 top-2 z-10 flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1 shadow-md">
          <button className="h-8 w-8 rounded-lg text-xl font-bold hover:bg-[var(--surface-2)] disabled:opacity-30" onClick={() => zoomBy(1)} disabled={zoom <= ZOOMS[ZOOMS.length - 1]} title="Zoom in (Ctrl + scroll)" aria-label="Zoom in">＋</button>
          <button className="h-8 w-8 rounded-lg text-xl font-bold hover:bg-[var(--surface-2)] disabled:opacity-30" onClick={() => zoomBy(-1)} disabled={zoom >= 15} title="Zoom out (Ctrl + scroll)" aria-label="Zoom out">−</button>
          <button className="h-8 rounded-lg px-2 text-sm font-medium hover:bg-[var(--surface-2)]" onClick={() => setZoom(15)} title="Show the whole ±15% window">Fit</button>
          <span className="num px-1 text-sm text-[var(--ink-2)]">±{zoom}%</span>
        </div>
        {loading && <div className="absolute right-2 top-2 z-10"><Spinner /></div>}
        {curve && (
          <PayoffChart
            series={series} reference={reference} range={range} breakevens={curve.breakevens}
            marker={level} domain={zoomDomain} onPick={goLevel} height={compact ? 300 : 480}
          />
        )}
      </div>

      {/* slider */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className="num w-16 text-right text-xs text-[var(--ink-2)]">{lvl(center * 0.85)}</span>
          <input
            aria-label={`${u} move`} type="range" min={-15} max={15} step={0.25} value={movePct}
            onChange={(e) => setMovePct(Number(e.target.value))}
            className="h-2 flex-1"
          />
          <span className="num w-16 text-xs text-[var(--ink-2)]">{lvl(center * 1.15)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK.map((q) => {
            const target = reference * (1 + q / 100);
            const active = Math.abs(level - target) < 0.5;
            return (
              <button key={q} onClick={() => goLevel(target)}
                className={`num rounded-md border px-2 py-0.5 text-xs ${active ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] hover:bg-[var(--surface-2)]"}`}>
                {q > 0 ? `+${q}` : q}%
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button kind="ghost" onClick={() => setMovePct((m) => Math.max(-15, snapPct(m - 0.25)))} title="−0.25% (←)">−0.25%</Button>
          <Button kind="ghost" onClick={() => setMovePct((m) => Math.min(15, snapPct(m + 0.25)))} title="+0.25% (→)">+0.25%</Button>
          <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); const v = Number(typed); if (v > 0) goLevel(v); }}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Go to ${u} level`} inputMode="decimal" className="num w-36 px-2 py-1 text-sm" />
            <Button type="submit">Go</Button>
          </form>
          <Segmented size="sm" value={zoom} onChange={setZoom} options={[15, 10, 5, 3, 1].map((z) => ({ value: z, label: `±${z}%`, title: "Zoom" }))} />
          {atEdge && <Button kind="primary" onClick={() => { setCenter(level); setMovePct(0); }} title="Open a new ±15% window around this level; the original spot stays marked">Recentre ±15% here</Button>}
          {(center !== reference || movePct !== 0) && <Button onClick={() => { setCenter(reference); setMovePct(0); }} title="Home">Reset to spot</Button>}
        </div>
        {center !== reference && (
          <div className="text-xs text-[var(--ink-2)]">Window recentred on {lvl(center)} ({pct((center / reference - 1) * 100)}). Percentages and the dashed spot line still refer to the original spot {lvl(reference)}.</div>
        )}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <Toggle checked={showMtm} onChange={setShowMtm} label={<span className="text-sm">Show estimated MTM <span className="muted">(dashed)</span></span>} />
          <Toggle checked={showLegs} onChange={setShowLegs} label="Show each leg" />
          {showMtm && maxDays > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="muted">MTM date</span>
              <input type="range" min={0} max={maxDays} step={1} value={mtmDays} onChange={(e) => setMtmDays(Number(e.target.value))} />
              <span className="num w-20">{mtmDays === 0 ? "today" : `+${mtmDays} day${mtmDays > 1 ? "s" : ""}`}</span>
            </label>
          )}
        </div>
        <p className="text-xs text-[var(--ink-2)]">Keyboard: ← / → move 0.25% (Shift = 1%), Home resets. Solid line = expiry P&amp;L after all costs. Dashed line = estimated mark-to-market before expiry (model, not exact).</p>
      </div>

      {/* leg contributions */}
      {curve && !compact && curve.legs.length === legs.length && (   // skip while the curve for the new leg set is loading
        <div className="overflow-x-auto">
          <table className="num w-full text-sm">
            <thead><tr className="text-left text-xs text-[var(--ink-2)]"><th className="py-1">Leg</th><th>Entry</th><th className="text-right">P&amp;L at {lvl(level)}</th></tr></thead>
            <tbody>
              {legs.map((l, i) => {
                const v = curve.legs[i] ? interp(curve.x, curve.legs[i], level) : NaN;
                return (
                  <tr key={i} className="border-t border-[var(--line)]">
                    <td className="py-1">{l.lots > 0 ? "BUY" : "SELL"} {Math.abs(l.lots)} lot{Math.abs(l.lots) > 1 ? "s" : ""} · {l.strike} {l.right}E · {l.expiry}</td>
                    <td>₹{l.entry_price.toFixed(2)}</td>
                    <td className={`text-right ${v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{inr(v, { sign: true })}</td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-[var(--line)] font-semibold">
                <td className="py-1">Portfolio (after all costs)</td><td />
                <td className={`text-right ${expAt !== null && expAt < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{inr(expAt, { sign: true })}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
