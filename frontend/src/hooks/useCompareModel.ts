import { useMemo } from "react";
import { daysTo } from "../lib/format";
import { mergeLegs, onLegs } from "../lib/slots";
import { useSlotData } from "./useSlotData";
import type { WorkspaceApi } from "./useWorkspace";

/**
 * What Compare needs from the workspace, computed once: the strategies that can be priced, the ticked ones,
 * the combined book, and one analysis and curve per strategy. The rail notes and the drawer read the same result,
 * so opening the drawer never fetches again.
 */
export function useCompareModel(wsApi: WorkspaceApi, index: string) {
  const { slots, ws } = wsApi;
  const live = slots.filter((s) => onLegs(s.legs).length > 0 && s.legs.every((l) => daysTo(l.expiry) >= 0));
  const shown = live.filter((s) => s.includeInCompare);
  const merged = useMemo(() => mergeLegs(shown), [shown.map((s) => `${s.id}${JSON.stringify(s.legs)}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const wantCombined = ws.combinedOpen && shown.length >= 2 && merged.legs.length > 0;
  const fetched = useSlotData(live, index, wantCombined ? merged : null);
  return { live, shown, merged, wantCombined, ...fetched };
}
export type CompareModel = ReturnType<typeof useCompareModel>;
