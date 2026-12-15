import { useEffect, useId, useState, type ReactNode } from "react";
import { spring } from "../lib/motion";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import type { DataStatus } from "../api";
import { Badge } from "@/components/shadcn/badge";
import { Button as ShButton } from "@/components/shadcn/button";
import { Switch } from "@/components/shadcn/switch";
import { cn } from "@/lib/utils";

export function Card({ children, className = "", bodyClassName = "", title, right, subtitle, icon, tone = "accent" }: { children: ReactNode; className?: string; bodyClassName?: string; title?: ReactNode; right?: ReactNode; subtitle?: ReactNode; icon?: ReactNode; tone?: keyof typeof HEADER_TILE }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={cn("card", className)}>
      {(title || right) && (
        <header className="flex items-center gap-3 border-b border-[var(--line-soft)] px-4 py-3">
          {icon && <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-[10px] text-[18px]", HEADER_TILE[tone])}>{icon}</span>}
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-semibold tracking-[-0.005em]">{title}</h2>
            {subtitle && <div className="text-[12.5px] text-[var(--ink-3)]">{subtitle}</div>}
          </div>
          {right && <div className="ml-auto flex shrink-0 items-center gap-2">{right}</div>}
        </header>
      )}
      <div className={cn(bodyClassName.includes("p-0") ? "" : (title || right) ? "px-4 pb-4 pt-3.5" : "p-4", bodyClassName)}>{children}</div>
    </motion.section>
  );
}

type BtnKind = "primary" | "default" | "ghost" | "danger" | "outline";
/** One button for the whole app: lit primary, quiet default/ghost, outlined danger. Optional icon + loading state. */
export function Button({ children, onClick, kind = "default", size = "md", disabled, loading, icon, title, className = "", type = "button" }: {
  children?: ReactNode; onClick?: () => void; kind?: BtnKind; size?: "sm" | "md" | "lg"; disabled?: boolean; loading?: boolean;
  icon?: ReactNode; title?: string; className?: string; type?: "button" | "submit";
}) {
  const variant = kind === "default" || kind === "outline" ? "outline" : kind === "ghost" ? "ghost" : "default";
  const sizes = { sm: "h-8 rounded-[8px] px-3 text-[13px]", md: "h-9 rounded-[8px] px-4 text-[13.5px]", lg: "h-10 rounded-[8px] px-5 text-[14px]" };
  const looks: Record<BtnKind, string> = {
    primary: "btn-primary",
    outline: "border border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)] shadow-none hover:bg-[var(--accent-soft)]",
    default: "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-none hover:bg-[var(--hover)]",
    ghost: "text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
    danger: "border-[var(--bad)] text-[var(--bad-ink)] bg-transparent hover:bg-[var(--bad-fill)]",
  };
  return (
    <ShButton type={type} title={title} disabled={disabled || loading} onClick={onClick} variant={variant}
      className={cn("gap-2 font-medium active:scale-[0.98]", sizes[size], looks[kind], className)}>
      {loading ? <Spinner /> : icon}
      {children}
    </ShButton>
  );
}

const STATUS_STYLE: Record<string, { label: string; dot: string; hint: string }> = {
  LIVE: { label: "LIVE", dot: "var(--good)", hint: "Real-time broker data" },
  DELAYED: { label: "DELAYED", dot: "var(--warn)", hint: "Delayed data (no real-time subscription). Indicative only." },
  FROZEN: { label: "FROZEN", dot: "var(--warn)", hint: "Last available values (market closed). Indicative only." },
  STALE: { label: "STALE", dot: "var(--bad)", hint: "No update within the freshness window" },
  REPLAY: { label: "REPLAY", dot: "var(--series-4)", hint: "Recorded snapshot played back" },
  MOCK: { label: "MOCK", dot: "var(--series-4)", hint: "Synthetic data for testing. Not market prices." },
  UNAVAILABLE: { label: "NO DATA", dot: "var(--bad)", hint: "No data available" },
};

/** Status is always icon/dot + text, never colour alone. */
export function DataBadge({ status, className = "" }: { status: DataStatus | string | null | undefined; className?: string }) {
  const s = STATUS_STYLE[status ?? "UNAVAILABLE"] ?? { label: String(status), dot: "var(--ink-2)", hint: "" };
  return (
    <Badge variant="outline" title={s.hint} className={cn("gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold", className)}>
      <span className="relative inline-flex h-2 w-2">
        {s.label === "LIVE" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: s.dot }} aria-hidden />}
        <span className="relative inline-block h-2 w-2 rounded-full" style={{ background: s.dot }} aria-hidden />
      </span>
      {s.label}
    </Badge>
  );
}

