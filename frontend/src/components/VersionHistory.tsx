import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type { Version } from "../hooks/useVersions";
import { pickBest } from "../lib/best";
import { inr } from "../lib/format";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

export interface VersionDetail {
  /** plain-English changes against the previous step */
  changes: string[];
  /** the position at this step */
  legs: { buy: boolean; lots: number; text: string; price?: number | null }[];
  /** range / target / limits at this step */
  params: string;
}

const badge = "inline-flex h-5 items-center rounded-md px-1.5 text-[11px] font-semibold";

/** Timeline of saved states as expandable cards. Open one to see what changed and the full position; Restore returns the builder to it. */
export default function VersionHistory<S>({ items, currentId, onRestore, onClear, describe, detail }: {
  items: Version<S>[]; currentId: number | null; onRestore: (id: number) => void; onClear: () => void;
  describe: (s: S) => ReactNode;
  detail?: (s: S, prev: S | null) => VersionDetail;
}) {
  const [open, setOpen] = useState(true);
  const [exp, setExp] = useState<number | null>(null);
  if (!items.length) return null;
  const list = items.map((v, i) => ({ v, prev: i > 0 ? items[i - 1] : null })).reverse();
  const scored = items.filter((v) => v.summary);
  const pick = pickBest(scored.map((v) => v.summary!));
  const bestId = pick ? scored[pick.index].id : null;
  const pending = items.length - scored.length;
  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="t-title">Version history <span className="t-small font-normal text-[var(--ink-2)]">({items.length} saved)</span></h3>
        <div className="flex gap-1">
          {items.length > 1 && <Button size="sm" kind="ghost" onClick={onClear} title="Remove all steps except the Original">Clear steps</Button>}
          <Button size="sm" kind="ghost" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Show"}</Button>
        </div>
      </div>
      {open && bestId !== null && pick && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-[var(--good-fill)] px-3.5 py-3">
          <span className="min-w-0 flex-1 text-[13px] leading-5"><b className="text-[var(--good-ink)]">Best step:</b> {items.find((v) => v.id === bestId)?.label} — {pick.reason}.</span>
          {bestId !== currentId && <Button size="sm" kind="primary" onClick={() => onRestore(bestId)}>Restore best</Button>}
        </div>
      )}
      {open && pending > 0 && <p className="t-caption mt-2">Scoring {pending} step{pending > 1 ? "s" : ""} you haven't viewed yet, so they can be compared…</p>}
      {open && (
        <ol className="mt-3 flex max-h-[520px] flex-col gap-2 overflow-y-auto pr-1">
          {list.map(({ v, prev }) => {
            const active = v.id === currentId;
            const n = v.summary;
            const isOpen = exp === v.id;
            const d = detail ? detail(v.state, prev ? prev.state : null) : null;
            return (
              <li key={v.id} className={cn("rounded-md border transition-colors", active ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] hover:bg-[var(--surface-2)]")}>
                <div className="flex items-center gap-2 pr-2">
                  <button onClick={() => setExp(isOpen ? null : v.id)} aria-expanded={isOpen}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-3 py-2.5 text-left">
                    <ChevronDown className={cn("size-4 shrink-0 text-[var(--ink-2)] transition-transform", isOpen ? "rotate-180" : "-rotate-90")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {v.id === bestId && <span className={cn(badge, "bg-[var(--good-fill)] text-[var(--good-ink)]")}>Best</span>}
                        {v.original && <span className={cn(badge, "bg-[var(--surface-2)] text-[var(--ink)]")}>Original</span>}
                        {active && <span className={cn(badge, "bg-[var(--accent)] text-white")}>Current</span>}
                        <span className="text-[13px] font-medium leading-5">{v.label}</span>
                      </span>
                      <span className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--ink-2)]">
                        {new Date(v.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        {n && <>
                          <span>· min profit <b className={n.minProfit >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}>{inr(n.minProfit)}</b></span>
                          <span>· max loss <b className="text-[var(--ink)]">{n.unlimited ? "Unlimited" : inr(n.maxLoss)}</b></span>
                          {n.meets !== null && <span className={n.meets ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}>· {n.meets ? "✓ target" : "✕ target"}</span>}
                        </>}
                      </span>
                    </span>
                  </button>
                  {active
                    ? <span className="shrink-0 px-2 text-xs text-[var(--ink-2)]">Shown now</span>
                    : <button onClick={() => onRestore(v.id)} className="h-7 shrink-0 rounded-lg bg-[var(--surface-2)] px-2.5 text-xs font-medium transition-colors hover:bg-[var(--accent)] hover:text-white">Restore</button>}
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                      <div className="flex flex-col gap-3 border-t border-[var(--line)] px-4 py-3">
                        {d ? <>
                          <div>
                            <div className="t-caption mb-1 font-medium">What changed</div>
                            {d.changes.length
                              ? <ul className="flex flex-col gap-1 text-[13px]">{d.changes.map((c, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />{c}</li>)}</ul>
                              : <p className="text-[13px] text-[var(--ink-2)]">{prev ? "No leg or setting changes (prices refreshed)." : "Starting point."}</p>}
                          </div>
                          <div>
                            <div className="t-caption mb-1 font-medium">Position at this step</div>
                            {d.legs.length
                              ? <ul className="flex flex-col gap-1">{d.legs.map((l, i) => (
                                <li key={i} className="flex items-center gap-2 text-[13px]">
                                  <span className={cn(badge, l.buy ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--bad-fill)] text-[var(--bad-ink)]")}>{l.buy ? "Buy" : "Sell"} {l.lots}</span>
                                  <span className="num">{l.text}</span>
                                  {l.price != null && <span className="t-caption">manual @ {l.price}</span>}
                                </li>))}</ul>
                              : <p className="text-[13px] text-[var(--ink-2)]">No legs.</p>}
                          </div>
                          <p className="num t-caption">{d.params}</p>
                        </> : <p className="num t-caption">{describe(v.state)}</p>}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
