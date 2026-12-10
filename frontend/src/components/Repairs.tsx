import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { ArrowRight, ShieldCheck, Trophy } from "@phosphor-icons/react";
import type { Analysis, RepairLeg, RepairSuggestion } from "../api";
import { inr } from "../lib/format";
import { Button } from "./ui";
import InsightSection from "./InsightSection";

/** What a repair does to one measure (a NIFTY level, or the maximum loss). */
function measure(s: RepairSuggestion, a: Analysis, key: string): { before: number | null; after: number | null; unlimitedBefore: boolean; unlimitedAfter: boolean } {
  const r = a.repairs!;
  if (key === "max") {
    return { before: r.before.max_loss, after: s.after.max_loss, unlimitedBefore: r.before.max_loss_unlimited, unlimitedAfter: s.after.max_loss_unlimited };
  }
  return { before: r.before.levels[key], after: s.after.levels[key], unlimitedBefore: false, unlimitedAfter: false };
}

/** Best first: highest resulting profit (or smallest loss) at the measure, then highest minimum profit in your range. */
export function sortRepairIds(a: Analysis, keyName: string, ids: string[]): string[] {
  const r = a.repairs;
  if (!r) return ids;
  const score = (id: string) => {
    const m = measure(r.pool[id], a, keyName);
    return m.unlimitedAfter ? -Infinity : (m.after ?? -Infinity);
  };
  return [...ids].filter((i) => r.pool[i]).sort((x, y) => {
    const d = score(y) - score(x);
    if (Math.abs(d) > 100 || Number.isNaN(d)) return d > 0 ? 1 : -1;   // within ₹100 counts as a tie
    return r.pool[y].after.min_profit_in_range - r.pool[x].after.min_profit_in_range;
  });
}

const fmtM = (v: number | null, unl: boolean) => (unl ? "Unlimited" : v === null ? "—" : inr(v, { sign: true }));

/** Best fix for one stress level: how many there are and what the level becomes with the best one. */
export function bestRepair(a: Analysis, keyName: string, ids: string[] | undefined): { n: number; after: number | null } {
  const r = a.repairs;
  const sorted = r && ids ? sortRepairIds(a, keyName, ids) : [];
  if (!r || sorted.length === 0) return { n: 0, after: null };
  return { n: sorted.length, after: measure(r.pool[sorted[0]], a, keyName).after };
}

function Metric({ label, children, tone }: { label: string; children: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className={`rounded-md px-3 py-2 ${tone === "good" ? "bg-[var(--good-soft)]" : tone === "bad" ? "bg-[var(--bad-soft)]" : "bg-[var(--sunken)]"}`}>
      <div className="text-[12px] font-medium text-[var(--ink-2)]">{label}</div>
      <div className="num mt-0.5 text-[14px] font-semibold leading-tight">{children}</div>
    </div>
  );
}

