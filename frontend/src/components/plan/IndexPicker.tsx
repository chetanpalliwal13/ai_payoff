import { useMemo } from "react";
import { Check } from "lucide-react";
import { TrendDown, TrendUp } from "@phosphor-icons/react";
import type { IndexInfo, IndexQuote } from "../../api";
import { lvl } from "../../lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "../shadcn/skeleton";
import { toneStyle, type Tone } from "./RangeInput";

/** Each index keeps its own colour and short mark everywhere, so it is recognisable at a glance. */
const LOOK: Record<string, { tone: Tone; mark: string }> = {
  NIFTY: { tone: "accent", mark: "N50" }, BANKNIFTY: { tone: "violet", mark: "BN" }, FINNIFTY: { tone: "teal", mark: "FN" },
  MIDCPNIFTY: { tone: "warn", mark: "MC" }, SENSEX: { tone: "rose", mark: "SX" }, NIFTYNXT50: { tone: "cyan", mark: "NX" }, BANKEX: { tone: "good", mark: "BX" },
};
export const indexLook = (code: string) => LOOK[code] ?? { tone: "slate" as Tone, mark: code.slice(0, 2) };

function Change({ q }: { q?: IndexQuote }) {
  if (q?.change_pct == null) return null;
  const up = (q.change ?? q.change_pct) >= 0;
  const Arrow = up ? TrendUp : TrendDown;
  return (
    <span className={cn("num inline-flex items-center gap-0.5 rounded-[4px] px-1.5 py-px text-[11.5px] font-semibold", up ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>
      <Arrow weight="bold" className="size-3" aria-hidden />{Math.abs(q.change_pct).toFixed(2)}%
    </span>
  );
}

function unavailableWhy(i: IndexInfo) {
  return i.unavailable_reason || "Not available on this data source yet (switch to Mock on the Connect page)";
}

/** Pick the underlying from a grid of coloured cards: mark, code, live level and day change. Arrow keys move between them. */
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
    <div role="radiogroup" aria-label="Index" className="grid grid-cols-2 gap-2 @xl:grid-cols-4"
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); } }}>
      {list.map((i) => {
        const on = i.code === value, qq = q(i.code), look = indexLook(i.code);
        return (
          <button key={i.code} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={!i.available} style={toneStyle(look.tone)}
            title={i.available ? `${i.name}, lot ${i.lot_size ?? "?"}, ${i.weekly ? "weekly" : "monthly"} expiry` : unavailableWhy(i)}
            onClick={() => onChange(i.code)}
            className={cn("relative flex min-w-0 items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left shadow-[0_1px_2px_rgba(16,24,40,.06)] transition-all duration-150 hover:-translate-y-px hover:shadow-[0_6px_14px_-6px_rgba(16,24,40,.22)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-45",
              on ? "border-[var(--t)] bg-[color-mix(in_srgb,var(--t)_9%,var(--surface))] shadow-[0_0_0_1px_var(--t)]" : "border-[var(--line)] bg-[var(--surface)] hover:border-[color-mix(in_srgb,var(--t)_45%,var(--line))] hover:bg-[var(--hover)]")}>
            <span aria-hidden className={cn("num inline-flex size-9 shrink-0 items-center justify-center rounded-[8px] text-[12px] font-bold", on ? "bg-[var(--t)] text-white" : "bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)]")}>{look.mark}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1">
                <span className={cn("truncate text-[13px] leading-tight", on ? "font-semibold" : "font-medium")}>{i.code}</span>
                {on && <Check className="size-3.5 shrink-0 text-[var(--t)]" strokeWidth={3} aria-hidden />}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {qq?.spot ? <span className="num text-[12.5px] font-semibold">{lvl(qq.spot)}</span>
                  : quotes.length === 0 ? <Skeleton className="h-3.5 w-16" aria-label="Loading price" />
                  : <span className="num text-[12.5px] font-medium text-[var(--ink-3)]" title="No price for this index yet">No price</span>}
                <Change q={qq} />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
