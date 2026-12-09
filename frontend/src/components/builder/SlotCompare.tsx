import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Analysis, type Curve } from "../../api";
import { cn } from "@/lib/utils";
import { inr, lvl } from "../../lib/format";
import { daysTo } from "../../lib/format";
import { mergeLegs, type StrategySlot } from "../../lib/slots";
import PayoffChart, { type Series } from "../PayoffChart";
import { Spinner, ErrorNote } from "../ui";
import type { WorkspaceApi } from "../../hooks/useWorkspace";

interface Data { key: string; a: Analysis; c: Curve }
const COMBINED = "var(--ink)";

const keyOf = (index: string, legs: StrategySlot["legs"], down: number, up: number, target: number | null, maxLots: number) =>
  JSON.stringify({ index, legs, down, up, target, maxLots });

/** One evaluate (light, cached chains only) and one curve per strategy; unchanged strategies are never fetched again. */
async function load(index: string, legs: StrategySlot["legs"], down: number, up: number, target: number | null, maxLots: number): Promise<Data> {
  const a = await api.evaluate({ legs, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots, light: true, underlying: index });
  const c = await api.curve({ legs: a.priced_legs, reference_spot: a.reference_spot, center: a.reference_spot, window_pct: 15, step_pct: 0.25, include_mtm: false, lot_size: a.lot_size });
  return { key: keyOf(index, legs, down, up, target, maxLots), a, c };
}

const money = (v: number | null | undefined, sign = false) => (v === null || v === undefined ? "Unlimited" : inr(v, { sign }));

