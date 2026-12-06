import { useState, type ReactNode } from "react";
import type { Version } from "../hooks/useVersions";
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
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Version history <span className="text-sm font-normal text-[var(--ink-2)]">({items.length} saved · every change is kept)</span></h3>
        <div className="flex gap-2">
          {items.length > 1 && <Button kind="ghost" onClick={onClear} title="Remove all steps except the Original">Clear steps</Button>}
          <Button kind="ghost" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Show"}</Button>
        </div>
      </div>
      {open && (
        <ol className="mt-3 flex max-h-[420px] flex-col gap-2 overflow-y-auto pr-1">
          {list.map((v) => {
            const active = v.id === currentId;
            const n = v.summary;
            return (
              <li key={v.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border p-3 ${active ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] bg-[var(--surface)]"}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {v.original && <span className="brand-gradient rounded-md px-2 py-0.5 text-xs font-bold text-white">ORIGINAL</span>}
                    {active && <span className="rounded-md border border-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">Current</span>}
                    <span className="font-medium">{v.label}</span>
                  </div>
                  <div className="num text-xs text-[var(--ink-2)]">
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
