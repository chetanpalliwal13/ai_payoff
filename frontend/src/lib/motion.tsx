import { useEffect, useRef, type ReactNode, type SVGProps } from "react";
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

/** Subtle swap for tab/panel content inside AnimatePresence. Spread: `<motion.div {...fadeSwap}>`. */
export const fadeSwap = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.18 },
};

/** SVG path that draws itself (pathLength 0 -> 1, 0.6s) whenever `d` changes. Plain <path> under reduced motion. */
export function DrawPath({ d, ...rest }: SVGProps<SVGPathElement> & { d: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <path d={d} {...rest} />;
  const { onDrag, onDragStart, onDragEnd, onAnimationStart, onAnimationEnd, ...safe } = rest as Record<string, unknown>;
  void onDrag; void onDragStart; void onDragEnd; void onAnimationStart; void onAnimationEnd;
  return (
    <motion.path key={d} d={d} {...(safe as object)} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
      transition={{ duration: 0.6, ease }} />
  );
}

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
