const inrFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

/** ₹ with Indian digit grouping, e.g. ₹1,23,456. */
export function inr(x: number | null | undefined, opts: { sign?: boolean } = {}): string {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  const s = inrFmt.format(Math.abs(Math.round(x)));
  const sign = x < 0 ? "−" : opts.sign && x > 0 ? "+" : "";
  return `${sign}₹${s}`;
}

/** Compact ₹ for axes: ₹12.5k, ₹1.2L, ₹3.4Cr. */
export function inrShort(x: number): string {
  const a = Math.abs(x);
  const sign = x < 0 ? "−" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return `${sign}₹${a.toFixed(0)}`;
}

export const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : numFmt.format(x));
export const lvl = (x: number | null | undefined) => (x === null || x === undefined ? "—" : inrFmt.format(Math.round(x)));
export const pct = (x: number | null | undefined, d = 2) =>
  x === null || x === undefined ? "—" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}%`;

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

export const fmtDate = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit", weekday: "short" });

export function daysTo(d: string): number {
  const exp = new Date(d + "T15:30:00+05:30").getTime();
  return Math.max(0, (exp - Date.now()) / 86400000);
}

/** Short leg label: "26000 CE" for options, "29 Dec FUT" for an index future (right "F", no strike). */
export const legName = (l: { strike: number; right: string; expiry?: string }): string =>
  l.right === "F" ? `${l.expiry ? `${shortDate(l.expiry)} ` : ""}FUT` : `${l.strike} ${l.right}E`;
export const shortDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
export const isFut = (l: { right: string }) => l.right === "F";
/** "BUY 2 lots 26500 CE" / "SELL 1 lot 29 Dec FUT" for notes and labels. */
export const legAction = (l: { strike: number; right: string; expiry?: string; lots: number }) =>
  `${l.lots > 0 ? "BUY" : "SELL"} ${Math.abs(l.lots)} lot${Math.abs(l.lots) > 1 ? "s" : ""} ${legName(l)}`;

/** Add a leg to a list: if the same instrument is already there, net the lots (removing it at zero). */
export function mergeLeg<T extends { expiry: string; strike: number; right: string; lots: number }>(legs: T[], add: T): T[] {
  const same = (l: T) => l.expiry === add.expiry && l.right === add.right && (l.right === "F" || l.strike === add.strike);
  const i = legs.findIndex(same);
  if (i < 0) return [...legs, add];
  const net = legs[i].lots + add.lots;
  return net === 0 ? legs.filter((_, j) => j !== i) : legs.map((l, j) => (j === i ? { ...l, lots: net } : l));
}

/** First monthly futures expiry (last `weekday` of the month, 2 = Tuesday) on or after an ISO date. */
export function futExpiryCovering(iso: string, weekday = 2): string {
  const d = new Date(iso + "T00:00:00");
  for (let k = 0; k < 3; k++) {
    const last = new Date(d.getFullYear(), d.getMonth() + 1 + k, 0);
    while (last.getDay() !== weekday) last.setDate(last.getDate() - 1);
    if (last >= d) return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
  }
  return iso;
}

/** Futures minus index gap (points) by the app's default model: about 200 points right after
 * the previous monthly expiry, falling in a straight line to 25 in the final days, 0 on expiry.
 * Same model as the backend (`engine/futures.py`); editable there in Data & costs. */
export function futGap(futExpiry: string, start = 200, end = 25, weekday = 2): number {
  const fe = new Date(futExpiry + "T00:00:00");
  const prev = new Date(fe.getFullYear(), fe.getMonth(), 0);
  while (prev.getDay() !== weekday) prev.setDate(prev.getDate() - 1);
  const day = 86400000;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cycle = Math.max(1, Math.round((fe.getTime() - prev.getTime()) / day));
  const left = Math.round((fe.getTime() - today.getTime()) / day);
  if (left <= 0) return 0;
  return end + ((start - end) * Math.min(left, cycle)) / cycle;
}
