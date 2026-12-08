import { useEffect, useMemo, useState } from "react";
import { Plus, RotateCcw, Save, Scale, Star } from "lucide-react";
import { api, type Analysis, type Curve, type SavedRow } from "../api";
import PayoffChart, { type Series } from "../components/PayoffChart";
import { StrategyDetail } from "../components/Strategy";
import { useApp } from "../App";
import { Button, Card, EmptyState, ErrorNote, FeatureTile, Pill, Segmented } from "../components/ui";
import { inr } from "../lib/format";

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"]; // max 3 compared: palette stays distinguishable

type Detail = { analysis: Analysis; curve: Curve };
type Filter = "all" | "defined" | "open";

/** Short readable timestamp: "Today 9:31 am", "Yesterday 4:05 pm", "7 Dec 1:17 pm". */
function when(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)/i, (m) => ` ${m.trim().toLowerCase()}`);
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - that.getTime()) / 86400000);
  if (diff === 0) return `Today ${time}`;
  if (diff === 1) return `Yesterday ${time}`;
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${time}`;
}

/** Tiny expiry payoff picture from the engine curve (spot ±5%, ~40 steps). */
function MiniPayoff({ curve }: { curve?: Curve }) {
  const W = 240, H = 72, PAD = 8;
  const shape = useMemo(() => {
    if (!curve || curve.x.length < 2) return null;
    const ref = curve.reference_spot || curve.center;
    const lo = ref * 0.95, hi = ref * 1.05;
    let xs = curve.x, ys = curve.expiry;
    const idx = xs.map((_, i) => i).filter((i) => xs[i] >= lo && xs[i] <= hi);
    if (idx.length >= 2) {
      const step = Math.max(1, Math.floor(idx.length / 40));
      const pick = idx.filter((_, k) => k % step === 0);
      if (pick[pick.length - 1] !== idx[idx.length - 1]) pick.push(idx[idx.length - 1]);
      xs = pick.map((i) => curve.x[i]); ys = pick.map((i) => curve.expiry[i]);
    }
    const ymin = Math.min(...ys, 0), ymax = Math.max(...ys, 0);
    const span = ymax - ymin || 1;
    const X = (x: number) => ((x - xs[0]) / ((xs[xs.length - 1] - xs[0]) || 1)) * W;
    const Y = (y: number) => PAD + ((ymax - y) / span) * (H - 2 * PAD);
    return {
      pts: xs.map((x, i) => `${X(x).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(" "),
      zero: Y(0),
      good: Math.max(...ys) >= Math.abs(Math.min(...ys)),
    };
  }, [curve]);
  return (
    <div className="h-[72px] overflow-hidden rounded-[12px] bg-[var(--sunken)]">
      {shape ? (
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" aria-hidden>
          <line x1="0" x2={W} y1={shape.zero} y2={shape.zero} stroke="var(--line)" strokeDasharray="4 4" />
          <polyline points={shape.pts} fill="none" stroke={shape.good ? "var(--good)" : "var(--bad)"} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : <div className="grid h-full place-items-center text-[12px] text-[var(--ink-3)]">Loading payoff…</div>}
    </div>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-[var(--ink-3)]">{label}</div>
      <div className={`num truncate text-[14px] font-semibold ${tone === "good" ? "text-[var(--good-ink)]" : tone === "bad" ? "text-[var(--bad-ink)]" : ""}`}>{value}</div>
    </div>
  );
}

