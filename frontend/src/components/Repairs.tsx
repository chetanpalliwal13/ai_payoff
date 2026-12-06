import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Analysis, RepairLeg, RepairSuggestion } from "../api";
import { inr } from "../lib/format";
import { Button } from "./ui";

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

export function RepairList({ a, keyName, ids, onMap, heading }: {
  a: Analysis; keyName: string; ids: string[]; onMap?: (add: RepairLeg[], title?: string) => void; heading: ReactNode;
}) {
  const r = a.repairs;
  const [pick, setPick] = useState<string | null>(null);
  if (!r) return null;
  const shown = sortRepairIds(a, keyName, ids).map((i) => r.pool[i]);
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-semibold">{heading}</div>
      {shown.length === 0 ? (
        <p className="text-sm text-[var(--ink-2)]">
          No extra option(s) reduce this loss without pulling your range profit below {inr(r.floor)}. Best option: close or roll the position before NIFTY gets there.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {shown.map((s, i) => {
            const m = measure(s, a, keyName);
            const good = m.after !== null && m.after >= 0;
            const open = pick === s.id;
            return (
              <li key={s.id} className={`rounded-xl p-3 ${i === 0 ? "border-2 border-[var(--good)] bg-[var(--good-fill)] shadow-md" : open ? "border border-[var(--accent)] bg-[var(--accent-soft)]" : "border border-[var(--line)] bg-[var(--surface)]"}`}>
                <button className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left" onClick={() => setPick(open ? null : s.id)}>
                  <span className="brand-gradient rounded-md px-2 py-0.5 text-xs font-bold text-white">Sug{i + 1}</span>
                  {i === 0 && <span className="rounded-md bg-[var(--good)] px-2 py-0.5 text-xs font-bold text-white">★ BEST</span>}
                  <span className="font-medium">{s.title}</span>
                  <span className={`num ml-auto font-semibold ${good ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>
                    {m.unlimitedAfter ? "Unlimited" : `${good ? "profit" : "loss"} ${m.after !== null ? inr(m.after, { sign: true }) : "—"}`}
                  </span>
                </button>
                <div className="num mt-1 text-sm text-[var(--ink-2)]">
                  {fmtM(m.before, m.unlimitedBefore)} → <b className={good ? "text-[var(--good-ink)]" : "text-[var(--ink)]"}>{fmtM(m.after, m.unlimitedAfter)}</b>
                  {" · "}{s.premium >= 0 ? "pay" : "receive"} {inr(Math.abs(s.premium))} premium · min profit in range stays {inr(s.after.min_profit_in_range)}
                </div>
                {open && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-[var(--line)] pt-3 text-sm">
                    <ul className="list-disc pl-5">
                      {s.add_legs.map((l, k) => (
                        <li key={k}>{l.lots > 0 ? "BUY" : "SELL"} {Math.abs(l.lots)} lot{Math.abs(l.lots) > 1 ? "s" : ""} {l.strike} {l.right}E @ ₹{l.price.toFixed(2)}</li>
                      ))}
                    </ul>
                    <div className="text-xs text-[var(--ink-2)]">Price: {s.pricing}. Re-checked with the payoff engine.</div>
                    {onMap && <div><Button kind="primary" onClick={() => onMap(s.add_legs, s.title)}>Map it → open all legs in builder</Button></div>}
                  </div>
                )}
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
      className="fixed z-[60] overflow-y-auto rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface)] p-4 shadow-2xl fade-in"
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
  if (!r || (a.max_loss !== null && !a.max_loss_unlimited && a.max_loss >= 0)) return null;
  const ids = sortRepairIds(a, "max", r.max_loss);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-[var(--ink-2)]">Reduce max loss:</span>
        {ids.length === 0 && <span className="text-[var(--ink-2)]">no extra option helps without hurting your target</span>}
        {ids.map((id, i) => {
          const s = r.pool[id];
          const ml = s.after.max_loss_unlimited ? "Unlimited" : s.after.max_loss === null ? "—" : inr(s.after.max_loss);
          return (
            <button key={id} onClick={() => setOpen(true)} title={s.title}
              className={`num rounded-lg border px-2 py-0.5 hover:underline ${i === 0 ? "border-[var(--good)] bg-[var(--good-fill)] font-semibold text-[var(--good-ink)]" : "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"}`}>
              {i === 0 && "★ "}Sug{i + 1} → {ml}
            </button>
          );
        })}
      </div>
      {open && ids.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
          <div className="mb-2 flex justify-end"><Button kind="ghost" onClick={() => setOpen(false)}>Close</Button></div>
          <RepairList a={a} keyName="max" ids={ids} onMap={onMap}
            heading={<>Ways to reduce the maximum loss (range profit stays at or above {inr(r.floor)})</>} />
        </div>
      )}
    </div>
  );
}
