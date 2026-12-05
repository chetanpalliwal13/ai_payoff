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
