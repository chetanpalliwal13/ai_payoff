import { useState, type ReactNode } from "react";
import { ChevronDown, Info } from "lucide-react";
import type { IndexInfo, IndexQuote, OptimizeRequest } from "../../api";
import IndexPicker from "./IndexPicker";
import RangeInput from "./RangeInput";
import ExpiryPicker from "./ExpiryPicker";
import { Button, Chip, Kbd, NumberInput, Segmented, Toggle } from "../ui";
import { lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";

export type Profile = "conservative" | "balanced" | "aggressive" | "custom";

/** One-click ranges in plain words, so nobody has to know what "-1.5 / +3" means. */
export const QUICK_VIEWS: { label: string; title: string; down: number; up: number }[] = [
  { label: "Sideways", title: "Index stays near today's level: -1.5% to +1.5%", down: -1.5, up: 1.5 },
  { label: "Leaning up", title: "Index drifts higher: -1% to +3%", down: -1, up: 3 },
  { label: "Leaning down", title: "Index drifts lower: -3% to +1%", down: -3, up: 1 },
  { label: "Wide swings", title: "Index could move a lot either way: -3% to +3%", down: -3, up: 3 },
];

export interface PlanFormProps {
  req: OptimizeRequest;
  set: <K extends keyof OptimizeRequest>(k: K, v: OptimizeRequest[K]) => void;
  profile: Profile; applyProfile: (p: Profile) => void; setProfile: (p: Profile) => void;
  spot: number | null; expiries: string[]; chosen: string[] | null; setChosen: (c: string[] | null) => void;
  histNote: ReactNode; busy: boolean; onRun: () => void;
  indices: IndexInfo[]; quotes: IndexQuote[]; underlying: string; setUnderlying: (c: string) => void;
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-medium text-[var(--ink)]">{title}</h3>
        {aside && <span className="text-xs text-[var(--ink-2)]">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Labelled input tile: small caption on top, big number below. */
function Tile({ label, hint, tip, presets, children }: { label: string; hint?: string; tip?: string; presets?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-[var(--surface-2)] px-4 py-3" title={hint}>
      <label className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1 text-[13px] text-[var(--ink-2)]">
          {label}
          {tip && <span title={tip} aria-label={tip} tabIndex={0} className="inline-flex cursor-help text-[var(--ink-2)] hover:text-[var(--ink)]"><Info className="size-3.5" /></span>}
        </span>
        {children}
      </label>
      {presets && <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label={`${label} presets`}>{presets}</div>}
    </div>
  );
}

/** Quick preset chips under a numeric tile; the one matching the current value is highlighted. */
function Presets({ values, current, onPick, fmt }: { values: number[]; current: number | null; onPick: (v: number) => void; fmt: (v: number) => string }) {
  return <>{values.map((v) => <Chip key={v} on={current === v} onClick={() => onPick(v)} className="!h-7 !px-3">{fmt(v)}</Chip>)}</>;
}
const CAPITAL_PRESETS = [100000, 200000, 500000, 1000000, 2500000];
const LOT_PRESETS = [1, 2, 3, 5, 10];
const lakh = (v: number) => (v >= 10000000 ? `₹${v / 10000000}Cr` : `₹${v / 100000}L`);
const BIG = "!h-9 !rounded-none !bg-transparent !border-0 !shadow-none !px-0 text-xl font-semibold focus-within:!ring-0";

/** Range as one picture: shaded band on a ±8% track, level labels under each end. */
function RangeTrack({ spot, down, up, code }: { spot: number | null; down: number; up: number; code: string }) {
  const span = 8;
  const pos = (p: number) => ((Math.max(-span, Math.min(span, p)) + span) / (2 * span)) * 100;
  return (
    <div>
      <div className="relative h-10 rounded-2xl bg-[var(--surface-2)]">
        {[-6, -4, -2, 2, 4, 6].map((t) => <span key={t} className="absolute inset-y-3 w-px bg-[var(--axis)]/50" style={{ left: `${pos(t)}%` }} />)}
        <div className="absolute inset-y-1.5 rounded-xl bg-[var(--accent)]/20 ring-1 ring-[var(--ink)]/50" style={{ left: `${pos(down)}%`, width: `${pos(up) - pos(down)}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-[var(--ink)]" style={{ left: `${pos(0)}%` }} />
      </div>
      {spot ? (
        <div className="num mt-1.5 flex justify-between text-xs text-[var(--ink-2)]">
          <span>{lvl(spot * (1 + down / 100))}</span><span className="text-[var(--ink)]">{code} {lvl(spot)}</span><span>{lvl(spot * (1 + up / 100))}</span>
        </div>
      ) : null}
    </div>
  );
}

/** The whole "your view" form. Same component in the hero card and in the edit drawer; stacks in one column in narrow rails (~420px) and goes 2 columns once the container is >= 42rem. */
export default function PlanForm({ req, set, profile, applyProfile, setProfile, spot, expiries, chosen, setChosen, histNote, busy, onRun, indices, quotes, underlying, setUnderlying }: PlanFormProps) {
  const [advanced, setAdvanced] = useState(false);
  const info = indices.find((i) => i.code === underlying);
  const step = info?.strike_step ?? 50;
  return (
    <div className="@container" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && !busy && spot) onRun(); }}>
      <div className="grid gap-6 @2xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Block title="Index" aside={info?.lot_size ? `lot ${req.lot_size ?? info.lot_size}` : undefined}>
            <IndexPicker indices={indices} quotes={quotes} value={underlying} onChange={setUnderlying} />
          </Block>
          <Block title="Risk style">
            <Segmented value={profile} onChange={applyProfile} cols={4} options={[
              { value: "conservative", label: "Safe", title: "Conservative: wider range, defined risk only" },
              { value: "balanced", label: "Balanced" },
              { value: "aggressive", label: "Bold", title: "Aggressive: narrower range, more legs; still within your limits" },
              { value: "custom", label: "Custom" },
            ]} />
          </Block>
          <Block title={`Where will ${underlying} be at expiry?`}>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick views">
              {QUICK_VIEWS.map((v) => (
                <Chip key={v.label} title={v.title} on={req.down_pct === v.down && req.up_pct === v.up}
                  onClick={() => { set("down_pct", v.down); set("up_pct", v.up); setProfile("custom"); }}>{v.label}</Chip>
              ))}
            </div>
            <RangeInput downPct={req.down_pct} upPct={req.up_pct} spot={spot} step={step}
              onChange={(d, u) => { set("down_pct", d); set("up_pct", u); setProfile("custom"); }} />
            <RangeTrack spot={spot} down={req.down_pct} up={req.up_pct} code={underlying} />
            <p className="text-xs leading-relaxed text-[var(--ink-2)]">{histNote}</p>
          </Block>
        </div>
        <div className="flex flex-col gap-6">
          <Block title="Target & limits">
            <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2">
              <Tile label="Min profit in range" hint="Least you make at any index level in your range, after all costs."><NumberInput className={BIG} value={req.target_profit} step={1000} prefix="₹" onChange={(v) => set("target_profit", v ?? 0)} /></Tile>
              <Tile label="Capital" hint="Strategies needing more margin are skipped." presets={<Presets values={CAPITAL_PRESETS} current={req.capital} fmt={lakh} onPick={(v) => set("capital", v)} />}><NumberInput className={BIG} value={req.capital} step={50000} prefix="₹" allowEmpty onChange={(v) => set("capital", v)} /></Tile>
              <Tile label="Max lots per strike" tip="Most lots you will hold on any single strike (per CE or PE, depending on the limit scope in Advanced)." presets={<Presets values={LOT_PRESETS} current={req.max_lots_per_strike} fmt={String} onPick={(v) => set("max_lots_per_strike", v)} />}><NumberInput className={BIG} value={req.max_lots_per_strike} min={1} onChange={(v) => set("max_lots_per_strike", Math.max(1, v ?? 1))} /></Tile>
              <Tile label="Max legs (orders)" tip="Most option orders (legs) in one strategy. More legs can shape the payoff better but cost more in fees and slippage."><NumberInput className={BIG} value={req.max_legs} min={1} max={8} onChange={(v) => set("max_legs", Math.min(8, Math.max(1, v ?? 1)))} /></Tile>
            </div>
            <Toggle checked={req.defined_risk_only} onChange={(v) => set("defined_risk_only", v)} label="Defined-risk only (no naked)" />
          </Block>
          <Block title="Expiries" aside={chosen?.length ? `${chosen.length} selected` : `auto · nearest ${req.auto_expiries}`}>
            <ExpiryPicker expiries={expiries} chosen={chosen} setChosen={setChosen} auto={req.auto_expiries} setAuto={(n) => set("auto_expiries", n)} />
          </Block>
          <div>
            <button className="flex items-center gap-1 text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)]" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
              Advanced limits <ChevronDown className={cn("size-4 transition-transform", advanced && "rotate-180")} />
            </button>
            {advanced && (
              <div className="mt-2.5 grid grid-cols-1 gap-2 @xl:grid-cols-2">
                <Tile label={`Lot size (default ${info?.lot_size ?? "?"})`} hint="Lot sizes change. Verify with your broker and override here if different."><NumberInput className={BIG} value={req.lot_size} min={1} allowEmpty onChange={(v) => set("lot_size", v)} /></Tile>
                <Tile label="Max total lots"><NumberInput className={BIG} value={req.max_total_lots} allowEmpty onChange={(v) => set("max_total_lots", v)} /></Tile>
                <Tile label="Max loss"><NumberInput className={BIG} value={req.max_loss} prefix="₹" allowEmpty step={5000} onChange={(v) => set("max_loss", v)} /></Tile>
                <Tile label="Skip spread above"><NumberInput className={BIG} value={Math.round(req.max_spread_pct * 100)} suffix="%" onChange={(v) => set("max_spread_pct", (v ?? 35) / 100)} /></Tile>
                <Tile label="Stress points %"><input className="num h-9 border-0 bg-transparent px-0 text-xl font-semibold outline-none" placeholder="-6, 8" onChange={(e) => set("stress_points", e.target.value.split(",").map(Number).filter((x) => !Number.isNaN(x) && x !== 0))} /></Tile>
                <div className="@xl:col-span-2"><Segmented size="sm" cols={2} value={req.limit_scope} onChange={(v) => set("limit_scope", v)} options={[
                  { value: "instrument", label: "Each CE / PE", title: "3 lots on 26000 CE and 3 lots on 26000 PE allowed" },
                  { value: "strike", label: "CE + PE per strike", title: "CE and PE lots at the same strike share the limit" },
                ]} /></div>
                <div className="@xl:col-span-2"><Toggle checked={!req.require_bid_ask} onChange={(v) => set("require_bid_ask", !v)} label="Allow LTP-priced (indicative) legs" /></div>
              </div>
            )}
          </div>
        </div>
      </div>
      <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!spot} className="mt-6 w-full">
        {busy ? "Searching…" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
      </Button>
      {!spot && <p className="mt-2 text-sm text-[var(--bad-ink)]">No {underlying} price yet. Check the connection.</p>}
    </div>
  );
}

export const rangeLabel = (d: number, u: number) => `${pct(d)} … ${pct(u)}`;