export function Pill({ children, tone = "neutral", title }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "warn" | "accent"; title?: string }) {
  const tones: Record<string, string> = {
    neutral: "bg-[var(--sunken)] text-[var(--ink-2)]",
    good: "bg-[var(--good-soft)] text-[var(--good-ink)]",
    bad: "bg-[var(--bad-soft)] text-[var(--bad-ink)]",
    warn: "bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-[var(--warn-ink)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
  };
  return <Badge variant="outline" title={title} className={cn("gap-1 rounded-[4px] border-transparent px-1.5 py-0.5 text-[11.5px] font-semibold", tones[tone])}>{children}</Badge>;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-[13.5px] font-semibold text-[var(--ink)]">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-[var(--ink-3)]">{hint}</span>}
    </label>
  );
}

export function NumberInput({ value, onChange, step = 1, min, max, prefix, suffix, className = "", allowEmpty, placeholder }: {
  value: number | null; onChange: (v: number | null) => void; step?: number; min?: number; max?: number;
  prefix?: string; suffix?: string; className?: string; allowEmpty?: boolean; placeholder?: string;
}) {
  return (
    <div className={cn("flex h-9 items-center overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--surface)] transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/30", className)}>
      {prefix && <span className="pl-2.5 text-[13px] text-[var(--ink-3)]">{prefix}</span>}
      <input
        type="number" inputMode="decimal" step={step} min={min} max={max}
        className="num h-full w-full min-w-0 border-0 bg-transparent px-2.5 text-[13.5px] outline-none focus-visible:outline-none"
        value={value ?? ""}
        placeholder={placeholder ?? (allowEmpty ? "no limit" : undefined)}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "") onChange(allowEmpty ? null : 0);
          else onChange(Number(v));
        }}
      />
      {suffix && <span className="pr-2.5 text-[13px] text-[var(--ink-3)]">{suffix}</span>}
    </div>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange, size = "md", cols }: {
  options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; size?: "sm" | "md";
  /** equal-width grid with this many columns (fills the container); omit for an inline group */
  cols?: number;
}) {
  const id = useId();
  return (
    <div role="radiogroup" style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}
      className={cn("gap-1", cols ? "grid w-full" : "inline-flex flex-wrap")}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} role="radio" aria-checked={on} title={o.title} onClick={() => onChange(o.value)}
            className={cn("relative whitespace-nowrap rounded-full font-medium transition-colors", size === "sm" ? "h-7 px-3 text-[12.5px]" : "h-8 px-3.5 text-[13px]",
              on ? "text-[var(--accent-ink)]" : "text-[var(--ink-2)] hover:bg-[var(--hover)]")}>
            {on && <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-full bg-[var(--accent)]" />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Selectable pill: quick views, expiry picks, filters. */
export function Chip({ on, onClick, title, children, className = "", icon }: { on?: boolean; onClick?: () => void; title?: string; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} title={title} onClick={onClick}
      className={cn("inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-medium transition-colors",
        on ? "border border-transparent bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent)_92%,white),var(--accent))] text-[var(--accent-ink)] shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_1px_2px_rgba(47,111,237,.3)]" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] shadow-[0_1px_1px_rgba(15,23,42,.04)] hover:border-[color-mix(in_srgb,var(--accent)_40%,var(--line))] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]", className)}>
      {icon}
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }) {
  const color = tone === "good" ? "text-[var(--good-ink)]" : tone === "bad" ? "text-[var(--bad-ink)]" : "";
  return (
    <div className="min-w-0">
      <div className="text-[12.5px] font-medium text-[var(--ink-3)]">{label}</div>
      <div className={`num text-[18px] font-semibold ${color}`}>{value}</div>
      {sub && <div className="text-[12px] text-[var(--ink-3)]">{sub}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div role="alert" className="rounded-[6px] border border-[var(--bad)] bg-[var(--bad-fill)] px-3 py-2 text-sm text-[var(--bad-ink)]">{children}</div>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--accent)]" aria-label="loading" />;
}

/** Friendly, full-width empty state: icon, headline, text, optional action. Fills its space so pages never look blank. */
export function EmptyState({ icon, title, children, action, className = "" }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={`card hero-bg flex flex-col items-center justify-center gap-3 px-6 py-14 text-center ${className}`}>
      <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-[6px] text-2xl text-white">{icon}</div>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {children && <p className="max-w-xl text-base leading-relaxed text-[var(--ink-2)]">{children}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </motion.section>
  );
}

/** Small icon + title + text tile used in "what you will get" grids. */
export function FeatureTile({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="card flex flex-col gap-1.5 p-5">
      <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-md bg-[var(--accent-soft)] text-xl text-[var(--accent)]">{icon}</div>
      <div className="text-base font-semibold">{title}</div>
      <div className="text-sm leading-relaxed text-[var(--ink-2)]">{children}</div>
    </div>
  );
}

