import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowsClockwise, Calculator, CheckCircle, ListMagnifyingGlass, Scales, type Icon } from "@phosphor-icons/react";
import { Button } from "../ui";

const STEPS: { label: string; detail: string; at: number; icon: Icon }[] = [
  { label: "Loading option chain", detail: "Reading every strike and expiry in your market", at: 0, icon: ListMagnifyingGlass },
  { label: "Building candidates", detail: "Combining strikes, sides and lot sizes within your limits", at: 2, icon: ArrowsClockwise },
  { label: "Pricing with bid and ask", detail: "Costing each leg and checking the whole range", at: 6, icon: Calculator },
  { label: "Ranking by risk", detail: "Picking the 5 strategies that hold across your range", at: 14, icon: Scales },
];

const R = 54, C = 2 * Math.PI * R;

/** Shown while the optimizer runs: centred card, round progress ring, step details, Cancel. */
export default function OptimizeProgress({ index, onCancel }: { index: string; onCancel: () => void }) {
  const reduce = useReducedMotion();
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = window.setInterval(() => setSecs((Date.now() - t0) / 1000), 200);
    return () => window.clearInterval(id);
  }, []);
  const active = STEPS.reduce((a, s, i) => (secs >= s.at ? i : a), 0);
  // The server gives no progress, so this eases toward 95% and never claims "done".
  const pct = Math.min(95, Math.round((1 - Math.exp(-secs / 9)) * 100));
  return (
    <div className="grid min-h-[60vh] place-items-center py-6">
      <section className="card flex w-full max-w-[460px] flex-col items-center gap-5 p-7" role="status" aria-live="polite">
        <div className="relative size-36">
          <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r={R} fill="none" stroke="var(--line)" strokeWidth="8" />
            <circle cx="60" cy="60" r={R} fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} style={{ transition: "stroke-dashoffset .4s ease-out" }} />
          </svg>
          {!reduce && (
            <motion.svg viewBox="0 0 120 120" className="absolute inset-0 size-full" aria-hidden animate={{ rotate: 360 }} transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}>
              <circle cx="60" cy="60" r="44" fill="none" stroke="var(--accent)" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" strokeDasharray="28 250" />
            </motion.svg>
          )}
          <div className="absolute inset-0 grid place-content-center text-center">
            <span className="num text-[28px] font-semibold leading-none">{pct}%</span>
            <span className="num t-caption mt-1">{Math.floor(secs)}s</span>
          </div>
        </div>
        <div className="text-center">
          <h2 className="t-title">Searching strategies for {index}</h2>
          <p className="t-small mt-1 text-[var(--ink-3)]">Results appear here as soon as the search finishes.</p>
        </div>
        <ol className="flex w-full flex-col gap-1.5">
          {STEPS.map((s, i) => {
            const done = i < active, on = i === active, Ic = s.icon;
            return (
              <li key={s.label} className={`flex items-start gap-3 rounded-lg px-3 py-2 transition-colors ${on ? "bg-[var(--accent-soft)]" : ""}`}>
                <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-md ${done ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : on ? "bg-[var(--accent)] text-white" : "bg-[var(--sunken)] text-[var(--ink-3)]"}`} aria-hidden>
                  {done ? <CheckCircle weight="fill" className="size-4" /> : <Ic weight="fill" className={`size-4 ${on && !reduce ? "animate-pulse" : ""}`} />}
                </span>
                <span className="min-w-0">
                  <span className={`t-body block ${on ? "font-semibold" : done ? "" : "text-[var(--ink-3)]"}`}>{s.label}</span>
                  {(on || done) && <span className="t-caption block">{s.detail}</span>}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="t-caption text-center">Progress is an estimate; the search runs on the server.</p>
        <Button onClick={onCancel}>Cancel</Button>
      </section>
    </div>
  );
}
