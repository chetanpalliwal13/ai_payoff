import type { IndexInfo, IndexQuote } from "../../api";
import { lvl } from "../../lib/format";
import { cn } from "@/lib/utils";

/** Pick the underlying: one card per index with its live level and day change. */
export default function IndexPicker({ indices, quotes, value, onChange }: { indices: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (code: string) => void }) {
  const list = indices.length ? indices : [{ code: "NIFTY", name: "Nifty 50", available: true } as IndexInfo];
  return (
    <div role="radiogroup" aria-label="Index" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {list.map((i) => {
        const q = quotes.find((x) => x.code === i.code);
        const on = i.code === value;
        const up = (q?.change ?? 0) >= 0;
        return (
          <button key={i.code} role="radio" aria-checked={on} disabled={!i.available} onClick={() => onChange(i.code)}
            title={i.available ? `${i.name} · lot ${i.lot_size ?? "?"} · ${i.weekly ? "weekly + monthly" : "monthly"} expiry` : `${i.name}: not available on this data source yet (switch to Mock on the Connect page)`}
            className={cn("flex flex-col items-start gap-0.5 rounded-2xl px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              on ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--surface-2)] hover:bg-[var(--line)]")}>
            <span className="text-[13px] font-semibold">{i.code}</span>
            <span className="num text-sm">{q ? lvl(q.spot) : "—"}</span>
            {q?.change_pct != null && (
              <span className={cn("num text-xs font-medium", on ? "opacity-70" : up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{up ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
