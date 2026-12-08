import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { OptimizeRequest } from "../../api";
import { Button, DataBadge, Kbd } from "../ui";
import { fmtDate, inr, lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";

export interface Example { name: string; blurb: string; down: number; up: number }

const Label = ({ children }: { children: string }) => <h2 className="t-title mb-2">{children}</h2>;

/** Pre-run right column: market snapshot, live summary of the search, the run button, examples, help. Stickiness is applied by the parent wrapper. */
export default function PlanSidePanel({ index, spot, feed, expiries, examples, down, up, onExample, req, expiriesChosen, onRun, busy, canRun }: {
  index: string; spot: number | null; feed?: string | null; expiries: string[]; examples: Example[]; down: number; up: number;
  onExample: (e: Example) => void;
  req: OptimizeRequest; expiriesChosen: string[]; onRun: () => void; busy: boolean; canRun: boolean;
}) {
  const [help, setHelp] = useState(false);
  const row = "flex items-center justify-between gap-3 py-1.5 t-small";
  const lo = spot ? spot * (1 + req.down_pct / 100) : null, hi = spot ? spot * (1 + req.up_pct / 100) : null;
  const signedPct = (n: number) => (n > 0 ? `+${pct(n)}` : pct(n));
  return (
    <aside className="flex flex-col gap-4">
      <section className="card p-4">
        <Label>Market now</Label>
        <dl className="divide-y divide-[var(--line)]">
          <div className={row}><dt className="text-[var(--ink-2)]">{index}</dt><dd className="num t-body font-semibold">{spot ? lvl(spot) : "—"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Data feed</dt><dd><DataBadge status={feed} /></dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Nearest expiry</dt><dd className="num">{expiries[0] ? fmtDate(expiries[0]) : "—"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Expiries found</dt><dd className="num">{expiries.length || "—"}</dd></div>
        </dl>
      </section>

      <section className="card p-4" aria-label="Your search">
        <Label>Your search</Label>
        <dl className="divide-y divide-[var(--line)]">
          <div className={row}><dt className="text-[var(--ink-2)]">Index</dt><dd className="num font-medium">{index}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Expiries</dt><dd className="num font-medium">{expiriesChosen.length ? `${expiriesChosen.length} · from ${fmtDate(expiriesChosen[0])}` : "—"}</dd></div>
          <div className={cn(row, "items-start")}>
            <dt className="text-[var(--ink-2)]">Range</dt>
            <dd className="num text-right font-medium">
              {signedPct(req.down_pct)} … {signedPct(req.up_pct)}
              <span className="t-caption block font-normal">{lo && hi ? `${lvl(lo)} … ${lvl(hi)}` : "no price yet"}</span>
            </dd>
          </div>
          <div className={row}><dt className="text-[var(--ink-2)]">Min profit</dt><dd className="num font-medium">{inr(req.target_profit)}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Capital</dt><dd className="num font-medium">{req.capital ? inr(req.capital) : "No limit"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Max lots/strike</dt><dd className="num font-medium">{req.max_lots_per_strike}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Max legs</dt><dd className="num font-medium">{req.max_legs}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Defined risk only</dt><dd className="font-medium">{req.defined_risk_only ? "Yes" : "No"}</dd></div>
        </dl>
      </section>

      <div>
        <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!canRun || busy} className="!h-11 w-full !rounded-lg">
          {busy ? "Searching…" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
        </Button>
        {!canRun && <p className="t-caption mt-2 !text-[var(--bad-ink)]">No {index} price yet. Check the connection.</p>}
      </div>

      <section>
        <Label>Try an example</Label>
        <div className="card divide-y divide-[var(--line)] overflow-hidden">
          {examples.map((e) => {
            const on = down === e.down && up === e.up;
            return (
              <button key={e.name} onClick={() => onExample(e)} aria-pressed={on} title="Sets the range; then press search"
                className={cn("flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[var(--surface-2)]", on && "bg-[var(--surface-2)]")}>
                <span className="min-w-0"><span className="t-small block font-medium">{e.name}</span><span className="t-caption block">{e.blurb}</span></span>
                <span className="num t-small shrink-0 text-[var(--ink-2)]">{pct(e.down)} … {pct(e.up)}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="t-small text-[var(--ink-2)]">
        <button onClick={() => setHelp((h) => !h)} aria-expanded={help} className="flex items-center gap-1 hover:text-[var(--ink)]">
          How it works <ChevronDown className={cn("size-3.5 transition-transform", help && "rotate-180")} />
        </button>
        {help && <p className="t-caption mt-1.5 leading-relaxed">Set your view and limits, get five ranked strategies with max loss, margin and orders, then drag the payoff slider to see P&L at any level.</p>}
      </section>
    </aside>
  );
}
