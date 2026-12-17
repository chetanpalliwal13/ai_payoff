import { Fragment, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { Check, Coins, Copy as CopyIcon, Crosshair, Lightning, ListChecks, Receipt, ShieldWarning, TrendDown, TrendUp, Umbrella, Wallet } from "@phosphor-icons/react";
import InsightSection, { type InsightTone } from "./InsightSection";
import { TOOL_BTN } from "./builder/buttons";
import { useApp } from "../App";
import { api, toPricedLegs, type Analysis, type RepairLeg, type Right } from "../api";
import { inr, lvl, pct, legName } from "../lib/format";
import Explorer from "./Explorer";
import { bestRepair, FloatingPanel, MaxLossSugs, RepairList, useRowPopover } from "./Repairs";
import { Button, CountUp, DataBadge, Segmented, Stat } from "./ui";
import RightTag, { strikeText } from "./RightTag";
import { FuturesHedgePanel, TimeHedgePanel } from "./HedgePlus";

/** Quiet outlined 8px tag (status), not a coloured pill. */
function Tag({ children, tone, title }: { children: React.ReactNode; tone?: "bad" | "warn"; title?: string }) {
  return (
    <span title={title} className={`t-caption inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-medium ${tone === "bad" ? "border-[var(--bad)] !text-[var(--bad-ink)]" : tone === "warn" ? "border-[var(--line)] !text-[var(--warn-ink)]" : "border-[var(--line)] !text-[var(--ink)]"}`}>{children}</span>
  );
}

export function NakedWarning({ a }: { a: Analysis }) {
  if (!a.naked || !a.naked_safety) return null;
  const ns = a.naked_safety;
  return (
    <div role="alert" className="rounded-md border-2 border-[var(--bad)] bg-[var(--bad-fill)] p-4">
      <div className="t-body mb-1 font-semibold text-[var(--bad-ink)]">⚠ HIGH RISK: uncovered (naked) {a.has_futures ? "position" : "short options"}</div>
      <p className="t-body mb-3">{ns.warning}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Loss starts below" value={a.loss_start.lower ? lvl(a.loss_start.lower) : "—"} sub={a.loss_start.lower_pct !== null ? pct(a.loss_start.lower_pct) + " from spot" : undefined} />
        <Stat label="Loss starts above" value={a.loss_start.upper ? lvl(a.loss_start.upper) : "—"} sub={a.loss_start.upper_pct !== null ? pct(a.loss_start.upper_pct) + " from spot" : undefined} />
        <Stat label={`If ${a.underlying ?? "NIFTY"} → 0`} value={inr(ns.max_downside_loss_if_nifty_zero)} tone="bad" />
        <Stat label="Upside loss" value={ns.upside_unlimited ? "Unlimited" : "Capped"} tone={ns.upside_unlimited ? "bad" : undefined} />
      </div>
      <div className="t-caption mt-3 !text-[var(--ink)]">Estimated margin if {a.underlying ?? "NIFTY"} moves: {ns.margin_if_market_moves.map((m) => `${pct(m.pct, 0)} → ${inr(m.margin_estimate)}`).join(" · ")} (estimate; real SPAN margin can rise further with volatility).</div>
      <div className="t-caption mt-1">{ns.expiry_vs_mtm_note}</div>
    </div>
  );
}

export function LegTable({ a }: { a: Analysis }) {
  const [copied, setCopied] = useState(false);
  const text = a.legs.map((l) => `${l.side} ${l.lots} lot (${l.quantity} qty) ${a.underlying ?? "NIFTY"} ${l.expiry} ${legName(l)} @ limit ${l.entry_price.toFixed(2)}`).join("\n");
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="t-caption">Manual execution only. QuantDrift never sends orders.</div>
        <button type="button" className={TOOL_BTN} onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
          {copied ? <Check className="size-4" aria-hidden /> : <CopyIcon className="size-4" aria-hidden />}{copied ? "Copied" : "Copy orders"}
        </button>
      </div>
      {/* same table look as the legs table and the Plan orders: premium header, filled side badges, CE and PE chips */}
      <div className="overflow-hidden rounded-[10px] border border-[var(--line)]">
        <div className="overflow-x-auto thin-scroll">
          <table className="tbl tbl-premium min-w-[640px]" aria-label="Orders to place">
            <thead>
              <tr>
                <th className="!pl-4">Action</th><th>Contract</th><th className="text-right">Lots</th><th className="text-right">Qty</th><th className="text-right">Bid / Ask</th><th className="text-right">Limit price</th><th className="text-right !pr-4">Cashflow</th>
              </tr>
            </thead>
            <tbody>
              {a.legs.map((l, i) => (
                <tr key={i}>
                  <td className="!pl-4"><span className={`inline-flex h-7 min-w-[52px] items-center justify-center rounded-md px-2.5 text-[12.5px] font-bold text-white ${l.side === "BUY" ? "bg-[var(--accent)]" : "bg-[var(--bad)]"}`}>{l.side === "BUY" ? "BUY" : "SELL"}</span></td>
                  <td className="font-semibold"><span className="mr-2">{a.underlying ?? "NIFTY"} {strikeText(l)}</span><RightTag right={l.right} className="mr-2" /><span className="font-normal text-[var(--ink-2)]">{l.expiry}</span></td>
                  <td className="num text-right">{l.lots}</td><td className="num text-right">{l.quantity}</td>
                  <td className="num text-right text-[var(--ink-2)]">{l.bid?.toFixed(2) ?? "—"} / {l.ask?.toFixed(2) ?? "—"}</td>
                  <td className="num text-right font-medium">₹{l.entry_price.toFixed(2)}<span className={`block text-[12px] font-normal ${l.price_basis === "BID_ASK" ? "text-[var(--ink-3)]" : "text-[var(--warn-ink)]"}`}>{l.price_basis === "BID_ASK" ? (l.side === "BUY" ? "ask plus slippage" : "bid minus slippage") : l.price_basis}</span></td>
                  <td className={`num text-right font-medium !pr-4 ${l.premium_cashflow < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{inr(l.premium_cashflow, { sign: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function CostPanel({ a }: { a: Analysis }) {
  const c = a.costs;
  const rows: [string, number][] = [
    ["Brokerage (open)", c.entry.brokerage], ["Brokerage (close)", c.close_at_reference.brokerage],
    ["STT", c.entry.stt + c.close_at_reference.stt], ["Exchange + SEBI + IPFT", c.entry.exchange_sebi_ipft + c.close_at_reference.exchange_sebi_ipft],
    ["Stamp duty", c.entry.stamp + c.close_at_reference.stamp], ["GST", c.entry.gst + c.close_at_reference.gst],
  ];
  return (
    <div className="t-small flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={`rounded-[10px] px-4 py-3 ${a.net_premium >= 0 ? "bg-[var(--good-soft)]" : "bg-[var(--bad-soft)]"}`}>
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><Coins weight="fill" className="size-4" />{a.net_premium >= 0 ? "Net credit" : "Net debit"}</div>
          <div className={`num mt-0.5 text-[22px] font-semibold leading-tight ${a.net_premium >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>{inr(Math.abs(a.net_premium))}</div>
        </div>
        <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><Wallet weight="fill" className="size-4 text-[var(--accent)]" />Margin (est.)</div>
          <div className="num mt-0.5 text-[22px] font-semibold leading-tight">{inr(a.margin.estimate)}</div>
        </div>
        <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><Receipt weight="fill" className="size-4 text-[var(--accent)]" />Orders and lots</div>
          <div className="num mt-0.5 text-[22px] font-semibold leading-tight">{c.orders} orders, {c.lots} lots</div>
        </div>
      </div>
      <dl className="num overflow-hidden rounded-[10px] border border-[var(--line)]">
        {[...rows, ["Slippage (inside prices)", c.slippage_total] as [string, number]].map(([k, v], i) => (
          <div key={k} className={`flex items-center justify-between gap-4 px-4 py-2.5 ${i % 2 ? "bg-[var(--sunken)]" : ""}`}><dt className="text-[13.5px] font-medium text-[var(--ink-2)]">{k}</dt><dd className="text-right text-[14.5px] font-semibold">{inr(v)}</dd></div>
        ))}
      </dl>
      <p className="t-caption">Brokerage is per order. Closing charges shown if {a.underlying ?? "NIFTY"} settles at {lvl(a.reference_spot)}; the payoff chart recomputes them at every price. {c.note}</p>
      <p className="t-caption">{a.margin.method} {a.margin.label}.</p>
    </div>
  );
}

export function StressTable({ a, onMap, onHover }: { a: Analysis; onMap?: (add: RepairLeg[], title?: string) => void; onHover?: (level: number | null) => void }) {
  const { capital } = useApp();
  const pop = useRowPopover();
  // P&L as a % of the trading capital the user entered; falls back to the margin estimate when no capital is set
  const base = capital && capital > 0 ? capital : a.margin.estimate;
  const baseLabel = capital && capital > 0 ? "capital" : "margin";
  const pc = (v: number) => (base > 0 ? (v / base) * 100 : 0);
  const inR = a.stress.filter((x) => x.pct >= a.range.down_pct - 1e-6 && x.pct <= a.range.up_pct + 1e-6).map((x) => x.expiry_pnl);
  const worstIn = Math.min(...inR, a.min_profit_in_range), bestIn = Math.max(...inR, a.max_profit_in_range);
  const r = a.repairs;
  const open = pop.state ? a.stress.find((x) => String(x.pct) === pop.state!.key) : null;
  const dn = a.range.down_pct, upp = a.range.up_pct;
  const maxAbs = Math.max(1, ...a.stress.map((x) => Math.abs(x.expiry_pnl)));
  const eps = 1e-6;
  const inRange = (p: number) => p >= dn - eps && p <= upp + eps;
  // Heatmap fill: colour strength follows the size of the P&L so the worst rows stand out without a bar.
  const heat = (v: number) => ({ background: `color-mix(in srgb, var(${v < 0 ? "--bad" : "--good"}) ${Math.round(4 + 15 * Math.min(1, Math.abs(v) / maxAbs))}%, transparent)` });
  // Rows beyond the range whose loss has stopped growing: the loss is capped there.
  const minPnl = Math.min(...a.stress.map((x) => x.expiry_pnl));
  const capped = minPnl < 0 ? a.stress.filter((x) => x.expiry_pnl <= minPnl * 0.98) : [];
  const cappedLow = capped.filter((x) => x.pct < 0), cappedHigh = capped.filter((x) => x.pct > 0);
  const cappedNote = (rows: typeof capped, side: string) => rows.length >= 3 ? `${side} ${pct(side === "Below" ? Math.max(...rows.map((x) => x.pct)) : Math.min(...rows.map((x) => x.pct)), 0)}: loss stays at ${inr(minPnl)}` : null;
  const notes = [cappedNote(cappedLow, "Below"), cappedNote(cappedHigh, "Above")].filter(Boolean) as string[];
  const [copied, setCopied] = useState(false);
  const copyCsv = () => {
    const head = ["Move %", a.underlying ?? "NIFTY", "At expiry", `% of ${baseLabel}`, "If today (est.)", "Today IV +5"];
    const body = a.stress.map((x) => [x.pct, x.nifty, x.expiry_pnl, pc(x.expiry_pnl).toFixed(2), x.mtm_now_pnl, x.mtm_now_iv_plus5].join(","));
    navigator.clipboard.writeText([head.join(","), ...body].join("\n")).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  return (
    <div className="relative">
      <div className="t-small mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[var(--ink-2)]">
        <span className="flex items-center gap-2"><span className="inline-block h-3.5 w-3.5 rounded bg-[var(--accent-soft)] shadow-[inset_3px_0_0_var(--accent)]" /> Your range {pct(dn)} to {pct(upp)}</span>
        <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]" /> You are here: current {a.underlying ?? "NIFTY"} {lvl(a.reference_spot)}</span>
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-10 rounded" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--bad) 19%, transparent), transparent, color-mix(in srgb, var(--good) 19%, transparent))" }} /> Darker = bigger P&amp;L</span>
        <Button size="sm" className="ml-auto" onClick={copyCsv}>{copied ? "Copied" : "Copy as CSV"}</Button>
      </div>
      {notes.length > 0 && (
        <p className="t-small mb-3 flex items-center gap-2 rounded-md bg-[var(--good-soft)] px-3 py-2 text-[var(--good-ink)]">
          <ShieldWarning weight="fill" className="size-4 shrink-0" />Loss is capped. {notes.join(" · ")}.
        </p>
      )}
      <div className="mb-4 flex flex-col gap-2">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><Wallet weight="fill" className="size-4 text-[var(--accent)]" />Risk measured on {baseLabel}</div>
            <div className="num mt-0.5 text-[20px] font-semibold leading-tight">{inr(base)}</div>
          </div>
          <div className={`rounded-[10px] px-4 py-3 ${worstIn < 0 ? "bg-[var(--bad-soft)]" : "bg-[var(--good-soft)]"}`} title="Worst result inside your range">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><TrendDown weight="fill" className={`size-4 ${worstIn < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`} />{worstIn < 0 ? "Worst in range" : "Lowest in range"}</div>
            <div className={`num mt-0.5 text-[20px] font-semibold leading-tight ${worstIn < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{pct(pc(worstIn), 1)}</div>
          </div>
          <div className="rounded-[10px] bg-[var(--good-soft)] px-4 py-3" title="Best result inside your range">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><TrendUp weight="fill" className="size-4 text-[var(--good-ink)]" />Best in range</div>
            <div className="num mt-0.5 text-[20px] font-semibold leading-tight text-[var(--good-ink)]">{pct(pc(bestIn), 1)}</div>
          </div>
          <div className="rounded-[10px] bg-[var(--bad-soft)] px-4 py-3" title="Largest possible loss at expiry, any index level">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-2)]"><Crosshair weight="fill" className="size-4 text-[var(--bad-ink)]" />Absolute worst</div>
            <div className="num mt-0.5 text-[20px] font-semibold leading-tight text-[var(--bad-ink)]">{a.max_loss_unlimited ? "Unlimited" : a.max_loss !== null ? pct(pc(a.max_loss), 1) : "—"}</div>
          </div>
        </div>
        <span className="t-caption">Change the capital under “Trading capital” (Plan or builders).</span>
      </div>
      <div className="tbl-wrap is-flat overflow-hidden rounded-[10px] border border-[var(--line)]">
        <table className="tbl tbl-premium is-num min-w-[760px]">
          <thead>
            <tr><th>Move</th><th>{a.underlying ?? "NIFTY"}</th><th className="text-right">At expiry</th><th className="text-right" title={`At-expiry P&L as % of your ${baseLabel}`}>% of {baseLabel}</th><th className="text-right">If today (est.)</th><th className="text-right">Today, IV +5</th><th className="text-right">Reduce loss</th></tr>
          </thead>
          <tbody>
            {a.stress.map((row) => {
              const key = String(row.pct);
              const loss = row.expiry_pnl < 0;
              return (
                <tr key={row.pct} className={`${loss && r ? "cursor-pointer" : ""} ${pop.state?.key === key ? "bg-[var(--surface-2)]" : ""} ${row.pct === 0 ? "bg-[var(--accent-soft)] font-semibold" : inRange(row.pct) ? "bg-[color-mix(in_srgb,var(--accent-soft)_55%,transparent)]" : "text-[var(--ink-2)]"}`}
                  onMouseEnter={() => onHover?.(row.nifty)} onMouseLeave={() => onHover?.(null)}
                  onClick={(e) => loss && r && pop.toggle(key, e.currentTarget)}>
                  <td className={`border-l-[3px] ${inRange(row.pct) ? "border-l-[var(--accent)]" : "border-l-transparent"}`}>
                    {row.pct === 0 ? "0%" : pct(row.pct, Number.isInteger(row.pct) ? 0 : 2)}
                    {row.pct === 0 && <span className="ml-2 inline-flex h-5 items-center rounded-full bg-[var(--accent)] px-2 text-[12px] font-bold !text-white">You are here</span>}
                    {row.pct !== 0 && (Math.abs(row.pct - dn) < eps || Math.abs(row.pct - upp) < eps) && <span className="ml-2 inline-flex h-5 items-center rounded-full bg-[var(--accent-soft)] px-2 text-[12px] font-semibold text-[var(--accent)]">Range edge</span>}
                  </td><td>{lvl(row.nifty)}</td>
                  {[row.expiry_pnl, row.mtm_now_pnl, row.mtm_now_iv_plus5].map((v, i) => (
                    <Fragment key={i}>
                      <td style={heat(v)} className={`text-right ${v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>
                        {inr(v, { sign: true })}
                      </td>
                      {i === 0 && <td style={heat(v)} className={`text-right ${v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{pct(pc(v), 1)}</td>}
                    </Fragment>
                  ))}
                  <td className="text-right">
                    {loss && r ? (() => {
                      const bf = bestRepair(a, key, r.levels[key]);
                      const isOpen = pop.state?.key === key;
                      return bf.n ? (
                        <span className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-semibold transition-colors ${isOpen ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent-soft)]"}`}>
                          {bf.n} fix{bf.n > 1 ? "es" : ""}
                          {bf.after !== null && <span className="num font-medium opacity-90">· best {inr(bf.after, { sign: true })}</span>}
                          <ChevronDown aria-hidden className={`size-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </span>
                      ) : <span className="inline-flex h-8 items-center rounded-md px-2.5 text-xs text-[var(--ink-2)]">No fix</span>;
                    })() : <span className="text-[var(--ink-2)]">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pop.state && open && r && (
        <FloatingPanel anchor={pop.state.el} onClose={pop.close}>
          <div className="mb-2 flex items-start justify-between gap-3">
            <div className="t-caption">Stays open until you press Close. Click another row to switch.</div>
            <Button kind="primary" onClick={pop.close}>Close ✕</Button>
          </div>
          <RepairList a={a} keyName={pop.state.key} ids={r.levels[pop.state.key] ?? []}
            onMap={onMap ? (add, t) => { pop.close(); onMap(add, t); } : undefined}
            heading={<>If {a.underlying ?? "NIFTY"} goes {pct(open.pct, 0)} to {lvl(open.nifty)}: you lose {inr(open.expiry_pnl)}. Ways to cut it:</>} />
        </FloatingPanel>
      )}
    </div>
  );
}

export interface HedgeLeg { expiry: string; strike: number; right: Right; lots: number; price: number | null; price_basis: string }

type HedgeSug = NonNullable<Analysis["hedges"]>["suggestions"][number];

function HedgeCard({ s, band, underlying, best, defaultOpen, onApply }: { s: HedgeSug; band: number; underlying: string; best: boolean; defaultOpen: boolean; onApply?: (leg: HedgeLeg) => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const up = s.side === "upside";
  const before = Math.abs(s.worst_before), after = Math.abs(s.worst_after);
  const scale = Math.max(before, after, 1);
  const buy = s.add_leg.lots > 0;
  const metric = (label: string, b: string, a: string, better: boolean | null) => (
    <div className="rounded-[10px] bg-[var(--sunken)] px-3.5 py-3">
      <div className="text-[12.5px] font-semibold text-[var(--ink-2)]">{label}</div>
      <div className="num mt-1 flex items-baseline gap-2">
        {b && <><span className="text-[13px] text-[var(--ink-2)] line-through decoration-[var(--axis)]">{b}</span>
        <span className="text-[var(--ink-2)]" aria-hidden>→</span></>}
        <span className={`text-[15px] font-semibold ${better === null ? "" : better ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>{a}</span>
      </div>
    </div>
  );
  const ml = (m: HedgeSug["before"]) => (m.max_loss_unlimited ? "Unlimited" : inr(m.max_loss));
  return (
    <div className={`card rounded-[10px] transition-shadow ${open ? "ring-2 ring-[color-mix(in_srgb,var(--accent)_30%,transparent)] !border-[var(--accent)]" : "card-hover"}`}>
      <div className="flex flex-col gap-2.5 p-3.5">
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-w-0 items-center gap-3 rounded-md text-left">
          <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${up ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]"}`} aria-hidden>{up ? <TrendUp weight="fill" className="size-5" /> : <TrendDown weight="fill" className="size-5" />}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-semibold">{s.title}</span>
              {best && <span className="inline-flex h-5 items-center rounded-md bg-[var(--good-fill)] px-1.5 text-[12px] font-semibold text-[var(--good-ink)]">Best</span>}
            </span>
            <span className="num mt-0.5 block text-[13px] text-[var(--ink-2)]">{up ? `If ${underlying} rallies` : `If ${underlying} falls`} · cost {inr(s.hedge_cost)}</span>
          </span>
          <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] pl-3 pr-2 text-xs font-medium text-[var(--ink)] shadow-[0_0_0_1px_var(--line)]">
            {open ? "Hide" : "Details"}
            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </span>
        </button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <span className="block text-xs text-[var(--ink-2)]">Worst loss within ±{band}%</span>
            <span className="num text-[15px] font-semibold"><span className="font-normal text-[var(--ink-2)]">{inr(s.worst_before)}</span> → <span className="text-[var(--good-ink)]">{inr(s.worst_after)}</span></span>
          </span>
          {onApply && <Button size="sm" kind="primary" onClick={() => onApply(s.add_leg)}>Add hedge</Button>}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            <div className="flex flex-col gap-4 border-t border-[var(--line)] p-4">
              <div>
                <div className="mb-2 text-xs font-medium text-[var(--ink-2)]">Worst loss if {underlying} moves {up ? "up" : "down"} by as much as {band}%</div>
                {[["Before", before, "var(--bad)"], ["After hedge", after, "var(--good)"]].map(([label, v, c]) => (
                  <div key={label as string} className="mb-1.5 flex items-center gap-3">
                    <span className="w-20 shrink-0 text-[13px] text-[var(--ink-2)]">{label as string}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]"><span className="block h-full rounded-full" style={{ width: `${Math.max(2, ((v as number) / scale) * 100)}%`, background: c as string, opacity: 0.85 }} /></span>
                    <span className="num w-24 shrink-0 text-right text-[13px] font-semibold">{inr(-(v as number))}</span>
                  </div>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {metric("Min profit in your range", inr(s.before.min_profit_in_range), inr(s.after.min_profit_in_range), s.after.min_profit_in_range >= s.before.min_profit_in_range)}
                {metric("Max loss at expiry", ml(s.before), ml(s.after), s.after.max_loss_unlimited ? false : s.before.max_loss_unlimited ? true : Math.abs(s.after.max_loss ?? 0) <= Math.abs(s.before.max_loss ?? 0))}
                {metric("Loss avoided", "", inr(s.stress_loss_reduced_by), true)}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13px]">
                <span className={`inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold ${buy ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--bad-fill)] text-[var(--bad-ink)]"}`}>{buy ? "Buy" : "Sell"} {Math.abs(s.add_leg.lots)} lot{Math.abs(s.add_leg.lots) > 1 ? "s" : ""}</span>
                <span className="num font-medium">{legName(s.add_leg)}</span>
                <span className="num text-[var(--ink-2)]">{s.add_leg.expiry}</span>
                <span className="num text-[var(--ink-2)]">@ ₹{s.add_leg.price.toFixed(2)}</span>
                <span className="text-[var(--ink-2)]">{s.pricing}</span>
              </div>
              <p className="text-[13px] leading-5 text-[var(--ink-2)]">
                Cuts the {s.side} loss by <b className="text-[var(--ink)]">{inr(s.stress_loss_reduced_by)}</b>
                {s.min_profit_given_up >= 0 ? <> for <b className="text-[var(--ink)]">{inr(s.min_profit_given_up)}</b> of range profit.</> : <> and also raises the minimum profit in your range by <b className="text-[var(--good-ink)]">{inr(-s.min_profit_given_up)}</b>.</>}
                {s.before.min_profit_in_range >= 0 && s.after.min_profit_in_range < 0 && <span className="text-[var(--bad-ink)]"> Note: with this hedge part of your range shows a loss.</span>}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Every hedge in one comparable table: cost, loss before and after, loss avoided per rupee spent. */
function HedgeCompare({ list, band, onApply }: { list: HedgeSug[]; band: number; onApply?: (leg: HedgeLeg) => void }) {
  if (list.length < 2) return null;
  const eff = (s: HedgeSug) => (s.hedge_cost > 0 ? s.stress_loss_reduced_by / s.hedge_cost : null);
  const bestEff = Math.max(...list.map((s) => eff(s) ?? 0));
  return (
    <div className="tbl-wrap is-flat overflow-hidden rounded-[10px] border border-[var(--line)]">
      <table className="tbl is-num min-w-[760px]">
        <thead><tr>
          <th>Hedge</th><th className="text-right">Cost</th><th className="text-right" title={`Worst loss within ±${band}%`}>Worst loss, before → after</th>
          <th className="text-right">Loss avoided</th><th className="text-right" title="Minimum profit in your range given up">Range profit given up</th><th className="text-right" title="Loss avoided per ₹1 of hedge cost">Per ₹1 cost</th><th />
        </tr></thead>
        <tbody>
          {list.map((s) => {
            const e = eff(s), up = s.side === "upside", buy = s.add_leg.lots > 0;
            return (
              <tr key={s.title}>
                <td><span className="flex items-center gap-2">
                  {up ? <TrendUp weight="fill" className="size-4 text-[var(--good-ink)]" /> : <TrendDown weight="fill" className="size-4 text-[var(--bad-ink)]" />}
                  <span className="font-medium">{buy ? "Buy" : "Sell"} {Math.abs(s.add_leg.lots)} × {legName(s.add_leg)}</span>
                </span></td>
                <td className="text-right">{inr(s.hedge_cost)}</td>
                <td className="text-right"><span className="text-[var(--ink-2)]">{inr(s.worst_before)}</span> → <span className="font-semibold text-[var(--good-ink)]">{inr(s.worst_after)}</span></td>
                <td className="text-right font-semibold text-[var(--good-ink)]">{inr(s.stress_loss_reduced_by)}</td>
                <td className={`text-right ${s.min_profit_given_up > 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{s.min_profit_given_up > 0 ? inr(-s.min_profit_given_up) : inr(-s.min_profit_given_up, { sign: true })}</td>
                <td className="text-right">{e === null ? "free" : <span className={e === bestEff ? "font-semibold text-[var(--good-ink)]" : ""}>{e.toFixed(1)}×</span>}</td>
                <td className="text-right">{onApply && <Button size="sm" onClick={() => onApply(s.add_leg)}>Add</Button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function HedgePanel({ a, onApply }: { a: Analysis; onApply?: (leg: HedgeLeg) => void }) {
  const [side, setSide] = useState<"both" | "downside" | "upside">("both");
  const h = a.hedges;
  if (!h) return null;
  const u = a.underlying ?? "NIFTY";
  const sorted = [...h.suggestions].sort((x, y) => (Math.abs(y.worst_after - x.worst_after) > 100 ? y.worst_after - x.worst_after : y.after.min_profit_in_range - x.after.min_profit_in_range));
  return (
    <div className="flex flex-col gap-3">
      <h5 className="text-[15px] font-semibold">Hedge with an option in the same expiry</h5>
      {h.suggestions.length === 0 && h.no_hedge_reason && <p className="t-body text-[var(--ink-2)]">✓ {h.no_hedge_reason}</p>}
      {h.suggestions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-[14px] font-semibold">Compare hedges</h5>
          <Segmented size="sm" value={side} onChange={setSide} options={[{ value: "both", label: `All ${sorted.length}` }, { value: "downside", label: "If it falls" }, { value: "upside", label: "If it rallies" }]} />
        </div>
      )}
      <HedgeCompare list={sorted.filter((x) => side === "both" || x.side === side)} band={h.band_pct} onApply={onApply} />
      <div className={`grid items-start gap-4 ${side === "both" ? "lg:grid-cols-2" : ""}`}>
        {([["upside", "Bullish: if the market rallies"], ["downside", "Bearish: if the market falls"]] as const).filter(([sd]) => side === "both" || side === sd).map(([sd, label]) => {
          const list = sorted.filter((x) => x.side === sd);
          return (
            <section key={sd} className="flex flex-col gap-2.5" aria-label={label}>
              <h5 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink)]"><span className={`grid size-6 place-items-center rounded-md ${sd === "upside" ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]"}`}>{sd === "upside" ? <TrendUp weight="fill" className="size-3.5" /> : <TrendDown weight="fill" className="size-3.5" />}</span>{label}</h5>
              {list.length === 0 && <p className="rounded-md border border-dashed border-[var(--line)] p-4 text-[13px] text-[var(--ink-2)]">No {sd === "upside" ? "bullish" : "bearish"} hedge needed.</p>}
              {list.map((s) => <HedgeCard key={s.title} s={s} band={h.band_pct} underlying={u} best={sorted.length > 1 && s === sorted[0]} defaultOpen={s === sorted[0]} onApply={onApply} />)}
            </section>
          );
        })}
      </div>
      {h.rules.length > 0 && (
        <details className="rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--ink-2)]">
          <summary className="cursor-pointer font-medium text-[var(--ink)]">How these hedges are chosen</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{h.rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </details>
      )}
      <p className="t-caption">{h.note}</p>
      {h.futures && <div className="mt-4 border-t border-[var(--line)] pt-5"><FuturesHedgePanel a={a} onApply={onApply} /></div>}
      {h.time_hedges && <div className="mt-4 border-t border-[var(--line)] pt-5"><TimeHedgePanel a={a} onApply={onApply} /></div>}
    </div>
  );
}

/** Every panel under a strategy shares one look (see InsightSection). */
function Section({ title, subtitle, icon, tone, children, right }: { title: string; subtitle?: React.ReactNode; icon: React.ReactNode; tone?: InsightTone; children: React.ReactNode; right?: React.ReactNode }) {
  return <InsightSection title={title} subtitle={subtitle} icon={icon} tone={tone} right={right}>{children}</InsightSection>;
}

/** One strategy, fully explained: name, summary, key numbers, payoff explorer, orders, costs, hedges, stress. */
export function StrategySection({ a, rank, title, flag, onEdit, onApplyHedge, onMap, lotSize, hideChart, id, combos, comboIdx = 0, onCombo, collapsible, open: openProp, onToggle, best }: {
  a: Analysis; rank?: number; title?: string; flag?: string | null; onEdit?: () => void;
  onApplyHedge?: (leg: HedgeLeg) => void; onMap?: (add: RepairLeg[], title?: string) => void; lotSize?: number; id?: string;
  /** the payoff chart is already shown elsewhere on the page */
  hideChart?: boolean;
  combos?: Analysis[]; comboIdx?: number; onCombo?: (i: number) => void;
  /** accordion mode: header + summary + key numbers always visible, the rest folds away */
  collapsible?: boolean; open?: boolean; onToggle?: () => void;
  /** set on the strategy that is best on risk; the text says why */
  best?: string;
}) {
  const [openState, setOpenState] = useState(false);
  const open = !collapsible || (openProp ?? openState);
  const toggle = () => (onToggle ? onToggle() : setOpenState((v) => !v));
  const { capital } = useApp();
  const [saved, setSaved] = useState<string | null>(null);
  const [showStress, setShowStress] = useState(true);
  const legs = toPricedLegs(a);
  const naked = a.naked;
  const save = async () => {
    const name = prompt("Name this strategy", `${a.name} ${new Date().toLocaleDateString("en-IN")}`);
    if (!name) return;
    const r = await api.save({ name, legs, reference_spot: a.reference_spot, down_pct: a.range.down_pct, up_pct: a.range.up_pct, target_profit: a.target, underlying: a.underlying, lot_size: a.lot_size });
    setSaved(`Saved as #${r.id}`);
  };
  const exportReport = async () => {
    const curve = await api.curve({ legs, reference_spot: a.reference_spot, center: a.reference_spot, window_pct: 15, step_pct: 0.25, include_mtm: true, mtm_days_forward: 0, lot_size: a.lot_size }).catch(() => null);
    const html = await api.report(a, `QuantDrift · ${a.name}`, curve, capital);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const link = document.createElement("a");
    link.href = url; link.download = `quantdrift-${a.name.replace(/\s+/g, "-").toLowerCase()}.html`; link.click();
    URL.revokeObjectURL(url);
  };
  const be = a.breakevens.map((b) => `${lvl(b.level)} (${pct(b.pct)})`).join(" · ") || "none";
  return (
    <article id={id} className={`card fade-in scroll-mt-24 ${naked ? "border-2 border-[var(--bad)]" : best ? "border-2 border-[var(--good)] shadow-lg" : ""}`}>
      {/* header */}
      <header
        className={`flex flex-wrap items-center gap-4 rounded-t-[inherit] px-6 py-5 ${naked ? "bg-[var(--bad-fill)]" : "hero-bg"} ${collapsible ? "cursor-pointer select-none" : ""}`}
        onClick={collapsible ? toggle : undefined} role={collapsible ? "button" : undefined} aria-expanded={collapsible ? open : undefined} tabIndex={collapsible ? 0 : undefined}
        onKeyDown={collapsible ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } } : undefined}>
        {rank !== undefined && (
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-md text-2xl font-bold text-white shadow-md ${naked ? "bg-[var(--bad)]" : "brand-gradient"}`}>#{rank}</div>
        )}
        <div className="min-w-0 flex-1">
          {title && <div className="t-label">{best && <span className="t-caption mr-2 rounded-lg border border-[var(--good)] px-1.5 py-0.5 font-medium normal-case !text-[var(--good-ink)]">Best on risk</span>}{title}</div>}
          <h2 className="t-heading">{a.name}</h2>
          <div className="num t-small text-[var(--ink-2)]">{a.legs.length} legs, expiry {a.expiries.join(", ")}, spot {lvl(a.reference_spot)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {naked ? <Tag tone="bad">High risk, undefined loss</Tag> : <Tag>Defined risk</Tag>}
          {!!a.limit_warnings?.length && <Tag tone="warn" title={a.limit_warnings.join(", ")}>Over your limits: {a.limit_warnings.map((w) => (w.startsWith("estimated") ? "capital" : "max loss")).join(", ")}</Tag>}
          {a.target !== null && (a.meets_target ? <Tag>Meets target</Tag> : <Tag tone="warn">Target not met</Tag>)}
          {flag === "TARGET_NOT_MET" && !a.target && <Tag tone="warn">Target not met</Tag>}
          <DataBadge status={a.data_status?.split("/")[0]} className="t-caption rounded-lg px-2 font-medium tracking-normal" />
          {!a.executable && <Tag tone="warn" title={a.pricing_label}>Indicative</Tag>}
          {collapsible && (
            <span className="t-small ml-2 flex items-center gap-1 rounded-lg border border-[var(--line)] px-3 py-1 font-medium">
              {open ? "Fold" : "Expand"} <span className={`inline-block transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
            </span>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-5 px-6 py-5">
        {open && combos && combos.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-body font-semibold">Same strategy, {combos.length} ways to reach your target:</span>
            {combos.map((c, i) => (
              <button key={i} onClick={() => onCombo?.(i)}
                className={`num t-small rounded-lg border px-3 py-1.5 transition ${i === comboIdx ? "border-[var(--ink)] bg-[var(--surface-2)] font-semibold" : "border-[var(--line)] hover:bg-[var(--surface-2)]"}`}>
                Combo {i + 1}: {c.legs.map((l) => `${l.side === "BUY" ? "+" : "−"}${l.lots}×${l.strike}${l.right}`).join(" ")} · min {inr(c.min_profit_in_range)} · max loss {c.max_loss_unlimited ? "∞" : inr(c.max_loss)}
              </button>
            ))}
          </div>
        )}
        {best && <div className="t-body border-l-2 border-[var(--good)] pl-3"><b className="text-[var(--good-ink)]">Best on risk:</b> {best}.</div>}
        <p className="t-body leading-relaxed">{a.summary}</p>

        {/* key numbers */}
        <div className="grid grid-cols-2 gap-4 border-y border-[var(--line)] py-4 sm:grid-cols-4 xl:grid-cols-8">
          <Stat label="Min profit in range" value={<CountUp value={a.min_profit_in_range} format={(n) => inr(n)} />} tone={a.min_profit_in_range >= 0 ? "good" : "bad"} />
          <Stat label="Max profit" value={a.max_profit_unlimited || a.max_profit === null ? "Unlimited" : <CountUp value={a.max_profit} format={(n) => inr(n)} />} tone="good" />
          <Stat label="Max loss" value={a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : <CountUp value={a.max_loss} format={(n) => inr(n)} />} tone="bad" />
          <Stat label={a.net_premium >= 0 ? "Net credit" : "Net debit"} value={inr(Math.abs(a.net_premium))} />
          <Stat label="Margin (est.)" value={<CountUp value={a.margin.estimate} format={(n) => inr(n)} />} />
          <Stat label="Return on margin" value={a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`} />
          <Stat label="Orders / lots" value={`${a.costs.orders} / ${a.costs.lots}`} />
          <Stat label="Reward : risk" value={a.reward_risk === null ? "—" : `1 : ${(1 / a.reward_risk).toFixed(2)}`} />
        </div>
        {!open && (
          <button className="t-body self-start font-medium text-[var(--accent)] hover:underline" onClick={toggle}>
            Show payoff chart, orders, costs, hedges and stress test ▾
          </button>
        )}
        {open && <>
        <div className="num t-body"><span className="text-[var(--ink-2)]">Breakevens at expiry:</span> <b>{be}</b></div>
        <MaxLossSugs a={a} onMap={onMap} />

        {naked && <NakedWarning a={a} />}

        {/* chart + orders */}
        {!hideChart && <Explorer legs={legs} reference={a.reference_spot} range={[a.range.low, a.range.high]} lotSize={lotSize ?? a.lot_size} />}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <div className="min-w-0 xl:col-span-3"><Section title="Orders to Place" icon={<ListChecks weight="fill" />} subtitle="The legs of this strategy, ready to place yourself with your broker."><LegTable a={a} /></Section></div>
          <div className="min-w-0 xl:col-span-2"><Section title="Costs and Margin" icon={<Receipt weight="fill" />} subtitle="Estimated charges and the margin this position needs."><CostPanel a={a} /></Section></div>
        </div>

        {a.hedges && (
          <Section title="Hedge Suggestions to Limit Losses" icon={<Umbrella weight="fill" />} tone="warn" subtitle="Extra options that cap the loss if the market moves hard, with what each one costs.">
            <HedgePanel a={a} onApply={onApplyHedge} />
          </Section>
        )}

        <Section title="Stress Test" icon={<Lightning weight="fill" />} tone="bad" subtitle="What the position makes or loses if the market moves from −15% to +15%, at expiry and today. Click a losing row for ways to reduce it."
          right={<Button kind="ghost" onClick={() => setShowStress((v) => !v)}>{showStress ? "Hide" : "Show"}</Button>}>
          {showStress ? <StressTable a={a} onMap={onMap} /> : <p className="t-body text-center text-[var(--ink-2)]">Hidden. Net delta {a.greeks.delta_units} units, theta {inr(a.greeks.theta_per_day)} per day.</p>}
        </Section>

        {a.validation && (
          <p className="t-caption">
            Validated: profit checked at both ends of the range and at every strike inside it. Optimizer {inr(a.validation.optimizer_min_profit)} vs. engine {inr(a.validation.engine_min_profit)} {a.validation.consistent ? "✓ consistent" : "✕ mismatch"}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save}>Save</Button>
          <Button onClick={exportReport}>Export report</Button>
          {onEdit && <Button onClick={onEdit}>Edit in builder</Button>}
          {saved && <span className="t-body text-[var(--good-ink)]">{saved}</span>}
          {collapsible && <Button kind="ghost" onClick={toggle}>Fold ▴</Button>}
        </div>
        </>}
      </div>
    </article>
  );
}

/** Backwards-compatible single-strategy view. */
export function StrategyDetail({ a, onOpenInBuilder, onApplyHedge, onMap, lotSize, hideChart }: { a: Analysis; onOpenInBuilder?: () => void; onApplyHedge?: (leg: HedgeLeg) => void; onMap?: (add: RepairLeg[], title?: string) => void; lotSize?: number; hideChart?: boolean }) {
  return <StrategySection a={a} onEdit={onOpenInBuilder} onApplyHedge={onApplyHedge} onMap={onMap} lotSize={lotSize} hideChart={hideChart} />;
}