/** One expandable card per fix: result, cost and range impact always visible; legs and the Map button inside. */
export function RepairList({ a, keyName, ids, onMap, heading }: {
  a: Analysis; keyName: string; ids: string[]; onMap?: (add: RepairLeg[], title?: string) => void; heading: ReactNode | null;
}) {
  const r = a.repairs;
  const [open, setOpen] = useState<string | null>(null);
  if (!r) return null;
  const shown = sortRepairIds(a, keyName, ids).map((i) => r.pool[i]);
  const openId = open ?? shown[0]?.id ?? null;
  const measureLabel = keyName === "max" ? "Max loss" : "Result at this level";
  return (
    <div className="flex flex-col gap-3">
      {heading && <div className="text-[15px] font-semibold">{heading}</div>}
      {shown.length === 0 ? (
        <p className="t-body text-[var(--ink-2)]">
          No extra option(s) reduce this loss without pulling your range profit below {inr(r.floor)}. Best option: close or roll the position before {a.underlying ?? "NIFTY"} gets there.
        </p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {shown.map((s, i) => {
            const m = measure(s, a, keyName);
            const good = m.after !== null && m.after >= 0;
            const isOpen = openId === s.id;
            const rangeBefore = r.before.min_profit_in_range, rangeAfter = s.after.min_profit_in_range;
            return (
              <li key={s.id} className={`overflow-hidden rounded-[10px] border bg-[var(--surface)] transition-colors ${isOpen ? "border-[var(--accent)]" : "border-[var(--line)] hover:border-[var(--ink-3)]"}`}>
                <button onClick={() => setOpen(isOpen ? "" : s.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
                  <span className="grid size-7 shrink-0 place-items-center rounded-md bg-[var(--surface-2)] text-[12px] font-bold">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[15.5px] font-semibold">{s.title}</span>
                      {i === 0 && <span className="inline-flex h-5 items-center rounded-md bg-[var(--good-fill)] px-1.5 text-[11px] font-semibold text-[var(--good-ink)]">Best</span>}
                    </span>
                    <span className="num mt-0.5 block text-[12.5px] text-[var(--ink-2)]">{s.add_legs.length} leg{s.add_legs.length > 1 ? "s" : ""}, {s.premium >= 0 ? "pay" : "receive"} {inr(Math.abs(s.premium))}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[12.5px] text-[var(--ink-2)]">{good ? "Becomes profit" : "Loss reduced to"}</span>
                    <span className={`num text-[18px] font-semibold ${good ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>{m.unlimitedAfter ? "Unlimited" : fmtM(m.after, false)}</span>
                  </span>
                  <ChevronDown aria-hidden className={`size-4 shrink-0 text-[var(--ink-2)] transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                      <div className="flex flex-col gap-3 border-t border-[var(--line)] p-3.5">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Metric label={measureLabel} tone={good ? "good" : "bad"}>
                            <span className="font-normal text-[var(--ink-2)] line-through">{fmtM(m.before, m.unlimitedBefore)}</span> → <span className={good ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}>{fmtM(m.after, m.unlimitedAfter)}</span>
                          </Metric>
                          <Metric label={s.premium >= 0 ? "Premium to pay" : "Premium received"}>{inr(Math.abs(s.premium))}</Metric>
                          <Metric label="Min profit in your range" tone={rangeAfter >= rangeBefore ? "good" : undefined}>
                            <span className="font-normal text-[var(--ink-2)]">{inr(rangeBefore)}</span> → {inr(rangeAfter)}
                          </Metric>
                        </div>
                        <div className="tbl-wrap is-flat overflow-hidden rounded-md border border-[var(--line)]">
                          <table className="tbl is-num">
                            <thead><tr><th>Action</th><th>Contract</th><th className="text-right">Lots</th><th className="text-right">Price</th></tr></thead>
                            <tbody>
                              {s.add_legs.map((l, k) => (
                                <tr key={k}>
                                  <td><span className={`inline-flex h-6 min-w-[48px] items-center justify-center rounded px-2 text-[12px] font-bold text-white ${l.lots > 0 ? "bg-[var(--accent)]" : "bg-[var(--bad)]"}`}>{l.lots > 0 ? "BUY" : "SELL"}</span></td>
                                  <td className="font-medium">{a.underlying ?? "NIFTY"} {l.strike} {l.right}E <span className="ml-1 font-normal text-[var(--ink-2)]">{l.expiry}</span></td>
                                  <td className="text-right">{Math.abs(l.lots)}</td>
                                  <td className="text-right">₹{l.price.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="t-caption">Price: {s.pricing}. Re-checked with the payoff engine.</span>
                          {onMap && <Button kind="primary" size="sm" onClick={() => onMap(s.add_legs, s.title)}>Open all legs in builder</Button>}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Click-to-open popover state for a table row. It stays open until Close (or Esc) is used; clicking another row switches it. */
export function useRowPopover() {
  const [state, setState] = useState<{ key: string; el: HTMLElement } | null>(null);
  const toggle = (key: string, el: HTMLElement) => setState((s) => (s?.key === key ? null : { key, el }));
  const close = () => setState(null);
  return { state, toggle, close };
}

/** Panel anchored to an element, always fully inside the window: opens below the anchor when there is room,
 *  otherwise above it, and scrolls inside itself when it is taller than the space available. */
export function FloatingPanel({ anchor, onClose, children }: { anchor: HTMLElement; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current;
      if (!panel) return;
      const r = anchor.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight, pad = 12;
      const width = Math.min(760, vw - 2 * pad);
      const left = Math.max(pad, Math.min(r.right - width, vw - width - pad));
      const h = panel.scrollHeight;
      const below = vh - r.bottom - pad, above = r.top - pad;
      let top: number, maxH: number;
      if (h <= below) { top = r.bottom + 6; maxH = below - 6; }
      else if (h <= above) { top = r.top - h - 6; maxH = above - 6; }
      else if (below >= above) { top = r.bottom + 6; maxH = below - 6; }
      else { maxH = above - 6; top = pad; }
      setPos({ top: Math.max(pad, top), left, width, maxH: Math.max(160, maxH) });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    const ro = new ResizeObserver(place);
    if (ref.current) ro.observe(ref.current);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); ro.disconnect(); };
  }, [anchor]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return createPortal(
    <div ref={ref} role="dialog" aria-label="Suggestions"
      className="card fixed z-[60] overflow-y-auto p-5 shadow-2xl fade-in"
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, width: pos?.width ?? 720, maxHeight: pos?.maxH ?? "80vh", visibility: pos ? "visible" : "hidden" }}>
      {children}
    </div>,
    document.body,
  );
}

/** Max-loss suggestion links: Sug1 … Sug5, each shows what the maximum loss becomes. */
export function MaxLossSugs({ a, onMap }: { a: Analysis; onMap?: (add: RepairLeg[], title?: string) => void }) {
  const r = a.repairs;
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  if (!r || (a.max_loss !== null && !a.max_loss_unlimited && a.max_loss >= 0)) return null;
  const ids = sortRepairIds(a, "max", r.max_loss);
  return (
    <InsightSection icon={<ShieldCheck weight="fill" />} tone="good" title="Top Suggestions to Reduce Max Loss"
      subtitle={ids.length === 0 ? "No extra option helps without hurting your target." : `Each option adds legs and keeps your range profit at or above ${inr(r.floor)}. Tap one to see the legs.`}>
      {ids.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Suggestions">
          {ids.map((id, i) => {
            const s = r.pool[id];
            const ml = s.after.max_loss_unlimited ? "Unlimited" : s.after.max_loss === null ? "—" : inr(s.after.max_loss);
            return (
              <motion.button key={id} type="button" onClick={() => setOpen(true)} title={s.title}
                initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: reduce ? 0 : 0.05 * i }} whileHover={reduce ? undefined : { y: -1 }}
                className={`num inline-flex items-center gap-1.5 rounded-[8px] border bg-[var(--surface)] px-3 py-1.5 text-[13.5px] font-medium shadow-[0_1px_2px_rgba(16,24,40,.06)] transition-colors hover:bg-[var(--surface-2)] ${i === 0 ? "border-[var(--good)] text-[var(--good-ink)]" : "border-[var(--line)] text-[var(--ink)]"}`}>
                {i === 0 ? <Trophy weight="fill" className="size-3.5" aria-hidden /> : null}
                Option {i + 1}<ArrowRight className="size-3.5 opacity-60" aria-hidden />{ml}
              </motion.button>
            );
          })}
        </div>
      )}
      <AnimatePresence initial={false}>
        {open && ids.length > 0 && (
          <motion.div key="list" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }} className="w-full overflow-hidden text-left">
            <div className="border-t border-[var(--line)] pt-3">
              <div className="mb-2 flex justify-center"><Button kind="ghost" onClick={() => setOpen(false)}>Hide the legs</Button></div>
              <RepairList a={a} keyName="max" ids={ids} onMap={onMap} heading={null} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </InsightSection>
  );
}
