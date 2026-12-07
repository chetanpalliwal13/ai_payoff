import { useEffect, useRef, useState } from "react";
import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";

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
