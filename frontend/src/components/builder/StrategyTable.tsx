import { CheckCircle, Copy, PencilSimple, Plus, Stack, WarningCircle } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { Analysis } from "../../api";
import { useSlotData } from "../../hooks/useSlotData";
import type { WorkspaceApi } from "../../hooks/useWorkspace";
import { daysTo, inr, lvl } from "../../lib/format";
import { MAX_SLOTS, mergeLegs, onLegs, type StrategySlot } from "../../lib/slots";
import PayoffChart, { type Series } from "../PayoffChart";
import { Spinner } from "../ui";
import { TOOL_BTN, TOOL_BTN_ACCENT, TOOL_ICON_BTN, TOOL_TOGGLE } from "./buttons";
import SavedPicker from "./SavedPicker";
import DeleteButton from "./ConfirmDelete";
import Tip from "./Tip";

const ZOOMS = [15, 10, 5, 3];
const LIMIT = `Up to ${MAX_SLOTS} strategies fit in one workspace`;

const profitText = (a: Analysis) => (a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit ?? a.max_profit_in_range, { sign: true }));
const lossText = (a: Analysis) => (a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : inr(-Math.abs(a.max_loss)));

/**
 * The strategies of this workspace as one table with one shared chart (the pattern of IBKR Option Strategy Lab,
 * thinkorswim Analyze and TradingView). Click a row to edit it, tick rows to draw them on the chart.
 */
