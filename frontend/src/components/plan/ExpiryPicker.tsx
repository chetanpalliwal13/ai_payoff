import { daysTo } from "../../lib/format";
import { cn } from "@/lib/utils";
import { Seg, idleCls, selectedCls } from "./RangeInput";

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

/** Choose which expiries to search: dates grouped under month labels in one compact band, plus quick presets as joined segmented controls. */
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
  if (!list.length) return <span className="t-caption">No expiries yet. Check the connection.</span>;

  const nearest: Preset | null = chosen === null ? auto : sameSet(list) ? "all" : null;
  const kind = sameSet(weekly) ? "weekly" : sameSet(monthly) ? "monthly" : null;

  const months: { key: string; name: string; items: string[] }[] = [];
  for (const e of list) {
    const d = new Date(e + "T00:00:00");
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const name = `${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` '${String(d.getFullYear()).slice(2)}` : ""}`;
    const g = months.find((m) => m.key === key);
    if (g) g.items.push(e); else months.push({ key, name, items: [e] });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Seg<Preset> label="Nearest expiries" value={nearest as Preset} onChange={(v) => { if (v === "all") setChosen(list); else { setChosen(null); setAuto(v); } }}
          options={[{ value: 1, label: "Nearest 1" }, { value: 2, label: "2" }, { value: 3, label: "3" }, { value: 4, label: "4" }, { value: "all", label: `All ${list.length}` }]} />
        {hasWeekly && (
          <Seg<string> label="Expiry type" value={kind as string} onChange={(v) => setChosen(v === "weekly" ? weekly : monthly)}
            options={[{ value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} />
        )}
      </div>
      <div className="flex items-start gap-5 overflow-x-auto pb-1" role="group" aria-label="Expiry dates">
        {months.map((m) => (
          <div key={m.key} className="flex shrink-0 flex-col gap-1.5">
            <span className="t-caption">{m.name}</span>
            <div className="flex gap-1">
              {m.items.map((e) => {
                const on = picked.includes(e);
                const inAuto = chosen === null && list.indexOf(e) < auto;
                const d = new Date(e + "T00:00:00");
                return (
                  <button key={e} type="button" aria-pressed={on} title={`${label(e)} · ${daysTo(e).toFixed(0)}d · ${isMonthly(e) ? "Monthly" : "Weekly"}`}
                    onClick={() => setChosen(on ? picked.filter((x) => x !== e) : [...picked, e])}
                    className={cn("num flex h-10 min-w-10 flex-col items-center justify-center rounded-lg px-1.5 text-sm leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
                      on ? selectedCls : inAuto ? "bg-[var(--surface-2)] text-[var(--ink)]" : idleCls, isMonthly(e) ? "font-semibold" : "font-medium")}>
                    {d.getDate()}
                    <span className="mt-0.5 text-xs font-normal opacity-70">{WD[d.getDay()].slice(0, 1)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="t-caption">{summary} · bold dates are monthly expiries</p>
    </div>
  );
}
