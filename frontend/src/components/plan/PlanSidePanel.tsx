import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { OptimizeRequest } from "../../api";
import { Button, DataBadge, Kbd } from "../ui";
import { fmtDate, inr, lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";
import { ArrowsLeftRight, Crosshair, TrendUp, Waves } from "@phosphor-icons/react";
import { indexLook } from "./IndexPicker";
import { toneStyle, type Tone } from "./RangeInput";

export interface Example { name: string; blurb: string; down: number; up: number }

/** Panel heading with a tinted icon tile. */
function Head({ icon, tone, children }: { icon: React.ReactNode; tone: Tone; children: string }) {
  return (
    <div style={toneStyle(tone)} className="mb-2 flex items-center gap-2.5">
      <span aria-hidden className="inline-flex size-7 items-center justify-center rounded-[7px] bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)] [&_svg]:size-4">{icon}</span>
      <h2 className="text-[14px] font-semibold">{children}</h2>
    </div>
  );
}
const EX_ICON: Record<string, { icon: React.ReactNode; tone: Tone }> = {
  Sideways: { icon: <ArrowsLeftRight weight="duotone" />, tone: "accent" },
  "Leaning up": { icon: <TrendUp weight="duotone" />, tone: "good" },
  "Wide swings": { icon: <Waves weight="duotone" />, tone: "warn" },
};

/** Pre-run right column: market snapshot, live summary of the search, the run button, examples, help. Stickiness is applied by the parent wrapper. */
export default function PlanSidePanel({ index, spot, feed, expiries, examples, down, up, onExample, req, expiriesChosen, onRun, busy, canRun }: {
  index: string; spot: number | null; feed?: string | null; expiries: string[]; examples: Example[]; down: number; up: number;
  onExample: (e: Example) => void;
  req: OptimizeRequest; expiriesChosen: string[]; onRun: () => void; busy: boolean; canRun: boolean;
}) {
  const [help, setHelp] = useState(false);
  const row = "flex items-baseline justify-between gap-3 py-1.5 text-[13px]";
  const lo = spot ? spot * (1 + req.down_pct / 100) : null, hi = spot ? spot * (1 + req.up_pct / 100) : null;
  const signedPct = (n: number) => (n > 0 ? `+${pct(n)}` : pct(n));
  return (
    <aside className="flex flex-col gap-4">
      <section className="card p-4">
        <Head tone={indexLook(index).tone} icon={<span className="num text-[10px] font-bold">{indexLook(index).mark}</span>}>Market now</Head>
        <dl>
          <div className={row}><dt className="text-[var(--ink-2)]">{index}</dt><dd className="num text-[15px] font-bold">{spot ? lvl(spot) : "—"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Data feed</dt><dd><DataBadge status={feed} /></dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Nearest expiry</dt><dd className="num font-semibold">{expiries[0] ? fmtDate(expiries[0]) : "—"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Expiries found</dt><dd className="num font-semibold">{expiries.length || "—"}</dd></div>
        </dl>
      </section>

      <section className="card p-4" aria-label="Your search">
        <Head tone="violet" icon={<Crosshair weight="duotone" />}>Your search</Head>
        <dl>
          <div className={row}><dt className="text-[var(--ink-2)]">Index</dt><dd className="num font-semibold">{index}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Expiries</dt><dd className="num font-semibold">{expiriesChosen.length ? `${expiriesChosen.length} · from ${fmtDate(expiriesChosen[0])}` : "—"}</dd></div>
          <div className={cn(row, "items-start")}>
            <dt className="text-[var(--ink-2)]">Range</dt>
            <dd className="num text-right font-semibold">
              <span className="text-[var(--bad-ink)]">{signedPct(req.down_pct)}</span> … <span className="text-[var(--good-ink)]">{signedPct(req.up_pct)}</span>
              <span className="t-caption block font-normal">{lo && hi ? `${lvl(lo)} … ${lvl(hi)}` : "no price yet"}</span>
            </dd>
          </div>
          <div className={row}><dt className="text-[var(--ink-2)]">Min profit</dt><dd className="num font-semibold text-[var(--good-ink)]">{inr(req.target_profit)}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Capital</dt><dd className="num font-semibold">{req.capital ? inr(req.capital) : "No limit"}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Max lots/strike</dt><dd className="num font-semibold">{req.max_lots_per_strike}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Max legs</dt><dd className="num font-semibold">{req.max_legs}</dd></div>
          <div className={row}><dt className="text-[var(--ink-2)]">Defined risk only</dt><dd className="font-semibold">{req.defined_risk_only ? "Yes" : "No"}</dd></div>
        </dl>
      </section>

      <div>
        <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!canRun || busy} className="!h-10 w-full !rounded-[6px]">
          {busy ? "Searching…" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
        </Button>
        {!canRun && <p className="t-caption mt-2 !text-[var(--bad-ink)]">No {index} price yet. Check the connection.</p>}
      </div>

      <section>
        <Head tone="warn" icon={<Waves weight="duotone" />}>Try an example</Head>
        <div className="card divide-y divide-[var(--line-soft)] overflow-hidden">
          {examples.map((e) => {
            const on = down === e.down && up === e.up;
            return (
              <button key={e.name} onClick={() => onExample(e)} aria-pressed={on} title="Sets the range; then press search"
                className={cn("flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--surface-2)]", on && "bg-[var(--surface-2)]")}>
                <span className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden style={toneStyle(EX_ICON[e.name]?.tone ?? "accent")} className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)] [&_svg]:size-4">{EX_ICON[e.name]?.icon}</span>
                  <span className="min-w-0"><span className="t-small block font-medium">{e.name}</span><span className="t-caption block">{e.blurb}</span></span>
                </span>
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
