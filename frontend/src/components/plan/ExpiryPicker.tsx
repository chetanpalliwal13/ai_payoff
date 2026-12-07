import { Check } from "lucide-react";
import { daysTo } from "../../lib/format";
import { cn } from "@/lib/utils";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Monthly expiry = the last one of its month (no further expiry on the same weekday within 7 days). */
export const isMonthly = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  const n = new Date(d); n.setDate(d.getDate() + 7);
  return n.getMonth() !== d.getMonth();
};
const label = (iso: string) => { const d = new Date(iso + "T00:00:00"); return `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };

/** Quiet toggle chip: hairline outline; selected = ink outline + subtle fill. */
export const chipCls = (on: boolean) => cn(
  "inline-flex h-8 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
  on ? "border-[var(--ink)] bg-[var(--surface-2)] text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink-2)] hover:border-[var(--ink-2)] hover:text-[var(--ink)]");

function QChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={chipCls(on)}>{children}</button>;
}

/** Choose which expiries to search: quick presets (nearest N / weekly / monthly / all) plus individual dates. */
export default function ExpiryPicker({ expiries, chosen, setChosen, auto, setAuto }: {
  expiries: string[]; chosen: string[] | null; setChosen: (c: string[] | null) => void; auto: number; setAuto: (n: number) => void;
}) {
  const list = expiries.slice(0, 14);
  const picked = chosen ?? [];
  const sameSet = (a: string[]) => chosen !== null && a.length === chosen.length && a.every((x) => chosen.includes(x));
  const weekly = list.filter((e) => !isMonthly(e));
  const monthly = list.filter(isMonthly);
  const hasWeekly = weekly.length > 0 && monthly.length > 0;
  const summary = chosen === null ? `Nearest ${auto} expir${auto > 1 ? "ies" : "y"}` : chosen.length ? `${chosen.length} selected: ${[...chosen].sort().map(label).join(", ")}` : "Nothing selected: using nearest";
  if (!list.length) return <span className="text-xs text-[var(--ink-2)]">No expiries yet. Check the connection.</span>;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {[1, 2, 3, 4].map((n) => (
          <QChip key={n} on={chosen === null && auto === n} onClick={() => { setChosen(null); setAuto(n); }}>Nearest {n}</QChip>
        ))}
        {hasWeekly && <QChip on={sameSet(weekly)} onClick={() => setChosen(weekly)}>Weekly</QChip>}
        {hasWeekly && <QChip on={sameSet(monthly)} onClick={() => setChosen(monthly)}>Monthly</QChip>}
        <QChip on={sameSet(list)} onClick={() => setChosen(list)}>All {list.length}</QChip>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))] gap-1.5">
        {list.map((e) => {
          const on = picked.includes(e);
          const inAuto = chosen === null && list.indexOf(e) < auto;
          return (
            <button key={e} type="button" aria-pressed={on} onClick={() => setChosen(on ? picked.filter((x) => x !== e) : [...picked, e])}
              className={cn("flex h-10 items-center gap-2 rounded-[10px] border px-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
                on ? "border-[var(--ink)] bg-[var(--surface-2)]" : inAuto ? "border-[var(--ink-2)]/60" : "border-[var(--line)] hover:border-[var(--ink-2)]")}>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="num text-[13px] font-medium">{label(e)}</span>
                <span className="num text-[11px] text-[var(--ink-2)]">{daysTo(e).toFixed(0)}d · {isMonthly(e) ? "Monthly" : "Weekly"}</span>
              </span>
              {on && <Check className="ml-auto size-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[var(--ink-2)]">{summary}</p>
    </div>
  );
}
