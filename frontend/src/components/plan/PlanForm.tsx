import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { OptimizeRequest } from "../../api";
import { Button, Chip, Kbd, NumberInput, Segmented, Toggle } from "../ui";
import { daysTo, fmtDate, lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";

export type Profile = "conservative" | "balanced" | "aggressive" | "custom";

/** One-click ranges in plain words, so nobody has to know what "-1.5 / +3" means. */
export const QUICK_VIEWS: { label: string; title: string; down: number; up: number }[] = [
  { label: "Sideways", title: "NIFTY stays near today's level: -1.5% to +1.5%", down: -1.5, up: 1.5 },
  { label: "Leaning up", title: "NIFTY drifts higher: -1% to +3%", down: -1, up: 3 },
  { label: "Leaning down", title: "NIFTY drifts lower: -3% to +1%", down: -3, up: 1 },
  { label: "Wide swings", title: "NIFTY could move a lot either way: -3% to +3%", down: -3, up: 3 },
];

export interface PlanFormProps {
  req: OptimizeRequest;
  set: <K extends keyof OptimizeRequest>(k: K, v: OptimizeRequest[K]) => void;
  profile: Profile; applyProfile: (p: Profile) => void; setProfile: (p: Profile) => void;
  spot: number | null; expiries: string[]; chosen: string[] | null; setChosen: (c: string[] | null) => void;
  histNote: ReactNode; busy: boolean; onRun: () => void;
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-2)]">{title}</h3>
        {aside && <span className="text-xs text-[var(--ink-2)]">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Labelled input tile: small caption on top, big number below. */
function Tile({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40 p-3" title={hint}>
      <span className="text-xs text-[var(--ink-2)]">{label}</span>
      {children}
    </label>
  );
}
const BIG = "!h-10 !rounded-lg !bg-transparent !border-0 !shadow-none !px-0 text-lg font-semibold focus-within:!ring-0";

/** Range as one picture: shaded band on a ±8% track, level labels under each end. */
function RangeTrack({ spot, down, up }: { spot: number | null; down: number; up: number }) {
  const span = 8;
  const pos = (p: number) => ((Math.max(-span, Math.min(span, p)) + span) / (2 * span)) * 100;
  return (
    <div>
      <div className="relative h-9 rounded-xl bg-[var(--surface-2)]">
        {[-6, -4, -2, 2, 4, 6].map((t) => <span key={t} className="absolute inset-y-2 w-px bg-[var(--line)]" style={{ left: `${pos(t)}%` }} />)}
        <div className="absolute inset-y-1 rounded-lg bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]" style={{ left: `${pos(down)}%`, width: `${pos(up) - pos(down)}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-[var(--ink)]" style={{ left: `${pos(0)}%` }} />
      </div>
      {spot ? (
        <div className="num mt-1.5 flex justify-between text-xs text-[var(--ink-2)]">
          <span>{lvl(spot * (1 + down / 100))}</span><span className="text-[var(--ink)]">NIFTY {lvl(spot)}</span><span>{lvl(spot * (1 + up / 100))}</span>
        </div>
      ) : null}
    </div>
  );
}

/** The whole "your view" form. Same component in the hero card and in the edit drawer; lays out in 1 or 2 columns by container width. */
export default function PlanForm({ req, set, profile, applyProfile, setProfile, spot, expiries, chosen, setChosen, histNote, busy, onRun }: PlanFormProps) {
  const [advanced, setAdvanced] = useState(false);
  return (
    <div className="@container" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && !busy && spot) onRun(); }}>
      <div className="grid gap-6 @2xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Block title="Risk style">
            <Segmented value={profile} onChange={applyProfile} cols={4} options={[
              { value: "conservative", label: "Safe", title: "Conservative: wider range, defined risk only" },
              { value: "balanced", label: "Balanced" },
              { value: "aggressive", label: "Bold", title: "Aggressive: narrower range, more legs; still within your limits" },
              { value: "custom", label: "Custom" },
            ]} />
          </Block>
          <Block title="Where will NIFTY be at expiry?">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick views">
              {QUICK_VIEWS.map((v) => (
                <Chip key={v.label} title={v.title} on={req.down_pct === v.down && req.up_pct === v.up}
                  onClick={() => { set("down_pct", v.down); set("up_pct", v.up); setProfile("custom"); }}>{v.label}</Chip>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Tile label="Down to"><NumberInput className={BIG} value={req.down_pct} step={0.25} max={0} suffix="%" onChange={(v) => { set("down_pct", Math.min(0, v ?? 0)); setProfile("custom"); }} /></Tile>
              <Tile label="Up to"><NumberInput className={BIG} value={req.up_pct} step={0.25} min={0} suffix="%" onChange={(v) => { set("up_pct", Math.max(0, v ?? 0)); setProfile("custom"); }} /></Tile>
            </div>
            <RangeTrack spot={spot} down={req.down_pct} up={req.up_pct} />
            <p className="text-xs leading-relaxed text-[var(--ink-2)]">{histNote}</p>
          </Block>
        </div>
        <div className="flex flex-col gap-6">
          <Block title="Target & limits">
            <div className="grid grid-cols-2 gap-2">
              <Tile label="Min profit in range" hint="Least you make at any NIFTY level in your range, after all costs."><NumberInput className={BIG} value={req.target_profit} step={1000} prefix="₹" onChange={(v) => set("target_profit", v ?? 0)} /></Tile>
              <Tile label="Capital" hint="Strategies needing more margin are skipped."><NumberInput className={BIG} value={req.capital} step={50000} prefix="₹" allowEmpty onChange={(v) => set("capital", v)} /></Tile>
              <Tile label="Max lots / strike"><NumberInput className={BIG} value={req.max_lots_per_strike} min={1} onChange={(v) => set("max_lots_per_strike", Math.max(1, v ?? 1))} /></Tile>
              <Tile label="Max legs"><NumberInput className={BIG} value={req.max_legs} min={1} max={8} onChange={(v) => set("max_legs", Math.min(8, Math.max(1, v ?? 1)))} /></Tile>
            </div>
            <Toggle checked={req.defined_risk_only} onChange={(v) => set("defined_risk_only", v)} label="Defined-risk only (no naked)" />
          </Block>
          <Block title="Expiries" aside={chosen?.length ? `${chosen.length} selected` : `auto · nearest ${req.auto_expiries}`}>
            <div className="flex flex-wrap gap-1.5">
              {expiries.slice(0, 8).map((e) => {
                const on = chosen?.includes(e) ?? false;
                return (
                  <Chip key={e} on={on} onClick={() => setChosen(on ? ((chosen ?? []).filter((x) => x !== e)) : [...(chosen ?? []), e])}>
                    <span className="num">{fmtDate(e)}</span> <span className="opacity-60">{daysTo(e).toFixed(0)}d</span>
                  </Chip>
                );
              })}
              {!expiries.length && <span className="text-xs text-[var(--ink-2)]">No expiries yet. Check the connection.</span>}
            </div>
          </Block>
          <div>
            <button className="flex items-center gap-1 text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)]" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
              Advanced limits <ChevronDown className={cn("size-4 transition-transform", advanced && "rotate-180")} />
            </button>
            {advanced && (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Tile label="Max total lots"><NumberInput className={BIG} value={req.max_total_lots} allowEmpty onChange={(v) => set("max_total_lots", v)} /></Tile>
                <Tile label="Max loss"><NumberInput className={BIG} value={req.max_loss} prefix="₹" allowEmpty step={5000} onChange={(v) => set("max_loss", v)} /></Tile>
                <Tile label="Skip spread above"><NumberInput className={BIG} value={Math.round(req.max_spread_pct * 100)} suffix="%" onChange={(v) => set("max_spread_pct", (v ?? 35) / 100)} /></Tile>
                <Tile label="Stress points %"><input className="num h-10 border-0 bg-transparent px-0 text-lg font-semibold outline-none" placeholder="-6, 8" onChange={(e) => set("stress_points", e.target.value.split(",").map(Number).filter((x) => !Number.isNaN(x) && x !== 0))} /></Tile>
                <div className="col-span-2"><Segmented size="sm" cols={2} value={req.limit_scope} onChange={(v) => set("limit_scope", v)} options={[
                  { value: "instrument", label: "Each CE / PE", title: "3 lots on 26000 CE and 3 lots on 26000 PE allowed" },
                  { value: "strike", label: "CE + PE per strike", title: "CE and PE lots at the same strike share the limit" },
                ]} /></div>
                <div className="col-span-2"><Toggle checked={!req.require_bid_ask} onChange={(v) => set("require_bid_ask", !v)} label="Allow LTP-priced (indicative) legs" /></div>
              </div>
            )}
          </div>
        </div>
      </div>
      <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!spot} className="mt-6 w-full">
        {busy ? "Searching…" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
      </Button>
      {!spot && <p className="mt-2 text-sm text-[var(--bad-ink)]">No NIFTY price yet. Check the connection.</p>}
    </div>
  );
}

export const rangeLabel = (d: number, u: number) => `${pct(d)} … ${pct(u)}`;