export default function SlotCompare({ wsApi, index }: { wsApi: WorkspaceApi; index: string }) {
  const { slots, ws } = wsApi;
  const usable = slots.filter((s) => s.legs.length && s.legs.every((l) => daysTo(l.expiry) >= 0));
  const shown = usable.filter((s) => s.includeInCompare);
  const [data, setData] = useState<Record<string, Data>>({});
  const [comb, setComb] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seq = useRef(0);

  const slotKeys = shown.map((s) => `${s.id}:${keyOf(index, s.legs, s.down, s.up, s.target, s.maxLots)}`).join("|");
  const merged = useMemo(() => mergeLegs(shown), [slotKeys]); // eslint-disable-line react-hooks/exhaustive-deps
  const wantCombined = ws.combinedOpen && shown.length >= 2 && merged.legs.length > 0;

  useEffect(() => {
    const run = ++seq.current;
    let cancel = false;
    const t = setTimeout(async () => {
      setBusy(true); setErr(null);
      try {
        const next: Record<string, Data> = {};
        for (const s of shown) {                                  // one at a time, so four strategies never hit the server together
          const k = keyOf(index, s.legs, s.down, s.up, s.target, s.maxLots);
          const hit = data[s.id];
          next[s.id] = hit && hit.key === k ? hit : await load(index, s.legs, s.down, s.up, s.target, s.maxLots);
          if (cancel || run !== seq.current) return;
        }
        let c: Data | null = null;
        if (wantCombined) {
          const k = keyOf(index, merged.legs, -2, 2, null, merged.maxLots);
          c = comb && comb.key === k ? comb : await load(index, merged.legs, -2, 2, null, merged.maxLots);
        }
        if (cancel || run !== seq.current) return;
        setData(next); setComb(c);
      } catch (e) { if (!cancel) setErr(e instanceof Error ? e.message : String(e)); }
      finally { if (!cancel) setBusy(false); }
    }, 250);
    return () => { cancel = true; clearTimeout(t); };
  }, [slotKeys, wantCombined, index]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = shown.filter((s) => data[s.id]);
  const spot = ready.length ? data[ready[0].id].a.reference_spot : null;
  const series: Series[] = [
    ...ready.map((s) => ({ name: s.name, x: data[s.id].c.x, y: data[s.id].c.expiry, color: s.color, width: 2.5 })),
    ...(wantCombined && comb ? [{ name: "Combined", x: comb.c.x, y: comb.c.expiry, color: COMBINED, dashed: true, width: 2.5 }] : []),
  ];
  const skipped = slots.filter((s) => !s.legs.length || s.legs.some((l) => daysTo(l.expiry) < 0));

  const rows: { label: string; cell: (a: Analysis, s: StrategySlot) => React.ReactNode }[] = [
    { label: "Legs", cell: (_a, s) => <span className="num">{s.legs.length}</span> },
    { label: "Max profit", cell: (a) => <b className="num text-[var(--good-ink)]">{a.max_profit_unlimited ? "Unlimited" : money(a.max_profit ?? a.max_profit_in_range, true)}</b> },
    { label: "Max loss", cell: (a) => <b className="num text-[var(--bad-ink)]">{a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : inr(-Math.abs(a.max_loss))}</b> },
    { label: "Breakevens", cell: (a) => a.breakevens.length ? <span className="flex flex-col gap-0.5">{a.breakevens.map((b, i) => <span key={i} className="num">{lvl(b.level)}</span>)}</span> : "none in range" },
    { label: "Best in range", cell: (a) => <span className="num">{inr(a.max_profit_in_range, { sign: true })}</span> },
    { label: "Worst in range", cell: (a) => <span className="num">{inr(a.min_profit_in_range, { sign: true })}</span> },
    { label: "Net premium", cell: (a) => <span className="num">{a.net_premium >= 0 ? "Credit " : "Debit "}{inr(Math.abs(a.net_premium))}</span> },
    { label: "Margin (est.)", cell: (a) => <span className="num">{inr(a.margin.estimate)}</span> },
    { label: "Theta per day", cell: (a) => <span className="num">{a.greeks.theta_per_day >= 0 ? "+" : "−"}{inr(Math.abs(a.greeks.theta_per_day))}</span> },
    { label: "Your target", cell: (a) => a.target === null ? "none set" : a.meets_target ? "Met across the range" : "Not met across the range" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {slots.map((s) => {
            const can = usable.includes(s);
            return (
              <label key={s.id} className={cn("inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--sunken)] px-3 py-1 text-[13px]", !can && "cursor-not-allowed opacity-50")}>
                <input type="checkbox" checked={s.includeInCompare && can} disabled={!can} onChange={() => wsApi.toggleInclude(s.id)} className="size-3.5 accent-[var(--accent)]" />
                <span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden />{s.name}
              </label>
            );
          })}
          <label className={cn("ml-auto inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--sunken)] px-3 py-1 text-[13px]", shown.length < 2 && "cursor-not-allowed opacity-50")} title="Adds the legs of the ticked strategies into one book. The same instrument is netted.">
            <input type="checkbox" checked={ws.combinedOpen} disabled={shown.length < 2} onChange={(e) => wsApi.setCombined(e.target.checked)} className="size-3.5 accent-[var(--accent)]" />
            <span className="h-0.5 w-3 border-t-2 border-dashed border-[var(--ink)]" aria-hidden />Combined book
          </label>
          {busy && <Spinner />}
        </div>
        {skipped.length > 0 && <p className="t-caption mb-2">Left out: {skipped.map((s) => `${s.name} (${s.legs.length ? "has an expired leg" : "no legs yet"})`).join(", ")}.</p>}
        {err && <ErrorNote>{err}</ErrorNote>}
        {shown.length < 2 && !busy && <p className="text-[13px] text-[var(--ink-3)]">Tick at least two strategies that have legs to compare them.</p>}
        {series.length > 0 && spot !== null && (
          <>
            <PayoffChart overlay series={series} reference={spot} domain={[spot * 0.88, spot * 1.12]} breakevens={[]} height={340} label="Payoff of each strategy at expiry" />
            <p className="t-caption mt-2">Each line is that strategy's profit or loss at its first expiry, in the same index units. Hover to read every line at one level.</p>
          </>
        )}
        {wantCombined && comb && merged.merged > 0 && <p className="t-caption mt-1">The combined book nets {merged.merged} overlapping leg{merged.merged > 1 ? "s" : ""}.</p>}
      </div>

      {ready.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="tbl tbl-premium w-full min-w-[420px] text-[13px]" aria-label="Strategy comparison">
            <thead>
              <tr>
                <th className="!pl-4">Measure</th>
                {ready.map((s) => <th key={s.id}><span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden />{s.name}</span></th>)}
                {wantCombined && comb && <th>Combined</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="!pl-4 !font-medium text-[var(--ink-2)]">{r.label}</td>
                  {ready.map((s) => <td key={s.id} className="!font-normal">{r.cell(data[s.id].a, s)}</td>)}
                  {wantCombined && comb && <td className="!font-normal">{r.label === "Legs" ? <span className="num">{merged.legs.length}</span> : r.cell(comb.a, shown[0])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
