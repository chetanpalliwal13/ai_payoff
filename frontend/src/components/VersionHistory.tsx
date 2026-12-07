import { useState, type ReactNode } from "react";
import type { Version } from "../hooks/useVersions";
import { pickBest } from "../lib/best";
import { inr } from "../lib/format";
import { Button } from "./ui";

/** Timeline of saved states. One click on "Restore" returns the builder to exactly that state. */
export default function VersionHistory<S>({ items, currentId, onRestore, onClear, describe }: {
  items: Version<S>[]; currentId: number | null; onRestore: (id: number) => void; onClear: () => void;
  describe: (s: S) => ReactNode;
}) {
  const [open, setOpen] = useState(true);
  if (!items.length) return null;
  const list = [...items].reverse();
  const scored = items.filter((v) => v.summary);
  const pick = pickBest(scored.map((v) => v.summary!));
  const bestId = pick ? scored[pick.index].id : null;
  const pending = items.length - scored.length;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="t-title">Version history <span className="t-small font-normal text-[var(--ink-2)]">({items.length} saved · every change is kept)</span></h3>
        <div className="flex gap-2">
          {items.length > 1 && <Button kind="ghost" onClick={onClear} title="Remove all steps except the Original">Clear steps</Button>}
          <Button kind="ghost" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Show"}</Button>
        </div>
      </div>
      {open && bestId !== null && pick && (
        <div className="t-body mt-3 flex flex-wrap items-center gap-3 border-l-2 border-[var(--good)] pl-3">
          <span className="t-caption rounded-lg border border-[var(--good)] px-1.5 py-0.5 font-medium !text-[var(--good-ink)]">Best step</span>
          <span className="min-w-0 flex-1"><b>{items.find((v) => v.id === bestId)?.label}</b> — {pick.reason}.</span>
          {bestId !== currentId && <Button kind="primary" onClick={() => onRestore(bestId)}>Restore best</Button>}
        </div>
      )}
      {open && pending > 0 && <p className="t-caption mt-2">Scoring {pending} step{pending > 1 ? "s" : ""} you haven't viewed yet, so they can be compared…</p>}
      {open && (
        <ol className="mt-3 flex max-h-[420px] flex-col divide-y divide-[var(--line)] overflow-y-auto border-y border-[var(--line)] pr-1">
          {list.map((v) => {
            const active = v.id === currentId;
            const n = v.summary;
            return (
              <li key={v.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-3 ${active ? "bg-[var(--surface-2)] px-3" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {v.id === bestId && <span className="t-caption rounded-lg border border-[var(--good)] px-1.5 py-0.5 font-medium !text-[var(--good-ink)]">Best</span>}
                    {v.original && <span className="t-caption rounded-lg border border-[var(--line)] px-1.5 py-0.5 font-medium !text-[var(--ink)]">Original</span>}
                    {active && <span className="t-caption rounded-lg border border-[var(--ink)] px-1.5 py-0.5 font-medium !text-[var(--ink)]">Current</span>}
                    <span className="t-body font-medium">{v.label}</span>
                  </div>
                  <div className="num t-caption">
                    {new Date(v.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · {describe(v.state)}
                    {n && <> · min profit <b className={n.minProfit >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}>{inr(n.minProfit)}</b> · max loss <b>{n.unlimited ? "Unlimited" : inr(n.maxLoss)}</b>{n.meets !== null && (n.meets ? " · ✓ target" : " · ✕ target")}</>}
                  </div>
                </div>
                <Button onClick={() => onRestore(v.id)} disabled={active} kind={active ? "ghost" : "primary"}>{active ? "Shown now" : "Restore"}</Button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
