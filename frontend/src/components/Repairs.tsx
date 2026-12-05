import { useEffect, useRef, useState, type ReactNode } from "react";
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

const fmtM = (v: number | null, unl: boolean) => (unl ? "Unlimited" : v === null ? "—" : inr(v, { sign: true }));

export function RepairList({ a, keyName, ids, onMap, heading }: {
  a: Analysis; keyName: string; ids: string[]; onMap?: (add: RepairLeg[]) => void; heading: ReactNode;
}) {
  const r = a.repairs;
  const [pick, setPick] = useState<string | null>(null);
  if (!r) return null;
  const shown = ids.map((i) => r.pool[i]).filter(Boolean);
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
              <li key={s.id} className={`rounded-xl border p-3 ${open ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] bg-[var(--surface)]"}`}>
                <button className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left" onClick={() => setPick(open ? null : s.id)}>
                  <span className="brand-gradient rounded-md px-2 py-0.5 text-xs font-bold text-white">Sug{i + 1}</span>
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
                    {onMap && <div><Button kind="primary" onClick={() => onMap(s.add_legs)}>Map it → open all legs in builder</Button></div>}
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

/** Hover (or click to pin) popover anchored to a table row. */
export function useRowPopover() {
  const [state, setState] = useState<{ key: string; top: number; pinned: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const hold = () => window.clearTimeout(timer.current);
  const leave = () => { hold(); timer.current = window.setTimeout(() => setState((s) => (s?.pinned ? s : null)), 250); };
  const enter = (key: string, el: HTMLElement) => {
    hold();
    setState((s) => (s?.pinned && s.key !== key ? s : { key, top: el.offsetTop + el.offsetHeight, pinned: !!(s?.pinned && s.key === key) }));
  };
  const toggle = (key: string, el: HTMLElement) =>
    setState((s) => (s?.pinned && s.key === key ? null : { key, top: el.offsetTop + el.offsetHeight, pinned: true }));
  const close = () => setState(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { state, enter, leave, hold, toggle, close };
}

/** Max-loss suggestion links: Sug1 … Sug5, each shows what the maximum loss becomes. */
export function MaxLossSugs({ a, onMap }: { a: Analysis; onMap?: (add: RepairLeg[]) => void }) {
  const r = a.repairs;
  const [open, setOpen] = useState(false);
  if (!r || (a.max_loss !== null && !a.max_loss_unlimited && a.max_loss >= 0)) return null;
  const ids = r.max_loss;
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
              className="num rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent)] hover:underline">
              Sug{i + 1} → {ml}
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
