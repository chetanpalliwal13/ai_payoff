import { useState } from "react";
import { Activity, Bookmark, ChevronDown, ChevronRight, History as HistoryIcon, SlidersHorizontal } from "lucide-react";
import { DataBadge } from "../ui";
import { fmtDate, lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";

export interface Example { name: string; blurb: string; down: number; up: number }

const Label = ({ children }: { children: string }) => <h2 className="mb-2 text-[13px] font-medium text-[var(--ink-2)]">{children}</h2>;

/** Pre-run right column: market snapshot, examples, help, tools. */
export default function PlanSidePanel({ index, spot, feed, expiries, examples, down, up, onExample, go }: {
  index: string; spot: number | null; feed?: string | null; expiries: string[]; examples: Example[]; down: number; up: number;
  onExample: (e: Example) => void; go: (id: "build" | "static" | "history" | "saved") => void;
}) {
  const [help, setHelp] = useState(false);
  const row = "flex items-center justify-between gap-3 py-2 text-sm";
  return (
    <aside className="flex flex-col gap-6 lg:sticky lg:top-[68px]">
      <section className="card p-5">
        <Label>Market now</Label>
        <dl className="divide-y divide-[var(--line)]">
          <div className={row}><dt className="text-[var(--ink-2)]">{index}</dt><dd className="num text-base font-semibold">{spot ? lvl(spot) : "—"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Data feed</dt><dd><DataBadge status={feed} /></dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Nearest expiry</dt><dd className="num">{expiries[0] ? fmtDate(expiries[0]) : "—"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Expiries found</dt><dd className="num">{expiries.length || "—"}</dd></div>
        </dl>
      </section>
      <section>
        <Label>Try an example</Label>
        <div className="card divide-y divide-[var(--line)] overflow-hidden">
          {examples.map((e) => {
            const on = down === e.down && up === e.up;
            return (
              <button key={e.name} onClick={() => onExample(e)} aria-pressed={on} title="Sets the range; then press search"
                className={cn("flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[var(--surface-2)]", on && "bg-[var(--surface-2)]")}>
                <span className="min-w-0"><span className="block text-sm font-medium">{e.name}</span><span className="block text-xs text-[var(--ink-2)]">{e.blurb}</span></span>
                <span className="num shrink-0 text-[13px] text-[var(--ink-2)]">{pct(e.down)} … {pct(e.up)}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="text-[13px] text-[var(--ink-2)]">
        <button onClick={() => setHelp((h) => !h)} aria-expanded={help} className="flex items-center gap-1 hover:text-[var(--ink)]">
          How it works <ChevronDown className={cn("size-3.5 transition-transform", help && "rotate-180")} />
        </button>
        {help && <p className="mt-1.5 leading-relaxed">Set your view and limits, get five ranked strategies with max loss, margin and orders, then drag the payoff slider to see P&L at any level.</p>}
      </section>
      <section>
        <Label>Tools</Label>
        <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {([["build", "Live builder", Activity], ["static", "Static builder", SlidersHorizontal], ["history", "History", HistoryIcon], ["saved", "Saved & compare", Bookmark]] as const).map(([id, label, Icon]) => (
            <li key={id}><button onClick={() => go(id)} className="flex w-full items-center gap-3 py-2.5 text-left text-sm hover:text-[var(--accent)]">
              <Icon className="size-4 text-[var(--ink-2)]" /><span className="flex-1">{label}</span><ChevronRight className="size-4 text-[var(--ink-2)]" />
            </button></li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
