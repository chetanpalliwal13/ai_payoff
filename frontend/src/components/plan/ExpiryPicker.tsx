import { Check } from "lucide-react";
import { daysTo } from "../../lib/format";
import { Chip } from "../ui";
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
          <Chip key={n} on={chosen === null && auto === n} onClick={() => { setChosen(null); setAuto(n); }}>Nearest {n}</Chip>
        ))}
        {hasWeekly && <Chip on={sameSet(weekly)} onClick={() => setChosen(weekly)}>Weekly only</Chip>}
        {hasWeekly && <Chip on={sameSet(monthly)} onClick={() => setChosen(monthly)}>Monthly only</Chip>}
        <Chip on={sameSet(list)} onClick={() => setChosen(list)}>All {list.length}</Chip>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((e) => {
          const on = picked.includes(e);
          const inAuto = chosen === null && list.indexOf(e) < auto;
          return (
            <button key={e} type="button" aria-pressed={on} onClick={() => setChosen(on ? picked.filter((x) => x !== e) : [...picked, e])}
              className={cn("flex h-11 min-w-[6.5rem] items-center gap-2 rounded-xl px-3 text-left transition-colors",
                on ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--surface-2)] hover:bg-[var(--line)]", inAuto && "ring-1 ring-[var(--ink-2)]/50")}>
              {on && <Check className="size-3.5 shrink-0" />}
              <span className="flex flex-col leading-tight">
                <span className="num text-[13px] font-semibold">{label(e)}</span>
                <span className={cn("num text-[11px]", on ? "opacity-70" : "text-[var(--ink-2)]")}>{daysTo(e).toFixed(0)}d · {isMonthly(e) ? "Monthly" : "Weekly"}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[var(--ink-2)]">{summary}. More dates means a longer search.</p>
    </div>
  );
}
