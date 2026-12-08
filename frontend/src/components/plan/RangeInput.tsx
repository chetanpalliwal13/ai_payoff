import { useId, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { spring } from "../../lib/motion";
import { NumberInput } from "../ui";
import { cn } from "@/lib/utils";

type Mode = "pct" | "pts" | "level";
const MODE_KEY = "qd_range_mode";
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Form-wide control look: 36px high, 6px radius, 14px values. */
export const CONTROL = "!h-9 !rounded-[6px] [&_input]:text-[14px] [&_input]:font-medium";

/** ONE place for the selected look of every pill / chip / segment (retarget to --brand later). Unselected = borderless, ink text, hover tint. */
export const selectedCls = "bg-[var(--accent)] text-[var(--accent-ink)]";
export const idleCls = "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:bg-[var(--hover)]";

/** Joined segmented control: one recessed track, the selected option is a raised segment. */
export function Seg<T extends string | number>({ options, value, onChange, cols, label, stackOnMobile }: {
  options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; cols?: number; label?: string; /** 2 columns on phones, for long labels */ stackOnMobile?: boolean;
}) {
  const id = useId();
  const n = options.length;
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  // One row of equal-width segments: a single pill slides between them with a CSS transform
  // (works even when the OS asks for reduced motion, unlike framer layout animations).
  const slide = !stackOnMobile && (!cols || cols === n);
  return (
    <div role="radiogroup" aria-label={label} style={{ ["--cols" as string]: cols ?? n }}
      className={cn("relative grid min-h-8 grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-0.5 rounded-full border border-[var(--line)] bg-[var(--sunken)] p-0.5", stackOnMobile && "max-sm:grid-cols-2", !cols && "w-fit")}>
      {slide && (
        <span aria-hidden className="pointer-events-none absolute bottom-0.5 left-0.5 top-0.5 rounded-full bg-[var(--accent)] shadow-[0_1px_3px_rgba(16,24,40,.25)] transition-transform duration-300 ease-[cubic-bezier(.34,1.3,.5,1)]"
          style={{ width: `calc((100% - 4px - ${(n - 1) * 2}px) / ${n})`, transform: `translateX(calc(${at * 100}% + ${at * 2}px))` }} />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} title={o.title} onClick={() => onChange(o.value)}
            className={cn("relative h-7 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
              on ? "text-[var(--accent-ink)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]", !slide && !on && "hover:bg-[var(--hover)]")}>
            {!slide && on && <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-full bg-[var(--accent)]" />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Colour per meaning. Used as a CSS variable (--t) so the selected tint, icon and border all follow one value. */
export type Tone = "accent" | "good" | "bad" | "warn" | "violet" | "teal" | "rose" | "cyan" | "slate";
export const TONE_COLOR: Record<Tone, string> = {
  accent: "var(--accent)", good: "var(--good)", bad: "var(--bad)", warn: "var(--warn)",
  violet: "hsl(262 62% 58%)", teal: "hsl(174 62% 36%)", rose: "hsl(336 68% 54%)", cyan: "hsl(197 78% 42%)", slate: "var(--ink-2)",
};
export const toneStyle = (t: Tone) => ({ ["--t" as string]: TONE_COLOR[t] });

/** Choice tiles: a tinted icon, label and one-line hint. The selected tile takes the colour of its meaning. Arrow keys move between them. */
export function CardSeg<T extends string | number>({ options, value, onChange, label, cols = 4 }: {
  flat?: boolean; options: { value: T; label: string; hint?: string; title?: string; icon: ReactNode; tone?: Tone }[]; value: T | null; onChange: (v: T) => void; label: string; cols?: 2 | 3 | 4;
}) {
  const move = (dir: number) => { const i = options.findIndex((o) => o.value === value); onChange(options[(i + dir + options.length) % options.length].value); };
  const grid = cols === 2 ? "grid-cols-2" : cols === 3 ? "grid-cols-2 @xl:grid-cols-3" : "grid-cols-2 @xl:grid-cols-4";
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", grid)}
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); } }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} tabIndex={on || (value === null && o === options[0]) ? 0 : -1} title={o.title ?? o.hint} onClick={() => onChange(o.value)}
            style={toneStyle(o.tone ?? "accent")}
            className={cn("flex min-w-0 items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left shadow-[0_1px_2px_rgba(16,24,40,.06)] transition-all duration-150 hover:-translate-y-px hover:shadow-[0_6px_14px_-6px_rgba(16,24,40,.22)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]",
              on ? "border-[var(--t)] bg-[color-mix(in_srgb,var(--t)_9%,var(--surface))] shadow-[0_0_0_1px_var(--t)]" : "border-[var(--line)] bg-[var(--surface)] hover:border-[color-mix(in_srgb,var(--t)_45%,var(--line))] hover:bg-[var(--hover)]")}>
            <span aria-hidden className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] [&_svg]:size-[18px]",
              on ? "bg-[var(--t)] text-white" : "bg-[color-mix(in_srgb,var(--t)_13%,transparent)] text-[var(--t)]")}>{o.icon}</span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--ink)]">{o.label}</span>
              {o.hint && <span className="mt-0.5 block truncate text-[11.5px] leading-tight text-[var(--ink-3)]">{o.hint}</span>}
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
      <span className="text-[12px] font-medium text-[var(--ink-2)]">{label}</span>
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
        <span className="text-[13.5px] font-semibold text-[var(--ink)]">Range at expiry</span>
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
