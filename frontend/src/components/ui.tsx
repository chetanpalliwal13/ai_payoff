import type { ReactNode } from "react";
import type { DataStatus } from "../api";

export function Card({ children, className = "", bodyClassName = "", title, right }: { children: ReactNode; className?: string; bodyClassName?: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <section className={`card fade-in ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          {right}
        </header>
      )}
      <div className={`${title || right ? "px-4 pb-4" : "p-4"} ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function Button({ children, onClick, kind = "default", disabled, title, className = "", type = "button" }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "default" | "ghost" | "danger"; disabled?: boolean;
  title?: string; className?: string; type?: "button" | "submit";
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed";
  const styles: Record<string, string> = {
    primary: "brand-gradient text-white shadow-md shadow-blue-900/20 hover:brightness-110 hover:shadow-lg",
    default: "border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-2)]",
    ghost: "hover:bg-[var(--surface-2)]",
    danger: "border border-[var(--bad)] text-[var(--bad-ink)] hover:bg-[var(--bad-fill)]",
  };
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} className={`${base} ${styles[kind]} ${className}`}>
      {children}
    </button>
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
    <span title={s.hint} className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2 py-0.5 text-xs font-semibold tracking-wide ${className}`}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.dot }} aria-hidden />
      {s.label}
    </span>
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
  return <span title={title} className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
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
    <div className={`flex items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] ${className}`}>
      {prefix && <span className="pl-2 text-sm text-[var(--ink-2)]">{prefix}</span>}
      <input
        type="number" inputMode="decimal" step={step} min={min} max={max}
        className="num w-full border-0 bg-transparent px-2 py-1.5 text-sm outline-none"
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

export function Segmented<T extends string | number>({ options, value, onChange, size = "md" }: {
  options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" className="inline-flex flex-wrap rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)} role="radio" aria-checked={o.value === value} title={o.title}
          onClick={() => onChange(o.value)}
          className={`rounded-md ${size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"} font-medium transition ${o.value === value ? "bg-[var(--surface)] shadow-sm text-[var(--ink)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <span
        role="switch" aria-checked={checked} tabIndex={0}
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && onChange(!checked)}
        onClick={() => onChange(!checked)}
        className={`relative inline-block h-5 w-9 rounded-full transition ${checked ? "bg-[var(--accent)]" : "bg-[var(--line)]"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${checked ? "left-4" : "left-0.5"}`} />
      </span>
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
    <section className={`card hero-bg fade-in flex flex-col items-center justify-center gap-3 px-6 py-14 text-center ${className}`}>
      <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-2xl text-white shadow-lg shadow-blue-900/20">{icon}</div>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {children && <p className="max-w-xl text-base leading-relaxed text-[var(--ink-2)]">{children}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </section>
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
