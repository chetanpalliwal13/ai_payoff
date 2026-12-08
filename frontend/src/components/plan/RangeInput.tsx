import { useId, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { spring } from "../../lib/motion";
import { NumberInput } from "../ui";
import { cn } from "@/lib/utils";

type Mode = "pct" | "pts" | "level";
const MODE_KEY = "qd_range_mode";
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Form-wide control look: 40px high, 10px radius, 15px values. */
export const CONTROL = "!h-10 !rounded-lg [&_input]:text-[15px] [&_input]:font-medium";

/** ONE place for the selected look of every pill / chip / segment (retarget to --brand later). Unselected = borderless, ink text, hover tint. */
export const selectedCls = "bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm";
export const idleCls = "text-[var(--ink)] hover:bg-[var(--surface-2)]";

/** Joined segmented control: one recessed track, the selected option is a raised segment. */
export function Seg<T extends string | number>({ options, value, onChange, cols, label, stackOnMobile }: {
  options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; cols?: number; label?: string; /** 2 columns on phones, for long labels */ stackOnMobile?: boolean;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} style={{ ["--cols" as string]: cols ?? options.length }}
      className={cn("grid min-h-10 grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-1 rounded-[9px] bg-[var(--surface-2)] p-1", stackOnMobile && "max-sm:grid-cols-2", !cols && "w-fit")}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} title={o.title} onClick={() => onChange(o.value)}
            className={cn("relative min-h-8 whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
              on ? "text-[var(--accent-ink)]" : "text-[var(--ink)] hover:bg-[var(--line)]")}>
            {on && <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-lg bg-[var(--accent)] shadow-[0_2px_10px_-2px_var(--accent)]" />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Choice cards: icon tile, label and a one-line hint on a light tinted card; the selected card gets an accent tint and ring. Arrow keys move between them. */
export function CardSeg<T extends string | number>({ options, value, onChange, label, cols = 4, flat }: {
  flat?: boolean; options: { value: T; label: string; hint?: string; title?: string; icon: ReactNode }[]; value: T | null; onChange: (v: T) => void; label: string; cols?: 2 | 3 | 4;
}) {
  const move = (dir: number) => { const i = options.findIndex((o) => o.value === value); onChange(options[(i + dir + options.length) % options.length].value); };
  return (
    <div role="radiogroup" aria-label={label}
      className={cn("grid grid-cols-2", flat ? "gap-1" : "gap-2", cols === 4 && "sm:grid-cols-4", cols === 3 && "sm:grid-cols-3")}
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); } }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} tabIndex={on || (value === null && o === options[0]) ? 0 : -1} title={o.title} onClick={() => onChange(o.value)}
            className={cn("flex min-w-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)] active:scale-[0.98]",
              on ? (flat ? "bg-[var(--surface)] shadow-[0_0_0_1.5px_var(--accent),0_2px_8px_-3px_rgba(16,24,40,.18)]" : "bg-[var(--accent-soft)] shadow-[0_0_0_1.5px_var(--accent)]") : (flat ? "hover:bg-[var(--line)]" : "bg-[var(--surface-2)] hover:bg-[color-mix(in_srgb,var(--surface-2)_70%,var(--line))]"))}>
            <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4", on ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--surface)] text-[var(--ink-2)] shadow-[0_0_0_1px_var(--line)]")}>{o.icon}</span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold">{o.label}</span>
              {o.hint && <span className="block truncate text-[11px] text-[var(--ink-2)]">{o.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="t-label">{label}</span>
      {children}
    </label>
  );
}

/** The expected range as %, as points from spot, or as exact index levels: all three edit the same range. `children` render between the inputs and the caption (the range track). */
export default function RangeInput({ downPct, upPct, spot, step, onChange, children }: {
  downPct: number; upPct: number; spot: number | null; step: number; onChange: (down: number, up: number) => void; children?: ReactNode;
}) {
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) as Mode) || "pct");
  const setMode = (m: Mode) => { setModeState(m); localStorage.setItem(MODE_KEY, m); };
  const usable = spot !== null && spot > 0;
  const m: Mode = usable ? mode : "pct";

  const toPct = (v: number, kind: "pts" | "level") => (kind === "pts" ? (v / spot!) * 100 : (v / spot! - 1) * 100);
  const setDown = (p: number) => onChange(r3(Math.min(0, p)), upPct);
  const setUp = (p: number) => onChange(downPct, r3(Math.max(0, p)));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="t-label">Range at expiry</span>
        <div className="flex items-center gap-2">
          {!usable && <span className="t-caption">Points and levels need a live price</span>}
          <Seg label="Range unit" value={m} onChange={setMode} options={[
            { value: "pct", label: "%", title: "Percent move from today's level" },
            { value: "pts", label: "Points", title: "Index points from today's level" },
            { value: "level", label: "Price level", title: "Exact index levels you expect it to stay between" },
          ]} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {m === "pct" && (<>
          <Field label="Down to"><NumberInput className={CONTROL} value={downPct} step={0.25} max={0} suffix="%" onChange={(v) => setDown(v ?? 0)} /></Field>
          <Field label="Up to"><NumberInput className={CONTROL} value={upPct} step={0.25} min={0} suffix="%" onChange={(v) => setUp(v ?? 0)} /></Field>
        </>)}
        {m === "pts" && (<>
          <Field label="Down by"><NumberInput className={CONTROL} value={Math.round((spot! * downPct) / 100)} step={step} max={0} suffix="pts" onChange={(v) => setDown(toPct(Math.min(0, v ?? 0), "pts"))} /></Field>
          <Field label="Up by"><NumberInput className={CONTROL} value={Math.round((spot! * upPct) / 100)} step={step} min={0} suffix="pts" onChange={(v) => setUp(toPct(Math.max(0, v ?? 0), "pts"))} /></Field>
        </>)}
        {m === "level" && (<>
          <Field label="Low"><NumberInput className={CONTROL} value={Math.round(spot! * (1 + downPct / 100))} step={step} max={Math.round(spot!)} onChange={(v) => setDown(toPct(Math.min(spot!, v ?? spot!), "level"))} /></Field>
          <Field label="High"><NumberInput className={CONTROL} value={Math.round(spot! * (1 + upPct / 100))} step={step} min={Math.round(spot!)} onChange={(v) => setUp(toPct(Math.max(spot!, v ?? spot!), "level"))} /></Field>
        </>)}
      </div>
      {children}
    </div>
  );
}
