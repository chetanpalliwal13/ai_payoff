import { useId } from "react";
import type { Analysis } from "../../api";
import { fmtDate, inr } from "../../lib/format";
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
      <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface Props {
  rank: number; a: Analysis | null; title: string; emptyReason?: string | null; best?: boolean; selected?: boolean; onClick?: () => void;
}

/** One ranked strategy: title and risk pill, payoff shape, one headline number, three-item footer. */
export default function StrategyCard({ rank, a, title, emptyReason, best, selected, onClick }: Props) {
  if (!a) {
    return (
      <div className="flex flex-col gap-1 rounded-2xl border border-dashed border-[var(--line)] p-4">
        <div className="text-sm font-medium">{title}</div>
        <p className="text-xs leading-relaxed text-[var(--ink-2)]">{emptyReason}</p>
      </div>
    );
  }
  const loss = a.max_loss_unlimited ? "Unlimited" : a.max_loss === null ? "—" : inr(a.max_loss);
  const ok = a.min_profit_in_range >= 0;
  return (
    <button onClick={onClick} aria-pressed={selected}
      className={cn("flex h-full min-w-0 flex-col gap-4 rounded-2xl bg-[var(--surface)] p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
        selected ? "outline outline-2 outline-[var(--ink)]" : "outline outline-1 outline-[var(--line)] hover:bg-[var(--surface-2)]")}>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-2)]">
          <span className="num">{rank}{best && <span className="ml-2 font-medium text-[var(--good-ink)]">Best on risk</span>}</span>
          <span className={cn("font-medium", a.naked ? "text-[var(--bad-ink)]" : "text-[var(--ink-2)]")}>{a.naked ? "High risk" : "Defined risk"}</span>
        </div>
        <div>
          <div className="break-words text-base font-semibold leading-snug">{a.name}</div>
          <div className="num mt-0.5 text-xs text-[var(--ink-2)]">{a.expiries.map(fmtDate).join(" · ")} · {a.legs.length} legs</div>
        </div>
      </div>
      <PayoffSpark a={a} className="h-16" />
      <div>
        <div className="text-xs text-[var(--ink-2)]">Min profit in range</div>
        <div className={cn("num-hero text-[28px] font-semibold leading-tight", ok ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(a.min_profit_in_range)}</div>
      </div>
      <dl className="num mt-auto flex flex-wrap justify-between gap-x-4 gap-y-2 border-t border-[var(--line)] pt-3 text-[13px]">
        <div><dt className="text-xs text-[var(--ink-2)]">Max loss</dt><dd className="font-medium text-[var(--bad-ink)]">{loss}</dd></div>
        <div><dt className="text-xs text-[var(--ink-2)]">Margin</dt><dd className="font-medium">{inr(a.margin.estimate)}</dd></div>
        <div><dt className="text-xs text-[var(--ink-2)]">Return</dt><dd className="font-medium">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</dd></div>
      </dl>
    </button>
  );
}
