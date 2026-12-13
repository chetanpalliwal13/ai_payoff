import { useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { spring } from "../../lib/motion";
import { ArrowRight, ArrowsLeftRight, CaretDown, ChartLineUp, Check, Info, Crosshair, Flag, Lightning, Scales, ShieldCheck, SlidersHorizontal, TrendDown, TrendUp, Waves } from "@phosphor-icons/react";
import type { IndexInfo, IndexQuote, OptimizeRequest } from "../../api";
import IndexPicker from "./IndexPicker";
import RangeInput, { CONTROL, CardSeg, Seg, toneStyle, type Tone } from "./RangeInput";
import ExpiryPicker, { chipCls } from "./ExpiryPicker";
import { Button, Kbd, NumberInput, Toggle } from "../ui";
import { lvl, pct } from "../../lib/format";
import { cn } from "@/lib/utils";

export type Profile = "conservative" | "balanced" | "aggressive" | "custom";

/** One-click ranges in plain words, so nobody has to know what "-1.5 / +3" means. */
export const QUICK_VIEWS: { label: string; title: string; down: number; up: number; icon: ReactNode; tone: Tone }[] = [
  { label: "Sideways", title: "Index stays near today's level: -1.5% to +1.5%", down: -1.5, up: 1.5, icon: <ArrowsLeftRight weight="fill" />, tone: "accent" },
  { label: "Leaning up", title: "Index drifts higher: -1% to +3%", down: -1, up: 3, icon: <TrendUp weight="fill" />, tone: "good" },
  { label: "Leaning down", title: "Index drifts lower: -3% to +1%", down: -3, up: 1, icon: <TrendDown weight="fill" />, tone: "bad" },
  { label: "Wide swings", title: "Index could move a lot either way: -3% to +3%", down: -3, up: 3, icon: <Waves weight="fill" />, tone: "warn" },
];

export interface PlanFormProps {
  req: OptimizeRequest;
  set: <K extends keyof OptimizeRequest>(k: K, v: OptimizeRequest[K]) => void;
  profile: Profile; applyProfile: (p: Profile) => void; setProfile: (p: Profile) => void;
  spot: number | null; expiries: string[]; chosen: string[] | null; setChosen: (c: string[] | null) => void;
  histNote: ReactNode; busy: boolean; onRun: () => void; /** the page already shows a run button beside the form */ hideRun?: boolean;
  indices: IndexInfo[]; quotes: IndexQuote[]; underlying: string; setUnderlying: (c: string) => void;
}

/** Collapsible form section: a tinted header button (icon tile, title, one-line summary when closed) over an animated body. */
function Section({ icon, tone, title, aside, summary, done, open, onToggle, next, children }: {
  icon: ReactNode; tone: Tone; title: string; aside?: ReactNode; summary?: ReactNode; done?: boolean; last?: boolean;
  open: boolean; onToggle: () => void; /** label + action for the "continue" button at the end of the body */ next?: { label: string; go: () => void }; children: ReactNode;
}) {
  return (
    <section style={toneStyle(tone)} className="card mb-4 overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className={cn("flex w-full flex-wrap items-center gap-x-3 gap-y-0.5 bg-[color-mix(in_srgb,var(--t)_6%,var(--surface))] px-4 py-3 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--t)_10%,var(--surface))]", open && "border-b border-[var(--line-soft)]")}>
        <span aria-hidden className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--t)] text-white [&_svg]:size-[18px]">
          {icon}
          <AnimatePresence>
            {done && (
              <motion.span key="done" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={spring}
                className="absolute -bottom-1 -right-1 inline-flex size-4 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--good)] text-white"><Check size={9} weight="bold" /></motion.span>
            )}
          </AnimatePresence>
        </span>
        <h3 className="text-[15px] font-semibold">{title}{done && <span className="sr-only"> (complete)</span>}</h3>
        <AnimatePresence mode="wait" initial={false}>
          {open
            ? aside && <motion.p key="aside" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-[12.5px] text-[var(--ink-3)]">{aside}</motion.p>
            : summary && <motion.p key="sum" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="num rounded-full bg-[color-mix(in_srgb,var(--t)_12%,transparent)] px-2.5 py-0.5 text-[12.5px] font-semibold text-[var(--ink)]">{summary}</motion.p>}
        </AnimatePresence>
        <motion.span aria-hidden animate={{ rotate: open ? 180 : 0 }} transition={spring} className="ml-auto inline-flex text-[var(--ink-3)]"><CaretDown className="size-4" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="flex min-w-0 flex-col gap-5 p-4">
              {children}
              {next && (
                <div className="flex justify-end">
                  <button type="button" onClick={next.go} className="group inline-flex h-8 items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--t)_12%,transparent)] px-3.5 text-[13px] font-semibold text-[var(--t)] transition-colors hover:bg-[var(--t)] hover:text-white">
                    {next.label} <ArrowRight weight="bold" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** Label above, control below; optional info tip and preset chips. */
function Field({ label, hint, tip, presets, children }: { label: string; hint?: string; tip?: string; presets?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" title={hint}>
      <label className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1 text-[13.5px] font-semibold text-[var(--ink)]">
          {label}
          {tip && <span title={tip} aria-label={tip} tabIndex={0} className="inline-flex cursor-help text-[var(--ink-2)] hover:text-[var(--ink)]"><Info className="size-3.5" weight="bold" /></span>}
        </span>
        {children}
      </label>
      {presets && <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} presets`}>{presets}</div>}
    </div>
  );
}

/** Quick preset chips under a numeric field; the one matching the current value is highlighted. */
function Presets({ values, current, onPick, fmt }: { values: number[]; current: number | null; onPick: (v: number) => void; fmt: (v: number) => string }) {
  return <>{values.map((v) => <button key={v} type="button" aria-pressed={current === v} onClick={() => onPick(v)} className={chipCls(current === v)}>{fmt(v)}</button>)}</>;
}
const CAPITAL_PRESETS = [100000, 200000, 500000, 1000000, 2500000];
const LOT_PRESETS = [1, 2, 3, 5, 10];
const lakh = (v: number) => (v >= 10000000 ? `₹${v / 10000000}Cr` : `₹${v / 100000}L`);
const signed = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "\u2212"));
const FIELDS = "grid grid-cols-1 items-start gap-x-4 gap-y-5 @xl:grid-cols-2";

/** The range as one tactile picture: drag either edge on a ±8% ruler. Levels are set large underneath; the typed fields stay the accessible path. */
function RangeTrack({ spot, down, up, code, onChange }: { spot: number | null; down: number; up: number; code: string; onChange: (down: number, up: number) => void }) {
  const span = 8;
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<"d" | "u" | null>(null);
  const clamp = (p: number) => Math.max(-span, Math.min(span, p));
  const pos = (p: number) => ((clamp(p) + span) / (2 * span)) * 100;
  const at = (x: number) => { const r = ref.current!.getBoundingClientRect(); return Math.round((((x - r.left) / r.width) * 2 * span - span) * 4) / 4; };
  const apply = (p: number) => { if (drag.current === "d") onChange(Math.min(0, clamp(p)), up); else if (drag.current === "u") onChange(down, Math.max(0, clamp(p))); };
  const lo = spot ? spot * (1 + down / 100) : null, hi = spot ? spot * (1 + up / 100) : null;
  return (
    <div className="flex flex-col gap-3">
      <div ref={ref} role="group" aria-label="Price range ruler" className="relative h-16 cursor-ew-resize touch-none select-none rounded-[6px] bg-[var(--surface-2)]"
        onPointerDown={(e) => { const p = at(e.clientX); drag.current = Math.abs(p - down) <= Math.abs(p - up) ? "d" : "u"; e.currentTarget.setPointerCapture(e.pointerId); apply(p); }}
        onPointerMove={(e) => { if (drag.current) apply(at(e.clientX)); }}
        onPointerUp={() => { drag.current = null; }}>
        {[-6, -4, -2, 2, 4, 6].map((t) => <span key={t} className="absolute bottom-0 flex flex-col items-center" style={{ left: `${pos(t)}%`, transform: "translateX(-50%)" }}><span className="num mb-0.5 text-[11px] text-[var(--ink-2)]">{t > 0 ? "+" : "−"}{Math.abs(t)}%</span><span className="h-2 w-px bg-[var(--axis)]" /></span>)}
        <div className="absolute inset-y-2 rounded-[6px] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]" style={{ left: `${pos(down)}%`, width: `${Math.max(pos(up) - pos(down), 0)}%` }} />
        {[down, up].map((v, k) => (
          <span key={k} role="slider" tabIndex={0} aria-label={k === 0 ? "Range down, percent" : "Range up, percent"} aria-valuemin={k === 0 ? -span : 0} aria-valuemax={k === 0 ? 0 : span} aria-valuenow={v} aria-valuetext={pct(v)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 0.25 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -0.25 : 0;
              if (!d) return;
              e.preventDefault(); e.stopPropagation();
              if (k === 0) onChange(Math.min(0, clamp(down + d)), up); else onChange(down, Math.max(0, clamp(up + d)));
            }}
            className="absolute inset-y-3.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--accent)] shadow-[0_0_0_4px_var(--surface-2)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]" style={{ left: `${pos(v)}%` }} />
        ))}
        <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[var(--ink)]" style={{ left: `${pos(0)}%` }} />
      </div>
      <div className="num grid grid-cols-3 items-start gap-2 rounded-[6px] bg-[var(--surface-2)] px-4 py-3">
        {([
          ["Low", lo, down, "text-left"],
          [`${code} now`, spot, null, "text-center"],
          ["High", hi, up, "text-right"],
        ] as const).map(([label, v, move, al]) => (
          <div key={label} className={al}>
            <div className="t-caption">{label}</div>
            <div className="text-[18px] font-semibold leading-7">{v ? lvl(v) : "—"}</div>
            {move === null ? <div className="t-caption">today</div> : (
              <>
                <div className="t-caption whitespace-nowrap">{pct(move)}</div>
                <div className="t-caption whitespace-nowrap">{spot ? signed(Math.round((spot * move) / 100)) : 0} pts</div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The whole "your view" form, in three numbered sections. Same component in the main card and in the edit drawer: one column in narrow rails (~440px), heading-left / fields-right once the container is >= 42rem. */
export default function PlanForm({ req, set, profile, applyProfile, setProfile, spot, expiries, chosen, setChosen, histNote, busy, onRun, hideRun, indices, quotes, underlying, setUnderlying }: PlanFormProps) {
  const [advanced, setAdvanced] = useState(false);
  const [open, setOpen] = useState({ market: true, view: false, goal: false });
  // Choosing something in a section opens the next one, once. If you close it again it stays closed.
  const autoOpened = useRef({ view: false, goal: false });
  const reveal = (k: "view" | "goal") => {
    if (autoOpened.current[k]) return;
    autoOpened.current[k] = true;
    setOpen((o) => (o[k] ? o : { ...o, [k]: true }));
  };
  const flip = (k: keyof typeof open) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const move = (from: keyof typeof open, to: keyof typeof open) => setOpen((o) => ({ ...o, [from]: false, [to]: true }));
  const sgn = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "\u2212"));
  const info = indices.find((i) => i.code === underlying);
  const step = info?.strike_step ?? 50;
  return (
    <div className="@container" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && !busy && spot) onRun(); }}>
      <Section icon={<ChartLineUp weight="fill" />} tone="accent" open={open.market} onToggle={() => flip("market")} next={{ label: "Next: your view", go: () => move("market", "view") }} summary={`${underlying}, ${chosen?.length ?? req.auto_expiries} expir${(chosen?.length ?? req.auto_expiries) === 1 ? "y" : "ies"}`} done={!!underlying && (chosen ? chosen.length > 0 : expiries.length > 0)} title="Market" aside={info?.lot_size ? `Lot size ${req.lot_size ?? info.lot_size}` : undefined}>
        <IndexPicker indices={indices} quotes={quotes} value={underlying} onChange={(c) => { setUnderlying(c); reveal("view"); }} />
        <div className="flex flex-col gap-2">
          <span className="text-[13.5px] font-semibold text-[var(--ink)]">Expiries to search</span>
          <ExpiryPicker expiries={expiries} chosen={chosen} setChosen={(c) => { setChosen(c); reveal("view"); }} auto={req.auto_expiries} setAuto={(n) => { set("auto_expiries", n); reveal("view"); }} />
        </div>
      </Section>

      <Section icon={<Crosshair weight="fill" />} tone="violet" open={open.view} onToggle={() => flip("view")} next={{ label: "Next: goal and limits", go: () => move("view", "goal") }} summary={`${sgn(req.down_pct)}% to ${sgn(req.up_pct)}%`} done={req.down_pct < 0 && req.up_pct > 0} title="Your view" aside={`Where will ${underlying} be at expiry?`}>
        <div className="flex flex-col gap-2">
        <span className="text-[13.5px] font-semibold text-[var(--ink)]">Risk profile</span>
        <div>
        <CardSeg flat label="Risk profile" value={profile} onChange={(p) => { applyProfile(p); reveal("goal"); }} options={[
          { value: "conservative", tone: "good" as Tone, label: "Conservative", hint: "Defined risk", title: "Wider range, defined risk only", icon: <ShieldCheck weight="fill" /> },
          { value: "balanced", tone: "accent" as Tone, label: "Balanced", hint: "Middle ground", icon: <Scales weight="fill" /> },
          { value: "aggressive", tone: "warn" as Tone, label: "Aggressive", hint: "More legs", title: "Narrower range, more legs; still within your limits", icon: <Lightning weight="fill" /> },
          { value: "custom", tone: "slate" as Tone, label: "Custom", hint: "Your range", icon: <SlidersHorizontal weight="fill" /> },
        ]} />
        </div>
        </div>
        <div className="flex flex-col gap-2">
        <span className="text-[13.5px] font-semibold text-[var(--ink)]">Where do you expect the index to go?</span>
        <div>
        <CardSeg flat label="Quick views" value={QUICK_VIEWS.find((v) => req.down_pct === v.down && req.up_pct === v.up)?.label ?? null}
          onChange={(l) => { const v = QUICK_VIEWS.find((x) => x.label === l)!; set("down_pct", v.down); set("up_pct", v.up); setProfile("custom"); reveal("goal"); }}
          options={QUICK_VIEWS.map((v) => ({ value: v.label, label: v.label, hint: `${pct(v.down, 1)} to ${pct(v.up, 1)}`, title: v.title, icon: v.icon, tone: v.tone }))} />
        </div>
        </div>
        <RangeInput downPct={req.down_pct} upPct={req.up_pct} spot={spot} step={step}
          onChange={(d, u) => { set("down_pct", d); set("up_pct", u); setProfile("custom"); reveal("goal"); }}>
          <RangeTrack spot={spot} down={req.down_pct} up={req.up_pct} code={underlying}
            onChange={(d, u) => { set("down_pct", d); set("up_pct", u); setProfile("custom"); reveal("goal"); }} />
        </RangeInput>
        <p className="t-caption">{histNote}</p>
      </Section>

      <Section icon={<Flag weight="fill" />} tone="good" last open={open.goal} onToggle={() => flip("goal")} summary={`₹${req.target_profit.toLocaleString("en-IN")} min profit, ${req.capital ? lakh(req.capital) : "no cap"}`} done={req.target_profit > 0 && !!req.capital} title="Goal and limits">
        <div className={FIELDS}>
          <Field label="Min profit in range" hint="Least you make at any index level in your range, after all costs."><NumberInput className={CONTROL} value={req.target_profit} step={1000} prefix="₹" onChange={(v) => set("target_profit", v ?? 0)} /></Field>
          <Field label="Capital" hint="Strategies needing more margin are skipped." presets={<Presets values={CAPITAL_PRESETS} current={req.capital} fmt={lakh} onPick={(v) => set("capital", v)} />}><NumberInput className={CONTROL} value={req.capital} step={50000} prefix="₹" allowEmpty onChange={(v) => set("capital", v)} /></Field>
          <Field label="Max lots per strike" tip="Most lots you will hold on any single strike (per CE or PE, depending on the limit scope in Advanced)." presets={<Presets values={LOT_PRESETS} current={req.max_lots_per_strike} fmt={String} onPick={(v) => set("max_lots_per_strike", v)} />}><NumberInput className={CONTROL} value={req.max_lots_per_strike} min={1} onChange={(v) => set("max_lots_per_strike", Math.max(1, v ?? 1))} /></Field>
          <Field label="Max legs (orders)" tip="Most option orders (legs) in one strategy. More legs can shape the payoff better but cost more in fees and slippage."><NumberInput className={CONTROL} value={req.max_legs} min={1} max={8} onChange={(v) => set("max_legs", Math.min(8, Math.max(1, v ?? 1)))} /></Field>
        </div>
        <div className={FIELDS}>
          <Field label="Strategies to show" hint="Ranked strategies in the results, 1 to 20. More takes longer to search."><NumberInput className={CONTROL} value={req.num_strategies ?? 5} min={1} max={20} onChange={(v) => set("num_strategies", Math.min(20, Math.max(1, v ?? 5)))} /></Field>
        </div>
        <Toggle checked={req.defined_risk_only} onChange={(v) => set("defined_risk_only", v)} label="Hide naked strategies (defined risk only)" />
        <p className="t-caption">Naked strategies are shown by default, marked high risk, even when they go past your capital or max loss. Whether to take that risk is your call.</p>
        <div>
          <button type="button" className="flex items-center gap-1 text-[12.5px] font-medium text-[var(--accent)] hover:underline" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
            Advanced limits <CaretDown className={cn("size-4 transition-transform", advanced && "rotate-180")} />
          </button>
          {advanced && (
            <div className={cn(FIELDS, "mt-4")}>
              <Field label={`Lot size (default ${info?.lot_size ?? "?"})`} hint="Lot sizes change. Verify with your broker and override here if different."><NumberInput className={CONTROL} value={req.lot_size} min={1} allowEmpty onChange={(v) => set("lot_size", v)} /></Field>
              <Field label="Max total lots"><NumberInput className={CONTROL} value={req.max_total_lots} allowEmpty onChange={(v) => set("max_total_lots", v)} /></Field>
              <Field label="Max loss"><NumberInput className={CONTROL} value={req.max_loss} prefix="₹" allowEmpty step={5000} onChange={(v) => set("max_loss", v)} /></Field>
              <Field label="Skip spread above"><NumberInput className={CONTROL} value={Math.round(req.max_spread_pct * 100)} suffix="%" onChange={(v) => set("max_spread_pct", (v ?? 35) / 100)} /></Field>
              <Field label="Stress points %"><input className="num h-9 w-full rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[14px] font-medium outline-none transition focus:border-[var(--ink)]" placeholder="-6, 8" onChange={(e) => set("stress_points", e.target.value.split(",").map(Number).filter((x) => !Number.isNaN(x) && x !== 0))} /></Field>
              <div className="flex flex-col gap-1.5 @xl:col-span-2">
                <span className="text-[12px] font-medium text-[var(--ink-2)]">Limit scope</span>
                <Seg label="Limit scope" cols={2} value={req.limit_scope} onChange={(v) => set("limit_scope", v)} options={[
                  { value: "instrument", label: "Each CE / PE", title: "3 lots on 26000 CE and 3 lots on 26000 PE allowed" },
                  { value: "strike", label: "CE + PE per strike", title: "CE and PE lots at the same strike share the limit" },
                ]} />
              </div>
              <div className="@xl:col-span-2"><Toggle checked={!req.require_bid_ask} onChange={(v) => set("require_bid_ask", !v)} label="Allow LTP-priced (indicative) legs" /></div>
            </div>
          )}
        </div>
      </Section>

      {!hideRun && <div>
        <Button kind="primary" size="lg" loading={busy} onClick={onRun} disabled={!spot} className="!h-10 w-full !rounded-[6px]">
          {busy ? "Searching" : <>Find my 5 best strategies <Kbd>↵</Kbd></>}
        </Button>
        {!spot && <p className="t-caption mt-2 !text-[var(--bad-ink)]">No {underlying} price yet. Check the connection.</p>}
      </div>}
    </div>
  );
}

export const rangeLabel = (d: number, u: number) => `${pct(d)} to ${pct(u)}`;
