import type { ReactNode } from "react";
import type { Analysis } from "../../api";
import { daysTo, inr, lvl } from "../../lib/format";
import { cn } from "@/lib/utils";

const toneOf = (n: number): "good" | "bad" | undefined => (n > 0 ? "good" : n < 0 ? "bad" : undefined);
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${inr(Math.abs(n))}`;

function Tile({ label, tone, hint, children }: { label: string; tone?: "good" | "bad"; hint?: string; children: ReactNode }) {
  return (
    <div title={hint} className={cn("min-w-0 px-3.5 py-3", tone === "good" ? "bg-[var(--good-soft)]" : tone === "bad" ? "bg-[var(--bad-soft)]" : "bg-[var(--surface)]")}>
      <div className="text-[13px] font-medium text-[var(--ink-2)]">{label}</div>
      <div className={cn("num mt-1 whitespace-nowrap text-[20px] font-semibold leading-tight", tone === "good" && "text-[var(--good-ink)]", tone === "bad" && "text-[var(--bad-ink)]")}>{children}</div>
    </div>
  );
}

/** The five numbers a trader reads first, directly above the payoff chart. Max loss carries the same weight as max profit. */
export function KpiStrip({ a }: { a: Analysis }) {
  const mp = a.max_profit_unlimited ? null : a.max_profit, ml = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
  const ratio = mp !== null && ml !== null && ml > 0 ? (Math.abs(mp) / ml).toFixed(2) : null;
  const dte = a.priced_legs?.length ? Math.max(0, Math.round(Math.min(...a.priced_legs.map((l) => daysTo(l.expiry))))) : null;
  return (
    <div className="mb-2 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4" aria-label="Key numbers">
      <Tile label="Max profit" tone="good">{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit ?? a.max_profit_in_range, { sign: true })}</Tile>
      <Tile label="Max loss" tone="bad">{ml === null ? "Unlimited" : inr(-ml)}</Tile>
      <Tile label="Risk / reward" hint="Max profit divided by max loss">{ratio ?? "—"}</Tile>
      <Tile label="Breakevens" hint={a.breakevens.length ? undefined : "none in range"}>
        {a.breakevens.length ? (
          <span className="flex flex-col gap-0.5 text-[16px]">
            {a.breakevens.map((b, i) => (
              <span key={i} className="flex items-baseline gap-2">{lvl(b.level)}<span className={cn("text-[12.5px] font-medium", b.pct < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]")}>{b.pct >= 0 ? "+" : "−"}{Math.abs(b.pct).toFixed(1)}%</span></span>
            ))}
          </span>
        ) : "—"}
      </Tile>
      <Tile label={a.net_premium >= 0 ? "Net credit" : "Net debit"} tone={toneOf(a.net_premium)}>{inr(Math.abs(a.net_premium))}</Tile>
      <Tile label="Margin (est.)" hint="Estimate, not your broker's figure">{inr(a.margin.estimate)}</Tile>
      <Tile label="Worst case on margin" tone={a.return_on_margin !== null && a.return_on_margin < 0 ? "bad" : undefined} hint="Worst result inside the range, divided by the estimated margin">{a.return_on_margin === null ? "—" : `${a.return_on_margin < 0 ? "−" : "+"}${Math.abs(a.return_on_margin * 100).toFixed(1)}%`}</Tile>
      <Tile label="Days to expiry" hint="Nearest expiry among the legs">{dte === null ? "—" : dte}</Tile>
    </div>
  );
}

/** Greeks and margin in one line under the chart. Model values (Black-Scholes). */
export function GreeksStrip({ a, capital }: { a: Analysis; capital: number | null }) {
  const g = a.greeks;
  const cell = (name: string, value: string, sub: string, tone?: "good" | "bad") => (
    <div className="min-w-0" key={name}>
      <div className="text-[12.5px] font-medium text-[var(--ink-3)]">{name}</div>
      <div className={cn("num text-[16px] font-semibold leading-6", tone === "good" && "text-[var(--good-ink)]", tone === "bad" && "text-[var(--bad-ink)]")}>{value}</div>
      <div className="text-[12px] leading-4 text-[var(--ink-3)]">{sub}</div>
    </div>
  );
  const sg = (n: number, d: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}`;
  const usedPct = capital ? (a.margin.estimate / capital) * 100 : null;
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--line-soft)] pt-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="Greeks and margin">
      {cell("Delta", sg(g.delta_units, 1), g.delta_units > 0 ? "gains if market rises" : g.delta_units < 0 ? "gains if market falls" : "direction neutral", toneOf(g.delta_units))}
      {cell("Theta", signed(g.theta_per_day), "per day", toneOf(g.theta_per_day))}
      {g.vega_per_pct !== undefined && cell("Vega", signed(g.vega_per_pct), "per 1% IV", toneOf(g.vega_per_pct))}
      {g.gamma_units !== undefined && cell("Gamma", g.gamma_units.toFixed(4), Math.abs(g.gamma_units) < 1e-9 ? "stable delta" : g.gamma_units > 0 ? "delta grows with the move" : "delta works against a big move", toneOf(g.gamma_units))}
      {cell("Margin (est.)", inr(a.margin.estimate), `${usedPct !== null ? `${usedPct.toFixed(0)}% of your capital` : "set capital to see usage"}${a.return_on_margin !== null ? `, ${(a.return_on_margin * 100).toFixed(1)}% return on margin` : ""}`)}
    </div>
  );
}
