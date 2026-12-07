import { useEffect, useState } from "react";
import { RotateCcw, Save, Scale, Star } from "lucide-react";
import { api, type Analysis, type Curve, type SavedRow } from "../api";
import PayoffChart, { type Series } from "../components/PayoffChart";
import { StrategyDetail } from "../components/Strategy";
import { useApp } from "../App";
import { Button, Card, EmptyState, ErrorNote, FeatureTile, Pill } from "../components/ui";
import { inr } from "../lib/format";

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"]; // max 3 compared: palette stays distinguishable

export default function Saved() {
  const { go } = useApp();
  const [rows, setRows] = useState<SavedRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [cmp, setCmp] = useState<{ reference_spot: number; items: { id: number; name: string; analysis: Analysis; curve: Curve }[] } | null>(null);
  const [open, setOpen] = useState<Analysis | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = () => api.strategies().then((r) => { setRows(r); setLoaded(true); }).catch((e) => { setErr(String(e.message)); setLoaded(true); });
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!picked.length) { setCmp(null); return; }
    api.compare(picked).then(setCmp).catch((e) => setErr(String(e.message)));
  }, [picked]);

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));

  const series: Series[] = cmp?.items.map((it, i) => ({ name: it.name, x: it.curve.x, y: it.curve.expiry, color: COLORS[i], primary: i === 0, width: 2 })) ?? [];

  return (
    <div className="flex flex-col gap-4">
      {err && <ErrorNote>{err}</ErrorNote>}
      {loaded && rows.length === 0 && (
        <>
          <EmptyState icon={<Star className="size-7" />} title="No saved strategies yet"
            action={<><Button kind="primary" onClick={() => go("plan")}>Find my 5 best strategies</Button><Button onClick={() => go("build")}>Open the live builder</Button></>}>
            Press <b>Save</b> on any strategy and it shows up here, so you can reopen it later and lay up to three payoff charts on top of each other.
          </EmptyState>
          <div className="grid gap-4 md:grid-cols-3">
            <FeatureTile icon={<Save className="size-5" />} title="Keep your best ideas">Every saved strategy keeps its legs, prices, costs and the numbers you saw when you saved it.</FeatureTile>
            <FeatureTile icon={<Scale className="size-5" />} title="Compare up to 3">Tick three strategies to overlay their payoff at expiry and see which one holds up best across your range.</FeatureTile>
            <FeatureTile icon={<RotateCcw className="size-5" />} title="Reopen any time">Open a saved strategy to see its full analysis again: stress test, hedges, orders and margin.</FeatureTile>
          </div>
        </>
      )}
      {(!loaded || rows.length > 0) && <Card title="Saved strategies" right={<span className="text-xs text-[var(--ink-2)]">Tick up to 3 to compare</span>}>
        <div className="overflow-x-auto">
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th className="w-8"><span className="sr-only">Compare</span></th><th>Strategy</th><th>Risk</th><th>Min profit in range</th><th>Max loss</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} >
                  <td><input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`Compare ${r.name}`} /></td>
                  <td><div className="font-medium">{r.name}</div><div className="text-xs text-[var(--ink-2)]">{r.strategy_name} · {new Date(r.created_at).toLocaleString("en-IN")} · {r.data_source.toUpperCase()}</div></td>
                  <td>{r.naked ? <Pill tone="bad">HIGH RISK</Pill> : <Pill>Defined risk</Pill>}</td>
                  <td className="num">{inr(r.min_profit_in_range)}</td>
                  <td className="num">{r.max_loss === null ? "Unlimited" : inr(r.max_loss)}</td>
                  <td className="text-right whitespace-nowrap">
                    <Button kind="ghost" onClick={() => api.compare([r.id]).then((c) => setOpen(c.items[0].analysis))}>Open</Button>
                    <Button kind="ghost" onClick={async () => { if (confirm(`Delete “${r.name}”?`)) { await api.remove(r.id); setPicked((p) => p.filter((x) => x !== r.id)); load(); } }}>Delete</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </Card>}

      {cmp && cmp.items.length > 0 && (
        <Card title="Compare payoffs at expiry">
          <div className="mb-2 flex flex-wrap gap-4 text-xs">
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
                  <tr key={it.id} >
                    <td>{it.name}</td><td>{inr(a.min_profit_in_range)}</td>
                    <td>{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit)}</td><td>{a.max_loss_unlimited ? "Unlimited" : inr(a.max_loss)}</td>
                    <td>{inr(a.margin.estimate)}</td><td>{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</td><td>{a.costs.orders}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
          <p className="mt-1 text-xs text-[var(--ink-2)]">Values are as saved (prices at save time). The chart is recomputed by the payoff engine from the saved legs.</p>
        </Card>
      )}
      {open && <StrategyDetail a={open} />}
    </div>
  );
}
