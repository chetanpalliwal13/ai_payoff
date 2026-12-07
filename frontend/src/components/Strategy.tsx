import { Fragment, useState } from "react";
import { useApp } from "../App";
import { api, toPricedLegs, type Analysis, type RepairLeg } from "../api";
import { inr, lvl, pct } from "../lib/format";
import Explorer from "./Explorer";
import { FloatingPanel, MaxLossSugs, RepairList, useRowPopover } from "./Repairs";
import { Button, CountUp, DataBadge, Pill, Stat } from "./ui";

export function NakedWarning({ a }: { a: Analysis }) {
  if (!a.naked || !a.naked_safety) return null;
  const ns = a.naked_safety;
  return (
    <div role="alert" className="rounded-xl border-2 border-[var(--bad)] bg-[var(--bad-fill)] p-4">
      <div className="mb-1 text-sm font-bold text-[var(--bad-ink)]">⚠ HIGH RISK: uncovered (naked) short options</div>
      <p className="mb-3 text-sm">{ns.warning}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Loss starts below" value={a.loss_start.lower ? lvl(a.loss_start.lower) : "—"} sub={a.loss_start.lower_pct !== null ? pct(a.loss_start.lower_pct) + " from spot" : undefined} />
        <Stat label="Loss starts above" value={a.loss_start.upper ? lvl(a.loss_start.upper) : "—"} sub={a.loss_start.upper_pct !== null ? pct(a.loss_start.upper_pct) + " from spot" : undefined} />
        <Stat label={`If ${a.underlying ?? "NIFTY"} → 0`} value={inr(ns.max_downside_loss_if_nifty_zero)} tone="bad" />
        <Stat label="Upside loss" value={ns.upside_unlimited ? "Unlimited" : "Capped"} tone={ns.upside_unlimited ? "bad" : undefined} />
      </div>
      <div className="mt-3 text-xs">Estimated margin if {a.underlying ?? "NIFTY"} moves: {ns.margin_if_market_moves.map((m) => `${pct(m.pct, 0)} → ${inr(m.margin_estimate)}`).join(" · ")} (estimate; real SPAN margin can rise further with volatility).</div>
      <div className="mt-1 text-xs text-[var(--ink-2)]">{ns.expiry_vs_mtm_note}</div>
    </div>
  );
}

