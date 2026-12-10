import { CheckCircle, Copy, Eye, EyeSlash, PencilSimple, Plus, Stack, WarningCircle } from "@phosphor-icons/react";
import { useMemo, useState, type ReactNode } from "react";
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

  const sg = (n: number, d: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}`;
  /** one row per measure, one column per strategy: the layout every platform uses to compare */
  const rows: { key: string; label: string; cell: (a: Analysis, s: StrategySlot | null) => ReactNode }[] = [
    { key: "profit", label: "Max profit", cell: (a, s) => <span className="inline-flex items-start gap-1.5 text-[16px] font-semibold text-[var(--good-ink)]">{profitText(a)}{s && mark(win.profit === s.id)}</span> },
    { key: "loss", label: "Max loss", cell: (a, s) => <span className="inline-flex items-start gap-1.5 text-[16px] font-semibold text-[var(--bad-ink)]">{lossText(a)}{s && mark(win.loss === s.id)}</span> },
    { key: "rr", label: "Risk / reward", cell: (a) => {
      const mp = a.max_profit_unlimited ? null : a.max_profit, ml = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
      return <span className="font-medium">{mp !== null && ml !== null && ml > 0 ? (Math.abs(mp) / ml).toFixed(2) : "—"}</span>;
    } },
    { key: "be", label: "Breakevens", cell: (a) => (a.breakevens.length ? <span className="flex flex-col gap-0.5 font-medium">{a.breakevens.map((b, i) => <span key={i}>{lvl(b.level)}</span>)}</span> : <span className="text-[var(--ink-3)]">none in range</span>) },
    { key: "net", label: "Net premium", cell: (a) => <span className="font-medium">{a.net_premium >= 0 ? "Credit" : "Debit"} {inr(Math.abs(a.net_premium))}</span> },
    { key: "margin", label: "Margin (est.)", cell: (a, s) => <span className="inline-flex items-start gap-1.5 font-medium">{inr(a.margin.estimate)}{s && mark(win.margin === s.id)}</span> },
    { key: "delta", label: "Delta", cell: (a) => <span className="font-medium">{sg(a.greeks.delta_units, 1)}</span> },
    { key: "theta", label: "Theta per day", cell: (a) => <span className="font-medium">{a.greeks.theta_per_day >= 0 ? "+" : "−"}{inr(Math.abs(a.greeks.theta_per_day))}</span> },
    { key: "target", label: "Your target", cell: (a) => {
      const meets = a.target === null ? null : a.meets_target;
      return (
        <span className="flex flex-wrap items-center gap-1.5">
          {meets === null ? <span className="text-[var(--ink-3)]">no target</span> : (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12.5px] font-medium", meets ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>
              {meets ? <CheckCircle weight="fill" className="size-3.5" aria-hidden /> : <WarningCircle weight="fill" className="size-3.5" aria-hidden />}{meets ? "Meets" : "Misses"}
            </span>
          )}
          {a.naked && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bad-soft)] px-2 py-0.5 text-[12.5px] font-medium text-[var(--bad-ink)]"><WarningCircle weight="fill" className="size-3.5" aria-hidden />Naked short</span>}
        </span>
      );
    } },
  ];
  const whyNot = (s: StrategySlot) => {
    const n = onLegs(s.legs).length;
    return !s.legs.length ? (s.id === active.id ? "Click a bid or ask in the option chain to add the first leg." : "No legs yet.") : s.legs.some((l) => daysTo(l.expiry) < 0) ? "Has an expired leg, so it cannot be priced." : n === 0 ? "Every leg is switched off." : "Pricing";
  };
  const ON_COL = "bg-[color-mix(in_srgb,var(--accent)_6%,var(--surface))]";
  const EDGE = "border-b border-[var(--line-soft)]";

  // one strategy only: a quiet way in, no table
  if (slots.length === 1) {
    return (
      <section className="card flex flex-wrap items-center gap-2 px-4 py-3" aria-label="Compare strategies">
        <div className="mr-auto min-w-0">
          <h2 className="text-[16px] font-semibold">Compare strategies</h2>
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
          <h2 className="flex items-center gap-2 text-[16px] font-semibold">Compare strategies <span className="num font-normal text-[var(--ink-3)]">{slots.length} of {MAX_SLOTS}</span>{busy && <span className="inline-flex items-center gap-1.5 text-[12.5px] font-normal text-[var(--ink-3)]"><Spinner /> Updating</span>}</h2>
          <p className="text-[12.5px] text-[var(--ink-3)]">Click a name to edit that strategy. The eye draws it on the chart below.</p>
        </div>
        <button type="button" aria-pressed={ws.combinedOpen && shown.length >= 2} disabled={shown.length < 2} onClick={() => wsApi.setCombined(!ws.combinedOpen)}
          className={cn(TOOL_TOGGLE, ws.combinedOpen && shown.length >= 2 ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]")}
          title="Adds the legs of the ticked strategies into one book. The same instrument is netted."><Stack className="size-4" aria-hidden />Combined book</button>
        <SavedPicker index={index} disabled={full} onOpen={(over) => wsApi.add(over)} />
        <button type="button" onClick={() => wsApi.add()} disabled={full} title={full ? LIMIT : "Start another strategy"} className={TOOL_BTN_ACCENT}><Plus className="size-4" aria-hidden />New strategy</button>
      </div>
      {err && <p className="px-4 pb-2 text-[12.5px] text-[var(--bad-ink)]">{err}</p>}

      {/* one column per strategy, one row per measure: adding a strategy adds a column that scrolls sideways, the height never changes */}
      <div className="overflow-x-auto no-scrollbar">
        <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-[14px]" aria-label="Strategies">
          <thead>
            <tr>
              <th scope="col" className={cn("sticky left-0 z-10 w-[8.5rem] min-w-[8.5rem] bg-[var(--surface)] px-4 pb-2 pt-3 text-left align-bottom text-[12.5px] font-medium text-[var(--ink-3)]", EDGE)}>Measure</th>
              {slots.map((s) => {
                const on = s.id === active.id;
                const can = live.includes(s);
                const nLegs = onLegs(s.legs).length;
                const shownOnChart = s.includeInCompare && can;
                return (
                  <th key={s.id} scope="col" aria-selected={on} style={{ boxShadow: `inset 0 3px 0 ${s.color}` }}
                    className={cn("min-w-[11.5rem] px-3 pb-2 pt-3.5 text-left align-top font-normal", EDGE, on && ON_COL)}>
                    <div className="flex items-center gap-1.5">
                      {editing === s.id ? (
                        <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} aria-label="Strategy name"
                          onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") setEditing(null); }}
                          className="h-7 w-32 rounded bg-[var(--sunken)] px-2 text-[14px] font-medium focus:outline-none" />
                      ) : (
                        <button type="button" onClick={() => wsApi.setActive(s.id)} onDoubleClick={() => { setEditing(s.id); setDraft(s.name); }} className="min-w-0 truncate text-left text-[15px] font-semibold hover:text-[var(--accent)]" title="Click to edit this strategy, double-click to rename">{s.name}</button>
                      )}
                      {on && <span className="shrink-0 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[12.5px] font-medium text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent)]">Editing</span>}
                    </div>
                    <div className="num mt-0.5 text-[12.5px] font-normal text-[var(--ink-3)]">{s.legs.length} leg{s.legs.length === 1 ? "" : "s"}{nLegs < s.legs.length ? `, ${s.legs.length - nLegs} off` : ""}</div>
                    <div className="-ml-1.5 mt-1 inline-flex items-center">
                      <Tip label={shownOnChart ? "Drawn on the chart. Click to hide it" : can ? "Show on the chart" : "Add legs to draw it"}>
                        <button type="button" className={cn(TOOL_ICON_BTN, shownOnChart && "!text-[var(--accent)]")} disabled={!can} aria-pressed={shownOnChart} onClick={() => wsApi.toggleInclude(s.id)} aria-label={`${shownOnChart ? "Hide" : "Show"} ${s.name} on the chart`}>
                          {shownOnChart ? <Eye weight="fill" className="size-[18px]" aria-hidden /> : <EyeSlash className="size-[18px]" aria-hidden />}
                        </button>
                      </Tip>
                      <Tip label="Rename"><button type="button" className={TOOL_ICON_BTN} onClick={() => { setEditing(s.id); setDraft(s.name); }} aria-label={`Rename ${s.name}`}><PencilSimple className="size-[18px]" aria-hidden /></button></Tip>
                      <Tip label={full ? LIMIT : "Duplicate"}><button type="button" className={TOOL_ICON_BTN} onClick={() => wsApi.duplicate(s.id)} disabled={full} aria-label={`Duplicate ${s.name}`}><Copy className="size-[18px]" aria-hidden /></button></Tip>
                      <DeleteButton label={`Delete ${s.name}`} onDelete={() => wsApi.remove(s.id)}
                        confirm={s.legs.length ? { title: `Delete ${s.name}?`, body: `It has ${s.legs.length} leg${s.legs.length === 1 ? "" : "s"}. To keep it for later, use Save on the strategy first, then reopen it with Open saved.` } : undefined} />
                    </div>
                  </th>
                );
              })}
              {wantCombined && comb && (
                <th scope="col" className={cn("min-w-[11.5rem] px-3 pb-2 pt-3.5 text-left align-top font-normal", EDGE)} style={{ boxShadow: "inset 0 3px 0 var(--ink)" }}>
                  <div className="text-[15px] font-semibold">Combined book</div>
                  <div className="num mt-0.5 text-[12.5px] text-[var(--ink-3)]">{merged.legs.length} legs, dashed line</div>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r.key}>
                <th scope="row" className={cn("sticky left-0 z-10 bg-[var(--surface)] px-4 py-2.5 text-left align-top text-[13px] font-medium text-[var(--ink-2)]", EDGE)}>{r.label}</th>
                {slots.map((s) => {
                  const on = s.id === active.id;
                  const d = data[s.id];
                  if (!(d && live.includes(s))) {
                    return ri === 0 ? <td key={s.id} rowSpan={rows.length} className={cn("px-3 py-2.5 align-top text-[13px] text-[var(--ink-3)]", EDGE, on && ON_COL)}>{whyNot(s)}</td> : null;
                  }
                  return <td key={s.id} className={cn("num px-3 py-2.5 align-top", EDGE, on && ON_COL)}>{r.cell(d.a, s)}</td>;
                })}
                {wantCombined && comb && <td className={cn("num px-3 py-2.5 align-top", EDGE)}>{r.cell(comb.a, null)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {shown.length < 2 && !busy && <p className="t-caption border-t border-[var(--line-soft)] px-4 py-2.5">Turn on the eye for two strategies that have legs to draw them on one chart.</p>}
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
          <p className="t-caption mt-1.5">The thick line is the strategy you are editing. Hover to read every line at one level. Zoom in if one strategy's loss flattens the rest.{wantCombined && comb && merged.merged > 0 ? ` The combined book nets ${merged.merged} overlapping leg${merged.merged > 1 ? "s" : ""}.` : ""} A green check marks the best strategy in a row.</p>
        </div>
      )}
    </section>
  );
}
