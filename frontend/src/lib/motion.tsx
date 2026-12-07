import { useEffect, useRef, type ReactNode } from "react";
import { animate, motion, useInView, useMotionValue, useReducedMotion, type Variants } from "framer-motion";

/** One spring for the whole app so every interaction feels related. */
export const spring = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;
export const softSpring = { type: "spring", stiffness: 260, damping: 30 } as const;
export const ease = [0.22, 1, 0.36, 1] as const;

export const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
};

/** Fade-up on first view. `i` staggers siblings. */
export function Reveal({ children, i = 0, className }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease, delay: i * 0.07 }}>
      {children}
    </motion.div>
  );
}

/** Counts a number up to `value` (once visible), formatted by `format`. Respects reduced motion. */
export function CountUp({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const mv = useMotionValue(0);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || !inView) { el.textContent = format(inView || reduce ? value : 0); return; }
    const c = animate(mv, value, { duration: 0.9, ease, onUpdate: (v) => { el.textContent = format(v); } });
    return () => c.stop();
  }, [value, inView, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className={className}>{format(0)}</span>;
}