/** Number that counts up to its value (skipped when the user prefers reduced motion). */
export function CountUp({ value, format = (n: number) => Math.round(n).toLocaleString("en-IN"), className = "" }: {
  value: number; format?: (n: number) => string; className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const [text, setText] = useState(() => format(value));
  useEffect(() => {
    if (reduce) { setText(format(value)); return; }
    const stop = animate(mv, value, { duration: 0.8, ease: "easeOut" });
    const off = mv.on("change", (v) => setText(format(v)));
    return () => { stop.stop(); off(); };
  }, [value, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className={`num ${className}`}>{text}</span>;
}

const HEADER_TILE = {
  accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
  good: "bg-[var(--good-soft)] text-[var(--good-ink)]",
  bad: "bg-[var(--bad-soft)] text-[var(--bad-ink)]",
  warn: "bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn-ink)]",
} as const;

/**
 * Rich page header: tinted icon tile, title, one-line purpose, optional stat chips and right-hand actions.
 * Enters with a short stagger (icon pops, text rises); plain under reduced motion.
 */
export function PageHeader({ title, hint, icon, tone = "accent", stats, actions, className }: {
  title: string; hint?: ReactNode; icon?: ReactNode; tone?: keyof typeof HEADER_TILE;
  stats?: { label: string; value: ReactNode }[]; actions?: ReactNode; className?: string;
}) {
  const reduce = useReducedMotion();
  const rise = (delay: number) => reduce ? {} : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const, delay } };
  return (
    <div className={cn("relative overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,.04)]", className)}>
      {/* soft accent wash from the icon side, gone before the actions */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(100deg,color-mix(in_srgb,var(--accent)_7%,transparent),transparent_55%)]" />
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3">
        {icon && (
          <motion.span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-[10px] text-[22px]", HEADER_TILE[tone])}
            initial={reduce ? false : { opacity: 0, scale: 0.6, rotate: -8 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={spring}>
            {icon}
          </motion.span>
        )}
        <div className="min-w-0 flex-1 basis-64">
          <motion.h1 className="text-[22px] font-semibold leading-tight tracking-tight [text-wrap:balance]" {...rise(0.04)}>{title}</motion.h1>
          {hint && <motion.p className="mt-0.5 text-[14px] text-[var(--ink-3)] [text-wrap:pretty]" {...rise(0.1)}>{hint}</motion.p>}
        </div>
        {stats && stats.length > 0 && (
          <motion.dl className="flex flex-wrap items-stretch gap-2" {...rise(0.14)}>
            {stats.map((s) => (
              <div key={s.label} className="rounded-[8px] bg-[var(--sunken)] px-3 py-1.5">
                <dt className="text-[12px] text-[var(--ink-3)]">{s.label}</dt>
                <dd className="num text-[15px] font-semibold">{s.value}</dd>
              </div>
            ))}
          </motion.dl>
        )}
        {actions && <motion.div className="ml-auto flex flex-wrap items-center gap-2" {...rise(0.18)}>{actions}</motion.div>}
      </div>
    </div>
  );
}

/** Keyboard hint chip. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

/** Compact metric tile for KPI strips. */
export function KpiTile({ label, value, sub, tone, className = "" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad"; className?: string }) {
  const color = tone === "good" ? "text-[var(--good-ink)]" : tone === "bad" ? "text-[var(--bad-ink)]" : "";
  return (
    <div className={cn("px-4 py-3", className)}>
      <div className="text-[13px] text-[var(--ink-3)]">{label}</div>
      <div className={cn("num mt-0.5 text-[13px] font-semibold", color)}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">{sub}</div>}
    </div>
  );
}

const STRIP_COLS: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5", 6: "md:grid-cols-6" };
/** One bordered row of KPI cells separated by hairlines. */
export function KpiStrip({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }[] }) {
  return (
    <div className={cn("grid grid-cols-2 overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--surface)]", STRIP_COLS[items.length] ?? "md:grid-cols-4")}>
      {items.map((it, i) => (
        <KpiTile key={i} {...it} className="border-r border-[var(--line-soft)] last:border-r-0" />
      ))}
    </div>
  );
}

/** Square buy/sell letter badge for leg rows. */
export function SideBadge({ buy }: { buy: boolean }) {
  return (
    <span title={buy ? "Buy" : "Sell"} className={cn("inline-grid size-5 shrink-0 place-items-center rounded-[4px] text-[12px] font-bold leading-none",
      buy ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>{buy ? "B" : "S"}</span>
  );
}

const GRID_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5", 6: "grid-cols-6" };
/** Label / value rows in a grid (Sensibull-style stats block). */
export function StatGrid({ items, cols = 3 }: { items: { label: ReactNode; value: ReactNode; tone?: "good" | "bad"; hint?: string }[]; cols?: number }) {
  return (
    <div className={cn("grid gap-x-8 gap-y-2.5", GRID_COLS[cols] ?? "grid-cols-3")}>
      {items.map((it, i) => {
        const color = it.tone === "good" ? "text-[var(--good-ink)]" : it.tone === "bad" ? "text-[var(--bad-ink)]" : "";
        return (
          <div key={i} className="flex items-baseline justify-between gap-3 text-[13px]" title={it.hint}>
            <span className="text-[var(--ink-2)]">{it.label}{it.hint && <span aria-hidden className="ml-1 text-[12px] text-[var(--ink-3)]">ⓘ</span>}</span>
            <span className={cn("num font-semibold", color)}>{it.value}</span>
          </div>
        );
      })}
    </div>
  );
}
