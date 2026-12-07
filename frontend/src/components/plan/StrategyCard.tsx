import { useId } from "react";
import { Check, Star } from "lucide-react";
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
      <div className="flex min-h-[19rem] flex-col gap-2 rounded-2xl bg-[var(--surface)] p-4 opacity-70">
        <span className="flex size-6 items-center justify-center rounded-full bg-[var(--surface-2)] text-xs font-semibold text-[var(--ink-2)]">{rank}</span>
        <div className="text-sm font-semibold">{title}</div>
        <p className="text-xs leading-relaxed text-[var(--ink-2)]">{emptyReason}</p>
      </div>
    );
  }
  const loss = a.max_loss_unlimited ? "Unlimited" : a.max_loss === null ? "—" : inr(a.max_loss);
  const ok = a.min_profit_in_range >= 0;
  return (
    <button onClick={onClick} aria-pressed={selected}
      className={cn("group relative flex min-h-[19rem] min-w-0 flex-col overflow-hidden rounded-2xl text-left transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
        selected ? "bg-[var(--surface)] shadow-lg ring-2 ring-[var(--ink)]" : "bg-[var(--surface)] ring-1 ring-[var(--line)] hover:bg-[var(--surface-2)]")}>
      <div className={cn("flex items-center justify-between gap-2 px-4 py-1.5 text-[11px] font-semibold", best ? "bg-[var(--good-fill)] text-[var(--good-ink)]" : "bg-[var(--surface-2)] text-[var(--ink-2)]")}>
        <span className="flex items-center gap-1">{best ? <><Star className="size-3 fill-current" /> Best on risk</> : `Strategy ${rank}`}</span>
        {selected && <span className="flex items-center gap-1 text-[var(--ink)]"><Check className="size-3" /> Open below</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="break-words text-base font-semibold leading-snug tracking-tight">{a.name}</div>
            <div className="num mt-0.5 text-xs text-[var(--ink-2)]">{a.expiries.map(fmtDate).join(" · ")} · {a.legs.length} legs</div>
          </div>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", a.naked ? "bg-[var(--bad-fill)] text-[var(--bad-ink)]" : "bg-[var(--good-fill)] text-[var(--good-ink)]")}>{a.naked ? "High risk" : "Defined risk"}</span>
        </div>
        <PayoffSpark a={a} className="h-20" />
        <div>
          <div className="text-[11px] text-[var(--ink-2)]">Min profit in range</div>
          <div className={cn("num-hero text-2xl font-semibold", ok ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(a.min_profit_in_range)}</div>
        </div>
        <dl className="num mt-auto grid grid-cols-3 gap-2 border-t border-[var(--line)] pt-3 text-xs">
          <div><dt className="text-[var(--ink-2)]">Max loss</dt><dd className="font-medium text-[var(--bad-ink)]">{loss}</dd></div>
          <div><dt className="text-[var(--ink-2)]">Margin</dt><dd className="font-medium">{inr(a.margin.estimate)}</dd></div>
          <div><dt className="text-[var(--ink-2)]">Return</dt><dd className="font-medium">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</dd></div>
        </dl>
      </div>
    </button>
  );
}
