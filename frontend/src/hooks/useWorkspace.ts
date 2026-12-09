import { useCallback, useEffect, useRef, useState } from "react";
import { cloneSlot, dropSlotStorage, loadWorkspace, MAX_SLOTS, newSlot, saveWorkspace, type StrategySlot, type Workspace } from "../lib/slots";

/** Up to four strategies on one index. One workspace is kept per index and survives navigation and reloads. */
export function useWorkspace(index: string) {
  const [st, setSt] = useState<{ index: string; ws: Workspace }>(() => ({ index, ws: loadWorkspace(index) }));
  // another index has its own workspace: swap it in during render so children never see the old one
  if (st.index !== index) setSt({ index, ws: loadWorkspace(index) });
  const ws = st.index === index ? st.ws : loadWorkspace(index);
  const set = useCallback((fn: (w: Workspace) => Workspace) => setSt((s) => ({ ...s, ws: fn(s.ws) })), []);

  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => saveWorkspace(st.index, st.ws), 300);
    return () => window.clearTimeout(timer.current);
  }, [st]);

  const wsRef = useRef(ws);
  wsRef.current = ws;
  const active = ws.slots.find((s) => s.id === ws.activeId) ?? ws.slots[0];

  const patch = useCallback((id: string, p: Partial<StrategySlot>) => set((w) => ({ ...w, slots: w.slots.map((s) => (s.id === id ? { ...s, ...p } : s)) })), [set]);
  const setActive = useCallback((id: string) => set((w) => (w.slots.some((s) => s.id === id) ? { ...w, activeId: id } : w)), [set]);
  const setCompare = useCallback((on: boolean) => set((w) => ({ ...w, compareOpen: on })), [set]);
  const setCombined = useCallback((on: boolean) => set((w) => ({ ...w, combinedOpen: on })), [set]);

  /** returns the new slot's id, or null when the workspace is full */
  const add = useCallback((over: Partial<StrategySlot> = {}): string | null => {
    const cur = wsRef.current;
    if (cur.slots.length >= MAX_SLOTS) return null;
    const s = newSlot(cur.slots, over);
    set((w) => (w.slots.length >= MAX_SLOTS ? w : { ...w, slots: [...w.slots, s], activeId: s.id }));
    return s.id;
  }, [set]);

  const duplicate = useCallback((id: string) => set((w) => {
    const src = w.slots.find((s) => s.id === id);
    if (!src || w.slots.length >= MAX_SLOTS) return w;
    const s = cloneSlot(src, w.slots);
    return { ...w, slots: [...w.slots, s], activeId: s.id };
  }), [set]);

  const remove = useCallback((id: string) => set((w) => {
    const gone = w.slots.find((s) => s.id === id);
    if (!gone) return w;
    dropSlotStorage(gone);
    const rest = w.slots.filter((s) => s.id !== id);
    if (!rest.length) { const s = newSlot([]); return { ...w, slots: [s], activeId: s.id, compareOpen: false }; }
    return { ...w, slots: rest, activeId: w.activeId === id ? rest[0].id : w.activeId, compareOpen: rest.length < 2 ? false : w.compareOpen };
  }), [set]);

  const rename = useCallback((id: string, name: string) => patch(id, { name: name.trim() || "Strategy" }), [patch]);
  const toggleInclude = useCallback((id: string) => set((w) => ({ ...w, slots: w.slots.map((s) => (s.id === id ? { ...s, includeInCompare: !s.includeInCompare } : s)) })), [set]);

  return { ws, slots: ws.slots, active, patch, setActive, setCompare, setCombined, add, duplicate, remove, rename, toggleInclude };
}
export type WorkspaceApi = ReturnType<typeof useWorkspace>;
