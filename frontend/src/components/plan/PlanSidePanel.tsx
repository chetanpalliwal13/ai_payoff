import { useState } from "react";
import type { OptimizeRequest } from "../../api";
import { Button, DataBadge, Kbd } from "../ui";
import { fmtDate, inr, lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";
import { ArrowsLeftRight, Broadcast, CalendarBlank, CalendarCheck, CalendarDots, ChartLineUp, Coins, Crosshair, Stack, ShieldCheck, TreeStructure, TrendUp, Wallet, Waves, ArrowsHorizontal, CaretDown } from "@phosphor-icons/react";
import { indexLook } from "./IndexPicker";
import { toneStyle, type Tone } from "./RangeInput";

export interface Example { name: string; blurb: string; down: number; up: number }

/** One label/value line with a small duotone icon. */
function Row({ icon, label, children, top, tone = "accent" }: { icon: React.ReactNode; label: string; children: React.ReactNode; top?: boolean; tone?: Tone }) {
  return (
    <div className={cn("flex justify-between gap-3 py-2 text-[14px]", top ? "items-start" : "items-center")}>
      <dt className="flex items-center gap-2.5 text-[var(--ink-2)]"><span aria-hidden style={toneStyle(tone)} className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-[color-mix(in_srgb,var(--t)_13%,transparent)] text-[var(--t)] [&_svg]:size-[17px]">{icon}</span>{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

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
  Sideways: { icon: <ArrowsLeftRight weight="bold" />, tone: "accent" },
  "Leaning up": { icon: <TrendUp weight="bold" />, tone: "good" },
  "Wide swings": { icon: <Waves weight="bold" />, tone: "warn" },
};

/** Pre-run right column: market snapshot, live summary of the search, the run button, examples, help. Stickiness is applied by the parent wrapper. */
export default function PlanSidePanel({ index, spot, feed, expiries, examples, down, up, onExample, req, expiriesChosen, onRun, busy, canRun }: {
  index: string; spot: number | null; feed?: string | null; expiries: string[]; examples: Example[]; down: number; up: number;
  onExample: (e: Example) => void;
  req: OptimizeRequest; expiriesChosen: string[]; onRun: () => void; busy: boolean; canRun: boolean;
}) {
  const [help, setHelp] = useState(false);
  const lo = spot ? spot * (1 + req.down_pct / 100) : null, hi = spot ? spot * (1 + req.up_pct / 100) : null;
  const signedPct = (n: number) => pct(n);
  return (
    <aside className="flex flex-col gap-4">
      <section className="card p-4">
        <Head tone={indexLook(index).tone} icon={<span className="num text-[10px] font-bold">{indexLook(index).mark}</span>}>Market now</Head>
        <dl className="divide-y divide-[var(--line-soft)]">
          <Row icon={<ChartLineUp weight="fill" />} label={index} tone="accent"><span className="num text-[16px] font-bold">{spot ? lvl(spot) : "—"}</span></Row>
          <Row icon={<Broadcast weight="fill" />} label="Data feed" tone="teal"><DataBadge status={feed} /></Row>
          <Row icon={<CalendarCheck weight="fill" />} label="Nearest expiry" tone="cyan"><span className="num font-semibold">{expiries[0] ? fmtDate(expiries[0]) : "—"}</span></Row>
          <Row icon={<CalendarDots weight="fill" />} label="Expiries found" tone="cyan"><span className="num font-semibold">{expiries.length || "—"}</span></Row>
        </dl>
      </section>

      <section className="card p-4" aria-label="Your search">
        <Head tone="violet" icon={<Crosshair weight="bold" />}>Your search</Head>
        <dl className="divide-y divide-[var(--line-soft)]">
          <Row icon={<ChartLineUp weight="fill" />} label="Index" tone="accent"><span className="num font-semibold">{index}</span></Row>
          <Row icon={<CalendarBlank weight="fill" />} label="Expiries" tone="cyan"><span className="num font-semibold">{expiriesChosen.length ? `${expiriesChosen.length} from ${fmtDate(expiriesChosen[0])}` : "—"}</span></Row>
          <Row top icon={<ArrowsHorizontal weight="fill" />} label="Range" tone="violet">
            <span className="num font-semibold"><span className="text-[var(--bad-ink)]">{signedPct(req.down_pct)}</span> to <span className="text-[var(--good-ink)]">{signedPct(req.up_pct)}</span></span>
            <span className="mt-0.5 block text-[13px] font-medium text-[var(--ink-2)]">{lo && hi ? `${lvl(lo)} to ${lvl(hi)}` : "no price yet"}</span>
            <span aria-hidden className="relative mt-1.5 flex h-1.5 w-40 overflow-hidden rounded-full">
              <span className="h-full bg-[var(--bad)] opacity-70" style={{ width: `${Math.min(100, Math.max(0, (0 - req.down_pct) / ((0 - req.down_pct) + req.up_pct || 1) * 100))}%` }} />
              <span className="h-full flex-1 bg-[var(--good)] opacity-70" />
              <span className="absolute inset-y-0 w-0.5 bg-[var(--ink)]" style={{ left: `${Math.min(100, Math.max(0, (0 - req.down_pct) / ((0 - req.down_pct) + req.up_pct || 1) * 100))}%` }} />
            </span>
          </Row>
          <Row icon={<Coins weight="fill" />} label="Min profit" tone="good"><span className="num font-semibold text-[var(--good-ink)]">{inr(req.target_profit)}</span></Row>
          <Row icon={<Wallet weight="fill" />} label="Capital" tone="teal"><span className="num font-semibold">{req.capital ? inr(req.capital) : "No limit"}</span></Row>
          <Row icon={<Stack weight="fill" />} label="Max lots/strike" tone="warn"><span className="num font-semibold">{req.max_lots_per_strike}</span></Row>
          <Row icon={<TreeStructure weight="fill" />} label="Max legs" tone="rose"><span className="num font-semibold">{req.max_legs}</span></Row>
          <Row icon={<ShieldCheck weight="fill" />} label="Defined risk only" tone="good"><span className={cn("rounded-[4px] px-1.5 py-0.5 text-[12.5px] font-semibold", req.defined_risk_only ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--surface-2)] text-[var(--ink-2)]")}>{req.defined_risk_only ? "Yes" : "No"}</span></Row>
        </dl>
      </section>

      <div>
        <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!canRun || busy} className="!h-10 w-full !rounded-[6px]">
          {busy ? "Searching" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
        </Button>
        {!canRun && <p className="t-caption mt-2 !text-[var(--bad-ink)]">No {index} price yet. Check the connection.</p>}
      </div>

      <section>
        <Head tone="warn" icon={<Waves weight="bold" />}>Try an example</Head>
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
