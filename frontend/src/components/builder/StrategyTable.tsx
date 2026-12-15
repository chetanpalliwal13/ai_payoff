import { CaretDown, ChartLineUp, CheckCircle, Copy, PencilSimple, Plus, SquaresFour, Stack, Table, WarningCircle } from "@phosphor-icons/react";
import { useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { Analysis, LegIn } from "../../api";
import { useSlotData } from "../../hooks/useSlotData";
import type { WorkspaceApi } from "../../hooks/useWorkspace";
import { daysTo, fmtDate, inr, lvl } from "../../lib/format";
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

/** One leg on one line: BUY or SELL badge, contract, lots, expiry. A switched-off leg is dimmed and says so. */
function LegLine({ l }: { l: LegIn }) {
  const buy = l.lots > 0;
  return (
    <div className={cn("flex items-center gap-2 text-[13px]", l.off && "opacity-55")}>
      <span className={cn("inline-flex h-5 min-w-[2.75rem] shrink-0 items-center justify-center rounded-[5px] px-1.5 text-[11.5px] font-bold tracking-wide text-white", buy ? "bg-[var(--accent)]" : "bg-[var(--bad)]")}>{buy ? "BUY" : "SELL"}</span>
      <span className="num font-semibold">{l.strike}</span>
      <span className={cn("inline-flex h-5 items-center rounded px-1.5 text-[11.5px] font-bold", l.right === "C" ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>{l.right === "C" ? "CE" : "PE"}</span>
      <span className="num text-[var(--ink-3)]">{Math.abs(l.lots)} lot{Math.abs(l.lots) === 1 ? "" : "s"}</span>
      <span className="num ml-auto shrink-0 text-[12.5px] text-[var(--ink-3)]">{l.off ? "switched off" : fmtDate(l.expiry)}</span>
    </div>
  );
}

/** Every leg of a strategy; `max` shortens the list for the table and says how many more there are. */
function LegList({ legs, max }: { legs: LegIn[]; max?: number }) {
  if (!legs.length) return <span className="text-[13px] font-normal text-[var(--ink-3)]">No legs yet</span>;
  const cut = max !== undefined && legs.length > max;
  const list = cut ? legs.slice(0, max) : legs;
  return (
    <div className="flex flex-col gap-1.5" title={cut ? legs.map((l) => `${l.lots > 0 ? "BUY" : "SELL"} ${Math.abs(l.lots)} ${l.strike} ${l.right}E`).join(", ") : undefined}>
      {list.map((l, i) => <LegLine key={`${l.expiry}${l.strike}${l.right}${i}`} l={l} />)}
      {cut && <span className="text-[12.5px] font-normal text-[var(--ink-3)]">and {legs.length - (max ?? 0)} more</span>}
    </div>
  );
}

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
  const [view, setViewState] = useState<"cards" | "table">(() => (localStorage.getItem("qd_cmp_view") === "table" ? "table" : "cards"));
  /** legs fold away per card in the card view, and as one row in the table view */
  const [shut, setShut] = useState<string[]>([]);
  const legsOpen = (id: string) => !shut.includes(id);
  const toggleLegs = (id: string) => setShut((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
  /** table rows whose legs are unfolded; folded by default so every strategy stays on one line */
  const [tOpen, setTOpen] = useState<string[]>([]);
  const toggleRowLegs = (id: string) => setTOpen((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
  const setView = (v: "cards" | "table") => { setViewState(v); localStorage.setItem("qd_cmp_view", v); };
  /** which strategies are drawn on the chart: all, or none, in one click */
  const setAllOnChart = (on: boolean) => live.forEach((s) => { if (s.includeInCompare !== on) wsApi.toggleInclude(s.id); });

  const sg = (n: number, d: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}`;
  /** the measures shown as columns of the table, in order */
  const rows: { key: string; label: string; cell: (a: Analysis, s: StrategySlot | null) => ReactNode }[] = [
    { key: "profit", label: "Max profit", cell: (a, s) => <span className="num inline-flex items-start gap-1.5 whitespace-nowrap text-[15px] font-semibold text-[var(--good-ink)]">{profitText(a)}{s && mark(win.profit === s.id)}</span> },
    { key: "loss", label: "Max loss", cell: (a, s) => <span className="num inline-flex items-start gap-1.5 whitespace-nowrap text-[15px] font-semibold text-[var(--bad-ink)]">{lossText(a)}{s && mark(win.loss === s.id)}</span> },
    { key: "rr", label: "Risk / reward", cell: (a) => {
      const mp = a.max_profit_unlimited ? null : a.max_profit, ml = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
      return <span className="font-medium">{mp !== null && ml !== null && ml > 0 ? (Math.abs(mp) / ml).toFixed(2) : "—"}</span>;
    } },
    { key: "be", label: "Breakevens", cell: (a) => (a.breakevens.length ? <span className="flex flex-col items-end gap-0.5 font-medium">{a.breakevens.map((b, i) => <span key={i}>{lvl(b.level)}</span>)}</span> : <span className="text-[var(--ink-3)]">none in range</span>) },
    { key: "net", label: "Net premium", cell: (a) => <span className="font-medium">{a.net_premium >= 0 ? "Credit" : "Debit"} {inr(Math.abs(a.net_premium))}</span> },
    { key: "margin", label: "Margin (est.)", cell: (a, s) => <span className="inline-flex items-start gap-1.5 font-medium">{inr(a.margin.estimate)}{s && mark(win.margin === s.id)}</span> },
    { key: "delta", label: "Delta", cell: (a) => <span className="font-medium">{sg(a.greeks.delta_units, 1)}</span> },
    { key: "theta", label: "Theta / day", cell: (a) => <span className="font-medium">{a.greeks.theta_per_day >= 0 ? "+" : "−"}{inr(Math.abs(a.greeks.theta_per_day))}</span> },
    { key: "target", label: "Target", cell: (a) => {
      const meets = a.target === null ? null : a.meets_target;
      return (
        <span className="flex flex-wrap items-center justify-end gap-1.5">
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
  const cols = rows.filter((r) => r.key !== "rr");
  const whyNot = (s: StrategySlot) => {
    const n = onLegs(s.legs).length;
    return !s.legs.length ? (s.id === active.id ? "Click a bid or ask in the option chain to add the first leg." : "No legs yet.") : s.legs.some((l) => daysTo(l.expiry) < 0) ? "Has an expired leg, so it cannot be priced." : n === 0 ? "Every leg is switched off." : "Pricing";
  };

  // one strategy only: a quiet way in, no table
  if (slots.length === 1) {
    return (
      <section className="card flex flex-wrap items-center gap-2 px-4 py-2.5" aria-label="Compare strategies">
        <h2 className="mr-auto flex items-center gap-2.5 text-[15px] font-semibold" title="Copy this one to try a variant, or open one you saved"><span aria-hidden className="grid size-8 place-items-center rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)]"><Stack weight="fill" className="size-[18px]" /></span>Compare strategies</h2>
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
          <h2 className="flex items-center gap-2.5 text-[16px] font-semibold"><span aria-hidden className="grid size-9 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]"><Stack weight="fill" className="size-5" /></span>Compare strategies <span className="num font-normal text-[var(--ink-3)]">{slots.length} of {MAX_SLOTS}</span>{busy && <span className="inline-flex items-center gap-1.5 text-[12.5px] font-normal text-[var(--ink-3)]"><Spinner /> Updating</span>}</h2>
          <p className="text-[12.5px] text-[var(--ink-3)]">Click a name to edit that strategy. Tick Compare to draw it on the chart below.</p>
        </div>
        <div role="radiogroup" aria-label="Compare view" className="inline-flex h-9 items-center rounded-[8px] bg-[var(--sunken)] p-0.5">
          {([["cards", "Cards", SquaresFour], ["table", "Table", Table]] as const).map(([v, label, Icon]) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-medium transition-colors", view === v ? "bg-[var(--surface)] text-[var(--ink)] shadow-[0_1px_2px_rgba(16,24,40,.12)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]")}>
              <Icon className="size-4" weight={view === v ? "fill" : "regular"} aria-hidden />{label}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={ws.combinedOpen && shown.length >= 2} disabled={shown.length < 2} onClick={() => wsApi.setCombined(!ws.combinedOpen)}
          className={cn(TOOL_TOGGLE, ws.combinedOpen && shown.length >= 2 ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]")}
          title="Adds the legs of the ticked strategies into one book. The same instrument is netted."><Stack className="size-4" aria-hidden />Combined book</button>
        <SavedPicker index={index} disabled={full} onOpen={(over) => wsApi.add(over)} />
        <button type="button" onClick={() => wsApi.add()} disabled={full} title={full ? LIMIT : "Start another strategy"} className={TOOL_BTN_ACCENT}><Plus className="size-4" aria-hidden />New strategy</button>
      </div>
      {err && <p className="px-4 pb-2 text-[12.5px] text-[var(--bad-ink)]">{err}</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line-soft)] px-4 py-2.5 text-[13px]">
        <span className="font-medium text-[var(--ink-2)]">On the chart</span>
        <span className="num font-semibold">{shown.length} of {live.length}</span>
        <span className="ml-1 inline-flex gap-1.5">
          <button type="button" className="rounded-full bg-[var(--sunken)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] disabled:opacity-40" disabled={live.length === 0 || shown.length === live.length} onClick={() => setAllOnChart(true)}>Select all</button>
          <button type="button" className="rounded-full bg-[var(--sunken)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] disabled:opacity-40" disabled={shown.length === 0} onClick={() => setAllOnChart(false)}>Clear</button>
        </span>
        <span className="ml-auto inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          {slots.filter((s) => s.legs.length > 0).map((s) => (
            <span key={s.id} title={s.name} className={cn("inline-flex items-center gap-1.5 text-[12.5px]", s.includeInCompare && live.includes(s) ? "text-[var(--ink)]" : "text-[var(--ink-3)] line-through decoration-[var(--line)]")}>
              <span className="h-[3px] w-3.5 shrink-0 rounded" style={{ background: s.color }} aria-hidden /><span className="max-w-[9rem] truncate">{s.name}</span>
            </span>
          ))}
        </span>
      </div>

      {view === "cards" ? (
        <div className="grid max-h-[38rem] grid-cols-[repeat(auto-fill,minmax(21rem,1fr))] gap-4 overflow-y-auto border-t border-[var(--line-soft)] bg-[var(--sunken)] p-4 no-scrollbar" role="list" aria-label="Strategies">
          {slots.map((s) => {
            const on = s.id === active.id;
            const d = data[s.id];
            const can = live.includes(s);
            const picked = s.includeInCompare && can;
            const a = d && can ? d.a : null;
            const nLegs = onLegs(s.legs).length;
            return (
              <article key={s.id} role="listitem" aria-current={on ? "true" : undefined} style={{ boxShadow: `inset 0 3px 0 ${s.color}` }}
                className={cn("flex min-w-0 flex-col gap-3.5 rounded-[10px] border bg-[var(--surface)] px-4 pb-4 pt-4 transition-colors", on ? "border-[var(--accent)]" : "border-[var(--line)] hover:border-[var(--ink-3)]", !picked && "opacity-90")}>
                <header className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    {editing === s.id ? (
                      <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} aria-label="Strategy name"
                        onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") setEditing(null); }}
                        className="h-8 w-full rounded bg-[var(--sunken)] px-2 text-[15px] font-medium focus:outline-none" />
                    ) : (
                      <button type="button" onClick={() => wsApi.setActive(s.id)} onDoubleClick={() => { setEditing(s.id); setDraft(s.name); }} className="block max-w-full truncate text-left text-[16px] font-semibold hover:text-[var(--accent)]" title="Click to edit this strategy, double-click to rename">{s.name}</button>
                    )}
                    <div className="num mt-0.5 flex items-center gap-2 text-[12.5px] text-[var(--ink-3)]">
                      {s.legs.length} leg{s.legs.length === 1 ? "" : "s"}{nLegs < s.legs.length ? `, ${s.legs.length - nLegs} off` : ""}
                      {on && <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent)]">Editing</span>}
                    </div>
                  </div>
                  <div className="-mr-1.5 -mt-1 flex shrink-0 items-center">
                    <Tip label={can ? (picked ? "Compared and drawn on the chart. Untick to leave it out" : "Tick to compare it and draw it on the chart") : "Add legs to compare it"}>
                      <label className={cn("grid size-9 place-items-center rounded-[8px] transition-colors", can ? "cursor-pointer hover:bg-[var(--hover)]" : "cursor-not-allowed opacity-50")}>
                        <input type="checkbox" className="size-[18px] accent-[var(--accent)]" checked={picked} disabled={!can} onChange={() => wsApi.toggleInclude(s.id)} aria-label={`Compare ${s.name}`} />
                      </label>
                    </Tip>
                    <Tip label="Edit this strategy"><button type="button" className={TOOL_ICON_BTN} onClick={() => wsApi.setActive(s.id)} aria-label={`Edit ${s.name}`}><PencilSimple className="size-[18px]" aria-hidden /></button></Tip>
                    <Tip label={full ? LIMIT : "Duplicate"}><button type="button" className={TOOL_ICON_BTN} onClick={() => wsApi.duplicate(s.id)} disabled={full} aria-label={`Duplicate ${s.name}`}><Copy className="size-[18px]" aria-hidden /></button></Tip>
                    <DeleteButton label={`Delete ${s.name}`} onDelete={() => wsApi.remove(s.id)}
                      confirm={s.legs.length ? { title: `Delete ${s.name}?`, body: `It has ${s.legs.length} leg${s.legs.length === 1 ? "" : "s"}. To keep it for later, use Save on the strategy first, then reopen it with Open saved.` } : undefined} />
                  </div>
                </header>

                {a ? (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                    <div><dt className="text-[12.5px] text-[var(--ink-3)]">Max profit</dt><dd className="num inline-flex items-start gap-1 whitespace-nowrap text-[16px] font-semibold text-[var(--good-ink)]">{profitText(a)}{mark(win.profit === s.id)}</dd></div>
                    <div><dt className="text-[12.5px] text-[var(--ink-3)]">Max loss</dt><dd className="num inline-flex items-start gap-1 whitespace-nowrap text-[16px] font-semibold text-[var(--bad-ink)]">{lossText(a)}{mark(win.loss === s.id)}</dd></div>
                    <div><dt className="text-[12.5px] text-[var(--ink-3)]">Breakevens</dt><dd className="num text-[14px] font-medium">{a.breakevens.length ? <span className="flex flex-col gap-0.5">{a.breakevens.map((b, i) => <span key={i}>{lvl(b.level)}</span>)}</span> : <span className="font-normal text-[var(--ink-3)]">none in range</span>}</dd></div>
                    <div><dt className="text-[12.5px] text-[var(--ink-3)]">Margin (est.)</dt><dd className="num inline-flex items-start gap-1 text-[14px] font-medium">{inr(a.margin.estimate)}{mark(win.margin === s.id)}</dd></div>
                    <div className="col-span-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--line-soft)] pt-2.5 text-[12.5px]">
                      <span className="num text-[var(--ink-2)]">{a.net_premium >= 0 ? "Credit" : "Debit"} {inr(Math.abs(a.net_premium))}</span>
                      {a.target !== null && <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium", a.meets_target ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>{a.meets_target ? <CheckCircle weight="fill" className="size-3.5" aria-hidden /> : <WarningCircle weight="fill" className="size-3.5" aria-hidden />}{a.meets_target ? "Meets target" : "Misses target"}</span>}
                      {a.naked && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bad-soft)] px-2 py-0.5 font-medium text-[var(--bad-ink)]"><WarningCircle weight="fill" className="size-3.5" aria-hidden />Naked short</span>}
                    </div>
                  </dl>
                ) : <p className="text-[13px] text-[var(--ink-3)]">{whyNot(s)}</p>}

                <div className={cn("mt-auto rounded-[8px] bg-[var(--sunken)]", s.legs.length === 0 && "hidden")}>
                  <button type="button" onClick={() => toggleLegs(s.id)} aria-expanded={legsOpen(s.id)} aria-controls={`legs-${s.id}`}
                    className="flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]">
                    <span>Legs <span className="num text-[var(--ink-3)]">{s.legs.length}</span></span>
                    <CaretDown className={cn("size-4 transition-transform", legsOpen(s.id) && "rotate-180")} aria-hidden />
                  </button>
                  <AnimatePresence initial={false}>
                    {legsOpen(s.id) && (
                      <motion.div id={`legs-${s.id}`} key="legs" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
                        <div className="px-3 pb-2.5"><LegList legs={s.legs} /></div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
      /* a regular table: one row per strategy, one column per measure, legs fold open inside the row */
      /* same table look as Orders to place: premium header, hairline rows, right-aligned numbers */
      <div className="border-t border-[var(--line-soft)] p-4">
        <div className="overflow-hidden rounded-[10px] border border-[var(--line)]">
        <div className="max-h-[30rem] overflow-auto thin-scroll">
        <table className="tbl tbl-premium min-w-[860px] [&_th]:!text-[12.5px]" aria-label="Strategies">
          <thead>
            <tr>
              <th className="w-12 !pl-4"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={live.length > 0 && shown.length === live.length} disabled={live.length === 0} onChange={() => setAllOnChart(shown.length !== live.length)} aria-label="Compare every strategy that has legs" title="Compare every strategy that has legs" /></th>
              <th>Strategy</th>
              <th>
                <button type="button" onClick={() => setTOpen(tOpen.length >= slots.filter((s) => s.legs.length).length ? [] : slots.filter((s) => s.legs.length).map((s) => s.id))}
                  className="inline-flex items-center gap-1 font-[inherit] transition-colors hover:text-[var(--ink)]" title="Unfold or fold the legs of every strategy">
                  Legs<CaretDown className={cn("size-3.5 transition-transform", tOpen.length > 0 && "rotate-180")} aria-hidden />
                </button>
              </th>
              {cols.map((r) => <th key={r.key} className="whitespace-nowrap text-right">{r.label}</th>)}
              <th className="w-[8.5rem] !pr-4"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {slots.filter((s) => s.legs.length > 0 || s.id === active.id).map((s) => {
              const on = s.id === active.id;
              const d = data[s.id];
              const can = live.includes(s);
              const nLegs = onLegs(s.legs).length;
              const picked = s.includeInCompare && can;
              const open = tOpen.includes(s.id);
              const cell = "align-top";
              return (
                <tr key={s.id} aria-selected={on}>
                  <td className={cn(cell, "!pl-4")}>
                    <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={picked} disabled={!can} onChange={() => wsApi.toggleInclude(s.id)} aria-label={`Compare ${s.name}`} title={can ? (picked ? "Drawn on the chart. Untick to leave it out" : "Tick to draw it on the chart") : "Add legs to compare it"} />
                  </td>
                  <td className={cell} style={{ boxShadow: `inset 3px 0 0 ${s.color}` }}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {editing === s.id ? (
                        <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} aria-label="Strategy name"
                          onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") setEditing(null); }}
                          className="h-7 w-32 rounded bg-[var(--sunken)] px-2 text-[14px] font-medium focus:outline-none" />
                      ) : (
                        <button type="button" onClick={() => wsApi.setActive(s.id)} onDoubleClick={() => { setEditing(s.id); setDraft(s.name); }} className="min-w-0 max-w-[13rem] truncate text-left font-semibold hover:text-[var(--accent)]" title={`${s.name}. Click to edit this strategy, double-click to rename`}>{s.name}</button>
                      )}
                      {on && <span className="shrink-0 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent)]">Editing</span>}
                    </div>
                  </td>
                  <td className={cell}>
                    {s.legs.length === 0 ? <span className="text-[13px] text-[var(--ink-3)]">None</span> : (
                      <>
                        <button type="button" onClick={() => toggleRowLegs(s.id)} aria-expanded={open} className="num inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]">
                          {s.legs.length} leg{s.legs.length === 1 ? "" : "s"}{nLegs < s.legs.length ? `, ${s.legs.length - nLegs} off` : ""}
                          <CaretDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
                        </button>
                        {open && <div className="mt-2"><LegList legs={s.legs} /></div>}
                      </>
                    )}
                  </td>
                  {d && can
                    ? cols.map((r) => <td key={r.key} className={cn(cell, "num text-right")}>{r.cell(d.a, s)}</td>)
                    : <td colSpan={cols.length} className={cn(cell, "text-[13px] !font-normal text-[var(--ink-3)]")}>{whyNot(s)}</td>}
                  <td className={cn(cell, "!pr-4")}>
                    <span className="-ml-1.5 inline-flex items-center">
                      <Tip label="Edit this strategy"><button type="button" className={TOOL_ICON_BTN} onClick={() => wsApi.setActive(s.id)} aria-label={`Edit ${s.name}`}><PencilSimple className="size-[18px]" aria-hidden /></button></Tip>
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
                <td><div className="flex items-center gap-2"><span className="w-4 shrink-0 border-t-[3px] border-dashed border-[var(--ink)]" aria-hidden /><b>Combined book</b></div></td>
                <td className="text-[13px] !font-normal text-[var(--ink-2)]"><span className="num">{merged.legs.length} legs</span></td>
                {cols.map((r) => <td key={r.key} className="num align-top text-right">{r.cell(comb.a, null)}</td>)}
                <td className="!pr-4" />
              </tr>
            )}
          </tbody>
        </table>
        </div>
        {slots.some((s) => s.legs.length === 0 && s.id !== active.id) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line-soft)] bg-[var(--sunken)] px-4 py-2 text-[12px] text-[var(--ink-3)]">
            <span className="min-w-0 truncate">{slots.filter((s) => s.legs.length === 0 && s.id !== active.id).length} empty, not shown: {slots.filter((s) => s.legs.length === 0 && s.id !== active.id).map((s) => s.name).join(", ")}</span>
            <button type="button" className="ml-auto rounded-full px-2.5 py-1 font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
              onClick={() => slots.filter((s) => s.legs.length === 0 && s.id !== active.id).forEach((s) => wsApi.remove(s.id))}>Remove empty</button>
          </div>
        )}
        </div>
      </div>
      )}

      {shown.length < 2 && !busy && <p className="t-caption border-t border-[var(--line-soft)] px-4 py-2.5">Tick Compare on two strategies that have legs to draw them on one chart.</p>}
      {ready.length >= 2 && spot !== null && (
        <div className="border-t border-[var(--line-soft)] px-4 pb-3 pt-3">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-2.5 text-[15px] font-semibold"><span aria-hidden className="grid size-8 place-items-center rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)]"><ChartLineUp weight="fill" className="size-[18px]" /></span>Payoff of the ticked strategies at expiry</h3>
            <div className="ml-auto flex gap-1" role="group" aria-label="Zoom">
              {ZOOMS.map((z) => (
                <button key={z} type="button" aria-pressed={zoom === z} onClick={() => setZoom(z)}
                  className={cn("h-7 rounded-full px-2.5 text-[12.5px] font-medium transition-colors", zoom === z ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--sunken)] text-[var(--ink-2)] hover:text-[var(--ink)]")}>±{z}%</button>
              ))}
            </div>
          </div>
          <ul className="mb-2 flex flex-wrap items-center gap-2" aria-label="Legend: strategies drawn on the chart">
            {ready.map((s) => (
              <li key={s.id} className="inline-flex items-center gap-2 rounded-full bg-[var(--sunken)] px-3 py-1 text-[13px] font-medium">
                <span className={cn("w-5 rounded", s.id === active.id ? "h-[4px]" : "h-[3px]")} style={{ background: s.color }} aria-hidden />{s.name}
                {s.id === active.id && <span className="text-[12px] font-normal text-[var(--ink-3)]">editing</span>}
              </li>
            ))}
            {wantCombined && comb && <li className="inline-flex items-center gap-2 rounded-full bg-[var(--sunken)] px-3 py-1 text-[13px] font-medium"><span className="w-5 border-t-[3px] border-dashed border-[var(--ink)]" aria-hidden />Combined book</li>}
          </ul>
          <PayoffChart overlay series={series} reference={spot} domain={[spot * (1 - zoom / 100), spot * (1 + zoom / 100)]} breakevens={[]} height={300} label="Payoff of each ticked strategy at expiry" />
          <p className="t-caption mt-1.5">The thick line is the strategy you are editing. Hover to read every line at one level. Zoom in if one strategy's loss flattens the rest.{wantCombined && comb && merged.merged > 0 ? ` The combined book nets ${merged.merged} overlapping leg${merged.merged > 1 ? "s" : ""}.` : ""} A green check marks the best strategy in a row.</p>
        </div>
      )}
    </section>
  );
}
