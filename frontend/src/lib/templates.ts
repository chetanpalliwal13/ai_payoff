import type { Right } from "../api";

export type Side = "BUY" | "SELL";
export type View = "bullish" | "bearish" | "neutral" | "volatile";

/**
 * One leg as [offset in strike steps from ATM, CE/PE/F, buy/sell, lots (default 1)].
 * A future ("F") has no strike, so its offset is ignored.
 */
export type TemplateLeg = [number, Right, Side, number?];

export interface Template {
  name: string;
  view: View;
  /** One plain-English sentence: when does it make money, how bad can it get. */
  hint: string;
  legs: TemplateLeg[];
  naked?: boolean;
  /**
   * Which upcoming expiry the template trades, counted from 0 (0 = nearest). Unset means
   * "the expiry already picked". A future goes on the first futures expiry on or after it.
   */
  expiryIndex?: number;
}

export const ordinal = (n: number): string => {
  const t = n % 100, u = n % 10;
  return `${n}${t >= 11 && t <= 13 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"}`;
};

export const legLots = (l: TemplateLeg): number => (l[3] ?? 1) * (l[2] === "BUY" ? 1 : -1);

/** The futures expiry that covers an option expiry: the first one on or after it, else the last listed. */
export const futureFor = (optionExpiry: string, futureExpiries: string[]): string | undefined =>
  [...futureExpiries].sort().find((e) => e >= optionExpiry) ?? [...futureExpiries].sort().at(-1);

export const VIEWS: { id: View | "all"; label: string; title: string }[] = [
  { id: "all", label: "All", title: "Every ready-made strategy" },
  { id: "bullish", label: "Bullish", title: "You expect NIFTY to rise" },
  { id: "bearish", label: "Bearish", title: "You expect NIFTY to fall" },
  { id: "neutral", label: "Sideways", title: "You expect NIFTY to stay in a range" },
  { id: "volatile", label: "Big move", title: "You expect a big move, direction unknown" },
];

export const TEMPLATES: Template[] = [
  { name: "Bull call spread", view: "bullish", legs: [[0, "C", "BUY"], [4, "C", "SELL"]],
    hint: "Buy a call, sell a higher call. A cheaper bet on a rise; loss and gain are both capped." },
  { name: "Bull put spread", view: "bullish", legs: [[-5, "P", "SELL"], [-8, "P", "BUY"]],
    hint: "Collect premium if NIFTY holds or rises. Risk is capped by the lower put." },
  { name: "Bear put spread", view: "bearish", legs: [[0, "P", "BUY"], [-4, "P", "SELL"]],
    hint: "Buy a put, sell a lower put. A cheaper bet on a fall; loss and gain are both capped." },
  { name: "Bear call spread", view: "bearish", legs: [[5, "C", "SELL"], [8, "C", "BUY"]],
    hint: "Collect premium if NIFTY holds or falls. Risk is capped by the higher call." },
  { name: "Iron condor", view: "neutral", legs: [[-8, "P", "BUY"], [-5, "P", "SELL"], [5, "C", "SELL"], [8, "C", "BUY"]],
    hint: "Profits if NIFTY stays inside a range. Risk is capped on both sides." },
  { name: "Iron butterfly", view: "neutral", legs: [[-6, "P", "BUY"], [0, "P", "SELL"], [0, "C", "SELL"], [6, "C", "BUY"]],
    hint: "More premium than a condor, but a narrower profit zone around today's level." },
  { name: "Call butterfly", view: "neutral", legs: [[-3, "C", "BUY"], [0, "C", "SELL"], [3, "C", "BUY"]],
    hint: "Cheap bet that NIFTY ends near the middle strike. You can only lose the premium." },
  { name: "Short strangle (naked)", view: "neutral", naked: true, legs: [[-6, "P", "SELL"], [6, "C", "SELL"]],
    hint: "Collects premium, but losses are NOT capped. Needs high margin. Experienced traders only." },
  { name: "Monthly futures ratio (4th expiry)", view: "neutral", naked: true, expiryIndex: 3,
    legs: [[0, "F", "BUY", 1], [-11, "C", "BUY", 1], [9, "C", "SELL", 2], [12, "C", "SELL", 1], [13, "C", "SELL", 1],
      [3, "P", "BUY", 2], [-16, "P", "SELL", 2], [-17, "P", "SELL", 1]],
    hint: "Buy 1 future and 1 deep ITM call, sell 4 calls above; buy 2 puts near the money, sell 3 lower puts. Trades the 4th expiry. Profits in a range; losses are NOT capped on a big move either way." },
  { name: "Long straddle", view: "volatile", legs: [[0, "C", "BUY"], [0, "P", "BUY"]],
    hint: "Profits from a big move either way. You can only lose the premium paid." },
  { name: "Long strangle", view: "volatile", legs: [[-5, "P", "BUY"], [5, "C", "BUY"]],
    hint: "Like a straddle but cheaper; NIFTY has to move further before you profit." },
];

export const templateByName = (name: string): Template | undefined => TEMPLATES.find((t) => t.name === name);

/**
 * Rough expiry payoff of a template, in "strike steps", for the little preview picture only.
 * Option values use a smooth hyperbola (intrinsic + a time-value bump) so credit and debit
 * structures sit on the right side of zero. It is a shape guide, never shown as a number.
 */
export function thumbSeries(legs: TemplateLeg[], from = -12, to = 12, n = 48): { x: number; y: number }[] {
  const W = 3;
  const value = (x: number, off: number, r: Right) => {
    const m = r === "C" ? x - off : off - x;
    return (Math.sqrt(m * m + W * W) + m) / 2;
  };
  const intrinsic = (x: number, off: number, r: Right) => Math.max(r === "C" ? x - off : off - x, 0);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const x = from + ((to - from) * i) / n;
    let y = 0;
    for (const l of legs) {
      const [off, r] = l;
      // A future gains or loses one point per point of the index, from today's level.
      y += legLots(l) * (r === "F" ? x : intrinsic(x, off, r) - value(0, off, r));
    }
    out.push({ x, y });
  }
  return out;
}
