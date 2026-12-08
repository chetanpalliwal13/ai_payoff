import { useEffect, useId, useState, type ReactNode } from "react";
import { spring } from "../lib/motion";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import type { DataStatus } from "../api";
import { Badge } from "@/components/shadcn/badge";
import { Button as ShButton } from "@/components/shadcn/button";
import { Switch } from "@/components/shadcn/switch";
import { cn } from "@/lib/utils";

export function Card({ children, className = "", bodyClassName = "", title, right, subtitle }: { children: ReactNode; className?: string; bodyClassName?: string; title?: ReactNode; right?: ReactNode; subtitle?: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={cn("card", className)}>
      {(title || right) && (
        <header className="flex items-center gap-3 border-b border-[var(--line-soft)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
            {subtitle && <div className="text-[13px] text-[var(--ink-3)]">{subtitle}</div>}
          </div>
          {right && <div className="ml-auto flex shrink-0 items-center gap-2">{right}</div>}
        </header>
      )}
      <div className={cn(bodyClassName.includes("p-0") ? "" : "p-5", bodyClassName)}>{children}</div>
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
  const sizes = { sm: "h-8 rounded-[8px] px-3 text-[13px]", md: "h-9 rounded-[8px] px-3.5 text-[13.5px]", lg: "h-11 rounded-[10px] px-5 text-[15px]" };
  const looks: Record<BtnKind, string> = {
    primary: "btn-primary hover:bg-transparent",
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
  return <Badge variant="outline" title={title} className={cn("gap-1 rounded-full border-transparent px-2 py-0.5 text-[12px] font-semibold", tones[tone])}>{children}</Badge>;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-[13px] font-medium text-[var(--ink)]">{label}</span>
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
    <div className={cn("flex h-9 items-center overflow-hidden rounded-[8px] border border-[var(--line)] transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/30", className)}>
      {prefix && <span className="grid place-items-center self-stretch bg-[var(--sunken)] px-2.5 text-[13px] text-[var(--ink-3)]">{prefix}</span>}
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
      {suffix && <span className="grid place-items-center self-stretch bg-[var(--sunken)] px-2.5 text-[13px] text-[var(--ink-3)]">{suffix}</span>}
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
      className={cn("gap-0.5 rounded-[10px] bg-[var(--sunken)] p-[3px]", cols ? "grid w-full" : "inline-flex flex-wrap")}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} role="radio" aria-checked={on} title={o.title} onClick={() => onChange(o.value)}
            className={cn("relative whitespace-nowrap rounded-[8px] font-medium transition-colors", size === "sm" ? "h-7 px-3 text-[12.5px]" : "h-8 px-3.5 text-[13px]",
              on ? "font-semibold text-[var(--ink)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]")}>
            {on && <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-[8px] bg-[var(--surface)] shadow-[0_1px_2px_rgba(16,24,40,.08),0_0_0_1px_var(--line)]" />}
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
      className={cn("inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-[13px] font-medium transition-colors",
        on ? "border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]", className)}>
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
      <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-md text-2xl text-white shadow-lg shadow-blue-900/20">{icon}</div>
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

/** Consistent page title block: title, one-line purpose, optional right-hand actions. */
export function PageHeader({ title, hint, actions }: { title: string; hint?: string; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
        {hint && <p className="text-[14px] text-[var(--ink-3)]">{hint}</p>}
      </div>
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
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
    <div className={cn("px-5 py-4", className)}>
      <div className="text-[12.5px] text-[var(--ink-3)]">{label}</div>
      <div className={cn("num mt-1 text-[20px] font-semibold tracking-tight", color)}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">{sub}</div>}
    </div>
  );
}

const STRIP_COLS: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5", 6: "md:grid-cols-6" };
/** One bordered row of KPI cells separated by hairlines. */
export function KpiStrip({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }[] }) {
  return (
    <div className={cn("grid grid-cols-2 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--surface)]", STRIP_COLS[items.length] ?? "md:grid-cols-4")}>
      {items.map((it, i) => (
        <KpiTile key={i} {...it} className="border-r border-[var(--line-soft)] last:border-r-0" />
      ))}
    </div>
  );
}
