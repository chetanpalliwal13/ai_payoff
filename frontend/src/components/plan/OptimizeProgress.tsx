import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Circle } from "lucide-react";
import { Button, Spinner } from "../ui";

const STEPS = [
  { label: "Loading option chain", at: 0 },
  { label: "Building candidate strategies", at: 2 },
  { label: "Pricing with live bid/ask", at: 6 },
  { label: "Ranking by risk", at: 14 },
];

/** Shown while the optimizer runs: elapsed time, approximate steps, indeterminate bar, Cancel. */
export default function OptimizeProgress({ index, onCancel }: { index: string; onCancel: () => void }) {
  const reduce = useReducedMotion();
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = window.setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);
  const active = STEPS.reduce((a, s, i) => (secs >= s.at ? i : a), 0);
  return (
    <section className="card flex flex-col gap-4 p-6" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <h2 className="t-title">Searching strategies for {index}</h2>
        <span className="num t-small text-[var(--ink-2)]">{secs}s</span>
      </div>
      <div className="relative h-0.5 overflow-hidden rounded-full bg-[var(--line)]">
        {reduce
          ? <div className="h-full w-1/3 bg-[var(--accent)]" />
          : <motion.div className="absolute inset-y-0 w-1/3 bg-[var(--accent)]" initial={{ x: "-100%" }} animate={{ x: "300%" }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }} />}
      </div>
      <ol className="flex flex-col gap-2.5">
        {STEPS.map((s, i) => (
          <li key={s.label} className={`t-body flex items-center gap-2.5 ${i > active ? "text-[var(--ink-2)]" : ""}`}>
            <span className="grid size-5 place-items-center" aria-hidden>
              {i < active ? <Check className="size-4 text-[var(--good-ink)]" /> : i === active ? <Spinner /> : <Circle className="size-3.5 text-[var(--ink-2)]" />}
            </span>
            <span className={i === active ? "font-medium" : ""}>{s.label}</span>
          </li>
        ))}
      </ol>
      <p className="t-caption">Step timing is approximate; the search runs on the server.</p>
      <div><Button onClick={onCancel}>Cancel</Button></div>
    </section>
  );
}
