import { CheckCircle, Copy, Plus, WarningCircle, X } from "@phosphor-icons/react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Analysis, Curve } from "../../api";
import { useSlotData } from "../../hooks/useSlotData";
import type { WorkspaceApi } from "../../hooks/useWorkspace";
import { daysTo, fmtDate, inr, lvl } from "../../lib/format";
import { MAX_SLOTS, type StrategySlot } from "../../lib/slots";

const ZOOMS = [15, 10, 5];
const W = 300, H = 120, PAD = { l: 6, r: 6, t: 8, b: 8 };

/** Small payoff picture. With "same scale" every card shares one vertical scale, so shapes and sizes can be compared by eye. */
function MiniPayoff({ c, a, color, x0, x1, y0, y1 }: { c: Curve; a: Analysis; color: string; x0: number; x1: number; y0: number; y1: number }) {
  const sx = (x: number) => PAD.l + ((x - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + (1 - (y - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const pts: [number, number][] = [];
  c.x.forEach((x, i) => { if (x >= x0 && x <= x1) pts.push([x, c.expiry[i]]); });
  if (pts.length < 2) return null;
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join("");
  const z = sy(0);
  const area = (f: (v: number) => number) => `M${sx(pts[0][0]).toFixed(1)},${z}` + pts.map(([x, y]) => `L${sx(x).toFixed(1)},${sy(f(y)).toFixed(1)}`).join("") + `L${sx(pts[pts.length - 1][0]).toFixed(1)},${z}Z`;
  const rLo = Math.max(a.range.low, x0), rHi = Math.min(a.range.high, x1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Profit or loss at expiry">
      {rHi > rLo && <rect x={sx(rLo)} y={PAD.t} width={sx(rHi) - sx(rLo)} height={H - PAD.t - PAD.b} fill="var(--accent-soft)" />}
      <path d={area((v) => Math.max(v, 0))} fill="var(--good)" opacity={0.22} />
      <path d={area((v) => Math.min(v, 0))} fill="var(--bad)" opacity={0.22} />
      {y0 < 0 && y1 > 0 && <line x1={PAD.l} x2={W - PAD.r} y1={z} y2={z} stroke="var(--ink-3)" strokeWidth={1} />}
      {a.reference_spot >= x0 && a.reference_spot <= x1 && <line x1={sx(a.reference_spot)} x2={sx(a.reference_spot)} y1={PAD.t} y2={H - PAD.b} stroke="var(--ink-3)" strokeDasharray="3 3" />}
      <path d={line} fill="none" stroke={color} strokeWidth={2.25} strokeLinejoin="round" />
      {Math.min(...pts.map((p) => p[1])) < y0 && <text x={W - PAD.r - 2} y={H - PAD.b - 2} textAnchor="end" fontSize="10.5" fontWeight={600} fill="var(--bad-ink)">loss continues below</text>}
      {Math.max(...pts.map((p) => p[1])) > y1 && <text x={W - PAD.r - 2} y={PAD.t + 9} textAnchor="end" fontSize="10.5" fontWeight={600} fill="var(--good-ink)">profit continues above</text>}
      {a.breakevens.filter((b) => b.level >= x0 && b.level <= x1).map((b, i) => <circle key={i} cx={sx(b.level)} cy={z} r={3.5} fill="var(--surface)" stroke="var(--ink)" strokeWidth={1.5} />)}
    </svg>
  );
}

const sideCls = (buy: boolean) => (buy ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]");

/**
 * All strategies at once: legs, payoff shape on shared axes and the numbers that decide between them.
 * The card with the coloured border is the one the option chain and editor below are working on.
 */
export default function StrategyBoard({ wsApi, index, onTabs }: { wsApi: WorkspaceApi; index: string; onTabs: () => void }) {
  const { slots, active } = wsApi;
  const live = slots.filter((s) => s.legs.length && s.legs.every((l) => daysTo(l.expiry) >= 0));
  const { data, busy, err } = useSlotData(live, index);
  const [zoom, setZoom] = useState(10);
  const [same, setSame] = useState(true);
  const full = slots.length >= MAX_SLOTS;

  const ready = live.filter((s) => data[s.id]);
  const spot = ready.length ? data[ready[0].id].a.reference_spot : null;
  const x0 = spot ? spot * (1 - zoom / 100) : 0, x1 = spot ? spot * (1 + zoom / 100) : 1;
  const yRange = (s: StrategySlot): [number, number] => {
    const c = data[s.id].c;
    const ys = c.x.map((x, i) => [x, c.expiry[i]] as const).filter(([x]) => x >= x0 && x <= x1).map(([, y]) => y);
    const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), pad = (hi - lo || 1) * 0.08;
    return [lo - pad, hi + pad];
  };
  // One scale for all cards, but a single huge loss (a naked short) must not flatten the others: the scale
  // stops at four times the biggest profit shown, and the clipped line is marked "loss continues".
  const shared: [number, number] | null = (() => {
    if (!same || !ready.length) return null;
    const [lo, hi] = ready.map(yRange).reduce<[number, number]>(([l, h], [a, b]) => [Math.min(l, a), Math.max(h, b)], [Infinity, -Infinity]);
    const cap = 4 * Math.max(hi, 1);
    return [Math.max(lo, -cap), hi];
  })();

  return (
    <section className="card p-3.5" aria-label="Strategies in this workspace">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-[14px] font-semibold">Strategies <span className="num font-normal text-[var(--ink-3)]">{slots.length} of {MAX_SLOTS}</span></h2>
        {busy && <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--ink-3)]">Updating</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label="Chart zoom">
            {ZOOMS.map((z) => (
              <button key={z} type="button" aria-pressed={zoom === z} onClick={() => setZoom(z)}
                className={cn("h-7 rounded-full px-2.5 text-[12.5px] font-medium transition-colors", zoom === z ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--sunken)] text-[var(--ink-2)] hover:text-[var(--ink)]")}>±{z}%</button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--sunken)] px-3 py-1 text-[12.5px] font-medium text-[var(--ink-2)]" title="Draw every card on the same profit and loss scale, so a bigger shape really is a bigger bet">
            <input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} className="size-3.5 accent-[var(--accent)]" />Same scale
          </label>
          <button type="button" onClick={() => wsApi.setCompare(true)} disabled={live.length < 2}
            className="h-7 rounded-full border border-[var(--line)] px-3 text-[12.5px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-40"
            title={live.length < 2 ? "Add legs to two strategies first" : "Overlay chart, full table and the combined book"}>Compare in detail</button>
          <button type="button" onClick={onTabs} className="h-7 rounded-full px-3 text-[12.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--hover)]" title="Show strategies as small tabs instead of cards">Use tabs</button>
        </div>
      </div>
      {err && <p className="mb-2 text-[12.5px] text-[var(--bad-ink)]">{err}</p>}
      <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 sm:grid sm:overflow-visible sm:[grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
        {slots.map((s) => {
          const on = s.id === active.id;
          const d = data[s.id];
          const a = d?.a;
          const expired = s.legs.some((l) => daysTo(l.expiry) < 0);
          const meets = a && a.target !== null ? a.meets_target : null;
          const [y0, y1] = d ? shared ?? yRange(s) : [0, 1];
          return (
            <article key={s.id} aria-label={s.name} aria-current={on ? "true" : undefined}
              className={cn("flex w-[260px] shrink-0 snap-start flex-col overflow-hidden rounded-[10px] border-2 bg-[var(--surface)] sm:w-auto", on ? "shadow-[0_2px_8px_rgba(15,23,42,.12)]" : "border-[var(--line)]")} style={on ? { borderColor: s.color } : undefined}>
              <div className="flex items-center gap-1.5 px-3 pb-1 pt-2.5">
                <span className="h-[3px] w-4 shrink-0 rounded" style={{ background: s.color }} aria-hidden />
                <button type="button" onClick={() => wsApi.setActive(s.id)} className="min-w-0 flex-1 truncate text-left text-[14px] font-semibold" title="Open this strategy in the editor below">{s.name}</button>
                {on ? <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--accent)]">Editing</span>
                  : <button type="button" onClick={() => wsApi.setActive(s.id)} className="shrink-0 text-[12.5px] font-medium text-[var(--accent)] hover:underline">Edit</button>}
                <button type="button" onClick={() => wsApi.duplicate(s.id)} disabled={full} aria-label={`Duplicate ${s.name}`} title={full ? "Four strategies is the limit" : "Duplicate"} className="inline-flex size-6 shrink-0 items-center justify-center rounded text-[var(--ink-3)] hover:bg-[var(--hover)] hover:text-[var(--ink)] disabled:opacity-30"><Copy className="size-3.5" aria-hidden /></button>
                <button type="button" onClick={() => { if (!s.legs.length || window.confirm(`Delete ${s.name} and its ${s.legs.length} legs?`)) wsApi.remove(s.id); }} aria-label={`Delete ${s.name}`} title="Delete" className="inline-flex size-6 shrink-0 items-center justify-center rounded text-[var(--ink-3)] hover:bg-[var(--hover)] hover:text-[var(--bad)]"><X className="size-3.5" aria-hidden /></button>
              </div>

              {!s.legs.length ? (
                <div className="grid flex-1 place-items-center px-4 py-8 text-center text-[13px] text-[var(--ink-3)]">{on ? "Click a bid or ask in the option chain below to add the first leg." : "No legs yet."}</div>
              ) : expired ? (
                <div className="px-4 py-6 text-[13px] text-[var(--bad-ink)]">One leg has expired, so this strategy cannot be priced. Open it to fix the legs.</div>
              ) : !d || !a ? (
                <div className="grid h-[120px] place-items-center text-[13px] text-[var(--ink-3)]">Pricing</div>
              ) : (
                <>
                  <div className="px-2"><MiniPayoff c={d.c} a={a} color={s.color} x0={x0} x1={x1} y0={y0} y1={y1} /></div>
                  <div className="grid grid-cols-2 gap-1.5 px-3 pt-1">
                    <div className="min-w-0 rounded-[8px] bg-[var(--good-soft)] px-2.5 py-1.5"><div className="text-[11.5px] font-medium text-[var(--ink-2)]">Max profit</div><b className="num text-[14px] text-[var(--good-ink)]">{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit ?? a.max_profit_in_range, { sign: true })}</b></div>
                    <div className="min-w-0 rounded-[8px] bg-[var(--bad-soft)] px-2.5 py-1.5"><div className="text-[11.5px] font-medium text-[var(--ink-2)]">Max loss</div><b className="num text-[14px] text-[var(--bad-ink)]">{a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : inr(-Math.abs(a.max_loss))}</b></div>
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-3 pt-2 text-[12.5px]">
                    <dt className="text-[var(--ink-3)]">{a.net_premium >= 0 ? "Net credit" : "Net debit"}</dt><dd className="num text-right font-medium">{inr(Math.abs(a.net_premium))}</dd>
                    <dt className="text-[var(--ink-3)]">Margin (est.)</dt><dd className="num text-right font-medium">{inr(a.margin.estimate)}</dd>
                    <dt className="text-[var(--ink-3)]">Reward to risk</dt><dd className="num text-right font-medium">{a.reward_risk !== null && a.reward_risk !== undefined ? a.reward_risk.toFixed(2) : "n/a"}</dd>
                    <dt className="text-[var(--ink-3)]">Breakevens</dt><dd className="num text-right font-medium">{a.breakevens.length ? a.breakevens.map((b) => lvl(b.level)).join(" and ") : "none in range"}</dd>
                    <dt className="text-[var(--ink-3)]">Worst in range</dt><dd className="num text-right font-medium">{inr(a.min_profit_in_range, { sign: true })}</dd>
                  </dl>
                  <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
                    {meets !== null && (
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium", meets ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>
                        {meets ? <CheckCircle weight="fill" className="size-3.5" aria-hidden /> : <WarningCircle weight="fill" className="size-3.5" aria-hidden />}{meets ? "Meets your target" : "Misses your target"}
                      </span>
                    )}
                    {a.naked && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bad-soft)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--bad-ink)]"><WarningCircle weight="fill" className="size-3.5" aria-hidden />Naked short</span>}
                  </div>
                </>
              )}

              {s.legs.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 border-t border-[var(--line-soft)] px-3 py-2" aria-label={`Legs of ${s.name}`}>
                  {s.legs.slice(0, 6).map((l) => (
                    <li key={`${l.expiry}${l.strike}${l.right}`} className="flex items-center gap-2 text-[12.5px]">
                      <span className={cn("inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-semibold", sideCls(l.lots > 0))}>{l.lots > 0 ? "B" : "S"}</span>
                      <span className="num font-medium">{Math.abs(l.lots)} x {l.strike} {l.right}E</span>
                      <span className="num ml-auto text-[var(--ink-3)]">{fmtDate(l.expiry)}</span>
                    </li>
                  ))}
                  {s.legs.length > 6 && <li className="text-[12px] text-[var(--ink-3)]">and {s.legs.length - 6} more</li>}
                </ul>
              )}
            </article>
          );
        })}
        {!full && (
          <button type="button" onClick={() => wsApi.add()} aria-label="New strategy"
            className="flex min-h-[8rem] w-[140px] shrink-0 flex-col items-center justify-center gap-1 rounded-[10px] border-2 border-dashed border-[var(--line)] text-[13px] font-medium text-[var(--ink-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] sm:w-auto">
            <Plus className="size-5" aria-hidden />New strategy
          </button>
        )}
      </div>
      <p className="t-caption mt-2">{same ? "All charts share one profit and loss scale and the same index window, so a bigger shape is a bigger bet. " : "Each chart is scaled to itself, so compare the numbers, not the heights. "}Shaded band is your expected range, dots are breakevens, dashed line is spot.</p>
    </section>
  );
}
