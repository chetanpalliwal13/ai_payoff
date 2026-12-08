import { useMemo } from "react";
import type { IndexInfo, IndexQuote } from "../../api";
import { lvl } from "../../lib/format";
import { cn } from "@/lib/utils";

function Change({ q }: { q?: IndexQuote }) {
  if (q?.change_pct == null) return null;
  const up = (q.change ?? q.change_pct) >= 0;
  return <span className={cn("num text-[12.5px] font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{up ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%</span>;
}

function unavailableWhy(i: IndexInfo) {
  return i.unavailable_reason || "Not available on this data source yet (switch to Mock on the Connect page)";
}

/** Pick the underlying from a row of small tinted cards: code, live level and day change. Arrow keys move between them. */
export default function IndexPicker({ indices, quotes, value, onChange }: { indices: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (code: string) => void }) {
  const list = useMemo<IndexInfo[]>(() => (indices.length ? indices : [{ code: "NIFTY", name: "Nifty 50", exchange: "NSE", available: true } as IndexInfo]), [indices]);
  const q = (code: string) => quotes.find((x) => x.code === code);
  const usable = list.filter((i) => i.available);
  const move = (dir: number) => {
    const at = usable.findIndex((i) => i.code === value);
    const next = usable[(at + dir + usable.length) % usable.length];
    if (next) onChange(next.code);
  };
  return (
    <div role="radiogroup" aria-label="Index" className="no-scrollbar -mx-1 flex gap-5 overflow-x-auto border-b border-[var(--line)] px-1"
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); } }}>
      {list.map((i) => {
        const on = i.code === value, qq = q(i.code);
        return (
          <button key={i.code} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={!i.available}
            title={i.available ? `${i.name} · lot ${i.lot_size ?? "?"} · ${i.weekly ? "weekly" : "monthly"} expiry` : unavailableWhy(i)}
            onClick={() => onChange(i.code)}
            className={cn("relative -mb-px flex shrink-0 flex-col items-start gap-0.5 border-b-2 px-0 pb-2 pt-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-45",
              on ? "border-[var(--accent)]" : "border-transparent hover:text-[var(--ink)]")}>
            <span className={cn("text-[13.5px]", on ? "font-semibold text-[var(--accent)]" : "font-medium text-[var(--ink-2)]")}>{i.code}</span>
            {on && (
              <span className="flex items-baseline gap-1.5">
                <span className="num text-[12.5px] font-medium">{qq?.spot ? lvl(qq.spot) : "—"}</span>
                <Change q={qq} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
