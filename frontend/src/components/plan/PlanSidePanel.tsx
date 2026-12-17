import { useState } from "react";
import type { OptimizeRequest } from "../../api";
import { Button, Kbd } from "../ui";
import { fmtDate, inr, lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";
import { CaretDown } from "@phosphor-icons/react";

export interface Example { name: string; blurb: string; down: number; up: number }

/** One label and value line. Plain text: the page already carries enough icons. */
function Row({ label, children, top }: { label: string; children: React.ReactNode; top?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3 py-2 text-[14px]", top ? "items-start" : "items-center")}>
      <dt className="text-[var(--ink-2)]">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

/** Pre-run right column: live summary of the search, the run button, examples, help. Stickiness is applied by the parent wrapper. */
export default function PlanSidePanel({ index, spot, expiries, examples, down, up, onExample, req, expiriesChosen, onRun, busy, canRun }: {
  index: string; spot: number | null; feed?: string | null; expiries: string[]; examples: Example[]; down: number; up: number;
  onExample: (e: Example) => void;
  req: OptimizeRequest; expiriesChosen: string[]; onRun: () => void; busy: boolean; canRun: boolean;
}) {
  const [help, setHelp] = useState(false);
  const lo = spot ? spot * (1 + req.down_pct / 100) : null, hi = spot ? spot * (1 + req.up_pct / 100) : null;
  const signedPct = (n: number) => pct(n);
  const downShare = Math.min(100, Math.max(0, (0 - req.down_pct) / ((0 - req.down_pct) + req.up_pct || 1) * 100));
  return (
    <aside className="flex flex-col gap-4">
      <section className="card p-4" aria-label="Your search">
        <h2 className="mb-1 text-[15px] font-semibold">Your search</h2>
        <dl className="divide-y divide-[var(--line-soft)]">
          <Row label="Index"><span className="num font-semibold">{index} <span className="font-normal text-[var(--ink-2)]">{spot ? lvl(spot) : ""}</span></span></Row>
          <Row label="Expiries"><span className="num font-semibold">{expiriesChosen.length ? `${expiriesChosen.length} from ${fmtDate(expiriesChosen[0])}` : expiries[0] ? `Nearest ${fmtDate(expiries[0])}` : "—"}</span></Row>
          <Row top label="Range">
            <span className="num font-semibold"><span className="text-[var(--bad-ink)]">{signedPct(req.down_pct)}</span> to <span className="text-[var(--good-ink)]">{signedPct(req.up_pct)}</span></span>
            <span className="mt-0.5 block text-[13px] font-medium text-[var(--ink-2)]">{lo && hi ? `${lvl(lo)} to ${lvl(hi)}` : "no price yet"}</span>
            <span aria-hidden className="relative ml-auto mt-1.5 flex h-1.5 w-40 overflow-hidden rounded-full">
              <span className="h-full bg-[var(--bad)] opacity-70" style={{ width: `${downShare}%` }} />
              <span className="h-full flex-1 bg-[var(--good)] opacity-70" />
              <span className="absolute inset-y-0 w-0.5 bg-[var(--ink)]" style={{ left: `${downShare}%` }} />
            </span>
          </Row>
          <Row label="Min profit"><span className="num font-semibold text-[var(--good-ink)]">{inr(req.target_profit)}</span></Row>
          <Row label="Capital"><span className="num font-semibold">{req.capital ? inr(req.capital) : "No limit"}</span></Row>
          <Row label="Max lots per strike"><span className="num font-semibold">{req.max_lots_per_strike}</span></Row>
          <Row label="Max legs"><span className="num font-semibold">{req.max_legs}</span></Row>
          <Row label="Defined risk only"><span className={cn("rounded-[4px] px-1.5 py-0.5 text-[12.5px] font-semibold", req.defined_risk_only ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--surface-2)] text-[var(--ink-2)]")}>{req.defined_risk_only ? "Yes" : "No"}</span></Row>
        </dl>
      </section>

      <div>
        <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!canRun || busy} className="!h-10 w-full !rounded-[6px]">
          {busy ? "Searching" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
        </Button>
        {!canRun && <p className="t-caption mt-2 !text-[var(--bad-ink)]">No {index} price yet. Check the connection.</p>}
      </div>

      <section>
        <h2 className="mb-2 text-[15px] font-semibold">Try an example</h2>
        <div className="card divide-y divide-[var(--line-soft)] overflow-hidden">
          {examples.map((e) => {
            const on = down === e.down && up === e.up;
            return (
              <button key={e.name} onClick={() => onExample(e)} aria-pressed={on} title="Sets the range; then press search"
                className={cn("flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--surface-2)]", on && "bg-[var(--surface-2)]")}>
                <span className="min-w-0"><span className="t-small block font-medium">{e.name}</span><span className="t-caption block">{e.blurb}</span></span>
                <span className="num t-small shrink-0 text-[var(--ink-2)]">{pct(e.down)} to {pct(e.up)}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="t-small text-[var(--ink-2)]">
        <button onClick={() => setHelp((h) => !h)} aria-expanded={help} className="flex items-center gap-1 hover:text-[var(--ink)]">
          How it works <CaretDown className={cn("size-3.5 transition-transform", help && "rotate-180")} />
        </button>
        {help && <p className="t-caption mt-1.5 leading-relaxed">Set your view and limits, get ranked strategies (5 by default, up to 20) with max loss, margin and orders, then drag the payoff slider to see P&L at any level.</p>}
      </section>
    </aside>
  );
}
