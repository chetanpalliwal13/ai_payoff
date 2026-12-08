import { useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Star } from "lucide-react";
import type { Version } from "../hooks/useVersions";
import { pickBest } from "../lib/best";
import { inr } from "../lib/format";
import { cn } from "@/lib/utils";
import { Button, Chip, Pill, Segmented } from "./ui";

export interface VersionDetail {
  /** plain-English changes against the previous step */
  changes: string[];
  /** the position at this step */
  legs: { buy: boolean; lots: number; text: string; price?: number | null }[];
  /** range / target / limits at this step */
  params: string;
}

const badge = "inline-flex h-5 min-w-[40px] items-center justify-center rounded-[4px] px-1.5 text-[11px] font-bold";
const chipCls = "inline-flex items-center gap-1 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[12.5px] font-medium";
const SHOW_FIRST = 6;

type Filter = "all" | "hit" | "missed";

/** One piece of a change label: "Added SELL 1 lot 64100 CE", "Removed BUY 2 lots 64100 PE", "+2 more changes", or free text. */
function Change({ text }: { text: string }) {
  const m = /^(Added|Removed)\s+(BUY|SELL)\s+(\d+)\s+lots?\s+(.+)$/i.exec(text.trim());
  if (m) {
    const added = m[1].toLowerCase() === "added";
    const lots = Number(m[3]);
    const body = `${m[2].toUpperCase()}${lots > 1 ? ` ${lots} lots` : ""} ${m[4]}`;
    return (
      <span className={chipCls}>
        <b className={cn("text-[14px] leading-none", added ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{added ? "+" : "−"}</b>
        <span className={cn(!added && "text-[var(--ink-3)] line-through")}>{body}</span>
      </span>
    );
  }
  if (/^\+\d+ more/i.test(text.trim())) return <Pill>{text.trim()}</Pill>;
  return <span className={chipCls}>{text.trim()}</span>;
}

function dayLabel(at: number) {
  const d = new Date(at), now = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

/** Timeline of saved states as expandable cards. Open one to see what changed and the full position; Restore returns the builder to it. */
export default function VersionHistory<S>({ items, currentId, onRestore, onClear, describe, detail, embedded = false }: {
  /** inside a tab of another panel: no card, always open, one-line header */
  embedded?: boolean;
  items: Version<S>[]; currentId: number | null; onRestore: (id: number) => void; onClear: () => void;
  describe: (s: S) => ReactNode;
  detail?: (s: S, prev: S | null) => VersionDetail;
}) {
  const [openState, setOpen] = useState(false);
  const open = embedded || openState;
  const px = embedded ? "px-4" : "px-5", mx = embedded ? "mx-4" : "mx-5";
  const [exp, setExp] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [all, setAll] = useState(false);
  const scored = useMemo(() => items.filter((v) => v.summary), [items]);
  if (!items.length) return null;
  const pick = pickBest(scored.map((v) => v.summary!));
  const bestId = pick ? scored[pick.index].id : null;
  const pending = items.length - scored.length;
  const originalId = items.find((v) => v.original)?.id ?? null;
  const stepNo = new Map(items.map((v, i) => [v.id, i + 1]));
  const list = items.map((v, i) => ({ v, prev: i > 0 ? items[i - 1] : null })).reverse()
    .filter(({ v }) => filter === "all" || (filter === "hit" ? v.summary?.meets === true : v.summary?.meets === false));
  const shown = all ? list : list.slice(0, SHOW_FIRST);
  const hidden = list.length - shown.length;
  const bestItem = items.find((v) => v.id === bestId);

  const pin = (v: Version<S>, active: boolean) => {
    const base = "relative z-[1] mt-3.5 grid size-6 place-items-center rounded-full border-2 text-[11px] font-bold";
    if (active) return <span className={cn(base, "border-[var(--accent)] bg-[var(--accent)]")}><span className="size-1.5 rounded-full bg-white" /></span>;
    if (v.id === bestId) return <span className={cn(base, "border-[var(--good)] bg-[var(--surface)] text-[var(--good-ink)]")}><Star className="size-3 fill-current" aria-hidden /></span>;
    if (v.original) return <span className={cn(base, "border-[var(--ink-3)] bg-[var(--surface)] text-[var(--ink-3)]")}>O</span>;
    return <span className={cn(base, "border-[var(--line)] bg-[var(--surface)] text-[var(--ink-3)]")}>{stepNo.get(v.id)}</span>;
  };

  let lastDay = "";
  return (
    <section className={embedded ? "" : "card overflow-hidden"}>
      {embedded ? (
        <header className="flex flex-wrap items-center gap-2 px-4 py-3">
          {([["all", "All"], ["hit", "Hit target"], ["missed", "Missed"]] as const).map(([f, label]) => (
            <Chip key={f} on={filter === f} onClick={() => { setFilter(f); setAll(false); }}>{label}</Chip>
          ))}
          <span className="text-[12.5px] text-[var(--ink-3)]">{items.length} step{items.length > 1 ? "s" : ""} · newest first</span>
          {items.length > 1 && <button type="button" onClick={onClear} title="Remove all steps except the Original" className="ml-auto text-[12.5px] text-[var(--accent)] hover:underline">Clear</button>}
        </header>
      ) : (
      <header className={cn("flex flex-wrap items-center gap-3 px-5 py-4", open && "border-b border-[var(--line-soft)]")}>
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold tracking-tight">Version history</h2>
          <p className="text-[13px] text-[var(--ink-3)]">{items.length} saved step{items.length > 1 ? "s" : ""} · newest first</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {open ? <>
            <Segmented size="sm" value={filter} onChange={(f) => { setFilter(f); setAll(false); }}
              options={[{ value: "all", label: "All" }, { value: "hit", label: "Hit target" }, { value: "missed", label: "Missed" }]} />
            {items.length > 1 && <Button size="sm" kind="ghost" onClick={onClear} title="Remove all steps except the Original">Clear</Button>}
            <Button size="sm" kind="ghost" onClick={() => setOpen(false)}>Hide</Button>
          </> : <Button size="sm" onClick={() => setOpen(true)}>Show and restore</Button>}
        </div>
      </header>
      )}
      {open && <>
        {bestId !== null && pick && bestItem && (
          <div className={`${mx} mt-2 flex flex-wrap items-center gap-3 rounded-[6px] border border-[color-mix(in_srgb,var(--good)_30%,var(--line))] bg-[var(--good-soft)] ${embedded ? "px-3 py-2" : "px-4 py-3"}`}>
            <span className="grid size-[30px] shrink-0 place-items-center rounded-[6px] bg-[var(--good-soft)] text-[var(--good-ink)]"><Star className="size-[18px] fill-current" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold">Best step so far: <span className="num">{new Date(bestItem.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span></div>
              <div className="text-[12.5px] text-[var(--ink-2)]">{bestItem.label} — {pick.reason}.</div>
            </div>
            {bestId !== currentId && <Button size="sm" kind="primary" className="ml-auto" onClick={() => onRestore(bestId)}>Restore best</Button>}
          </div>
        )}
        {pending > 0 && <p className={`${mx} mt-2 text-[12.5px] text-[var(--ink-3)]`}>Scoring {pending} step{pending > 1 ? "s" : ""} you haven't viewed yet, so they can be compared…</p>}
        <ol className={`${px} ${embedded ? "pb-3" : "pb-5"}`}>
          {shown.length === 0 && <li className="py-6 text-center text-[13px] text-[var(--ink-3)]">No steps match this filter.</li>}
          {shown.map(({ v, prev }) => {
            const active = v.id === currentId;
            const n = v.summary;
            const isOpen = exp === v.id;
            const d = detail ? detail(v.state, prev ? prev.state : null) : null;
            const day = dayLabel(v.at);
            const heading = day !== lastDay ? day : null;
            lastDay = day;
            const pieces = v.label.split(";").map((s) => s.trim()).filter(Boolean);
            const t = new Date(v.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
            return (
              <li key={v.id}>
                {heading && <div className="pl-9 pb-1.5 pt-3.5 text-[12.5px] font-semibold text-[var(--ink-3)]">{heading}</div>}
                <div className="relative grid grid-cols-[36px_1fr] gap-x-3 pb-2.5">
                  <span aria-hidden className="absolute bottom-0 left-[11px] top-0 w-0.5 bg-[var(--line-soft)]" />
                  {pin(v, active)}
                  <div className={cn("min-w-0 rounded-[6px] border bg-[var(--surface)] transition-[border-color,box-shadow]",
                    embedded ? "px-3 py-2" : "px-4 py-3", active ? "border-[var(--accent)] ring-[3px] ring-[var(--accent-soft)]" : "border-[var(--line)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]")}>
                    <div className="flex items-start gap-3">
                      <button onClick={() => setExp(isOpen ? null : v.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 flex-col gap-2 text-left">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {pieces.map((p, i) => <Change key={i} text={p} />)}
                          <span className="num ml-1 text-[12.5px] text-[var(--ink-3)]">{t}</span>
                          {active && <Pill tone="accent">Current</Pill>}
                          {v.id === bestId && <Pill tone="good">Best</Pill>}
                          {v.id === originalId && <Pill>Original</Pill>}
                        </span>
                        {n && (
                          <span className="flex flex-wrap items-end gap-x-6 gap-y-1.5">
                            <span className="flex flex-col"><span className="text-[12px] text-[var(--ink-3)]">Min profit</span>
                              <span className={cn("num text-[14px] font-semibold", n.minProfit >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(n.minProfit, { sign: true })}</span></span>
                            <span className="flex flex-col"><span className="text-[12px] text-[var(--ink-3)]">Max loss</span>
                              {n.unlimited || n.maxLoss === null
                                ? <span className="text-[14px] font-semibold text-[var(--bad-ink)]">Unlimited</span>
                                : <span className="flex items-center gap-1.5"><span className="num text-[14px] font-semibold">{inr(-Math.abs(n.maxLoss))}</span><Pill tone="good">capped</Pill></span>}</span>
                            <span className="flex flex-col items-start"><span className="text-[12px] text-[var(--ink-3)]">Target</span>
                              {n.meets === null ? <Pill>—</Pill> : <Pill tone={n.meets ? "good" : "bad"}>{n.meets ? "Hit" : "Missed"}</Pill>}</span>
                          </span>
                        )}
                      </button>
                      <div className="shrink-0 self-center">
                        {active ? <Pill tone="accent">You are here</Pill> : embedded
                          ? <button type="button" onClick={() => onRestore(v.id)} className="h-7 rounded-[4px] border border-[var(--accent)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]">Restore</button>
                          : <Button size="sm" onClick={() => onRestore(v.id)}>Restore</Button>}
                      </div>
                    </div>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                          <div className="mt-3 flex flex-col gap-3 border-t border-[var(--line-soft)] pt-3">
                            {d ? <>
                              <div>
                                <div className="mb-1 text-[12.5px] font-semibold text-[var(--ink-3)]">What changed</div>
                                {d.changes.length
                                  ? <ul className="flex flex-col gap-1 text-[13px]">{d.changes.map((c, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />{c}</li>)}</ul>
                                  : <p className="text-[13px] text-[var(--ink-3)]">{prev ? "No leg or setting changes (prices refreshed)." : "Starting point."}</p>}
                              </div>
                              <div>
                                <div className="mb-1 text-[12.5px] font-semibold text-[var(--ink-3)]">Position at this step</div>
                                {d.legs.length
                                  ? <ul className="flex flex-col gap-1">{d.legs.map((l, i) => (
                                    <li key={i} className="flex items-center gap-2 text-[13px]">
                                      <span className={cn(badge, l.buy ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>{l.buy ? "BUY" : "SELL"} {l.lots}</span>
                                      <span className="num">{l.text}</span>
                                      {l.price != null && <span className="text-[12px] text-[var(--ink-3)]">manual @ {l.price}</span>}
                                    </li>))}</ul>
                                  : <p className="text-[13px] text-[var(--ink-3)]">No legs.</p>}
                              </div>
                              <p className="num text-[12.5px] text-[var(--ink-3)]">{d.params}</p>
                            </> : <p className="num text-[12.5px] text-[var(--ink-3)]">{describe(v.state)}</p>}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </li>
            );
          })}
          {hidden > 0 && (
            <li className="pt-2"><Button className="w-full" onClick={() => setAll(true)}>Show {hidden} older step{hidden > 1 ? "s" : ""}</Button></li>
          )}
        </ol>
      </>}
    </section>
  );
}
