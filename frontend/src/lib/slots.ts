import type { LegIn } from "../api";

/** One strategy being built. A workspace holds up to MAX_SLOTS of them, all on the same index. */
export interface StrategySlot {
  id: string;
  name: string;
  color: string;
  legs: LegIn[];
  down: number;
  up: number;
  target: number | null;
  maxLots: number;
  manual: string[];
  includeInCompare: boolean;
  /** localStorage key of this slot's version history (the first slot keeps the old single-builder key) */
  versionKey: string;
}

export interface Workspace {
  v: 1;
  activeId: string;
  slots: StrategySlot[];
  compareOpen: boolean;
  combinedOpen: boolean;
}

/** Eight is a readable ceiling: eight distinct line colours on one chart, and each strategy costs two server calls per refresh. */
export const MAX_SLOTS = 8;
export const SLOT_COLORS = Array.from({ length: MAX_SLOTS }, (_, i) => `var(--series-${i + 1})`);
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const LEGACY_KEY = "qd_versions_build";
const wsKey = (index: string) => `qd_workspace_v1:${index}`;
const uid = () => Math.random().toString(36).slice(2, 9);

/** The legs that take part in calculations: switched-off legs are dropped and the UI-only flag never reaches the server. */
export function onLegs(legs: LegIn[]): LegIn[] {
  return legs.filter((l) => !l.off).map(({ off: _off, ...l }) => l);
}

export function newSlot(taken: StrategySlot[], over: Partial<StrategySlot> = {}): StrategySlot {
  const id = uid();
  const used = new Set(taken.map((s) => s.color));
  const color = SLOT_COLORS.find((c) => !used.has(c)) ?? SLOT_COLORS[taken.length % SLOT_COLORS.length];
  const names = new Set(taken.map((s) => s.name));
  const name = `Strategy ${LETTERS.find((l) => !names.has(`Strategy ${l}`)) ?? taken.length + 1}`;
  return { id, name, color, legs: [], down: -2, up: 2, target: 10000, maxLots: 3, manual: [], includeInCompare: true, versionKey: `${LEGACY_KEY}:${id}`, ...over };
}

export function cloneSlot(src: StrategySlot, taken: StrategySlot[]): StrategySlot {
  return newSlot(taken, { legs: src.legs.map((l) => ({ ...l })), down: src.down, up: src.up, target: src.target, maxLots: src.maxLots, manual: [...src.manual], name: `${src.name} copy` });
}

/** The single-builder state from before slots existed becomes the first slot, so nothing is lost. */
function legacySlot(index: string): StrategySlot | null {
  try {
    const items = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]") as { id: number; state: { legs: LegIn[]; down: number; up: number; target: number | null; maxLots: number; manual?: string[]; underlying?: string } }[];
    const cur = JSON.parse(localStorage.getItem(`${LEGACY_KEY}:cur`) ?? "null");
    const v = items.find((x) => x.id === cur) ?? items[items.length - 1];
    if (!v || (v.state.underlying ?? "NIFTY") !== index) return null;
    const s = v.state;
    return newSlot([], { name: "Strategy A", legs: s.legs, down: s.down, up: s.up, target: s.target, maxLots: s.maxLots, manual: s.manual ?? [], versionKey: LEGACY_KEY });
  } catch { return null; }
}

export function loadWorkspace(index: string): Workspace {
  try {
    const raw = JSON.parse(localStorage.getItem(wsKey(index)) ?? "null") as Workspace | null;
    if (raw && raw.v === 1 && raw.slots?.length) {
      const slots = raw.slots.slice(0, MAX_SLOTS);
      return { ...raw, slots, activeId: slots.some((s) => s.id === raw.activeId) ? raw.activeId : slots[0].id, combinedOpen: !!raw.combinedOpen };
    }
  } catch { /* fall through to a fresh workspace */ }
  const first = legacySlot(index) ?? newSlot([]);
  return { v: 1, activeId: first.id, slots: [first], compareOpen: false, combinedOpen: false };
}

export function saveWorkspace(index: string, ws: Workspace) {
  try { localStorage.setItem(wsKey(index), JSON.stringify(ws)); } catch { /* storage full or blocked: workspace stays in memory */ }
}

export function dropSlotStorage(slot: StrategySlot) {
  try { localStorage.removeItem(slot.versionKey); localStorage.removeItem(`${slot.versionKey}:cur`); } catch { /* ignore */ }
}

/** Merge the legs of several strategies into one book: the same instrument is netted, opposite sides cancel. */
export function mergeLegs(slots: StrategySlot[]): { legs: LegIn[]; merged: number; maxLots: number } {
  const map = new Map<string, LegIn>();
  let merged = 0;
  for (const s of slots) {
    for (const l of onLegs(s.legs)) {
      const k = `${l.expiry}|${l.strike}|${l.right}`;
      const hit = map.get(k);
      if (hit) { hit.lots += l.lots; merged += 1; } else map.set(k, { ...l });
    }
  }
  const legs = [...map.values()].filter((l) => l.lots !== 0);
  return { legs, merged, maxLots: Math.max(3, ...legs.map((l) => Math.abs(l.lots)), ...slots.map((s) => s.maxLots)) };
}
