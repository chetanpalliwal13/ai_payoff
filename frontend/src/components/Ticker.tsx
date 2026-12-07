import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { IndexQuote } from "../api";
import { lvl } from "../lib/format";
import { cn } from "@/lib/utils";

function Item({ q, active, onPick }: { q: IndexQuote; active: boolean; onPick: (code: string) => void }) {
  const up = (q.change ?? 0) >= 0;
  return (
    <button onClick={() => onPick(q.code)} title={`Plan strategies for ${q.name}`}
      className={cn("flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-[13px] transition-colors hover:bg-[var(--surface-2)]", active && "bg-[var(--surface-2)]")}>
      <span className="font-semibold">{q.code}</span>
      <span className="num">{lvl(q.spot)}</span>
      {q.change_pct !== null && (
        <span className={cn("num flex items-center gap-0.5 text-xs font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>
          {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}{Math.abs(q.change_pct).toFixed(2)}%
        </span>
      )}
    </button>
  );
}

/** Continuously scrolling live index prices; pauses on hover; static (scrollable) when motion is reduced. */
export default function Ticker({ quotes, active, onPick }: { quotes: IndexQuote[]; active: string; onPick: (code: string) => void }) {
  if (!quotes.length) return <div className="h-8" />;
  const row = quotes.map((q) => <Item key={q.code} q={q} active={q.code === active} onPick={onPick} />);
  return (
    <div className="ticker group relative h-8 overflow-hidden" aria-label="Live index prices">
      <div className="ticker-track flex w-max items-center gap-1 py-0.5">
        <div className="flex items-center gap-1">{row}</div>
        <div className="flex items-center gap-1" aria-hidden>{quotes.map((q) => <Item key={`d-${q.code}`} q={q} active={q.code === active} onPick={onPick} />)}</div>
      </div>
    </div>
  );
}
