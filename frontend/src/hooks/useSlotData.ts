import { useEffect, useRef, useState } from "react";
import { api, type Analysis, type Curve, type LegIn } from "../api";
import { onLegs, type StrategySlot } from "../lib/slots";

export interface SlotData { key: string; a: Analysis; c: Curve }

export const dataKey = (index: string, legs: LegIn[], down: number, up: number, target: number | null, maxLots: number) =>
  JSON.stringify({ index, legs: onLegs(legs), down, up, target, maxLots });

/** One evaluate (light, cached chains only) and one curve per strategy. Legs switched off are left out. */
export async function loadSlotData(index: string, allLegs: LegIn[], down: number, up: number, target: number | null, maxLots: number): Promise<SlotData> {
  const legs = onLegs(allLegs);
  const a = await api.evaluate({ legs, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots, light: true, underlying: index });
  const c = await api.curve({ legs: a.priced_legs, reference_spot: a.reference_spot, center: a.reference_spot, window_pct: 15, step_pct: 0.25, include_mtm: false, lot_size: a.lot_size });
  return { key: dataKey(index, allLegs, down, up, target, maxLots), a, c };
}

/**
 * Keeps analysis and payoff curve of every given strategy (and optionally one merged book) up to date.
 * Strategies are fetched one at a time and unchanged ones are never fetched again, so four strategies never hit the server together.
 */
export function useSlotData(slots: StrategySlot[], index: string, merged?: { legs: LegIn[]; maxLots: number } | null) {
  const [data, setData] = useState<Record<string, SlotData>>({});
  const [comb, setComb] = useState<SlotData | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seq = useRef(0);
  const cache = useRef({ data, comb });
  cache.current = { data, comb };

  const sig = slots.map((s) => `${s.id}:${dataKey(index, s.legs, s.down, s.up, s.target, s.maxLots)}`).join("|") + (merged ? `|M:${dataKey(index, merged.legs, -2, 2, null, merged.maxLots)}` : "");

  useEffect(() => {
    const run = ++seq.current;
    let cancel = false;
    const t = setTimeout(async () => {
      setBusy(true); setErr(null);
      try {
        const next: Record<string, SlotData> = {};
        for (const s of slots) {
          const k = dataKey(index, s.legs, s.down, s.up, s.target, s.maxLots);
          const hit = cache.current.data[s.id];
          next[s.id] = hit && hit.key === k ? hit : await loadSlotData(index, s.legs, s.down, s.up, s.target, s.maxLots);
          if (cancel || run !== seq.current) return;
        }
        let c: SlotData | null = null;
        if (merged) {
          const k = dataKey(index, merged.legs, -2, 2, null, merged.maxLots);
          const hit = cache.current.comb;
          c = hit && hit.key === k ? hit : await loadSlotData(index, merged.legs, -2, 2, null, merged.maxLots);
        }
        if (cancel || run !== seq.current) return;
        setData(next); setComb(c);
      } catch (e) { if (!cancel) setErr(e instanceof Error ? e.message : String(e)); }
      finally { if (!cancel) setBusy(false); }
    }, 300);
    return () => { cancel = true; clearTimeout(t); };
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, comb, busy, err };
}
