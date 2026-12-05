import { useState } from "react";
import { api, toPricedLegs, type Analysis, type Slot } from "../api";
import { inr, lvl, pct } from "../lib/format";
import Explorer from "./Explorer";
import { Button, Card, DataBadge, Pill, Stat } from "./ui";

export function StrategyCard({ slot, selected, onSelect }: { slot: Slot; selected: boolean; onSelect: () => void }) {
  const s = slot.strategy;
  const naked = slot.rank === 5;
  if (!s) {
    return (
      <div className="card flex flex-col gap-2 border-dashed p-4 opacity-80">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-2)]"><span className="num">#{slot.rank}</span>{slot.title}</div>
        <p className="text-sm text-[var(--ink-2)]">{slot.empty_reason}</p>
      </div>
    );
  }
  return (
    <button
      onClick={onSelect}
      className={`card flex flex-col gap-3 p-4 text-left transition hover:shadow-md ${selected ? "ring-2 ring-[var(--accent)]" : ""} ${naked ? "border-2 border-[var(--bad)]" : ""}`}
      aria-pressed={selected}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-2)]"><span className="num">#{slot.rank}</span>{slot.title}</div>
          <div className="mt-0.5 text-base font-semibold">{s.name}</div>
          <div className="num text-xs text-[var(--ink-2)]">{s.legs.length} legs · {s.expiries.join(", ")}</div>
        </div>
        <div className="flex flex-col items-end gap-1">
          {naked ? <Pill tone="bad">⚠ HIGH RISK</Pill> : <Pill tone="neutral">Defined risk</Pill>}
          {slot.flag === "TARGET_NOT_MET" && <Pill tone="warn">✕ Target not met</Pill>}
          {!s.executable && <Pill tone="warn" title={s.pricing_label}>Indicative</Pill>}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Min profit in range" value={inr(s.min_profit_in_range)} tone={s.min_profit_in_range >= 0 ? "good" : "bad"} />
        <Stat label="Max loss" value={s.max_loss_unlimited ? "Unlimited" : inr(s.max_loss)} tone="bad" />
        <Stat label="Margin (est.)" value={inr(s.margin.estimate)} sub={s.return_on_margin !== null ? `${(s.return_on_margin * 100).toFixed(1)}% on margin` : undefined} />
      </div>
      <p className="text-xs leading-relaxed text-[var(--ink-2)]">{s.summary}</p>
      <div className="flex flex-wrap gap-1">
        {s.legs.map((l, i) => (
          <span key={i} className={`num rounded px-1.5 py-0.5 text-[11px] font-medium ${l.side === "BUY" ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--surface-2)]"}`}>
            {l.side === "BUY" ? "B" : "S"} {l.lots}× {l.strike} {l.right}E
          </span>
        ))}
      </div>
    </button>
  );
}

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
        <Stat label="If NIFTY → 0" value={inr(ns.max_downside_loss_if_nifty_zero)} tone="bad" />
        <Stat label="Upside loss" value={ns.upside_unlimited ? "Unlimited" : "Capped"} tone={ns.upside_unlimited ? "bad" : undefined} />
      </div>
      <div className="mt-3 text-xs">Estimated margin if NIFTY moves: {ns.margin_if_market_moves.map((m) => `${pct(m.pct, 0)} → ${inr(m.margin_estimate)}`).join(" · ")} (estimate; real SPAN margin can rise further with volatility).</div>
      <div className="mt-1 text-xs text-[var(--ink-2)]">{ns.expiry_vs_mtm_note}</div>
    </div>
  );
}

export function LegTable({ a }: { a: Analysis }) {
  const [copied, setCopied] = useState(false);
  const text = a.legs.map((l) => `${l.side} ${l.lots} lot (${l.quantity} qty) NIFTY ${l.expiry} ${l.strike} ${l.right}E @ limit ${l.entry_price.toFixed(2)}`).join("\n");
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
                <td><span className={`text-[11px] ${l.price_basis === "BID_ASK" ? "" : "text-[var(--warn-ink)]"}`}>{l.price_basis === "BID_ASK" ? (l.side === "BUY" ? "ask+slip" : "bid−slip") : l.price_basis}</span></td>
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
      <p className="text-[11px] text-[var(--ink-2)]">Closing charges shown if NIFTY settles at {lvl(a.reference_spot)}; the payoff chart recomputes them at every price. {c.note}</p>
      <div className="mt-1 rounded-lg bg-[var(--surface-2)] p-2 text-xs">
        <div className="font-medium">Margin estimate: {inr(a.margin.estimate)}</div>
        <div className="text-[var(--ink-2)]">{a.margin.method} {a.margin.label}.</div>
      </div>
    </div>
  );
}

