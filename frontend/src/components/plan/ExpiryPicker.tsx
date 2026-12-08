import { useRef } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { daysTo } from "../../lib/format";
import { cn } from "@/lib/utils";
import { idleCls, selectedCls } from "./RangeInput";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Monthly expiry = the last one of its month (no further expiry on the same weekday within 7 days). */
export const isMonthly = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  const n = new Date(d); n.setDate(d.getDate() + 7);
  return n.getMonth() !== d.getMonth();
};
const label = (iso: string) => { const d = new Date(iso + "T00:00:00"); return `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };

/** Toggle chip: borderless, 8px radius, 32px; selected = solid (shared selectedCls). */
export const chipCls = (on: boolean) => cn(
  "inline-flex h-8 items-center whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
  on ? selectedCls : idleCls);

type Preset = number | "all";

/** Expiry strip: every expiry is a tappable date card, grouped by month, scrollable. Quick picks and Weekly/Monthly sit above; click cards to add or remove. */
export default function ExpiryPicker({ expiries, chosen, setChosen, auto, setAuto }: {
  expiries: string[]; chosen: string[] | null; setChosen: (c: string[] | null) => void; auto: number; setAuto: (n: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = expiries.slice(0, 14);
  if (!list.length) return <span className="t-caption">No expiries yet. Check the connection.</span>;

  // Auto mode (chosen === null) means "nearest N": show those ticked, and start edits from them.
  const current = chosen ?? list.slice(0, auto);
  const sameSet = (a: string[]) => a.length === current.length && a.every((x) => current.includes(x));
  const weekly = list.filter((e) => !isMonthly(e));
  const monthly = list.filter(isMonthly);
  const hasWeekly = weekly.length > 0 && monthly.length > 0;
  const toggle = (e: string) => setChosen(current.includes(e) ? current.filter((x) => x !== e) : [...current, e]);
  const preset = (v: Preset) => { if (v === "all") setChosen(list); else { setChosen(null); setAuto(v); } };
  const nearestOn = (v: Preset) => (v === "all" ? chosen !== null && sameSet(list) : chosen === null && auto === v);
  const scrollBy = (dx: number) => scroller.current?.scrollBy({ left: dx, behavior: "smooth" });

  const groups: { key: string; name: string; items: string[] }[] = [];
  for (const e of list) {
    const d = new Date(e + "T00:00:00"), key = `${d.getFullYear()}-${d.getMonth()}`;
    const g = groups.find((x) => x.key === key);
    if (g) g.items.push(e); else groups.push({ key, name: `${MON[d.getMonth()]} ${d.getFullYear()}`, items: [e] });
  }
  const small = cn(chipCls(false), "!h-7 !px-2.5 !text-xs");

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" role="group" aria-label="Quick picks">
        <span className="t-caption">Nearest</span>
        <div className="flex gap-1">
          {([1, 2, 3, 4] as Preset[]).map((n) => <button key={n} type="button" aria-pressed={nearestOn(n)} className={cn(chipCls(nearestOn(n)), "!h-7 !px-2.5 !text-xs")} onClick={() => preset(n)}>{n}</button>)}
          <button type="button" aria-pressed={nearestOn("all")} className={cn(chipCls(nearestOn("all")), "!h-7 !px-2.5 !text-xs")} onClick={() => preset("all")}>All</button>
        </div>
        {hasWeekly && (
          <div className="flex gap-1">
            <button type="button" aria-pressed={sameSet(weekly)} className={cn(chipCls(sameSet(weekly)), "!h-7 !px-2.5 !text-xs")} onClick={() => setChosen(weekly)}>Weekly</button>
            <button type="button" aria-pressed={sameSet(monthly)} className={cn(chipCls(sameSet(monthly)), "!h-7 !px-2.5 !text-xs")} onClick={() => setChosen(monthly)}>Monthly</button>
          </div>
        )}
        <span className="num ml-auto text-xs text-[var(--ink-2)]" aria-live="polite">{current.length} selected</span>
      </div>

      <div className="relative">
        <div ref={scroller} role="group" aria-label="Expiry dates" className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto scroll-smooth px-1 py-1">
          {groups.map((g) => (
            <div key={g.key} className="flex shrink-0 flex-col gap-1.5">
              <span className="t-caption px-0.5 font-medium">{g.name}</span>
              <div className="flex gap-1.5">
                {g.items.map((e) => {
                  const on = current.includes(e), m = isMonthly(e), d = new Date(e + "T00:00:00"), dte = Math.round(daysTo(e));
                  return (
                    <button key={e} type="button" aria-pressed={on} onClick={() => toggle(e)} title={`${label(e)} · ${m ? "monthly" : "weekly"} expiry · ${dte} day${dte === 1 ? "" : "s"} left`}
                      className={cn("relative flex w-[3.75rem] snap-start flex-col items-center rounded-lg px-1 pb-1.5 pt-1.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)] active:scale-[0.97]",
                        on ? "bg-[var(--accent-soft)] shadow-[0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface-2)] hover:bg-[color-mix(in_srgb,var(--surface-2)_70%,var(--line))]")}>
                      {on && <span aria-hidden className="absolute -right-1 -top-1 grid size-3.5 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]"><Check className="size-2.5" strokeWidth={3.5} /></span>}
                      <span className="text-[11px] font-medium text-[var(--ink-2)]">{WD[d.getDay()]}</span>
                      <span className="num font-display text-[17px] font-semibold leading-5">{d.getDate()}</span>
                      <span className="num text-[11px] text-[var(--ink-2)]">{dte <= 0 ? "Today" : `${dte}d`}</span>
                      <span className={cn("mt-0.5 rounded px-1 text-[11px] font-semibold leading-4", m ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--line)] text-[var(--ink-2)]")}>{m ? "Monthly" : "Weekly"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {list.length > 4 && (
          <div className="mt-1 flex justify-end gap-1">
            <button type="button" aria-label="Scroll expiries left" className={small} onClick={() => scrollBy(-240)}><ChevronLeft className="size-3.5" /></button>
            <button type="button" aria-label="Scroll expiries right" className={small} onClick={() => scrollBy(240)}><ChevronRight className="size-3.5" /></button>
          </div>
        )}
      </div>
    </div>
  );
}
