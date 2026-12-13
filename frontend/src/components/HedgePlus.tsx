import { useEffect, useRef, useState } from "react";
import { Clock, Scales, TrendDown, TrendUp } from "@phosphor-icons/react";
import { api, type Analysis, type FuturesHedge, type TimeHedge } from "../api";
import { inr, lvl, pct, shortDate } from "../lib/format";
import PayoffChart from "./PayoffChart";
import { Button, Field, NumberInput, Spinner } from "./ui";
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

/** Weekly futures hedge: sized at 0.95 to 1.0 of the index exposure, valued with the decaying futures gap, cash
 *  settlement of options and of the future, charges included. Suggested only when it still cuts the loss. */
export function FuturesHedgePanel({ a, onApply }: { a: Analysis; onApply?: (l: HedgeLeg) => void }) {
  const init = a.hedges?.futures;
  const [plan, setPlan] = useState<FuturesHedge | null>(init ?? null);
  const [start, setStart] = useState<number>(init?.gap_model.start ?? 200);
  const [end, setEnd] = useState<number>(init?.gap_model.end ?? 25);
  const [ratio, setRatio] = useState<number>(init?.hedge_ratio ?? 0.95);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!a.priced_legs?.length) return;
    let live = true;
    const t = setTimeout(() => {
      setBusy(true);
      api.futuresPlan({ legs: a.priced_legs, reference_spot: a.reference_spot, lot_size: a.lot_size, down_pct: a.range.down_pct, up_pct: a.range.up_pct,
        underlying: a.underlying ?? "NIFTY", basis_start: start, basis_end: end, hedge_ratio: ratio, static: a.data_status === "MANUAL" })
        .then((p) => { if (live) { setPlan(p); setErr(null); } })
        .catch((e) => live && setErr(String(e.message)))
        .finally(() => live && setBusy(false));
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [start, end, ratio]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!plan) return null;
  const u = a.underlying ?? "NIFTY";
  const c = plan.contract, rec = plan.recommended;
  return (
    <section className="flex flex-col gap-3" aria-label="Futures hedge">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="flex items-center gap-2 text-[15px] font-semibold"><span className="grid size-7 place-items-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)]"><Scales weight="fill" className="size-4" /></span>Hedge with the index future, week by week</h5>
        <span className="num text-[13px] text-[var(--ink-2)]">{c.name ?? `${shortDate(c.expiry)} FUT`}, gap today {plan.gap_model.gap_today.toFixed(0)} points, lot {plan.lot_size}</span>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-[10px] bg-[var(--sunken)] px-3.5 py-3">
        <Field label="Gap after the last expiry" hint="points, 130 to 220"><NumberInput className="w-28" value={start} step={10} min={0} onChange={(v) => setStart(v ?? 200)} /></Field>
        <Field label="Gap in the final week" hint="points, 0 to 50"><NumberInput className="w-28" value={end} step={5} min={0} onChange={(v) => setEnd(v ?? 25)} /></Field>
        <Field label="Hedge size" hint="share of the index exposure"><NumberInput className="w-28" value={ratio} step={0.01} min={0.95} max={1} suffix="x" onChange={(v) => setRatio(Math.min(1, Math.max(0.95, v ?? 0.95)))} /></Field>
        <div className="pb-1 text-[13px] text-[var(--ink-2)]">Charges per lot, open and close: <b className="num text-[var(--ink)]">{inr(plan.charges_per_lot)}</b>{busy && <span className="ml-2 inline-flex"><Spinner /></span>}</div>
      </div>
      {err && <p className="text-[13px] text-[var(--bad-ink)]">{err}</p>}
      {!rec && plan.no_hedge_reason && <p className="t-body text-[var(--ink-2)]">✓ {plan.no_hedge_reason}</p>}
      {rec && (
        <div className="card flex flex-col gap-3 rounded-[10px] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[16px] font-semibold">{rec.title}</div>
              <div className="num mt-0.5 text-[13px] text-[var(--ink-2)]">@ ₹{rec.entry_price.toFixed(2)}, {rec.pricing}, sized {plan.hedge_ratio.toFixed(2)}x of {plan.delta_now_lots >= 0 ? "+" : ""}{plan.delta_now_lots.toFixed(2)} lots of exposure</div>
            </div>
            {onApply && <Button size="sm" kind="primary" onClick={() => onApply({ ...rec.add_leg })}>Add to strategy</Button>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className={tile}><div className={lab}>Worst loss at {shortDate(plan.settle_date)} settlement</div><Before b={inr(rec.worst_without)} a={inr(rec.worst_with)} good={rec.worst_with >= rec.worst_without} /></div>
            <div className={tile}><div className={lab}>Worst result inside your range</div><Before b={inr(rec.range_min_without)} a={inr(rec.range_min_with)} good={rec.range_min_with >= rec.range_min_without} /></div>
            <div className={tile}><div className={lab}>Loss cut after charges</div><div className="num mt-1 text-[15px] font-semibold text-[var(--good-ink)]">{inr(rec.loss_cut_after_charges)}</div></div>
            <div className={tile}><div className={lab}>Exposure after (lots)</div><Before b={plan.delta_now_lots.toFixed(2)} a={rec.delta_after_lots.toFixed(2)} good={Math.abs(rec.delta_after_lots) <= Math.abs(plan.delta_now_lots)} /></div>
          </div>
          <p className="text-[13.5px] leading-6 text-[var(--ink-2)]">{rec.verdict} {rec.close_note}</p>
          <div className="tbl-wrap is-flat overflow-x-auto rounded-[10px] border border-[var(--line)]">
            <table className="tbl tbl-premium is-num min-w-[760px] text-[13px]">
              <thead><tr>
                <th>Date</th><th className="text-right">Gap</th>
                {plan.scenarios.map((sc) => <th key={sc.pct} className="text-right">{u} {lvl(sc.level)}<span className="block text-[11.5px] font-normal text-[var(--ink-3)]">{pct(sc.pct)}</span></th>)}
              </tr></thead>
              <tbody>
                {plan.weeks.map((w) => (
                  <tr key={w.date} className={cn(w.is_settlement && "bg-[var(--accent-soft)]")}>
                    <td><span className="num font-medium">{shortDate(w.date)}</span>{w.event && <span className="block text-[12px] text-[var(--ink-2)]">{w.event}</span>}</td>
                    <td className="text-right">{w.gap.toFixed(0)}</td>
                    {w.with.map((v, k) => (
                      <td key={k} className="text-right">
                        <span className={cn("font-semibold", v >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(v, { sign: true })}</span>
                        <span className="block text-[11.5px] text-[var(--ink-3)]">without {inr(w.without[k], { sign: true })}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="t-caption">Each column assumes {u} has moved to that level by that date. The shaded row is when the strategy's options settle in cash. Results include futures charges.</p>
        </div>
      )}
      <details className="rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--ink-2)]">
        <summary className="cursor-pointer font-medium text-[var(--ink)]">Futures assumptions</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">{plan.assumptions.map((x, i) => <li key={i}>{x}</li>)}</ul>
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