export default function StrategyTable({ wsApi, index }: { wsApi: WorkspaceApi; index: string }) {
  const { slots, active, ws } = wsApi;
  const [zoom, setZoom] = useState(15);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const full = slots.length >= MAX_SLOTS;

  const live = slots.filter((s) => onLegs(s.legs).length > 0 && s.legs.every((l) => daysTo(l.expiry) >= 0));
  const shown = live.filter((s) => s.includeInCompare);
  const merged = useMemo(() => mergeLegs(shown), [shown.map((s) => `${s.id}${JSON.stringify(s.legs)}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const wantCombined = ws.combinedOpen && shown.length >= 2 && merged.legs.length > 0;
  const { data, comb, busy, err } = useSlotData(live, index, wantCombined ? merged : null);

  const ready = shown.filter((s) => data[s.id]);
  const spot = ready.length ? data[ready[0].id].a.reference_spot : null;
  const series: Series[] = [
    ...ready.map((s) => ({ name: s.name, x: data[s.id].c.x, y: data[s.id].c.expiry, color: s.color, width: s.id === active.id ? 3.5 : 2 })),
    ...(wantCombined && comb ? [{ name: "Combined book", x: comb.c.x, y: comb.c.expiry, color: "var(--ink)", dashed: true, width: 2.5 }] : []),
  ];

  /** the strategy that is best on a measure; a tie or a missing value gives no winner */
  const best = (pick: (a: Analysis) => number | null, higher: boolean): string | null => {
    const v = ready.map((s) => ({ id: s.id, n: pick(data[s.id].a) })).filter((x): x is { id: string; n: number } => x.n !== null);
    if (v.length < 2) return null;
    const top = v.reduce((m, x) => ((higher ? x.n > m.n : x.n < m.n) ? x : m));
    return v.filter((x) => x.n === top.n).length > 1 ? null : top.id;
  };
  const win = {
    profit: best((a) => (a.max_profit_unlimited ? 1e18 : a.max_profit ?? a.max_profit_in_range), true),
    loss: best((a) => (a.max_loss_unlimited || a.max_loss === null ? 1e18 : Math.abs(a.max_loss)), false),
    margin: best((a) => a.margin.estimate, false),
  };
  const mark = (on: boolean) => on && <><CheckCircle weight="fill" className="mt-0.5 size-3.5 shrink-0 text-[var(--good-ink)]" aria-hidden /><span className="sr-only">best of the ticked strategies</span></>;

  const done = () => { if (editing) wsApi.rename(editing, draft); setEditing(null); };

  const metrics = (a: Analysis, s: StrategySlot | null) => {
    const meets = a.target === null ? null : a.meets_target;
    return (
      <>
        <td className="num"><span className="inline-flex items-start gap-1.5"><b className="text-[var(--good-ink)]">{profitText(a)}</b>{s && mark(win.profit === s.id)}</span></td>
        <td className="num"><span className="inline-flex items-start gap-1.5"><b className="text-[var(--bad-ink)]">{lossText(a)}</b>{s && mark(win.loss === s.id)}</span></td>
        <td className="num !font-normal">{a.breakevens.length ? <span className="flex flex-col gap-0.5">{a.breakevens.map((b, i) => <span key={i}>{lvl(b.level)}</span>)}</span> : "none in range"}</td>
        <td className="num !font-normal"><span className="inline-flex items-start gap-1.5">{inr(a.margin.estimate)}{s && mark(win.margin === s.id)}</span></td>
        <td className="!font-normal">
          {meets === null ? <span className="text-[var(--ink-3)]">no target</span> : (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium", meets ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>
              {meets ? <CheckCircle weight="fill" className="size-3.5" aria-hidden /> : <WarningCircle weight="fill" className="size-3.5" aria-hidden />}{meets ? "Meets" : "Misses"}
            </span>
          )}
          {a.naked && <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--bad-soft)] px-2 py-0.5 text-[12px] font-medium text-[var(--bad-ink)]"><WarningCircle weight="fill" className="size-3.5" aria-hidden />Naked short</span>}
        </td>
      </>
    );
  };

  // one strategy only: a quiet way in, no table
  if (slots.length === 1) {
    return (
      <section className="card flex flex-wrap items-center gap-2 px-4 py-3" aria-label="Compare strategies">
        <div className="mr-auto min-w-0">
          <h2 className="text-[14px] font-semibold">Compare strategies</h2>
          <p className="text-[12.5px] text-[var(--ink-3)]">Copy this one to try a variant, or open one you saved. Each appears here with its numbers.</p>
        </div>
        <button type="button" onClick={() => wsApi.duplicate(active.id)} disabled={!active.legs.length} className={TOOL_BTN_ACCENT} title={active.legs.length ? "Copy this strategy, then change the copy and compare" : "Add legs first"}><Copy className="size-4" aria-hidden />Duplicate to compare</button>
        <button type="button" onClick={() => wsApi.add()} className={TOOL_BTN}><Plus className="size-4" aria-hidden />New strategy</button>
        <SavedPicker index={index} disabled={false} onOpen={(over) => wsApi.add(over)} />
      </section>
    );
  }

  return (
    <section className="card overflow-hidden p-0" aria-label="Strategies in this workspace">
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-3.5">
        <div className="mr-auto min-w-0">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold">Compare strategies <span className="num font-normal text-[var(--ink-3)]">{slots.length} of {MAX_SLOTS}</span>{busy && <span className="inline-flex items-center gap-1.5 text-[12.5px] font-normal text-[var(--ink-3)]"><Spinner /> Updating</span>}</h2>
          <p className="text-[12.5px] text-[var(--ink-3)]">Click a row to edit it. Tick rows to draw them on one chart.</p>
        </div>
        <button type="button" aria-pressed={ws.combinedOpen && shown.length >= 2} disabled={shown.length < 2} onClick={() => wsApi.setCombined(!ws.combinedOpen)}
          className={cn(TOOL_TOGGLE, ws.combinedOpen && shown.length >= 2 ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]")}
          title="Adds the legs of the ticked strategies into one book. The same instrument is netted."><Stack className="size-4" aria-hidden />Combined book</button>
        <SavedPicker index={index} disabled={full} onOpen={(over) => wsApi.add(over)} />
        <button type="button" onClick={() => wsApi.add()} disabled={full} title={full ? LIMIT : "Start another strategy"} className={TOOL_BTN_ACCENT}><Plus className="size-4" aria-hidden />New strategy</button>
      </div>
      {err && <p className="px-4 pb-2 text-[12.5px] text-[var(--bad-ink)]">{err}</p>}

      {/* fixed height: about four rows show, more rows scroll inside, so the chart below never moves */}
      <div className="h-[13.5rem] overflow-auto no-scrollbar">
        <table className="tbl tbl-premium min-w-[640px] text-[13px]" aria-label="Strategies">
          <thead>
            <tr>
              <th className="w-9 !pl-4"><span className="sr-only">Show on chart</span></th>
              <th>Strategy</th>
              <th>Max profit</th>
              <th>Max loss</th>
              <th>Breakevens</th>
              <th>Margin (est.)</th>
              <th>Your target</th>
              <th className="w-[7.5rem] !pr-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {slots.map((s) => {
              const on = s.id === active.id;
              const d = data[s.id];
              const can = live.includes(s);
              const nLegs = onLegs(s.legs).length;
              return (
                <tr key={s.id} aria-selected={on}>
                  <td className="!pl-4">
                    <input type="checkbox" checked={s.includeInCompare && can} disabled={!can} onChange={() => wsApi.toggleInclude(s.id)} aria-label={`Show ${s.name} on the chart`} className="size-4 accent-[var(--accent)]" />
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <span className="h-[3px] w-4 shrink-0 rounded" style={{ background: s.color }} aria-hidden />
                      {editing === s.id ? (
                        <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} aria-label="Strategy name"
                          onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") setEditing(null); }}
                          className="h-7 w-32 rounded bg-[var(--sunken)] px-2 text-[13px] font-medium focus:outline-none" />
                      ) : (
                        <button type="button" onClick={() => wsApi.setActive(s.id)} onDoubleClick={() => { setEditing(s.id); setDraft(s.name); }} className="min-w-0 truncate text-left font-semibold" title="Click to edit this strategy, double-click to rename">{s.name}</button>
                      )}
                      <span className="num shrink-0 text-[12px] font-normal text-[var(--ink-3)]">{s.legs.length} leg{s.legs.length === 1 ? "" : "s"}{nLegs < s.legs.length ? `, ${s.legs.length - nLegs} off` : ""}</span>
                      {on && <span className="shrink-0 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent)]">Editing</span>}
                    </div>
                  </td>
                  {d && can ? metrics(d.a, s)
                    : <td colSpan={5} className="!font-normal text-[var(--ink-3)]">{!s.legs.length ? (on ? "Click a bid or ask in the option chain to add the first leg." : "No legs yet.") : s.legs.some((l) => daysTo(l.expiry) < 0) ? "Has an expired leg, so it cannot be priced." : nLegs === 0 ? "Every leg is switched off." : "Pricing"}</td>}
                  <td className="!pr-3">
                    <span className="inline-flex items-center justify-end">
                      <Tip label="Rename"><button type="button" className={TOOL_ICON_BTN} onClick={() => { setEditing(s.id); setDraft(s.name); }} aria-label={`Rename ${s.name}`}><PencilSimple className="size-[18px]" aria-hidden /></button></Tip>
                      <Tip label={full ? LIMIT : "Duplicate"}><button type="button" className={TOOL_ICON_BTN} onClick={() => wsApi.duplicate(s.id)} disabled={full} aria-label={`Duplicate ${s.name}`}><Copy className="size-[18px]" aria-hidden /></button></Tip>
                      <DeleteButton label={`Delete ${s.name}`} onDelete={() => wsApi.remove(s.id)}
                        confirm={s.legs.length ? { title: `Delete ${s.name}?`, body: `It has ${s.legs.length} leg${s.legs.length === 1 ? "" : "s"}. To keep it for later, use Save on the strategy first, then reopen it with Open saved.` } : undefined} />
                    </span>
                  </td>
                </tr>
              );
            })}
            {wantCombined && comb && (
              <tr>
                <td className="!pl-4" />
                <td><div className="flex items-center gap-2"><span className="w-4 shrink-0 border-t-[3px] border-dashed border-[var(--ink)]" aria-hidden /><b>Combined book</b><span className="num text-[12px] font-normal text-[var(--ink-3)]">{merged.legs.length} legs</span></div></td>
                {metrics(comb.a, null)}
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {shown.length < 2 && !busy && <p className="t-caption border-t border-[var(--line-soft)] px-4 py-2.5">Tick two strategies that have legs to draw them on one chart.</p>}
      {ready.length >= 2 && spot !== null && (
        <div className="border-t border-[var(--line-soft)] px-4 pb-3 pt-3">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="text-[13.5px] font-semibold">Payoff of the ticked strategies at expiry</h3>
            <div className="ml-auto flex gap-1" role="group" aria-label="Zoom">
              {ZOOMS.map((z) => (
                <button key={z} type="button" aria-pressed={zoom === z} onClick={() => setZoom(z)}
                  className={cn("h-7 rounded-full px-2.5 text-[12.5px] font-medium transition-colors", zoom === z ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--sunken)] text-[var(--ink-2)] hover:text-[var(--ink)]")}>±{z}%</button>
              ))}
            </div>
          </div>
          <PayoffChart overlay series={series} reference={spot} domain={[spot * (1 - zoom / 100), spot * (1 + zoom / 100)]} breakevens={[]} height={300} label="Payoff of each ticked strategy at expiry" />
          <p className="t-caption mt-1.5">The thick line is the strategy you are editing. Hover to read every line at one level. Zoom in if one strategy's loss flattens the rest.{wantCombined && comb && merged.merged > 0 ? ` The combined book nets ${merged.merged} overlapping leg${merged.merged > 1 ? "s" : ""}.` : ""} A tick marks the best of the ticked strategies in a column.</p>
        </div>
      )}
    </section>
  );
}
