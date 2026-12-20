import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowsInSimple, ArrowsOutSimple, CaretDown, CaretUp, Plus, PushPin, PushPinSlash, Stack, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { Analysis } from "../../api";
import type { CompareModel } from "../../hooks/useCompareModel";
import type { WorkspaceApi } from "../../hooks/useWorkspace";
import { inr } from "../../lib/format";
import { spring } from "../../lib/motion";
import { MAX_SLOTS, type StrategySlot } from "../../lib/slots";
import { TOOL_ICON_BTN } from "./buttons";
import StrategyTable from "./StrategyTable";

const PIN_KEY = "qd_cmp_pin";
const WIDTH_KEY = "qd_cmp_wide";
const WIDE = "(min-width: 1536px)"; // pinning takes a 28rem column, so it needs a wide screen to leave the chart room
const XL = "(min-width: 1280px)";
const NARROW_W = 448; // cards and one chart
const EXPANDED_W = 1140; // table with every measure, and a taller chart

/** Rupees in the short Indian form a narrow tab can hold: 1.5k, 2.3L. The sign always shows. */
function short(n: number): string {
  const a = Math.abs(n), sign = n < 0 ? "−" : "+";
  if (a >= 1e5) return `${sign}${(a / 1e5).toFixed(a >= 1e6 ? 0 : 1)}L`;
  if (a >= 1e3) return `${sign}${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return `${sign}${Math.round(a)}`;
}
const best = (a: Analysis) => (a.max_profit_unlimited ? null : a.max_profit ?? a.max_profit_in_range);
const worst = (a: Analysis) => (a.max_loss_unlimited || a.max_loss === null ? null : -Math.abs(a.max_loss));
const tag = (s: StrategySlot) => {
  const m = /^Strategy ([A-H])( copy)?$/.exec(s.name);
  return m ? `${m[1]}${m[2] ? "2" : ""}` : s.name.slice(0, 4);
};

function useMedia(q: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q), on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

/** One strategy as a tab on the strip: its colour on the left edge, its letter, and best and worst case at equal weight. */
function Tab({ s, a, active, onOpen }: { s: StrategySlot; a: Analysis | null; active: boolean; onOpen: () => void }) {
  const b = a ? best(a) : null, w = a ? worst(a) : null;
  const label = a
    ? `${s.name}: best case ${b === null ? "unlimited" : inr(b, { sign: true })}, worst case ${w === null ? "unlimited" : inr(w)}`
    : `${s.name}: ${s.legs.length ? "not priced yet" : "no legs yet"}`;
  return (
    <motion.button type="button" layout initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={spring}
      onClick={onOpen} title={`${label}. Click to open Compare.`} aria-label={label} aria-current={active ? "true" : undefined}
      style={{ boxShadow: `inset 3px 0 0 ${s.color}`, background: `color-mix(in srgb, ${s.color} ${active ? 26 : 13}%, var(--surface))` }}
      className={cn("flex w-full flex-col items-start gap-px rounded-l-[8px] py-1.5 pl-2.5 pr-1 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]",
        active ? "brightness-95" : "hover:brightness-95", !s.includeInCompare && "opacity-55")}>
      <span className="max-w-full truncate text-[13px] font-semibold leading-4">{tag(s)}</span>
      {a && (
        <>
          <span className="num flex items-center gap-px text-[11px] font-medium leading-[14px] text-[var(--good-ink)]"><CaretUp weight="bold" className="size-2.5 shrink-0" aria-hidden />{b === null ? "Unltd" : short(b)}</span>
          <span className="num flex items-center gap-px text-[11px] font-medium leading-[14px] text-[var(--bad-ink)]"><CaretDown weight="bold" className="size-2.5 shrink-0" aria-hidden />{w === null ? "Unltd" : short(w)}</span>
        </>
      )}
    </motion.button>
  );
}

/**
 * Compare on the right edge: a slim strip attached to the page edge with one tab per strategy.
 * A click slides the full comparison in beside it. Pinned (wide screens), the drawer takes its own column and the page makes room;
 * unpinned it floats over the page with a light backdrop. Open state lives in the parent so switching strategy does not close it.
 */
export default function CompareRail({ wsApi, index, model, open, onOpenChange }: { wsApi: WorkspaceApi; index: string; model: CompareModel; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { slots, active } = wsApi;
  const wide = useMedia(WIDE);
  const xl = useMedia(XL);
  const [pinned, setPinned] = useState(() => localStorage.getItem(PIN_KEY) === "1");
  const [expanded, setExpandedState] = useState(() => localStorage.getItem(WIDTH_KEY) === "1");
  const setExpanded = (v: boolean) => { setExpandedState(v); localStorage.setItem(WIDTH_KEY, v ? "1" : "0"); };
  const [vw, setVw] = useState(() => window.innerWidth);
  useEffect(() => { const on = () => setVw(window.innerWidth); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  const togglePin = () => setPinned((p) => { localStorage.setItem(PIN_KEY, p ? "0" : "1"); return !p; });
  const full = slots.length >= MAX_SLOTS;
  const inFlow = pinned && wide;
  // the drawer never covers the whole page: leave the strip and a margin
  const drawerW = Math.min(expanded ? EXPANDED_W : NARROW_W, inFlow ? Math.round(vw * 0.5) : vw - (xl ? 64 : 0));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onOpenChange(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const panel = (
    <section aria-label="Compare strategies" style={{ width: inFlow ? drawerW : "100%" }} className="flex h-full min-h-0 flex-col bg-[var(--bg,var(--surface))]">
      <header className="flex items-center gap-1 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-2">
        <Stack weight="fill" className="size-4 text-[var(--accent)]" aria-hidden />
        <h2 className="mr-auto text-[14px] font-semibold">Compare strategies</h2>
        <button type="button" className={TOOL_ICON_BTN} onClick={() => setExpanded(!expanded)} aria-pressed={expanded} aria-label={expanded ? "Narrow the drawer" : "Open wider for the table and a bigger chart"} title={expanded ? "Narrow the drawer" : "Open wider: table view and a bigger chart"}>{expanded ? <ArrowsInSimple className="size-[18px]" aria-hidden /> : <ArrowsOutSimple className="size-[18px]" aria-hidden />}</button>
        {wide && <button type="button" className={TOOL_ICON_BTN} onClick={togglePin} aria-pressed={pinned} aria-label={pinned ? "Unpin: let it float over the page" : "Pin: keep it open beside the page"} title={pinned ? "Unpin: let it float over the page" : "Pin: keep it open beside the page"}>{pinned ? <PushPinSlash className="size-[18px]" aria-hidden /> : <PushPin className="size-[18px]" aria-hidden />}</button>}
        <button type="button" className={TOOL_ICON_BTN} onClick={() => onOpenChange(false)} aria-label="Close compare" title="Close (Esc)"><X className="size-[18px]" aria-hidden /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5 thin-scroll">
        <StrategyTable wsApi={wsApi} index={index} model={model} compact={!expanded} onWiden={() => setExpanded(true)} />
      </div>
    </section>
  );

  const openTab = (s: StrategySlot) => {
    if (open && s.id === active.id) { onOpenChange(false); return; }
    wsApi.setActive(s.id);
    onOpenChange(true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <aside aria-label="Strategies" className="sticky top-[calc(var(--header-h,56px)+12px)] -mr-4 hidden h-[calc(100vh-var(--header-h,56px)-24px)] self-start xl:flex 2xl:-mr-6">
        <AnimatePresence initial={false}>
          {open && inFlow && (
            <motion.div key="pinned" initial={{ width: 0, opacity: 0 }} animate={{ width: drawerW, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={spring}
              className="mr-2 h-full shrink-0 overflow-hidden rounded-[10px] border border-[var(--line)]">
              {panel}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex h-full w-14 shrink-0 flex-col gap-1 overflow-y-auto rounded-l-[10px] border border-r-0 border-[var(--line)] bg-[var(--surface)] py-2 pl-1 no-scrollbar">
          <button type="button" onClick={() => onOpenChange(!open)} aria-expanded={open} aria-label={open ? "Close compare strategies" : "Open compare strategies"} title={open ? "Close compare strategies" : "Open the full comparison"}
            className={cn("mr-1 mb-1 flex shrink-0 flex-col items-center gap-2 rounded-[8px] px-1 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]",
              open ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-95")}>
            <Stack weight="fill" className="size-4" aria-hidden />
            <span className="rotate-180 whitespace-nowrap text-[12.5px] font-semibold [writing-mode:vertical-rl]">Compare strategies</span>
            <span className="num rounded-full bg-black/10 px-1.5 text-[11.5px] font-semibold">{slots.length}</span>
          </button>
          {slots.map((s) => <Tab key={s.id} s={s} a={model.data[s.id]?.a ?? null} active={s.id === active.id} onOpen={() => openTab(s)} />)}
          <button type="button" onClick={() => { if (active.legs.length) wsApi.duplicate(active.id); else wsApi.add(); onOpenChange(true); }} disabled={full}
            className="mr-1 mt-auto grid h-8 shrink-0 place-items-center rounded-[8px] border border-dashed border-[var(--line)] text-[var(--ink-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-40"
            aria-label={full ? `Up to ${MAX_SLOTS} strategies fit in one workspace` : active.legs.length ? "Copy the strategy you are editing to compare a variant" : "Start another strategy"}
            title={full ? `Up to ${MAX_SLOTS} strategies fit in one workspace` : active.legs.length ? "Copy this strategy to compare a variant" : "Start another strategy"}>
            <Plus className="size-4" aria-hidden />
          </button>
        </div>
      </aside>

      <button type="button" onClick={() => onOpenChange(!open)} aria-expanded={open}
        className="fixed bottom-4 right-4 z-30 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--accent-ink)] shadow-[0_6px_20px_rgba(15,23,42,.3)] xl:hidden">
        <Stack weight="fill" className="size-[18px]" aria-hidden />Compare<span className="num rounded-full bg-white/25 px-1.5 text-[12px]">{slots.length}</span>
      </button>

      <AnimatePresence>
        {open && !inFlow && (
          <>
            <motion.div key="backdrop" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
              onClick={() => onOpenChange(false)} className="fixed inset-x-0 bottom-0 top-[var(--header-h,56px)] z-30 bg-black/20" />
            <motion.div key="drawer" initial={{ x: 48, opacity: 0, width: drawerW }} animate={{ x: 0, opacity: 1, width: drawerW }} exit={{ x: 48, opacity: 0 }} transition={spring}
              className={cn("fixed bottom-0 right-0 top-[var(--header-h,56px)] z-40 overflow-hidden border-l border-[var(--line)] shadow-[-12px_0_32px_rgba(15,23,42,.18)]", xl && "right-14")}>
              {panel}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
