import { useId } from "react";
import { motion } from "framer-motion";
import { CountUp, spring, ease } from "../../lib/motion";
import type { Analysis } from "../../api";
import { fmtDate, inr, inrShort } from "../../lib/format";
import { cn } from "@/lib/utils";

/** Expiry payoff shape from the real priced legs (before costs): green above zero, red below. */
export function PayoffSpark({ a, className = "" }: { a: Analysis; className?: string }) {
  const id = useId();
  const W = 220, H = 56, PAD = 5, N = 64;
  const lo = a.reference_spot * 0.92, hi = a.reference_spot * 1.08;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const x = lo + ((hi - lo) * i) / N;
    const y = a.legs.reduce((s, l) => {
      const intr = Math.max(l.right === "C" ? x - l.strike : l.strike - x, 0);
      return s + (l.side === "BUY" ? 1 : -1) * l.quantity * (intr - l.entry_price);
    }, 0);
    return { x, y };
  });
  const ys = pts.map((p) => p.y);
  const yMin = Math.min(...ys, 0), yMax = Math.max(...ys, 0), span = yMax - yMin || 1;
  const X = (x: number) => ((x - lo) / (hi - lo)) * W;
  const Y = (y: number) => PAD + ((yMax - y) / span) * (H - 2 * PAD);
  const zero = Y(0);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const area = `${line} L${W},${zero.toFixed(1)} L0,${zero.toFixed(1)} Z`;
  const rx0 = X(a.range.low), rx1 = X(a.range.high);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn("h-14 w-full", className)} role="img" aria-label="Payoff shape at expiry">
      <defs>
        <clipPath id={`${id}u`}><rect x="0" y="0" width={W} height={zero} /></clipPath>
        <clipPath id={`${id}d`}><rect x="0" y={zero} width={W} height={H - zero} /></clipPath>
      </defs>
      <rect x={rx0} y="0" width={Math.max(rx1 - rx0, 0)} height={H} fill="var(--accent)" opacity="0.07" />
      <path d={area} fill="var(--good)" opacity="0.22" clipPath={`url(#${id}u)`} />
      <path d={area} fill="var(--bad)" opacity="0.22" clipPath={`url(#${id}d)`} />
      <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--axis)" strokeDasharray="3 3" />
      <motion.path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease }} />
    </svg>
  );
}

interface Props {
  rank: number; featured?: boolean; a: Analysis | null; title: string; emptyReason?: string | null; best?: boolean; selected?: boolean; onClick?: () => void;
}

const signed = (n: number) => (n > 0 ? "+" : "") + inr(n);

/** One ranked strategy: rank/risk line, title, payoff shape, one hero number, three-figure footer. */
export default function StrategyCard({ rank, featured, a, title, emptyReason, best, selected, onClick }: Props) {
  if (!a) {
    return (
      <div className="flex h-full flex-col gap-1 rounded-[14px] border border-dashed border-[var(--line)] p-5">
        <div className="t-body font-medium">{title}</div>
        <p className="t-caption leading-relaxed">{emptyReason}</p>
      </div>
    );
  }
  const loss = a.max_loss_unlimited ? "Unlimited" : a.max_loss === null ? "—" : inrShort(a.max_loss);
  const lossFull = a.max_loss_unlimited ? "Unlimited loss" : a.max_loss === null ? "" : inr(a.max_loss);
  const ok = a.min_profit_in_range >= 0;
  return (
    <motion.button onClick={onClick} aria-pressed={selected} whileHover={{ y: -4 }} whileTap={{ scale: 0.985 }} transition={spring}
      className={cn("card card-lift flex h-full w-full min-w-0 flex-col gap-4 p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
        selected && "outline outline-2 outline-[var(--accent)]",
        featured && "lg:grid lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10 lg:p-7")}>
      <div className="flex flex-col gap-1">
        <div className="t-caption flex items-center justify-between gap-2">
          <span className="num min-w-0">#{rank}{best && <span className="ml-2 font-medium text-[var(--good-ink)]">Best on risk</span>}</span>
          <span className={cn("shrink-0 font-medium", a.naked && "text-[var(--bad-ink)]")}>{a.naked ? "High risk" : "Defined risk"}</span>
        </div>
        <div className="t-title break-words">{a.name}</div>
        <div className="t-caption num">{a.expiries.map(fmtDate).join(" · ")} · {a.legs.length} legs</div>
      </div>
      <div className={cn(featured && "lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:flex lg:items-center")}><PayoffSpark a={a} className={featured ? "h-24 lg:h-44" : "h-16"} /></div>
      <div className="flex flex-col gap-0.5">
        <div className="t-caption">Min profit in range</div>
        <div className={cn(featured ? "t-hero" : "t-display", "num", ok ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}><CountUp value={a.min_profit_in_range} format={signed} /></div>
      </div>
      <dl className="num mt-auto grid grid-cols-3 gap-x-4 border-t border-[var(--line)] pt-3">
        <div title={lossFull}><dt className="t-caption">Max loss</dt><dd className="t-body whitespace-nowrap font-medium">{loss}</dd></div>
        <div title={inr(a.margin.estimate)}><dt className="t-caption">Margin</dt><dd className="t-body whitespace-nowrap font-medium">{inrShort(a.margin.estimate)}</dd></div>
        <div><dt className="t-caption">Return</dt><dd className="t-body whitespace-nowrap font-medium">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</dd></div>
      </dl>
    </motion.button>
  );
}
