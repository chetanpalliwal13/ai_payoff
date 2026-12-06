import { useCallback, useEffect, useRef, useState } from "react";
import type { RiskMetrics } from "../lib/best";

export interface VersionSummary extends RiskMetrics { legs: number }
export interface Version<S> { id: number; at: number; label: string; state: S; original?: boolean; summary?: VersionSummary }

const MAX_KEPT = 60;   // the Original is always kept in addition

/**
 * Linear version history of a builder's whole state (legs + every parameter).
 *   - the first entry is the Original and is never removed
 *   - every change (add hedge, applied suggestion, edited leg, range/target change ...) becomes a new entry
 *   - restoring an entry sets the builder back to exactly that state; nothing is ever deleted by a restore
 * Stored in localStorage so it survives a page reload.
 */
export function useVersions<S>(storageKey: string, fetchSummary?: (state: S) => Promise<VersionSummary | null>, normalize: (s: S) => S = (x) => x) {
  const [items, setItems] = useState<Version<S>[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) ?? "[]") as Version<S>[]; } catch { return []; }
  });
  const [currentId, setCurrentId] = useState<number | null>(() => {
    try { const v = JSON.parse(localStorage.getItem(storageKey + ":cur") ?? "null"); return typeof v === "number" ? v : null; } catch { return null; }
  });
  const note = useRef<string | null>(null);
  const seq = useRef(items.reduce((m, v) => Math.max(m, v.id), 0));

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
      localStorage.setItem(storageKey + ":cur", JSON.stringify(currentId));
    } catch { /* storage full or blocked: history just stays in memory */ }
  }, [items, currentId, storageKey]);

  const current = items.find((v) => v.id === currentId) ?? null;

  /** Name the next snapshot ("Add hedge: BUY 1 lot 26900 CE"). Consumed by the next commit. */
  const setNote = useCallback((label: string) => { note.current = label; }, []);

  /** Start a new history whose Original is `state`. */
  const reset = useCallback((state: S, label: string) => {
    const v: Version<S> = { id: ++seq.current, at: Date.now(), label, state, original: true };
    setItems([v]); setCurrentId(v.id);
  }, []);

  /** Append a snapshot (called after the user's edits settle). `describe` names it when no note was set. */
  const commit = useCallback((state: S, describe: (prev: S | null, next: S) => string) => {
    setItems((its) => {
      const cur = its.find((v) => v.id === currentId) ?? its[its.length - 1] ?? null;
      if (cur && JSON.stringify(normalize(cur.state)) === JSON.stringify(normalize(state))) return its;
      const label = note.current ?? (cur ? describe(cur.state, state) : "Original: starting point");
      note.current = null;
      const v: Version<S> = { id: ++seq.current, at: Date.now(), label, state, original: cur ? undefined : true };
      setCurrentId(v.id);
      const original = its.filter((x) => x.original);
      const rest = its.filter((x) => !x.original);
      return [...original, ...rest, v].slice(-(MAX_KEPT + original.length));
    });
  }, [currentId]);

  const restore = useCallback((id: number): S | null => {
    const v = items.find((x) => x.id === id);
    if (!v) return null;
    setCurrentId(id);
    return v.state;
  }, [items]);

  /** Attach headline numbers to every snapshot whose state is exactly the one that was analysed. */
  const annotate = useCallback((summary: VersionSummary, stateJson: string) => {
    setItems((its) => {
      let changed = false;
      const out = its.map((v) => {
        if (JSON.stringify(normalize(v.state)) !== JSON.stringify(normalize(JSON.parse(stateJson))) || JSON.stringify(v.summary) === JSON.stringify(summary)) return v;
        changed = true;
        return { ...v, summary };
      });
      return changed ? out : its;
    });
  }, []);

  /** Steps that were never shown get their numbers computed in the background, one at a time, so they can be compared. */
  const tried = useRef(new Set<number>());
  const busy = useRef(false);
  useEffect(() => {
    if (!fetchSummary || busy.current) return;
    const next = items.find((v) => !v.summary && !tried.current.has(v.id) && v.id !== currentId);
    if (!next) return;
    busy.current = true; tried.current.add(next.id);
    fetchSummary(next.state)
      .then((sm) => { if (sm) setItems((its) => its.map((v) => (v.id === next.id && !v.summary ? { ...v, summary: sm } : v))); })
      .catch(() => { /* leave it unscored */ })
      .finally(() => { busy.current = false; setItems((its) => [...its]); });
  }, [items, currentId, fetchSummary]);

  /** Drop every step except the Original and the state currently shown. */
  const clear = useCallback(() => {
    setItems((its) => its.filter((v) => v.original || v.id === currentId));
  }, [currentId]);

  return { items, current, currentId, setCurrentId, setNote, reset, commit, restore, annotate, clear };
}
