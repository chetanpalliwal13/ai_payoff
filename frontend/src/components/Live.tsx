import { useEffect, useRef, useState } from "react";
import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";
import type { Analysis } from "../api";
import { inr } from "../lib/format";

/** Rolling index level (whole rupees, Indian grouping). Rolls digit by digit when the price ticks. */
export function Level({ value, className }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return <span className={className}>—</span>;
  return (
    <span className={cn("num", className)}>
      <span className="sr-only">{Math.round(value).toLocaleString("en-IN")}</span>
      <NumberFlow aria-hidden value={Math.round(value)} locales="en-IN" format={{ maximumFractionDigits: 0 }} />
    </span>
  );
}

/** Signed percentage that rolls on change, e.g. +0.33% / −0.12%. */
export function Change({ value, className }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return null;
  const up = value >= 0;
  return (
    <span className={cn("num font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]", className)}>
      <span className="sr-only">{up ? "up" : "down"} {Math.abs(value).toFixed(2)} percent</span>
      <span aria-hidden>{up ? "+" : "−"}<NumberFlow value={Math.abs(value)} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} />%</span>
    </span>
  );
}

/** "up" / "down" for ~700ms after the value changes, so a price tick is noticed without reading it. */
export function useFlash(value: number | null | undefined) {
  const prev = useRef(value);
  const [dir, setDir] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = value;
    if (p === null || p === undefined || value === null || value === undefined || p === value) return;
    setDir(value > p ? "up" : "down");
    const t = setTimeout(() => setDir(null), 700);
    return () => clearTimeout(t);
  }, [value]);
  return dir;
}

/** A price figure that flashes green/red when it ticks. */
export function Px({ value, d = 2, className }: { value: number | null | undefined; d?: number; className?: string }) {
  const dir = useFlash(value);
  return <span className={cn("num rounded px-0.5", dir === "up" && "flash-up", dir === "down" && "flash-down", className)}>{value === null || value === undefined ? "—" : value.toFixed(d)}</span>;
}

/** Greek tiles (delta, theta/day, vega/1% IV, gamma); shared by the payoff Greeks tab and the position panel. Model values. */
export function GreekTiles({ g, className }: { g: Analysis["greeks"]; className?: string }) {
  const tile = (name: string, v: string, sub: string, tone?: string) => (
    <div className="rounded-[6px] bg-[var(--surface-2)] px-3 py-2.5">
      <div className="text-[12px] text-[var(--ink-3)]">{name}</div>
      <div className={cn("num text-[15px] font-semibold leading-6", tone)}>{v}</div>
      <div className="text-[11.5px] leading-4 text-[var(--ink-3)]">{sub}</div>
    </div>
  );
  const sg = (n: number, d = 2) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}`;
  const delta = g.delta_units;
  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-4", className)}>
      {tile("Delta", sg(delta, 1), delta > 0 ? "gains if market rises" : delta < 0 ? "gains if market falls" : "direction neutral", delta === 0 ? "" : delta > 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
      {tile("Theta", `${g.theta_per_day >= 0 ? "+" : "−"}${inr(Math.abs(g.theta_per_day))}`, "per day", g.theta_per_day >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
      {g.vega_per_pct !== undefined && tile("Vega", `${g.vega_per_pct >= 0 ? "+" : "−"}${inr(Math.abs(g.vega_per_pct))}`, "per 1% IV", g.vega_per_pct >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
      {g.gamma_units !== undefined && tile("Gamma", g.gamma_units.toFixed(4), Math.abs(g.gamma_units) < 1e-9 ? "stable delta" : g.gamma_units > 0 ? "delta grows with the move" : "delta works against a big move", g.gamma_units > 0 ? "text-[var(--good-ink)]" : g.gamma_units < 0 ? "text-[var(--bad-ink)]" : "")}
    </div>
  );
}
