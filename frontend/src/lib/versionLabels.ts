import { legName } from "./format";
interface L { expiry?: string; strike: number; right: string; lots: number }

const name = (l: L) => `${l.lots > 0 ? "BUY" : "SELL"} ${Math.abs(l.lots)} lot${Math.abs(l.lots) > 1 ? "s" : ""} ${legName(l)}`;
const key = (l: L) => `${l.expiry ?? ""}|${l.strike}|${l.right}`;

/** Plain-English name for what changed between two leg lists. */
export function describeLegs(prev: L[], next: L[]): string[] {
  const p = new Map(prev.map((l) => [key(l), l])), n = new Map(next.map((l) => [key(l), l]));
  const out: string[] = [];
  for (const [k, l] of n) {
    const o = p.get(k);
    if (!o) out.push(`Added ${name(l)}`);
    else if (o.lots !== l.lots) out.push(`${legName(l)}: ${o.lots > 0 ? "+" : ""}${o.lots} → ${l.lots > 0 ? "+" : ""}${l.lots} lots`);
  }
  for (const [k, l] of p) if (!n.has(k)) out.push(`Removed ${name(l)}`);
  return out;
}

export function describeParams(pairs: [string, unknown, unknown][]): string[] {
  return pairs.filter(([, a, b]) => a !== b).map(([label, a, b]) => `${label} ${a ?? "none"} → ${b ?? "none"}`);
}

export function joinLabel(parts: string[]): string {
  if (!parts.length) return "Changed";
  return parts.length <= 3 ? parts.join("; ") : `${parts.slice(0, 2).join("; ")}; +${parts.length - 2} more changes`;
}