export function StressTable({ a }: { a: Analysis }) {
  return (
    <div className="overflow-x-auto">
      <table className="num w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-[var(--ink-2)]"><th className="py-1">Move</th><th>NIFTY</th><th className="text-right">At expiry</th><th className="text-right">If today (est.)</th><th className="text-right">Today, IV +5</th></tr>
        </thead>
        <tbody>
          {a.stress.map((r) => (
            <tr key={r.pct} className="border-t border-[var(--line)]">
              <td className="py-1">{pct(r.pct, 0)}</td><td>{lvl(r.nifty)}</td>
              {[r.expiry_pnl, r.mtm_now_pnl, r.mtm_now_iv_plus5].map((v, i) => (
                <td key={i} className={`text-right ${v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{inr(v, { sign: true })}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StrategyDetail({ a, onOpenInBuilder }: { a: Analysis; onOpenInBuilder?: () => void }) {
  const [saved, setSaved] = useState<string | null>(null);
  const legs = toPricedLegs(a);
  const save = async () => {
    const name = prompt("Name this strategy", `${a.name} ${new Date().toLocaleDateString("en-IN")}`);
    if (!name) return;
    const r = await api.save({ name, legs, reference_spot: a.reference_spot, down_pct: a.range.down_pct, up_pct: a.range.up_pct, target_profit: a.target });
    setSaved(`Saved as #${r.id}`);
  };
  const exportReport = async () => {
    const html = await api.report(a, `QuantDrift · ${a.name}`);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const link = document.createElement("a");
    link.href = url; link.download = `quantdrift-${a.name.replace(/\s+/g, "-").toLowerCase()}.html`; link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="flex flex-col gap-4">
      <Card
        title={<span className="flex flex-wrap items-center gap-2">{a.name}{a.naked ? <Pill tone="bad">⚠ HIGH RISK</Pill> : <Pill>Defined risk</Pill>}<DataBadge status={a.data_status?.split("/")[0]} /><span className="text-xs font-normal text-[var(--ink-2)]">{a.pricing_label}</span></span>}
        right={
          <div className="flex flex-wrap gap-2">
            {saved && <span className="self-center text-xs text-[var(--good-ink)]">{saved}</span>}
            <Button onClick={save}>Save</Button>
            <Button onClick={exportReport}>Export report</Button>
            {onOpenInBuilder && <Button onClick={onOpenInBuilder}>Edit in builder</Button>}
          </div>
        }
      >
        <p className="mb-3 text-sm">{a.summary}</p>
        {a.validation && (
          <p className="mb-3 text-[11px] text-[var(--ink-2)]">
            Validated: minimum P&amp;L over the range checked at both ends and at every strike inside it ({a.range_check.points_checked?.length ?? "—"} points). Optimizer {inr(a.validation.optimizer_min_profit)} vs. engine {inr(a.validation.engine_min_profit)} {a.validation.consistent ? "✓ consistent" : "✕ mismatch"}.
          </p>
        )}
        <Explorer legs={legs} reference={a.reference_spot} range={[a.range.low, a.range.high]} />
      </Card>
      <NakedWarning a={a} />
      <div className="grid gap-4 2xl:grid-cols-5">
        <Card title="Orders" className="2xl:col-span-3"><LegTable a={a} /></Card>
        <Card title="Costs & margin" className="2xl:col-span-2"><CostPanel a={a} /></Card>
      </div>
      <Card title="Stress test" right={<span className="text-xs text-[var(--ink-2)]">Net delta {a.greeks.delta_units} units · theta {inr(a.greeks.theta_per_day)}/day ({a.greeks.label})</span>}>
        <StressTable a={a} />
      </Card>
    </div>
  );
}
