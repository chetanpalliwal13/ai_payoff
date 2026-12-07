import { useEffect, useId, useState, type ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import type { DataStatus } from "../api";
import { Badge } from "@/components/shadcn/badge";
import { Button as ShButton } from "@/components/shadcn/button";
import { Switch } from "@/components/shadcn/switch";
import { cn } from "@/lib/utils";

export function Card({ children, className = "", bodyClassName = "", title, right }: { children: ReactNode; className?: string; bodyClassName?: string; title?: ReactNode; right?: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={cn("card", className)}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          {right}
        </header>
      )}
      <div className={`${title || right ? "px-4 pb-4" : "p-4"} ${bodyClassName}`}>{children}</div>
    </motion.section>
  );
}

type BtnKind = "primary" | "default" | "ghost" | "danger";
/** One button for the whole app: lit primary, quiet default/ghost, outlined danger. Optional icon + loading state. */
export function Button({ children, onClick, kind = "default", size = "md", disabled, loading, icon, title, className = "", type = "button" }: {
  children?: ReactNode; onClick?: () => void; kind?: BtnKind; size?: "sm" | "md" | "lg"; disabled?: boolean; loading?: boolean;
  icon?: ReactNode; title?: string; className?: string; type?: "button" | "submit";
}) {
  const variant = kind === "default" ? "outline" : kind === "ghost" ? "ghost" : "default";
  const sizes = { sm: "h-8 rounded-lg px-3 text-xs", md: "h-9 rounded-xl px-3.5 text-sm", lg: "h-11 rounded-xl px-5 text-base" };
  const looks: Record<BtnKind, string> = {
    primary: "btn-primary hover:bg-transparent",
    default: "bg-[var(--surface-2)]/60 shadow-sm hover:bg-[var(--surface-2)] hover:border-[var(--axis)]",
    ghost: "text-[var(--ink-2)] hover:text-[var(--ink)]",
    danger: "border-[var(--bad)] text-[var(--bad-ink)] bg-transparent hover:bg-[var(--bad-fill)]",
  };
  return (
    <ShButton type={type} title={title} disabled={disabled || loading} onClick={onClick} variant={variant}
      className={cn("gap-2 font-medium active:scale-[0.97]", sizes[size], looks[kind], className)}>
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
    <Badge variant="outline" title={s.hint} className={cn("gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold tracking-wide", className)}>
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
    neutral: "border-[var(--line)] text-[var(--ink-2)]",
    good: "border-[var(--good)] text-[var(--good-ink)]",
    bad: "border-[var(--bad)] text-[var(--bad-ink)] bg-[var(--bad-fill)]",
    warn: "border-[var(--warn)] text-[var(--warn-ink)]",
    accent: "border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]",
  };
  return <Badge variant="outline" title={title} className={cn("gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</Badge>;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-xs ${className}`}>
      <span className="font-medium text-[var(--ink-2)]">{label}</span>
      {children}
      {hint && <span className="text-xs text-[var(--ink-2)]">{hint}</span>}
    </label>
  );
}

export function NumberInput({ value, onChange, step = 1, min, max, prefix, suffix, className = "", allowEmpty, placeholder }: {
  value: number | null; onChange: (v: number | null) => void; step?: number; min?: number; max?: number;
  prefix?: string; suffix?: string; className?: string; allowEmpty?: boolean; placeholder?: string;
}) {
  return (
    <div className={cn("flex h-9 items-center rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/50 shadow-sm transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/25", className)}>
      {prefix && <span className="pl-2 text-sm text-[var(--ink-2)]">{prefix}</span>}
      <input
        type="number" inputMode="decimal" step={step} min={min} max={max}
        className="num h-full w-full border-0 bg-transparent px-2.5 text-sm outline-none focus-visible:outline-none"
        value={value ?? ""}
        placeholder={placeholder ?? (allowEmpty ? "no limit" : undefined)}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "") onChange(allowEmpty ? null : 0);
          else onChange(Number(v));
        }}
      />
      {suffix && <span className="pr-2 text-sm text-[var(--ink-2)]">{suffix}</span>}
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
      className={cn("rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-0.5", cols ? "grid w-full gap-0.5" : "inline-flex flex-wrap")}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)} role="radio" aria-checked={on} title={o.title}
            onClick={() => onChange(o.value)}
            className={`relative whitespace-nowrap rounded-[10px] ${size === "sm" ? "px-2 py-1 text-xs" : "px-3 py-1 text-sm"} font-medium transition-colors ${on ? "text-[var(--ink)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}
          >
            {on && <motion.span layoutId={id} transition={{ type: "spring", stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-[10px] bg-[var(--surface)] shadow-sm ring-1 ring-[var(--line)]" />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Selectable pill: quick views, expiry picks, filters. */
export function Chip({ on, onClick, title, children, className = "" }: { on?: boolean; onClick?: () => void; title?: string; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-pressed={on} title={title} onClick={onClick}
      className={cn("inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors active:scale-[0.97]",
        on ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--ink-2)] hover:border-[var(--ink-2)] hover:text-[var(--ink)]", className)}>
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
      <div className="text-xs font-medium uppercase tracking-wide text-[var(--ink-2)]">{label}</div>
      <div className={`num text-base font-semibold ${color}`}>{value}</div>
      {sub && <div className="text-xs text-[var(--ink-2)]">{sub}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-fill)] px-3 py-2 text-sm text-[var(--bad-ink)]">{children}</div>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--accent)]" aria-label="loading" />;
}

/** Friendly, full-width empty state: icon, headline, text, optional action. Fills its space so pages never look blank. */
export function EmptyState({ icon, title, children, action, className = "" }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={`card hero-bg flex flex-col items-center justify-center gap-3 px-6 py-14 text-center ${className}`}>
      <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-2xl text-white shadow-lg shadow-blue-900/20">{icon}</div>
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
      <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-xl text-[var(--accent)]">{icon}</div>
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

/** Consistent page title block: title, one-line purpose, optional right-hand actions. */
export function PageHeader({ title, hint, icon, actions }: { title: string; hint?: string; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        {icon && <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/20 [&>svg]:size-5">{icon}</span>}
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {hint && <p className="text-sm text-[var(--ink-2)]">{hint}</p>}
        </div>
      </div>
      {actions}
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
    <div className={cn("rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/50 px-3.5 py-2.5", className)}>
      <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-2)]">{label}</div>
      <div className={cn("num mt-0.5 text-lg font-semibold tracking-tight", color)}>{value}</div>
      {sub && <div className="text-xs text-[var(--ink-2)]">{sub}</div>}
    </div>
  );
}
