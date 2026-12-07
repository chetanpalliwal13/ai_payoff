import type { IndexQuote } from "../api";
import { lvl } from "../lib/format";
import { cn } from "@/lib/utils";

function Item({ q, active, onPick }: { q: IndexQuote; active: boolean; onPick: (code: string) => void }) {
  const up = (q.change ?? 0) >= 0;
  return (
    <button onClick={() => onPick(q.code)} title={`Plan strategies for ${q.name}`}
      className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-[13px] transition-colors hover:bg-[var(--surface-2)]", active && "bg-[var(--surface-2)]")}>
      <span className="font-semibold">{q.code}</span>
      <span className="num">{lvl(q.spot)}</span>
      {q.change_pct !== null && (
        <span className={cn("num text-xs font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>
          {up ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%
        </span>
      )}
    </button>
  );
}

/** Static row of live index prices (no scrolling); wraps onto a second line on narrow screens instead of clipping. */
export default function Ticker({ quotes, active, onPick }: { quotes: IndexQuote[]; active: string; onPick: (code: string) => void }) {
  if (!quotes.length) return <div className="h-10" />;
  return (
    <div className="no-scrollbar flex min-h-10 flex-nowrap items-center overflow-x-auto py-1 xl:flex-wrap xl:gap-y-0.5 xl:overflow-visible" aria-label="Live index prices">
      {quotes.map((q, i) => (
        <div key={q.code} className="flex shrink-0 items-center">
          {i > 0 && <span aria-hidden className="mx-0.5 h-3.5 w-px bg-[var(--axis)]" />}
          <Item q={q} active={q.code === active} onPick={onPick} />
        </div>
      ))}
    </div>
  );
}
