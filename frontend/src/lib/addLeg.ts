/** Hands a leg typed into the command palette ("buy 24500 CE") to the Live builder, even if the builder is not mounted yet. */
export interface LegRequest { strike: number; right: "C" | "P"; dir: 1 | -1 }

export const LEG_EVENT = "qd:add-leg";
let pending: LegRequest | null = null;

/** Parses "24500 ce", "sell 24500 pe", "buy 52000c". Buy is the default. Returns null when the text is not a leg. */
export function parseLegQuery(q: string): LegRequest | null {
  const m = q.trim().toLowerCase().match(/^(?:(add|buy|b|sell|s)\s+)?(\d{3,6})\s*(ce|pe|c|p|call|put)$/);
  if (!m) return null;
  const dir = m[1] === "sell" || m[1] === "s" ? -1 : 1;
  return { strike: Number(m[2]), right: m[3].startsWith("c") ? "C" : "P", dir };
}

export function requestLeg(r: LegRequest) {
  pending = r;
  dispatchEvent(new CustomEvent(LEG_EVENT));
}

export function takeLegRequest(): LegRequest | null {
  const r = pending;
  pending = null;
  return r;
}
