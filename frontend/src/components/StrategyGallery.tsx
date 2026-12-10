import { useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pill } from "./ui";
import { cn } from "@/lib/utils";
import { TEMPLATES, VIEWS, thumbSeries, type Template, type View } from "../lib/templates";

/** Tiny expiry-payoff picture: green above the zero line, red below. A shape guide only. */
export function PayoffThumb({ legs, className = "" }: { legs: Template["legs"]; className?: string }) {
  const id = useId();
  const pts = thumbSeries(legs);
  const W = 96, H = 48, PAD = 5;
  const ys = pts.map((p) => p.y);
  const lo = Math.min(...ys, 0), hi = Math.max(...ys, 0);
  const span = hi - lo || 1;
  const X = (x: number) => ((x + 12) / 24) * W;
  const Y = (y: number) => PAD + ((hi - y) / span) * (H - 2 * PAD);
  const zero = Y(0);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const area = `${line} L${W},${zero.toFixed(1)} L0,${zero.toFixed(1)} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("h-12 w-24", className)} role="img" aria-hidden>
      <defs>
        <clipPath id={`${id}-up`}><rect x="0" y="0" width={W} height={zero} /></clipPath>
        <clipPath id={`${id}-dn`}><rect x="0" y={zero} width={W} height={H - zero} /></clipPath>
      </defs>
      <path d={area} fill="var(--good)" opacity="0.22" clipPath={`url(#${id}-up)`} />
      <path d={area} fill="var(--bad)" opacity="0.22" clipPath={`url(#${id}-dn)`} />
      <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--axis)" strokeDasharray="3 3" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Ready-made strategies grouped by market view (bullish / bearish / sideways / big move),
 * each with a payoff preview and a one-sentence explanation. Picking one loads its legs.
 */
export default function StrategyGallery({ onPick, title = "What do you think NIFTY will do?", compact = false }: {
  onPick: (name: string) => void; title?: string; compact?: boolean;
}) {
  const [view, setView] = useState<View | "all">("all");
  const [all, setAll] = useState(false);
  const filtered = TEMPLATES.filter((t) => view === "all" || t.view === view);
  const LIMIT = compact ? 4 : 6;
  const list = !all ? filtered.slice(0, LIMIT) : filtered;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[14px] font-semibold">{title}</div>
        <div role="tablist" aria-label="Market view" className="flex flex-wrap gap-1 border-b border-[var(--line)]">
          {VIEWS.map((v) => {
            const on = view === v.id;
            return (
              <button key={v.id} type="button" role="tab" aria-selected={on} title={v.title} onClick={() => setView(v.id)}
                className={cn("relative -mb-px h-9 rounded-t-[8px] px-3.5 text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] after:absolute after:inset-x-3 after:bottom-0 after:h-[2.5px] after:rounded-full after:transition-colors", on ? "font-semibold text-[var(--ink)] after:bg-[var(--accent)]" : "font-medium text-[var(--ink-2)] after:bg-transparent hover:bg-[var(--hover)] hover:text-[var(--ink)]")}>
                {v.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        <AnimatePresence mode="popLayout" initial={false}>
        {list.map((t, i) => (
          <motion.button key={t.name} layout onClick={() => onPick(t.name)} title={t.hint}
            initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 320, damping: 30, delay: i * 0.025 }}
            whileTap={{ scale: 0.98 }}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-[6px] border bg-[var(--surface)] p-2 text-center transition-colors hover:border-[var(--accent)] ${t.naked ? "border-[var(--bad)]" : "border-[var(--line)]"}`}>
            <PayoffThumb legs={t.legs} className="!h-7 !w-14 shrink-0" />
            <span className="text-[12px] font-medium leading-tight">{t.name}</span>
            {t.naked && <Pill tone="bad">High risk</Pill>}
          </motion.button>
        ))}
        </AnimatePresence>
      </div>
      {filtered.length > LIMIT && (
        <button onClick={() => setAll((v) => !v)} className="mt-3 h-9 w-full rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[13px] font-medium transition-colors hover:bg-[var(--hover)]">
          {all ? "Show fewer ideas" : `Show all ${filtered.length} ideas`}
        </button>
      )}
      <p className="mt-2 text-[12px] text-[var(--ink-3)]">Pictures show the shape at expiry (green = profit, red = loss). Real numbers appear once the legs are priced.</p>
    </div>
  );
}
