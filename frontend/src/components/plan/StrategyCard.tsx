import { useId } from "react";
import { Star } from "lucide-react";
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
      <rect x={rx0} y="0" width={Math.max(rx1 - rx0, 0)} height={H} fill="var(--accent)" opacity="0.08" />
      <path d={area} fill="var(--good)" opacity="0.28" clipPath={`url(#${id}u)`} />
      <path d={area} fill="var(--bad)" opacity="0.28" clipPath={`url(#${id}d)`} />
      <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--axis)" strokeDasharray="3 3" />
      <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface Props {
  rank: number; a: Analysis | null; title: string; emptyReason?: string | null; best?: boolean; selected?: boolean; onClick?: () => void;
}

/** One ranked strategy as a card: shape, headline number, the two risk numbers. */
export default function StrategyCard({ rank, a, title, emptyReason, best, selected, onClick }: Props) {
  if (!a) {
    return (
      <div className="flex min-h-[15rem] flex-col gap-2 rounded-2xl border border-dashed border-[var(--line)] p-4">
        <span className="flex size-6 items-center justify-center rounded-full bg-[var(--surface-2)] text-xs font-bold text-[var(--ink-2)]">{rank}</span>
        <div className="text-sm font-semibold">{title}</div>
        <p className="text-xs leading-relaxed text-[var(--ink-2)]">{emptyReason}</p>
      </div>
    );
  }
  const loss = a.max_loss_unlimited ? "Unlimited" : a.max_loss === null ? "—" : inr(a.max_loss);
  return (
    <button onClick={onClick} aria-pressed={selected}
      className={cn("group relative flex min-w-0 flex-col gap-3 rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5",
        selected ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent),0_18px_40px_-22px_var(--accent)]" : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--axis)]")}>
      <div className="flex items-center justify-between gap-2">
        <span className={cn("flex size-6 items-center justify-center rounded-full text-xs font-bold", a.naked ? "bg-[var(--bad)] text-white" : "bg-[var(--surface-2)] text-[var(--ink)]")}>{rank}</span>
        {best && <span className="flex items-center gap-1 rounded-full bg-[var(--good-fill)] px-2 py-0.5 text-[11px] font-semibold text-[var(--good-ink)]"><Star className="size-3 fill-current" /> Best on risk</span>}
        {a.naked && <span className="rounded-full bg-[var(--bad-fill)] px-2 py-0.5 text-[11px] font-semibold text-[var(--bad-ink)]">High risk</span>}
        {!best && !a.naked && <span className="text-[11px] text-[var(--ink-2)]">Defined risk</span>}
      </div>
      <div className="min-w-0">
        <div className="truncate text-[15px] font-semibold tracking-tight">{a.name}</div>
        <div className="num truncate text-xs text-[var(--ink-2)]">{a.expiries.map(fmtDate).join(" · ")} · {a.legs.length} legs</div>
      </div>
      <PayoffSpark a={a} />
      <div>
        <div className="text-[11px] text-[var(--ink-2)]">Min profit in range</div>
        <div className={cn("num-hero text-2xl font-semibold", a.min_profit_in_range >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(a.min_profit_in_range)}</div>
      </div>
      <div className="num grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2 text-xs">
        <div><div className="text-[var(--ink-2)]">Max loss</div><div className="font-medium text-[var(--bad-ink)]">{loss}</div></div>
        <div><div className="text-[var(--ink-2)]">Margin</div><div className="font-medium">{inr(a.margin.estimate)}</div></div>
      </div>
    </button>
  );
}
