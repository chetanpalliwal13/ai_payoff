import type { IndexInfo, IndexQuote } from "../../api";
import { lvl } from "../../lib/format";
import { cn } from "@/lib/utils";

/** Pick the underlying: one pill per index, the chosen one shows its live level. */
export default function IndexPicker({ indices, quotes, value, onChange }: { indices: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (code: string) => void }) {
  const list = indices.length ? indices : [{ code: "NIFTY", name: "Nifty 50", available: true } as IndexInfo];
  const cur = quotes.find((x) => x.code === value);
  const curInfo = list.find((i) => i.code === value);
  const up = (cur?.change ?? 0) >= 0;
  return (
    <div className="flex flex-col gap-2.5">
      <div role="radiogroup" aria-label="Index" className="flex flex-wrap gap-1.5">
        {list.map((i) => {
          const q = quotes.find((x) => x.code === i.code);
          const on = i.code === value;
          return (
            <button key={i.code} role="radio" aria-checked={on} disabled={!i.available} onClick={() => onChange(i.code)}
              title={i.available ? `${i.name} · lot ${i.lot_size ?? "?"} · ${i.weekly ? "weekly + monthly" : "monthly"} expiry` : `${i.name}: not available on this data source yet (switch to Mock on the Connect page)`}
              className={cn("flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                on ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--surface-2)] hover:bg-[var(--line)]")}>
              {i.code}
              {q?.change_pct != null && !on && (
                <span className={cn("num text-xs font-medium", (q.change ?? 0) >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{(q.change ?? 0) >= 0 ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex items-baseline gap-2.5 rounded-2xl bg-[var(--surface-2)] px-4 py-2.5">
        <span className="text-[13px] text-[var(--ink-2)]">{curInfo?.name ?? value}</span>
        <span className="num text-xl font-semibold">{cur ? lvl(cur.spot) : "—"}</span>
        {cur?.change_pct != null && <span className={cn("num text-sm font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{up ? "▲" : "▼"} {Math.abs(cur.change_pct).toFixed(2)}%</span>}
        {curInfo?.lot_size ? <span className="num ml-auto text-xs text-[var(--ink-2)]">lot {curInfo.lot_size} · {curInfo.weekly ? "weekly + monthly" : "monthly"}</span> : null}
      </div>
    </div>
  );
}