export function LegTable({ a }: { a: Analysis }) {
  const [copied, setCopied] = useState(false);
  const text = a.legs.map((l) => `${l.side} ${l.lots} lot (${l.quantity} qty) ${a.underlying ?? "NIFTY"} ${l.expiry} ${l.strike} ${l.right}E @ limit ${l.entry_price.toFixed(2)}`).join("\n");
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs text-[var(--ink-2)]">Manual execution only. QuantDrift never sends orders.</div>
        <Button kind="ghost" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
          {copied ? "Copied ✓" : "Copy orders"}
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="num w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[var(--ink-2)]">
              <th className="py-1">Side</th><th>Contract</th><th>Lots</th><th>Qty</th><th>Bid</th><th>Ask</th><th>Price used</th><th>Basis</th><th className="text-right">Premium</th>
            </tr>
          </thead>
          <tbody>
            {a.legs.map((l, i) => (
              <tr key={i} className="border-t border-[var(--line)]">
                <td className={`py-1.5 font-semibold ${l.side === "BUY" ? "text-[var(--accent)]" : ""}`}>{l.side}</td>
                <td>{l.strike} {l.right}E <span className="muted text-xs">{l.expiry}</span></td>
                <td>{l.lots}</td><td>{l.quantity}</td>
                <td>{l.bid?.toFixed(2) ?? "—"}</td><td>{l.ask?.toFixed(2) ?? "—"}</td>
                <td className="font-medium">{l.entry_price.toFixed(2)}</td>
                <td><span className={`text-xs ${l.price_basis === "BID_ASK" ? "" : "text-[var(--warn-ink)]"}`}>{l.price_basis === "BID_ASK" ? (l.side === "BUY" ? "ask+slip" : "bid−slip") : l.price_basis}</span></td>
                <td className={`text-right ${l.premium_cashflow < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{inr(l.premium_cashflow, { sign: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
    <div className="flex flex-col gap-2 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <Stat label={a.net_premium >= 0 ? "Net credit" : "Net debit"} value={inr(Math.abs(a.net_premium))} />
        <Stat label="Orders / lots" value={`${c.orders} / ${c.lots}`} sub="brokerage is per order" />
      </div>
      <table className="num w-full">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-t border-[var(--line)]"><td className="py-1 text-[var(--ink-2)]">{k}</td><td className="text-right">{inr(v)}</td></tr>
          ))}
          <tr className="border-t border-[var(--line)]"><td className="py-1 text-[var(--ink-2)]">Slippage (inside prices)</td><td className="text-right">{inr(c.slippage_total)}</td></tr>
        </tbody>
      </table>
      <p className="text-xs text-[var(--ink-2)]">Closing charges shown if {a.underlying ?? "NIFTY"} settles at {lvl(a.reference_spot)}; the payoff chart recomputes them at every price. {c.note}</p>
      <div className="mt-1 rounded-2xl bg-[var(--surface-2)] p-3 text-xs">
        <div className="font-medium">Margin estimate: {inr(a.margin.estimate)}</div>
        <div className="text-[var(--ink-2)]">{a.margin.method} {a.margin.label}.</div>
      </div>
    </div>
  );
}

export function StressTable({ a, onMap }: { a: Analysis; onMap?: (add: RepairLeg[], title?: string) => void }) {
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
  const eps = 1e-6;
  const inRange = (p: number) => p >= dn - eps && p <= upp + eps;
  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--ink-2)]">
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm border-l-4 border-[var(--accent)] bg-[var(--accent-soft)]" /> Your range {pct(dn)} … {pct(upp)}</span>
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full bg-[var(--accent)]" /> You are here: current {a.underlying ?? "NIFTY"} {lvl(a.reference_spot)}</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-sm">
        <span className="font-semibold">Risk on your {baseLabel} {inr(base)}</span>
        <span className="rounded-lg bg-[var(--bad-fill)] px-2 py-0.5 font-bold text-[var(--bad-ink)]" title="Worst result inside your range">{worstIn < 0 ? `worst in range ${pct(pc(worstIn), 1)}` : `lowest in range ${pct(pc(worstIn), 1)}`}</span>
        <span className="rounded-lg bg-[var(--good-fill)] px-2 py-0.5 font-bold text-[var(--good-ink)]" title="Best result inside your range">{`best in range ${pct(pc(bestIn), 1)}`}</span>
        {a.max_loss !== null && !a.max_loss_unlimited && <span className="rounded-lg bg-[var(--bad-fill)] px-2 py-0.5 font-bold text-[var(--bad-ink)]" title="Largest possible loss at expiry, any index level">absolute worst {pct(pc(a.max_loss), 1)}</span>}
        {a.max_loss_unlimited && <span className="rounded-lg bg-[var(--bad-fill)] px-2 py-0.5 font-bold text-[var(--bad-ink)]">loss unlimited</span>}
        <span className="text-xs text-[var(--ink-2)]">Change it under “Trading capital” (Plan or builders).</span>
      </div>
      <div className="overflow-x-auto">
        <table className="num w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[var(--ink-2)]"><th className="py-1">Move</th><th>{a.underlying ?? "NIFTY"}</th><th className="text-right">At expiry</th><th className="text-right" title={`At-expiry P&L as % of your ${baseLabel}`}>% of {baseLabel}</th><th className="text-right">If today (est.)</th><th className="text-right">Today, IV +5</th><th className="pl-4 text-right">Reduce loss</th></tr>
          </thead>
          <tbody>
            {a.stress.map((row) => {
              const key = String(row.pct);
              const n = r?.levels[key]?.length ?? 0;
              const loss = row.expiry_pnl < 0;
              return (
                <tr key={row.pct} className={`border-t border-[var(--line)] ${loss && r ? "cursor-pointer hover:bg-[var(--surface-2)]" : ""} ${pop.state?.key === key ? "bg-[var(--surface-2)]" : ""} ${row.pct === 0 ? "bg-[var(--accent-soft)] font-semibold" : inRange(row.pct) ? "bg-[color-mix(in_srgb,var(--accent-soft)_55%,transparent)]" : ""}`}
                  onClick={(e) => loss && r && pop.toggle(key, e.currentTarget)}>
                  <td className={`py-1.5 pl-2 ${inRange(row.pct) ? "border-l-4 border-[var(--accent)]" : "border-l-4 border-transparent"}`}>
                    {row.pct === 0 ? "0%" : pct(row.pct, Number.isInteger(row.pct) ? 0 : 2)}
                    {row.pct === 0 && <span className="ml-2 rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-xs font-bold text-white">YOU ARE HERE</span>}
                    {row.pct !== 0 && (Math.abs(row.pct - dn) < eps || Math.abs(row.pct - upp) < eps) && <span className="ml-2 rounded-md border border-[var(--accent)] px-1.5 py-0.5 text-xs font-semibold text-[var(--accent)]">range edge</span>}
                  </td><td>{lvl(row.nifty)}</td>
                  {[row.expiry_pnl, row.mtm_now_pnl, row.mtm_now_iv_plus5].map((v, i) => (
                    <Fragment key={i}>
                      <td className={`text-right ${v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{inr(v, { sign: true })}</td>
                      {i === 0 && <td className="text-right"><span className={`rounded-md px-1.5 py-0.5 font-bold ${v < 0 ? "bg-[var(--bad-fill)] text-[var(--bad-ink)]" : "bg-[var(--good-fill)] text-[var(--good-ink)]"}`}>{pct(pc(v), 1)}</span></td>}
                    </Fragment>
                  ))}
                  <td className="pl-4 text-right text-sm">
                    {loss && r ? <span className="rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent)]">{n ? `💡 ${n} fix${n > 1 ? "es" : ""}` : "no fix"}</span> : <span className="text-[var(--ink-2)]">—</span>}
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
            <div className="text-xs text-[var(--ink-2)]">Stays open until you press Close. Click another row to switch.</div>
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

export interface HedgeLeg { expiry: string; strike: number; right: "C" | "P"; lots: number; price: number; price_basis: string }

export function HedgePanel({ a, onApply }: { a: Analysis; onApply?: (leg: HedgeLeg) => void }) {
  const h = a.hedges;
  if (!h) return null;
  return (
    <div className="flex flex-col gap-3">
      {h.suggestions.length === 0 && h.no_hedge_reason && <p className="text-sm text-[var(--ink-2)]">✓ {h.no_hedge_reason}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {[...h.suggestions].sort((x, y) => (Math.abs(y.worst_after - x.worst_after) > 100 ? y.worst_after - x.worst_after : y.after.min_profit_in_range - x.after.min_profit_in_range)).map((s, i) => (
          <div key={s.title} className={`rounded-2xl p-4 ${i === 0 ? "border-2 border-[var(--good)] bg-[var(--good-fill)] shadow-md" : "border border-[var(--line)] bg-[var(--surface-2)]"}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-2)]">{i === 0 && h.suggestions.length > 1 && <span className="mr-2 rounded-md bg-[var(--good)] px-2 py-0.5 text-xs font-bold normal-case text-white">★ BEST</span>}{s.side === "upside" ? `▲ If ${a.underlying ?? "NIFTY"} rallies` : `▼ If ${a.underlying ?? "NIFTY"} falls`}</div>
                <div className="mt-0.5 font-semibold">{s.title}</div>
                <div className="num text-sm text-[var(--ink-2)]">@ ₹{s.add_leg.price.toFixed(2)} · cost {inr(s.hedge_cost)} · {s.pricing}</div>
              </div>
              {onApply && <Button onClick={() => onApply(s.add_leg)}>Add hedge</Button>}
            </div>
            <table className="num mt-3 w-full text-sm">
              <thead><tr className="text-left text-xs text-[var(--ink-2)]"><th /><th>Before</th><th>After hedge</th></tr></thead>
              <tbody>
                <tr className="border-t border-[var(--line)]"><td className="py-1 text-[var(--ink-2)]">Worst loss within ±{h.band_pct}% ({s.side})</td><td className="text-[var(--bad-ink)]">{inr(s.worst_before)}</td><td className="font-semibold">{inr(s.worst_after)}</td></tr>
                <tr className="border-t border-[var(--line)]"><td className="py-1 text-[var(--ink-2)]">Min profit in your range</td><td>{inr(s.before.min_profit_in_range)}</td><td className={s.after.min_profit_in_range < 0 ? "text-[var(--bad-ink)]" : ""}>{inr(s.after.min_profit_in_range)}</td></tr>
                <tr className="border-t border-[var(--line)]"><td className="py-1 text-[var(--ink-2)]">Max loss at expiry</td><td>{s.before.max_loss_unlimited ? "Unlimited" : inr(s.before.max_loss)}</td><td className="font-semibold">{s.after.max_loss_unlimited ? "Unlimited" : inr(s.after.max_loss)}</td></tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-[var(--ink-2)]">
              Cuts the {s.side} loss by {inr(s.stress_loss_reduced_by)}
              {s.min_profit_given_up >= 0 ? ` for ${inr(s.min_profit_given_up)} of range profit.` : ` and also raises the minimum profit in your range by ${inr(-s.min_profit_given_up)}.`}
              {s.before.min_profit_in_range >= 0 && s.after.min_profit_in_range < 0 && " Note: with this hedge part of your range shows a loss."}
            </p>
          </div>
        ))}
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--ink-2)]">
        {h.rules.map((r, i) => <li key={i}>{r}</li>)}
      </ul>
      <p className="text-xs text-[var(--ink-2)]">{h.note}</p>
    </div>
  );
}

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2"><h4 className="font-semibold">{title}</h4>{right}</div>
      {children}
    </div>
  );
}

/** One strategy, fully explained: name, summary, key numbers, payoff explorer, orders, costs, hedges, stress. */
export function StrategySection({ a, rank, title, flag, onEdit, onApplyHedge, onMap, lotSize, id, combos, comboIdx = 0, onCombo, collapsible, open: openProp, onToggle, best }: {
  a: Analysis; rank?: number; title?: string; flag?: string | null; onEdit?: () => void;
  onApplyHedge?: (leg: HedgeLeg) => void; onMap?: (add: RepairLeg[], title?: string) => void; lotSize?: number; id?: string;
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
    const r = await api.save({ name, legs, reference_spot: a.reference_spot, down_pct: a.range.down_pct, up_pct: a.range.up_pct, target_profit: a.target });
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
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-md ${naked ? "bg-[var(--bad)]" : "brand-gradient"}`}>#{rank}</div>
        )}
        <div className="min-w-0 flex-1">
          {title && <div className="text-sm font-semibold uppercase tracking-wide text-[var(--ink-2)]">{best && <span className="mr-2 rounded-md bg-[var(--good)] px-2 py-0.5 text-xs font-bold normal-case text-white">★ BEST ON RISK</span>}{title}</div>}
          <h2 className="text-2xl font-semibold tracking-tight">{a.name}</h2>
          <div className="num text-sm text-[var(--ink-2)]">{a.legs.length} legs · expiry {a.expiries.join(", ")} · spot {lvl(a.reference_spot)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {naked ? <Pill tone="bad">⚠ HIGH RISK · uncovered</Pill> : <Pill tone="neutral">Defined risk</Pill>}
          {a.target !== null && (a.meets_target ? <Pill tone="good">✓ Meets target</Pill> : <Pill tone="warn">✕ Target not met</Pill>)}
          {flag === "TARGET_NOT_MET" && !a.target && <Pill tone="warn">✕ Target not met</Pill>}
          <DataBadge status={a.data_status?.split("/")[0]} />
          {!a.executable && <Pill tone="warn" title={a.pricing_label}>Indicative</Pill>}
          {collapsible && (
            <span className="ml-2 flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-sm font-medium text-[var(--accent)]">
              {open ? "Fold" : "Expand"} <span className={`inline-block transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
            </span>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-5 px-6 py-5">
        {open && combos && combos.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Same strategy, {combos.length} ways to reach your target:</span>
            {combos.map((c, i) => (
              <button key={i} onClick={() => onCombo?.(i)}
                className={`num rounded-xl border px-3 py-1.5 text-sm transition ${i === comboIdx ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]" : "border-[var(--line)] hover:bg-[var(--surface-2)]"}`}>
                Combo {i + 1}: {c.legs.map((l) => `${l.side === "BUY" ? "+" : "−"}${l.lots}×${l.strike}${l.right}`).join(" ")} · min {inr(c.min_profit_in_range)} · max loss {c.max_loss_unlimited ? "∞" : inr(c.max_loss)}
              </button>
            ))}
          </div>
        )}
        {best && <div className="rounded-xl border border-[var(--good)] bg-[var(--good-fill)] px-4 py-2 text-sm"><b className="text-[var(--good-ink)]">★ Best on risk:</b> {best}.</div>}
        <p className="text-base leading-relaxed">{a.summary}</p>

        {/* key numbers */}
        <div className="grid grid-cols-2 gap-4 rounded-2xl bg-[var(--surface-2)] p-4 sm:grid-cols-4 xl:grid-cols-8">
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
          <button className="self-start text-sm font-medium text-[var(--accent)] hover:underline" onClick={toggle}>
            Show payoff chart, orders, costs, hedges and stress test ▾
          </button>
        )}
        {open && <>
        <div className="num text-sm"><span className="text-[var(--ink-2)]">Breakevens at expiry:</span> <b>{be}</b></div>
        <MaxLossSugs a={a} onMap={onMap} />

        {naked && <NakedWarning a={a} />}

        {/* chart + orders */}
        <Explorer legs={legs} reference={a.reference_spot} range={[a.range.low, a.range.high]} lotSize={lotSize} />
        <div className="grid gap-4 xl:grid-cols-5">
          <div className="xl:col-span-3"><Section title="Orders to place (manually)"><LegTable a={a} /></Section></div>
          <div className="xl:col-span-2"><Section title="Costs & margin"><CostPanel a={a} /></Section></div>
        </div>

        {a.hedges && (
          <Section title="Hedge suggestions: how to reduce losses">
            <HedgePanel a={a} onApply={onApplyHedge} />
          </Section>
        )}

        <Section title="Stress test" right={<Button kind="ghost" onClick={() => setShowStress((v) => !v)}>{showStress ? "Hide" : "Show"}</Button>}>
          {showStress ? <StressTable a={a} onMap={onMap} /> : <p className="text-sm text-[var(--ink-2)]">P&amp;L at −15% … +15% at expiry and if it happened today. Click a losing row for ways to reduce the loss. Net delta {a.greeks.delta_units} units · theta {inr(a.greeks.theta_per_day)}/day.</p>}
        </Section>

        {a.validation && (
          <p className="text-xs text-[var(--ink-2)]">
            Validated: profit checked at both ends of the range and at every strike inside it. Optimizer {inr(a.validation.optimizer_min_profit)} vs. engine {inr(a.validation.engine_min_profit)} {a.validation.consistent ? "✓ consistent" : "✕ mismatch"}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save}>Save</Button>
          <Button onClick={exportReport}>Export report</Button>
          {onEdit && <Button onClick={onEdit}>Edit in builder</Button>}
          {saved && <span className="text-sm text-[var(--good-ink)]">{saved}</span>}
          {collapsible && <Button kind="ghost" onClick={toggle}>Fold ▴</Button>}
        </div>
        </>}
      </div>
    </article>
  );
}

/** Backwards-compatible single-strategy view. */
export function StrategyDetail({ a, onOpenInBuilder, onApplyHedge, onMap, lotSize }: { a: Analysis; onOpenInBuilder?: () => void; onApplyHedge?: (leg: HedgeLeg) => void; onMap?: (add: RepairLeg[], title?: string) => void; lotSize?: number }) {
  return <StrategySection a={a} onEdit={onOpenInBuilder} onApplyHedge={onApplyHedge} onMap={onMap} lotSize={lotSize} />;
}
