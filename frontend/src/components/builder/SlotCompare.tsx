import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type Analysis, type Curve } from "../../api";
import { cn } from "@/lib/utils";
import { daysTo, inr, lvl } from "../../lib/format";
import { mergeLegs, type StrategySlot } from "../../lib/slots";
import PayoffChart, { type Series } from "../PayoffChart";
import { ErrorNote, Spinner } from "../ui";
import type { WorkspaceApi } from "../../hooks/useWorkspace";

interface Data { key: string; a: Analysis; c: Curve }
const COMBINED = "var(--ink)";
const ZOOMS = [15, 10, 5, 3];

const keyOf = (index: string, legs: StrategySlot["legs"], down: number, up: number, target: number | null, maxLots: number) =>
  JSON.stringify({ index, legs, down, up, target, maxLots });

/** One evaluate (light, cached chains only) and one curve per strategy; unchanged strategies are never fetched again. */
async function load(index: string, legs: StrategySlot["legs"], down: number, up: number, target: number | null, maxLots: number): Promise<Data> {
  const a = await api.evaluate({ legs, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots, light: true, underlying: index });
  const c = await api.curve({ legs: a.priced_legs, reference_spot: a.reference_spot, center: a.reference_spot, window_pct: 15, step_pct: 0.25, include_mtm: false, lot_size: a.lot_size });
  return { key: keyOf(index, legs, down, up, target, maxLots), a, c };
}

const profitText = (a: Analysis) => (a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit ?? a.max_profit_in_range, { sign: true }));
const lossText = (a: Analysis) => (a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : inr(-Math.abs(a.max_loss)));

