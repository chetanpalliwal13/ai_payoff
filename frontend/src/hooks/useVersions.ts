import { useCallback, useEffect, useRef, useState } from "react";
import type { RiskMetrics } from "../lib/best";

export interface VersionSummary extends RiskMetrics { legs: number }
export interface Version<S> { id: number; at: number; label: string; state: S; original?: boolean; /** a restore point the user set by hand; never trimmed */ point?: boolean; summary?: VersionSummary; failed?: boolean }

const MAX_KEPT = 30;
/** The Original and every restore point always stay; of the other steps only the newest MAX_KEPT do. */
function trim<S>(its: Version<S>[]): Version<S>[] {
  const orig = its.filter((v) => v.original);
  const rest = its.filter((v) => !v.original);
  const recent = new Set(rest.filter((v) => !v.point).slice(-MAX_KEPT).map((v) => v.id));
  return [...orig, ...rest.filter((v) => v.point || recent.has(v.id))];
}
const SCORE_NEWEST = 8;       // only the newest unscored steps are scored
const SCORE_IDLE_MS = 2500;   // wait for this much quiet before scoring anything   // the Original is always kept in addition

/**
 * Linear version history of a builder's whole state (legs + every parameter).
 *   - the first entry is the Original and is never removed
 *   - every change (add hedge, applied suggestion, edited leg, range/target change ...) becomes a new entry
 *   - restoring an entry sets the builder back to exactly that state; nothing is ever deleted by a restore
 * Stored in localStorage so it survives a page reload.
 */
export function useVersions<S>(storageKey: string, fetchSummary?: (state: S) => Promise<VersionSummary | null>, normalize: (s: S) => S = (x) => x) {
  const [items, setItems] = useState<Version<S>[]>(() => {
    try {
      const all = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as Version<S>[];
      return trim(all);   // old, longer histories are trimmed
    } catch { return []; }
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
      // the id comes from the list itself, so React running this updater twice (StrictMode) cannot make current and stored ids drift apart
      const v: Version<S> = { id: its.reduce((m, x) => Math.max(m, x.id), 0) + 1, at: Date.now(), label, state, original: cur ? undefined : true };
      seq.current = Math.max(seq.current, v.id);
      setCurrentId(v.id);
      return trim([...its, v]);
    });
  }, [currentId]);

  /** Keep this exact state as a named restore point. Flags the current step when it already is this state. */
  const mark = useCallback((state: S, label: string) => {
    setItems((its) => {
      const cur = its.find((v) => v.id === currentId) ?? its[its.length - 1] ?? null;
      if (cur && JSON.stringify(normalize(cur.state)) === JSON.stringify(normalize(state))) {
        return cur.original ? its : its.map((v) => (v.id === cur.id ? { ...v, point: true, label } : v));
      }
      const v: Version<S> = { id: its.reduce((m, x) => Math.max(m, x.id), 0) + 1, at: Date.now(), label, state, point: true };
      seq.current = Math.max(seq.current, v.id);
      setCurrentId(v.id);
      return trim([...its, v]);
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

  /** Steps that were never shown get their numbers computed quietly in the background, so they can be compared.
   *  It waits until you have been idle for a moment, does one step at a time, only looks at the newest few
   *  steps plus the Original, and never retries a step that failed. */
  const busy = useRef(false);
  useEffect(() => {
    if (!fetchSummary || busy.current) return;
    const todo = items.filter((v) => !v.summary && !v.failed && v.id !== currentId);
    const next = todo.find((v) => v.original) ?? todo.slice(-SCORE_NEWEST)[0];
    if (!next) return;
    const t = setTimeout(() => {
      if (busy.current || document.hidden) return;
      busy.current = true;
      fetchSummary(next.state)
        .then((sm) => setItems((its) => its.map((v) => (v.id === next.id ? (sm ? { ...v, summary: sm } : { ...v, failed: true }) : v))))
        .catch(() => setItems((its) => its.map((v) => (v.id === next.id ? { ...v, failed: true } : v))))
        .finally(() => { busy.current = false; });
    }, SCORE_IDLE_MS);
    return () => clearTimeout(t);
  }, [items, currentId, fetchSummary]);

  /** Drop every step except the Original and the state currently shown. */
  const clear = useCallback(() => {
    setItems((its) => its.filter((v) => v.original || v.point || v.id === currentId));
  }, [currentId]);

  return { items, current, currentId, setCurrentId, setNote, reset, commit, mark, restore, annotate, clear };
}