export default function Saved() {
  const { go } = useApp();
  const [rows, setRows] = useState<SavedRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [cmp, setCmp] = useState<{ reference_spot: number; items: { id: number; name: string; analysis: Analysis; curve: Curve }[] } | null>(null);
  const [details, setDetails] = useState<Record<number, Detail>>({});
  const [open, setOpen] = useState<Analysis | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const load = () => api.strategies().then((r) => { setRows(r); setLoaded(true); }).catch((e) => { setErr(String(e.message)); setLoaded(true); });
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!picked.length) { setCmp(null); return; }
    api.compare(picked).then(setCmp).catch((e) => setErr(String(e.message)));
  }, [picked]);
  // one call to fetch every saved strategy's analysis + curve, used for card stats and the mini payoff
  const idKey = rows.map((r) => r.id).join(",");
  useEffect(() => {
    if (!rows.length) { setDetails({}); return; }
    let cancel = false;
    api.compare(rows.map((r) => r.id)).then((c) => {
      if (cancel) return;
      const m: Record<number, Detail> = {};
      c.items.forEach((it) => { m[it.id] = { analysis: it.analysis, curve: it.curve }; });
      setDetails(m);
    }).catch(() => {});
    return () => { cancel = true; };
  }, [idKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));

  const series: Series[] = cmp?.items.map((it, i) => ({ name: it.name, x: it.curve.x, y: it.curve.expiry, color: COLORS[i], primary: i === 0, width: 2 })) ?? [];
  const shown = rows.filter((r) => filter === "all" || (filter === "defined" ? !r.naked : r.naked));
  const empty = loaded && rows.length === 0;

  const newTile = (
    <button onClick={() => go("plan")}
      className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-[var(--line)] p-4 text-[var(--ink-3)] transition-colors hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--line))] hover:bg-[var(--hover)] hover:text-[var(--ink)]">
      <span className="grid size-10 place-items-center rounded-full bg-[var(--sunken)]"><Plus className="size-5" /></span>
      <span className="text-[14px] font-semibold text-[var(--ink)]">Build a new strategy</span>
      <span className="max-w-[220px] text-center text-[12.5px]">Find ideas in Plan, or tune your own legs in the builder.</span>
    </button>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Saved strategies</h1>
          <p className="text-[14px] text-[var(--ink-3)]">Tick up to 3 to compare side by side.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Segmented size="sm" value={filter} onChange={setFilter} options={[
            { value: "all", label: `All ${rows.length}` }, { value: "defined", label: "Defined risk" }, { value: "open", label: "Open risk" },
          ]} />
          <Button kind="primary" disabled={picked.length < 2} onClick={() => document.getElementById("saved-compare")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Compare ({picked.length})</Button>
        </div>
      </div>
      {err && <ErrorNote>{err}</ErrorNote>}

      {empty && (
        <>
          <EmptyState icon={<Star className="size-7" />} title="No saved strategies yet"
            action={<><Button kind="primary" onClick={() => go("plan")}>Find my 5 best strategies</Button><Button onClick={() => go("build")}>Open the live builder</Button></>}>
            Saving from the Live builder adds strategies here. Press <b>Save</b> on any strategy and you can reopen it later and lay up to three payoff charts on top of each other.
          </EmptyState>
          <div className="grid gap-4 md:grid-cols-3">
            <FeatureTile icon={<Save className="size-5" />} title="Keep your best ideas">Every saved strategy keeps its legs, prices, costs and the numbers you saw when you saved it.</FeatureTile>
            <FeatureTile icon={<Scale className="size-5" />} title="Compare up to 3">Tick three strategies to overlay their payoff at expiry and see which one holds up best across your range.</FeatureTile>
            <FeatureTile icon={<RotateCcw className="size-5" />} title="Reopen any time">Open a saved strategy to see its full analysis again: stress test, hedges, orders and margin.</FeatureTile>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{newTile}</div>
        </>
      )}

      {!loaded && <div className="text-[14px] text-[var(--ink-3)]">Loading…</div>}

      {rows.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => {
            const d = details[r.id];
            const a = d?.analysis;
            const maxProfit = a ? (a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit)) : "—";
            const maxLoss = r.max_loss === null ? "Unlimited" : inr(r.max_loss);
            const on = picked.includes(r.id);
            const exp = a?.expiries?.[0];
            const meta = [exp, a ? `${a.legs.length} legs` : null, when(r.created_at)].filter(Boolean).join(" · ");
            return (
              <div key={r.id} className={`flex flex-col gap-3 rounded-[16px] border bg-[var(--surface)] p-4 transition-[border-color,box-shadow] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))] hover:shadow-[0_8px_24px_-12px_rgba(16,24,40,.18)] ${on ? "border-[var(--accent)] ring-[3px] ring-[var(--accent-soft)]" : "border-[var(--line)]"}`}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold" title={r.name}>{r.name}</div>
                    <div className="truncate text-[12.5px] text-[var(--ink-3)]" title={`${r.strategy_name} · ${r.data_source.toUpperCase()}`}>{meta || r.strategy_name}</div>
                  </div>
                  <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={on} onChange={() => toggle(r.id)} aria-label={`Compare ${r.name}`} />
                </div>
                <MiniPayoff curve={d?.curve} />
                <div className="grid grid-cols-3 gap-2">
                  <MiniStat label="Max profit" value={maxProfit} tone="good" />
                  <MiniStat label="Max loss" value={maxLoss} tone={r.max_loss === null ? "bad" : undefined} />
                  <div className="min-w-0">
                    <div className="text-[12px] text-[var(--ink-3)]">Risk</div>
                    <div className="mt-0.5">{r.naked ? <Pill tone="bad">Open</Pill> : <Pill tone="good">Defined</Pill>}</div>
                  </div>
                </div>
                <div className="mt-auto flex gap-2 border-t border-[var(--line-soft)] pt-3">
                  <Button className="flex-1" onClick={() => d ? setOpen(d.analysis) : api.compare([r.id]).then((c) => setOpen(c.items[0].analysis))}>Open in builder</Button>
                  <Button kind="ghost" className="hover:!bg-[var(--bad-soft)] hover:!text-[var(--bad-ink)]" onClick={async () => { if (confirm(`Delete “${r.name}”?`)) { await api.remove(r.id); setPicked((p) => p.filter((x) => x !== r.id)); load(); } }}>Delete</Button>
                </div>
              </div>
            );
          })}
          {newTile}
        </div>
      )}

      {cmp && cmp.items.length > 0 && (
        <div id="saved-compare">
          <Card title="Compare payoffs at expiry">
            <div className="mb-2 flex flex-wrap gap-4 text-[13px]">
              {cmp.items.map((it, i) => (
                <span key={it.id} className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4" style={{ background: COLORS[i] }} />{it.name}</span>
              ))}
            </div>
            <PayoffChart series={series} reference={cmp.reference_spot} breakevens={[]} />
            <div className="tbl-wrap mt-3"><table className="tbl">
              <thead><tr><th>Strategy</th><th>Min profit in range</th><th>Max profit</th><th>Max loss</th><th>Margin est.</th><th>Return on margin</th><th>Orders</th></tr></thead>
              <tbody>
                {cmp.items.map((it) => {
                  const a = it.analysis;
                  return (
                    <tr key={it.id}>
                      <td className="font-medium">{it.name}</td><td className="num">{inr(a.min_profit_in_range)}</td>
                      <td className="num">{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit)}</td><td className="num">{a.max_loss_unlimited ? "Unlimited" : inr(a.max_loss)}</td>
                      <td className="num">{inr(a.margin.estimate)}</td><td className="num">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</td><td className="num">{a.costs.orders}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            <p className="mt-2 text-[12.5px] text-[var(--ink-3)]">Values are as saved (prices at save time). The chart is recomputed by the payoff engine from the saved legs.</p>
          </Card>
        </div>
      )}
      {open && <StrategyDetail a={open} />}
    </div>
  );
}
