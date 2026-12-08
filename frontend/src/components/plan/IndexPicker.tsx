import { useMemo } from "react";
import type { IndexInfo, IndexQuote } from "../../api";
import { lvl } from "../../lib/format";
import { cn } from "@/lib/utils";

function Change({ q }: { q?: IndexQuote }) {
  if (q?.change_pct == null) return null;
  const up = (q.change ?? q.change_pct) >= 0;
  return <span className={cn("num text-[11px] font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{up ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%</span>;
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
    <div role="radiogroup" aria-label="Index" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); } }}>
      {list.map((i) => {
        const on = i.code === value, qq = q(i.code);
        return (
          <button key={i.code} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={!i.available}
            title={i.available ? `${i.name} · lot ${i.lot_size ?? "?"} · ${i.weekly ? "weekly" : "monthly"} expiry` : unavailableWhy(i)}
            onClick={() => onChange(i.code)}
            className={cn("flex min-w-[6.5rem] shrink-0 flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45",
              on ? "bg-[var(--accent-soft)] shadow-[0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface-2)] hover:bg-[color-mix(in_srgb,var(--surface-2)_70%,var(--line))]")}>
            <span className="text-[13px] font-semibold">{i.code}</span>
            <span className="num text-xs text-[var(--ink-2)]">{qq?.spot ? lvl(qq.spot) : "—"}</span>
            <Change q={qq} />
          </button>
        );
      })}
    </div>
  );
}
