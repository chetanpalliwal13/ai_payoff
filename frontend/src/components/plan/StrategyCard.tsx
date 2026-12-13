import { useId } from "react";
import { motion } from "framer-motion";
import { CaretRight, ShieldCheck, Trophy, Warning } from "@phosphor-icons/react";
import { CountUp, spring, ease } from "../../lib/motion";
import type { Analysis } from "../../api";
import { fmtDate, inr, inrShort } from "../../lib/format";
import { cn } from "@/lib/utils";
import { Pill } from "../ui";


/** Expiry payoff shape from the real priced legs (before costs): green above zero, red below. */
export function PayoffSpark({ a, className = "" }: { a: Analysis; className?: string }) {
  const id = useId();
  const W = 220, H = 56, PAD = 5, N = 64;
  const lo = a.reference_spot * 0.92, hi = a.reference_spot * 1.08;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const x = lo + ((hi - lo) * i) / N;
    const y = a.legs.reduce((s, l) => {
      const intr = l.right === "F" ? x : Math.max(l.right === "C" ? x - l.strike : l.strike - x, 0);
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
      <div className="flex h-full flex-col gap-1 rounded-[6px] border border-dashed border-[var(--line)] p-4">
        <div className="text-[14px] font-semibold">{title}</div>
        <p className="text-[12.5px] leading-relaxed text-[var(--ink-3)]">{emptyReason}</p>
      </div>
    );
  }
  const loss = a.max_loss_unlimited ? "Unlimited" : a.max_loss === null ? "—" : inrShort(a.max_loss);
  const lossFull = a.max_loss_unlimited ? "Unlimited loss" : a.max_loss === null ? "" : inr(a.max_loss);
  const ok = a.min_profit_in_range >= 0;
  const maxProfit = a.max_profit_unlimited ? "Unlimited" : a.max_profit === null ? "—" : inrShort(a.max_profit);
  const be = a.breakevens.length ? a.breakevens.map((b) => Math.round(b.level).toLocaleString("en-IN")).join(", ") : "—";
  const stats: { label: string; value: string; title?: string; tone?: "good" | "bad" }[] = [
    { label: "Max profit", value: maxProfit, tone: "good" },
    { label: "Max loss", value: loss, title: lossFull, tone: "bad" },
    { label: a.breakevens.length > 1 ? "Breakevens" : "Breakeven", value: be },
    { label: "Margin", value: inrShort(a.margin.estimate), title: inr(a.margin.estimate) },
    { label: "Return", value: a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%` },
  ];
  const rankTone = best ? "var(--good)" : "var(--accent)";
  return (
    <motion.button onClick={onClick} aria-pressed={selected} whileTap={{ scale: 0.995 }} transition={spring}
      className={cn("card card-hover flex h-full w-full min-w-0 flex-col gap-3.5 p-4 text-left transition-[border-color,box-shadow] hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]",
        best && "border-[color-mix(in_srgb,var(--good)_45%,var(--line))]",
        selected && "!border-[var(--accent)] ring-2 ring-[color-mix(in_srgb,var(--accent)_25%,transparent)]",
        featured && "lg:grid lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8 lg:p-5")}>
      <div className="flex items-start gap-3">
        <span style={{ background: `color-mix(in srgb, ${rankTone} 14%, transparent)`, color: rankTone }}
          className="num grid size-9 shrink-0 place-items-center rounded-lg text-[15px] font-bold">{best ? <Trophy weight="fill" className="size-[18px]" /> : `#${rank}`}</span>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[15px] font-semibold leading-tight break-words">{a.name}</span>
            {best && <Pill tone="good">Best on risk</Pill>}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--ink-3)]">
            <span className={cn("inline-flex items-center gap-1 font-medium", a.naked ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]")}>
              {a.naked ? <Warning weight="fill" className="size-3.5" /> : <ShieldCheck weight="fill" className="size-3.5" />}{a.naked ? "High risk" : "Defined risk"}
            </span>
            <span className="num">{a.expiries.map(fmtDate).join(", ")}, {a.legs.length} legs</span>
          </div>
        </div>
      </div>
      <div className={cn("rounded-lg bg-[var(--sunken)] px-2 py-1", featured && "lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:flex lg:items-center lg:px-4 lg:py-3")}><PayoffSpark a={a} className={featured ? "h-24 lg:h-44" : "h-16"} /></div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="text-[12px] text-[var(--ink-3)]">Min profit in range</div>
          <div className={cn(featured ? "text-[30px]" : "text-[22px]", "num font-semibold leading-none", ok ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}><CountUp value={a.min_profit_in_range} format={signed} /></div>
        </div>
        <CaretRight weight="bold" className="mb-1 size-4 shrink-0 text-[var(--ink-3)]" />
      </div>
      <dl className="num mt-auto grid grid-cols-2 gap-2 border-t border-[var(--line-soft)] pt-3 sm:grid-cols-3">
        {stats.map((x) => (
          <div key={x.label} title={x.title} className={cn("min-w-0 rounded-lg px-2.5 py-1.5",
            x.tone === "good" ? "bg-[var(--good-soft)]" : x.tone === "bad" ? "bg-[var(--bad-soft)]" : "bg-[var(--sunken)]")}>
            <dt className="text-[11.5px] text-[var(--ink-3)]">{x.label}</dt>
            <dd className={cn("text-[14px] font-semibold break-words", x.tone === "good" && "text-[var(--good-ink)]", x.tone === "bad" && "text-[var(--bad-ink)]")}>{x.value}</dd>
          </div>
        ))}
      </dl>
    </motion.button>
  );
}
