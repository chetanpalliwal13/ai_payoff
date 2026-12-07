import { useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Segmented } from "./ui";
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
  const LIMIT = 4;
  const list = compact && !all ? filtered.slice(0, LIMIT) : filtered;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-base font-semibold">{title}</div>
        <Segmented size="sm" value={view} onChange={setView} options={VIEWS.map((v) => ({ value: v.id, label: v.label, title: v.title }))} />
      </div>
      <div className={`grid gap-3 ${compact ? "grid-cols-1 sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"}`}>
        <AnimatePresence mode="popLayout" initial={false}>
        {list.map((t, i) => (
          <motion.button key={t.name} layout onClick={() => onPick(t.name)}
            initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 320, damping: 30, delay: i * 0.025 }}
            whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }}
            className={`card flex items-center gap-3 p-3 text-left transition-colors hover:border-[var(--accent)] hover:shadow-lg ${t.naked ? "border-[var(--bad)]" : ""}`}>
            <PayoffThumb legs={t.legs} className="shrink-0 rounded-lg bg-[var(--surface-2)]" />
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                {t.name}
                {t.naked && <span className="rounded border border-[var(--bad)] px-1 text-[10px] font-bold text-[var(--bad-ink)]">HIGH RISK</span>}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-[var(--ink-2)]">{t.hint}</span>
            </span>
          </motion.button>
        ))}
        </AnimatePresence>
      </div>
      {compact && filtered.length > LIMIT && (
        <button onClick={() => setAll((v) => !v)} className="mt-3 h-9 w-full rounded-[10px] bg-[var(--surface-2)] text-[13px] font-medium transition-colors hover:bg-[var(--line)]">
          {all ? "Show fewer ideas" : `Show all ${filtered.length} ideas`}
        </button>
      )}
      <p className="mt-2 text-xs text-[var(--ink-2)]">Pictures show the shape at expiry (green = profit, red = loss). Real numbers appear once the legs are priced.</p>
    </div>
  );
}
