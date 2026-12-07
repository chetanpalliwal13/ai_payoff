import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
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

/** Choose which expiries to search: one dropdown trigger showing the selection; the popover holds quick presets and a checkbox list of every date. */
export default function ExpiryPicker({ expiries, chosen, setChosen, auto, setAuto }: {
  expiries: string[]; chosen: string[] | null; setChosen: (c: string[] | null) => void; auto: number; setAuto: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const list = expiries.slice(0, 14);
  if (!list.length) return <span className="t-caption">No expiries yet. Check the connection.</span>;

  // Auto mode (chosen === null) means "nearest N": show those ticked, and start edits from them.
  const current = chosen ?? list.slice(0, auto);
  const sameSet = (a: string[]) => a.length === current.length && a.every((x) => current.includes(x));
  const weekly = list.filter((e) => !isMonthly(e));
  const monthly = list.filter(isMonthly);
  const hasWeekly = weekly.length > 0 && monthly.length > 0;
  const toggle = (e: string) => setChosen(current.includes(e) ? current.filter((x) => x !== e) : [...current, e]);
  const sorted = [...current].sort();
  const trigger = chosen === null
    ? `Nearest ${auto} expir${auto > 1 ? "ies" : "y"}`
    : !sorted.length ? "Nothing selected: using nearest"
    : sorted.length <= 3 ? sorted.map(label).join(", ") : `${sorted.slice(0, 2).map(label).join(", ")} +${sorted.length - 2} more`;

  const preset = (v: Preset) => { if (v === "all") setChosen(list); else { setChosen(null); setAuto(v); } };
  const nearestOn = (v: Preset) => (v === "all" ? chosen !== null && sameSet(list) : chosen === null && auto === v);

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label="Expiries to search"
          className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-transparent px-3 text-left text-[15px] font-medium transition-colors hover:border-[var(--ink)]/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]">
          <span className="num min-w-0 truncate">{trigger}</span>
          <span className="flex shrink-0 items-center gap-2 text-[var(--ink-2)]">
            <span className="num rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 text-xs font-semibold">{current.length}</span>
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={6} collisionPadding={12}
          className="z-50 w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-xl">
          <div className="flex items-center gap-2 border-b border-[var(--line)] p-2.5" role="group" aria-label="Quick picks">
            <span className="t-label shrink-0">Nearest</span>
            <div className="flex gap-1">
              {([1, 2, 3, 4] as Preset[]).map((n) => <button key={n} type="button" aria-pressed={nearestOn(n)} className={cn(chipCls(nearestOn(n)), "!px-2.5")} onClick={() => preset(n)}>{n}</button>)}
              <button type="button" aria-pressed={nearestOn("all")} className={cn(chipCls(nearestOn("all")), "!px-2.5")} onClick={() => preset("all")}>All</button>
            </div>
            {hasWeekly && (
              <div className="ml-auto flex gap-1">
                <button type="button" aria-pressed={sameSet(weekly)} className={cn(chipCls(sameSet(weekly)), "!px-2.5")} onClick={() => setChosen(weekly)}>Weekly</button>
                <button type="button" aria-pressed={sameSet(monthly)} className={cn(chipCls(sameSet(monthly)), "!px-2.5")} onClick={() => setChosen(monthly)}>Monthly</button>
              </div>
            )}
          </div>
          <ul role="listbox" aria-multiselectable aria-label="Expiry dates" className="max-h-72 overflow-y-auto p-1.5">
            {list.map((e) => {
              const on = current.includes(e);
              return (
                <li key={e} role="option" aria-selected={on}>
                  <button type="button" onClick={() => toggle(e)}
                    className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[var(--ink)]">
                    <span aria-hidden className={cn("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]" : "border-[var(--axis)]")}>
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="num flex-1 text-sm font-medium">{label(e)}</span>
                    <span className="num text-xs text-[var(--ink-2)]">{daysTo(e).toFixed(0)}d</span>
                    <span className={cn("w-16 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold", isMonthly(e) ? "bg-[var(--accent-soft)] text-[var(--ink)]" : "text-[var(--ink-2)]")}>{isMonthly(e) ? "Monthly" : "Weekly"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
