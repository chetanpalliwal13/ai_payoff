import type { FutureQuote } from "../../api";
import { DataBadge } from "../ui";
import { inr, shortDate } from "../../lib/format";
import { cn } from "@/lib/utils";

/** Index futures next to the option chain: price, lot, notional, and one-click buy / sell of 1 lot. */
export default function FuturesStrip({ futures, lot, held, onAdd }: {
  futures: FutureQuote[]; lot: number; held: Record<string, number>; onAdd: (expiry: string, dir: 1 | -1, price: number | null) => void;
}) {
  if (!futures.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13.5px] font-semibold">Index futures</span>
        <span className="text-[12px] text-[var(--ink-3)]">1 lot = {lot || "—"} units, same lot as the options. Use a future to add or offset index exposure (delta about 1 per unit).</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {futures.slice(0, 3).map((f) => {
          const mid = f.bid && f.ask ? (f.bid + f.ask) / 2 : f.ltp;
          const n = held[f.expiry] ?? 0;
          return (
            <div key={f.expiry} className="rounded-[10px] bg-[var(--sunken)] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-semibold">{f.contract ?? `${shortDate(f.expiry)} FUT`}</span>
                <DataBadge status={f.source === "model" ? "UNAVAILABLE" : f.status} />
              </div>
              <div className="num mt-1 text-[13px] text-[var(--ink-2)]">
                Bid <b className="text-[var(--ink)]">{f.bid?.toFixed(2) ?? "—"}</b>, ask <b className="text-[var(--ink)]">{f.ask?.toFixed(2) ?? "—"}</b>
              </div>
              <div className="num text-[12px] text-[var(--ink-3)]">Notional per lot about {mid && lot ? inr(mid * lot) : "—"}, expires {shortDate(f.expiry)}</div>
              {f.source === "model" && <div className="text-[12px] text-[var(--warn-ink)]">Fair-value model price, not a market quote</div>}
              <div className="mt-2 flex items-center gap-2">
                <button type="button" onClick={() => onAdd(f.expiry, -1, f.bid)} aria-label={`Sell 1 lot ${f.contract ?? "future"}`}
                  className="h-8 flex-1 rounded-[8px] bg-[var(--bad-fill)] text-[12.5px] font-semibold text-[var(--bad-ink)] transition-[filter] hover:brightness-95">Sell 1 lot</button>
                <button type="button" onClick={() => onAdd(f.expiry, 1, f.ask)} aria-label={`Buy 1 lot ${f.contract ?? "future"}`}
                  className="h-8 flex-1 rounded-[8px] bg-[var(--accent-soft)] text-[12.5px] font-semibold text-[var(--accent)] transition-[filter] hover:brightness-95">Buy 1 lot</button>
              </div>
              {n !== 0 && <div className={cn("mt-1.5 text-[12px] font-medium", n > 0 ? "text-[var(--accent)]" : "text-[var(--bad-ink)]")}>In this strategy: {n > 0 ? "long" : "short"} {Math.abs(n)} lot{Math.abs(n) > 1 ? "s" : ""}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
