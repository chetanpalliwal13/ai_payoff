import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export type InsightTone = "accent" | "good" | "bad" | "warn";

const TILE: Record<InsightTone, string> = {
  accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
  good: "bg-[var(--good-soft)] text-[var(--good-ink)]",
  bad: "bg-[var(--bad-soft)] text-[var(--bad-ink)]",
  warn: "bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn-ink)]",
};

/**
 * One look for every analysis panel under a strategy (top suggestions, hedges, stress test, orders, costs):
 * a card with a centred tinted icon tile, a 18px title, one line saying what it is for, and an optional action.
 */
export default function InsightSection({ icon, tone = "accent", title, subtitle, right, children, className, label }: {
  icon: ReactNode; tone?: InsightTone; title: string; subtitle?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; label?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.section aria-label={label ?? title} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }}
      className={cn("card min-w-0 px-4 py-5 sm:px-5", className)}>
      <header className="relative flex flex-col items-center gap-1.5 text-center">
        <span className={cn("grid size-10 place-items-center rounded-[10px] [&>svg]:size-5", TILE[tone])} aria-hidden>{icon}</span>
        <h3 className="text-[18px] font-semibold leading-tight">{title}</h3>
        {subtitle && <p className="max-w-xl text-[13.5px] leading-5 text-[var(--ink-2)]">{subtitle}</p>}
        {right && <div className="mt-1 sm:absolute sm:right-0 sm:top-0 sm:mt-0">{right}</div>}
      </header>
      <div className="mt-4">{children}</div>
    </motion.section>
  );
}
