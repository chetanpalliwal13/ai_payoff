import { useState } from "react";
import { Clock, Scales, TrendDown, TrendUp } from "@phosphor-icons/react";
import type { Analysis, FuturesHedgeItem, TimeHedge } from "../api";
import { inr, lvl, pct, shortDate } from "../lib/format";
import PayoffChart from "./PayoffChart";
import { Button } from "./ui";
import type { HedgeLeg } from "./Strategy";
import { cn } from "@/lib/utils";

const tile = "rounded-[10px] bg-[var(--sunken)] px-3.5 py-3";
const lab = "text-[12.5px] font-semibold text-[var(--ink-2)]";

function Before({ b, a, good }: { b: string; a: string; good: boolean | null }) {
  return (
    <div className="num mt-1 flex flex-wrap items-baseline gap-2">
      <span className="text-[13px] text-[var(--ink-2)] line-through decoration-[var(--axis)]">{b}</span>
      <span className="text-[var(--ink-2)]" aria-hidden>→</span>
      <span className={cn("text-[15px] font-semibold", good === null ? "" : good ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{a}</span>
    </div>
  );
}

function FutItem({ it, title, onApply }: { it: FuturesHedgeItem; title: string; onApply?: (l: HedgeLeg) => void }) {
  const ml = (m: FuturesHedgeItem["before"]) => (m.max_loss_unlimited ? "Unlimited" : inr(m.max_loss));
  return (
    <div className="card flex flex-col gap-3 rounded-[10px] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="t-label">{title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="text-[16px] font-semibold">{it.title}</span>
          </div>
          <div className="num mt-0.5 text-[13px] text-[var(--ink-2)]">@ ₹{it.add_leg.price?.toFixed(2) ?? "—"}, notional {inr(it.notional)}, {it.pricing}</div>
        </div>
        {onApply && <Button size="sm" kind="primary" onClick={() => onApply({ ...it.add_leg })}>Add to strategy</Button>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className={tile}><div className={lab}>Position delta (lots)</div><Before b={it.delta_before_lots.toFixed(2)} a={it.delta_after_lots.toFixed(2)} good={Math.abs(it.delta_after_lots) <= Math.abs(it.delta_before_lots)} /></div>
        <div className={tile}><div className={lab}>Worst loss in stress band</div><Before b={inr(it.worst_before)} a={inr(it.worst_after)} good={it.worst_after >= it.worst_before} /></div>
        <div className={tile}><div className={lab}>Min profit in your range</div><Before b={inr(it.before.min_profit_in_range)} a={inr(it.after.min_profit_in_range)} good={it.after.min_profit_in_range >= it.before.min_profit_in_range} /></div>
        <div className={tile}><div className={lab}>Max loss at expiry</div><Before b={ml(it.before)} a={ml(it.after)} good={it.after.max_loss_unlimited ? false : it.before.max_loss_unlimited ? true : Math.abs(it.after.max_loss ?? 0) <= Math.abs(it.before.max_loss ?? 0)} /></div>
      </div>
      <p className="text-[13.5px] leading-6 text-[var(--ink-2)]">{it.verdict} Estimated margin after: <b className="text-[var(--ink)]">{inr(it.margin_after)}</b>.</p>
    </div>
  );
}

/** Futures hedge: delta-neutral lots, the future that most cuts the stress loss, and the levels to re-hedge at. */
export function FuturesHedgePanel({ a, onApply }: { a: Analysis; onApply?: (l: HedgeLeg) => void }) {
  const f = a.hedges?.futures;
  if (!f) return null;
  const u = a.underlying ?? "NIFTY";
  const c = f.contract;
  return (
    <section className="flex flex-col gap-3" aria-label="Futures hedge">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="flex items-center gap-2 text-[15px] font-semibold"><span className="grid size-7 place-items-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)]"><Scales weight="fill" className="size-4" /></span>Hedge with the index future</h5>
        <span className="num text-[13px] text-[var(--ink-2)]">{c.name ?? `${shortDate(c.expiry)} FUT`}: bid {c.bid?.toFixed(2) ?? "—"}, ask {c.ask?.toFixed(2) ?? "—"}{c.basis_points !== null ? `, basis ${c.basis_points >= 0 ? "+" : ""}${c.basis_points.toFixed(0)} pts` : ""}, lot {f.lot_size}</span>
      </div>
      <div className={cn(tile, "flex flex-wrap items-center gap-x-6 gap-y-1")}>
        <span className="text-[13.5px]">Position delta now: <b className="num">{f.delta_now_lots >= 0 ? "+" : ""}{f.delta_now_lots.toFixed(2)} lots</b> <span className="text-[var(--ink-2)]">({f.delta_now_lots > 0.05 ? `gains if ${u} rises` : f.delta_now_lots < -0.05 ? `gains if ${u} falls` : "close to neutral"})</span></span>
        {(c.source === "model" || c.source === "mock") && <span className="text-[12.5px] text-[var(--warn-ink)]">{c.note}</span>}
      </div>
      {f.no_hedge_reason && <p className="t-body text-[var(--ink-2)]">✓ {f.no_hedge_reason}</p>}
      {f.delta_neutral && <FutItem it={f.delta_neutral} title="Make it delta-neutral" onApply={onApply} />}
      {f.stress_hedge && <FutItem it={f.stress_hedge} title="Cut the stress-band loss" onApply={onApply} />}
      {f.triggers.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-[13.5px] font-semibold">Adjustment levels: when to add a future later</div>
          {f.triggers.map((t) => (
            <div key={t.level} className="flex flex-wrap items-start gap-3 rounded-[10px] border border-[var(--line)] px-3.5 py-2.5">
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", t.pct < 0 ? "bg-[var(--bad-soft)] text-[var(--bad-ink)]" : "bg-[var(--good-soft)] text-[var(--good-ink)]")} aria-hidden>{t.pct < 0 ? <TrendDown weight="fill" className="size-4" /> : <TrendUp weight="fill" className="size-4" />}</span>
              <span className="min-w-0 flex-1 text-[13.5px] leading-6"><b className="num">{u} {lvl(t.level)} ({pct(t.pct)})</b>: {t.action}. <span className="text-[var(--ink-2)]">{t.text}</span></span>
            </div>
          ))}
        </div>
      )}
      <details className="rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--ink-2)]">
        <summary className="cursor-pointer font-medium text-[var(--ink)]">Futures assumptions</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">{f.assumptions.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </details>
    </section>
  );
}

function TimeCard({ t, a, onApply }: { t: TimeHedge; a: Analysis; onApply?: (l: HedgeLeg) => void }) {
  const [chart, setChart] = useState(false);
  const up = t.side === "upside";
  const u = a.underlying ?? "NIFTY";
  const lo = a.range.low, hi = a.range.high;
  return (
    <div className="card flex flex-col gap-3 rounded-[10px] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", up ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")} aria-hidden>{up ? <TrendUp weight="fill" className="size-5" /> : <TrendDown weight="fill" className="size-5" />}</span>
          <div className="min-w-0">
            <div className="text-[16px] font-semibold">{t.title}</div>
            <div className="num text-[13px] text-[var(--ink-2)]">{up ? `If ${u} rallies` : `If ${u} falls`}, cost {inr(t.hedge_cost)}, {t.pricing}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setChart((v) => !v)}>{chart ? "Hide chart" : "Show chart"}</Button>
          {onApply && <Button size="sm" kind="primary" onClick={() => onApply({ ...t.add_leg })}>Add hedge</Button>}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className={tile}><div className={lab}>Worst loss on this side</div><Before b={inr(t.worst_before)} a={inr(t.worst_after)} good={t.worst_after >= t.worst_before} /></div>
        <div className={tile}><div className={lab}>Min profit in your range</div><Before b={inr(t.before.min_profit_in_range)} a={inr(t.after.min_profit_in_range)} good={t.after.min_profit_in_range >= t.before.min_profit_in_range} /></div>
        <div className={tile}><div className={lab}>Time decay per day</div>
          <div className="num mt-1 text-[15px] font-semibold">{t.decay_pct_per_day !== null ? `${t.decay_pct_per_day.toFixed(1)}% of cost` : "—"}</div>
          <div className="text-[12px] text-[var(--ink-2)]">same strike, near expiry: {t.same_expiry_decay_pct_per_day !== null ? `${t.same_expiry_decay_pct_per_day.toFixed(1)}%` : "—"}</div></div>
        <div className={tile}><div className={lab}>After the near expiry settles</div>
          <div className="num mt-1 text-[15px] font-semibold">{t.days_held_after_near_expiry} days left</div>
          <div className="num text-[12px] text-[var(--ink-2)]">worth about {inr(t.residual_value_at_near_expiry)} if {u} is unchanged</div></div>
      </div>
      <div className="num flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-[var(--ink-2)]">
        <span>Hedge delta {t.hedge_delta_units.toFixed(1)} units</span><span>Hedge theta {inr(t.hedge_theta_per_day)} per day</span><span>{t.days_to_hedge_expiry.toFixed(0)} days to its expiry</span>
      </div>
      <p className="flex items-start gap-2 rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13.5px] leading-6"><Clock weight="fill" className="mt-1 size-4 shrink-0 text-[var(--accent)]" aria-hidden /><span><b>Roll plan.</b> {t.roll_plan}</span></p>
      {chart && (
        <div>
          <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[var(--ink-2)]">
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-0.5 w-5 border-t-2 border-dashed border-[var(--ink-3)]" />Without hedge</span>
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-0.5 w-5 bg-[var(--accent)]" />With hedge, at near expiry (model)</span>
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-0.5 w-5 bg-[var(--warn)]" />Hedge held to its own expiry</span>
          </div>
          <PayoffChart overlay height={300} reference={a.reference_spot} range={[lo, hi]} label="Next-expiry hedge payoff"
            series={[
              { name: "Without hedge", x: t.curve.x, y: t.curve.without_hedge, color: "var(--ink-3)", dashed: true },
              { name: "With hedge, near expiry", x: t.curve.x, y: t.curve.at_near_expiry, color: "var(--accent)", width: 2.5 },
              { name: "Held to hedge expiry", x: t.curve.x, y: t.curve.held_to_hedge_expiry, color: "var(--warn)", width: 2 },
            ]} />
          <p className="t-caption mt-1">"Held to its own expiry" assumes {u} is at the same level on both dates.</p>
        </div>
      )}
    </div>
  );
}

/** Hedges in a later expiry: slower decay, still worth something when the near legs settle, reusable next expiry. */
export function TimeHedgePanel({ a, onApply }: { a: Analysis; onApply?: (l: HedgeLeg) => void }) {
  const th = a.hedges?.time_hedges;
  if (!th) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Next-expiry hedges">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="flex items-center gap-2 text-[15px] font-semibold"><span className="grid size-7 place-items-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)]"><Clock weight="fill" className="size-4" /></span>Hedge with a later expiry</h5>
        {th.later_expiries && th.later_expiries.length > 0 && <span className="num text-[13px] text-[var(--ink-2)]">Near expiry {th.near_expiry ? shortDate(th.near_expiry) : "—"}, hedges from {th.later_expiries.map(shortDate).join(" and ")}</span>}
      </div>
      <p className="text-[13.5px] leading-6 text-[var(--ink-2)]">A longer-dated option loses value more slowly, so it still protects you after the near legs settle in cash. You can then sell it, or keep it as the hedge for the next expiry's position.</p>
      {th.suggestions.length === 0 && th.no_hedge_reason && <p className="t-body text-[var(--ink-2)]">✓ {th.no_hedge_reason}</p>}
      {th.suggestions.map((t) => <TimeCard key={t.title} t={t} a={a} onApply={onApply} />)}
      {th.assumptions.length > 0 && (
        <details className="rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--ink-2)]">
          <summary className="cursor-pointer font-medium text-[var(--ink)]">Next-expiry assumptions</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{th.assumptions.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </details>
      )}
    </section>
  );
}