export default function SlotCompare({ wsApi, index }: { wsApi: WorkspaceApi; index: string }) {
  const { slots, ws } = wsApi;
  const usable = slots.filter((s) => s.legs.length && s.legs.every((l) => daysTo(l.expiry) >= 0));
  const shown = usable.filter((s) => s.includeInCompare);
  const [data, setData] = useState<Record<string, Data>>({});
  const [comb, setComb] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [zoom, setZoom] = useState(15);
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
    ...(wantCombined && comb ? [{ name: "Combined book", x: comb.c.x, y: comb.c.expiry, color: COMBINED, dashed: true, width: 2.5 }] : []),
  ];
  const skipped = slots.filter((s) => !s.legs.length || s.legs.some((l) => daysTo(l.expiry) < 0));

  /** which strategy is best on a measure (two or more shown); a tie or a missing value gives no winner */
  const best = (pick: (a: Analysis) => number | null, higher: boolean): string | null => {
    if (ready.length < 2) return null;
    const v = ready.map((s) => ({ id: s.id, n: pick(data[s.id].a) })).filter((x): x is { id: string; n: number } => x.n !== null);
    if (v.length < 2) return null;
    const top = v.reduce((m, x) => ((higher ? x.n > m.n : x.n < m.n) ? x : m));
    return v.filter((x) => x.n === top.n).length > 1 ? null : top.id;
  };
  const winners: Record<string, string | null> = {
    "Max profit": best((a) => (a.max_profit_unlimited ? 1e18 : a.max_profit ?? a.max_profit_in_range), true),
    "Max loss": best((a) => (a.max_loss_unlimited || a.max_loss === null ? 1e18 : Math.abs(a.max_loss)), false),
    "Worst in range": best((a) => a.min_profit_in_range, true),
    "Margin (est.)": best((a) => a.margin.estimate, false),
    "Theta per day": best((a) => a.greeks.theta_per_day, true),
  };

  const rows: { label: string; cell: (a: Analysis, s: StrategySlot) => ReactNode }[] = [
    { label: "Legs", cell: (_a, s) => <span className="num">{s.legs.length}</span> },
    { label: "Max profit", cell: (a) => <b className="num text-[var(--good-ink)]">{profitText(a)}</b> },
    { label: "Max loss", cell: (a) => <b className="num text-[var(--bad-ink)]">{lossText(a)}</b> },
    { label: "Breakevens", cell: (a) => (a.breakevens.length ? <span className="flex flex-col gap-0.5">{a.breakevens.map((b, i) => <span key={i} className="num">{lvl(b.level)}</span>)}</span> : "none in range") },
    { label: "Best in range", cell: (a) => <span className="num">{inr(a.max_profit_in_range, { sign: true })}</span> },
    { label: "Worst in range", cell: (a) => <span className="num">{inr(a.min_profit_in_range, { sign: true })}</span> },
    { label: "Net premium", cell: (a) => <span className="num">{a.net_premium >= 0 ? "Credit " : "Debit "}{inr(Math.abs(a.net_premium))}</span> },
    { label: "Margin (est.)", cell: (a) => <span className="num">{inr(a.margin.estimate)}</span> },
    { label: "Theta per day", cell: (a) => <span className="num">{a.greeks.theta_per_day >= 0 ? "+" : "−"}{inr(Math.abs(a.greeks.theta_per_day))}</span> },
    { label: "Your target", cell: (a) => (a.target === null ? "none set" : a.meets_target ? "Met across the range" : "Not met across the range") },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* which strategies take part; the line sample shows how each is drawn */}
      <div className="card flex flex-wrap items-center gap-2 p-3">
        {slots.map((s) => {
          const can = usable.includes(s);
          const on = s.includeInCompare && can;
          return (
            <label key={s.id} className={cn("inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors", on ? "border-[var(--line)] bg-[var(--surface)] font-medium" : "border-transparent bg-[var(--sunken)] text-[var(--ink-3)]", !can && "cursor-not-allowed opacity-60")}
              title={can ? undefined : s.legs.length ? "Has an expired leg" : "No legs yet"}>
              <input type="checkbox" checked={on} disabled={!can} onChange={() => wsApi.toggleInclude(s.id)} className="size-3.5 accent-[var(--accent)]" />
              <span className="h-[3px] w-4 rounded" style={{ background: s.color }} aria-hidden />{s.name}
              {!can && <span className="text-[12px] font-normal">{s.legs.length ? "expired" : "empty"}</span>}
            </label>
          );
        })}
        <label className={cn("inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors", ws.combinedOpen && shown.length >= 2 ? "border-[var(--line)] bg-[var(--surface)] font-medium" : "border-transparent bg-[var(--sunken)] text-[var(--ink-3)]", shown.length < 2 && "cursor-not-allowed opacity-60")}
          title="Adds the legs of the ticked strategies into one book. The same instrument is netted.">
          <input type="checkbox" checked={ws.combinedOpen} disabled={shown.length < 2} onChange={(e) => wsApi.setCombined(e.target.checked)} className="size-3.5 accent-[var(--accent)]" />
          <span className="w-4 border-t-[3px] border-dashed border-[var(--ink)]" aria-hidden />Combined book
        </label>
        {busy && <span className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] text-[var(--ink-3)]"><Spinner /> Updating</span>}
      </div>
      {skipped.length > 0 && <p className="t-caption -mt-2 px-1">Left out: {skipped.map((s) => `${s.name} (${s.legs.length ? "has an expired leg" : "no legs yet"})`).join(", ")}.</p>}
      {err && <ErrorNote>{err}</ErrorNote>}
      {shown.length < 2 && !busy && <div className="card p-4 text-[13px] text-[var(--ink-3)]">Tick at least two strategies that have legs to compare them.</div>}

      {/* one card per strategy: the numbers that decide it, max loss as prominent as max profit */}
      {ready.length > 0 && (
        <div className={cn("grid gap-3", ready.length === 1 ? "grid-cols-1" : "sm:grid-cols-2", ready.length >= 3 && "2xl:grid-cols-3")}>
          {ready.map((s) => {
            const a = data[s.id].a;
            const meets = a.target === null ? null : a.meets_target;
            return (
              <section key={s.id} className="card overflow-hidden p-0" aria-label={s.name}>
                <div className="h-1" style={{ background: s.color }} />
                <div className="p-3.5">
                  <div className="mb-2.5 flex items-center gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-[14px] font-semibold">{s.name}</h3>
                    <button type="button" onClick={() => wsApi.setActive(s.id)} className="shrink-0 text-[12.5px] font-medium text-[var(--accent)] hover:underline" aria-label={`Edit ${s.name}`}>Edit</button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0 rounded-[8px] bg-[var(--good-soft)] px-3 py-2"><div className="text-[12px] font-medium text-[var(--ink-2)]">Max profit</div><b className="num text-[15px] text-[var(--good-ink)]">{profitText(a)}</b></div>
                    <div className="min-w-0 rounded-[8px] bg-[var(--bad-soft)] px-3 py-2"><div className="text-[12px] font-medium text-[var(--ink-2)]">Max loss</div><b className="num text-[15px] text-[var(--bad-ink)]">{lossText(a)}</b></div>
                    <div className="min-w-0 rounded-[8px] bg-[var(--sunken)] px-3 py-2"><div className="text-[12px] font-medium text-[var(--ink-2)]">{a.net_premium >= 0 ? "Net credit" : "Net debit"}</div><span className="num text-[14px] font-semibold">{inr(Math.abs(a.net_premium))}</span></div>
                    <div className="min-w-0 rounded-[8px] bg-[var(--sunken)] px-3 py-2"><div className="text-[12px] font-medium text-[var(--ink-2)]">Margin (est.)</div><span className="num text-[14px] font-semibold">{inr(a.margin.estimate)}</span></div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="text-[var(--ink-3)]">{s.legs.length} leg{s.legs.length === 1 ? "" : "s"}</span>
                    {meets !== null && (
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium", meets ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>
                        {meets ? <CheckCircle weight="fill" className="size-3.5" aria-hidden /> : <WarningCircle weight="fill" className="size-3.5" aria-hidden />}
                        {meets ? "Meets your target" : "Misses your target"}
                      </span>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {series.length > 0 && spot !== null && (
        <div className="card p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold">Profit or loss at expiry</h3>
            <div className="ml-auto flex gap-1" role="group" aria-label="Zoom">
              {ZOOMS.map((z) => (
                <button key={z} type="button" aria-pressed={zoom === z} onClick={() => setZoom(z)}
                  className={cn("h-7 rounded-full px-2.5 text-[12.5px] font-medium transition-colors", zoom === z ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--sunken)] text-[var(--ink-2)] hover:text-[var(--ink)]")}>±{z}%</button>
              ))}
            </div>
          </div>
          <PayoffChart overlay series={series} reference={spot} domain={[spot * (1 - zoom / 100), spot * (1 + zoom / 100)]} breakevens={[]} height={320} label="Payoff of each strategy at expiry" />
          <p className="t-caption mt-2">Each line is that strategy at its first expiry, on the same index axis. Hover to read every line at one level. Zoom in if one strategy's loss flattens the rest.</p>
          {wantCombined && comb && merged.merged > 0 && <p className="t-caption mt-1">The combined book nets {merged.merged} overlapping leg{merged.merged > 1 ? "s" : ""}.</p>}
        </div>
      )}

      {ready.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="tbl tbl-premium w-full min-w-[420px] text-[13px]" aria-label="Strategy comparison">
            <thead>
              <tr>
                <th className="!pl-4">Measure</th>
                {ready.map((s) => <th key={s.id}><span className="inline-flex items-center gap-1.5"><span className="h-[3px] w-3 rounded" style={{ background: s.color }} aria-hidden />{s.name}</span></th>)}
                {wantCombined && comb && <th>Combined book</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="!pl-4 !font-medium text-[var(--ink-2)]">{r.label}</td>
                  {ready.map((s) => {
                    const win = winners[r.label] === s.id;
                    return (
                      <td key={s.id} className={cn("!font-normal", win && "bg-[var(--good-soft)]")}>
                        <span className="inline-flex items-start gap-1.5">{r.cell(data[s.id].a, s)}{win && <><CheckCircle weight="fill" className="mt-0.5 size-3.5 shrink-0 text-[var(--good-ink)]" aria-hidden /><span className="sr-only">best of the compared strategies</span></>}</span>
                      </td>
                    );
                  })}
                  {wantCombined && comb && <td className="!font-normal">{r.label === "Legs" ? <span className="num">{merged.legs.length}</span> : r.cell(comb.a, shown[0])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {ready.length > 1 && <p className="t-caption border-t border-[var(--line-soft)] px-4 py-2"><CheckCircle weight="fill" className="mr-1 inline size-3.5 align-text-bottom text-[var(--good-ink)]" aria-hidden />marks the best of the compared strategies on that row: highest profit, lowest loss, lowest margin.</p>}
        </div>
      )}
    </div>
  );
}
