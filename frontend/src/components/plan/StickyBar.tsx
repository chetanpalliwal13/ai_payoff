import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface NavSection { id: string; label: string; icon?: ReactNode }

const headerHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 68;

/**
 * Section nav that sticks under the app header. Once the strategy header has scrolled away it also shows
 * the strategy name, its key numbers and the actions, so they stay one click away on a long page.
 */
export default function StickyBar({ sections, summary, actions }: { sections: NavSection[]; summary: ReactNode; actions: ReactNode }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const top = headerHeight();
      if (sentinel.current) setStuck(sentinel.current.getBoundingClientRect().top < top - 1);
      // the active section is the last one whose top has passed just below the sticky bar
      let cur = sections[0]?.id;
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= top + 72) cur = s.id;
      }
      setActive(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [sections]);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - headerHeight() - 56, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <>
      <div ref={sentinel} aria-hidden className="-mb-6 h-px" />
      <nav aria-label="Strategy sections" style={{ top: "var(--header-h, 68px)" }}
        className={cn("sticky z-20 -mx-1 flex min-h-11 items-center gap-3 border-b px-1 transition-colors", stuck ? "border-[var(--line)] bg-[var(--surface)]/95 backdrop-blur" : "border-transparent")}>
        {stuck && <div className="num hidden min-w-0 shrink items-center gap-3 truncate text-[13px] md:flex">{summary}</div>}
        <div role="tablist" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {sections.map((s) => (
            <button key={s.id} role="tab" aria-selected={active === s.id} onClick={() => go(s.id)}
              className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors",
                active === s.id ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]")}>
              {s.icon}{s.label}
            </button>
          ))}
        </div>
        {stuck && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </nav>
    </>
  );
}
