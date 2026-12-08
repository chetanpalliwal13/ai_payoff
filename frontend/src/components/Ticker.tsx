import type { IndexQuote } from "../api";
import { Level, Change } from "./Live";
import { cn } from "@/lib/utils";

function Item({ q, active, onPick }: { q: IndexQuote; active: boolean; onPick: (code: string) => void }) {
  return (
    <button onClick={() => onPick(q.code)} title={`Plan strategies for ${q.name}`}
      className={cn("flex shrink-0 items-center gap-1.5 rounded-[4px] px-2 py-1 text-[12.5px] transition-colors hover:bg-[var(--hover)]", active && "bg-[var(--hover)]")}>
      <span className="font-semibold">{q.code}</span>
      <Level value={q.spot} />
      {q.change_pct !== null && <Change value={q.change_pct} className="text-[12.5px]" />}
    </button>
  );
}

/** One-line strip of live index prices; scrolls horizontally with no visible scrollbar. */
export default function Ticker({ quotes, active, onPick }: { quotes: IndexQuote[]; active: string; onPick: (code: string) => void }) {
  if (!quotes.length) return <div className="h-9" />;
  return (
    <div className="no-scrollbar flex h-9 flex-nowrap items-center gap-1 overflow-x-auto" aria-label="Live index prices">
      {quotes.map((q, i) => (
        <div key={q.code} className="flex shrink-0 items-center">
          {i > 0 && <span aria-hidden className="mr-1 h-3.5 w-px bg-[var(--line)]" />}
          <Item q={q} active={q.code === active} onPick={onPick} />
        </div>
      ))}
    </div>
  );
}
