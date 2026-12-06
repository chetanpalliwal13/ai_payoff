import { inr } from "./format";

/** The risk numbers used to compare strategies and saved steps. */
export interface RiskMetrics {
  meets: boolean | null;          // meets the user's target across the range (null = no target set)
  naked: boolean;
  unlimited: boolean;             // loss can be unlimited
  minProfit: number;              // worst P&L inside the user's range
  maxLoss: number | null;         // negative number, null when unlimited
  rewardRisk: number | null;      // max profit / max loss, higher is better
  returnOnMargin: number | null;
}

const unit = (v: number, lo: number, hi: number) => (hi - lo < 1e-9 ? 0.5 : (v - lo) / (hi - lo));

/**
 * Pick the best candidate by risk. Order of importance:
 *   1. meets the target   2. defined risk (not naked / not unlimited)
 *   3. weighted: worst case in range 30%, max loss 30%, reward:risk 20%, return on margin 20%
 * Returns the index and a one-line reason.
 */
export function pickBest(c: RiskMetrics[]): { index: number; reason: string } | null {
  if (c.length < 2) return null;
  const val = (f: (m: RiskMetrics) => number) => c.map((m) => f(m));
  const mp = val((m) => m.minProfit);
  const ml = val((m) => (m.unlimited ? -1e9 : m.maxLoss ?? 0));
  const rr = val((m) => m.rewardRisk ?? 0);
  const rom = val((m) => m.returnOnMargin ?? 0);
  const rng = (a: number[]) => [Math.min(...a), Math.max(...a)] as const;
  const [mpL, mpH] = rng(mp), [mlL, mlH] = rng(ml), [rrL, rrH] = rng(rr), [romL, romH] = rng(rom);
  const score = c.map((m, i) =>
    (m.meets ? 1000 : 0) - (m.unlimited ? 600 : 0) - (m.naked ? 300 : 0) +
    100 * (0.3 * unit(mp[i], mpL, mpH) + 0.3 * unit(ml[i], mlL, mlH) + 0.2 * unit(rr[i], rrL, rrH) + 0.2 * unit(rom[i], romL, romH)));
  let best = 0;
  score.forEach((s, i) => { if (s > score[best]) best = i; });
  const b = c[best];
  const why: string[] = [];
  const meetsCount = c.filter((m) => m.meets).length;
  if (b.meets && meetsCount < c.length) why.push(meetsCount === 1 ? "the only one that meets your target" : "meets your target");
  if (b.unlimited === false && c.some((m) => m.unlimited)) why.push("loss is capped");
  const lead = (a: number[], i: number, hi = true) => a.every((v, j) => j === i || (hi ? a[i] >= v : a[i] <= v)) && a.some((v, j) => j !== i && v !== a[i]);
  if (lead(ml, best)) why.push(`smallest max loss ${inr(b.maxLoss)}`);
  if (lead(mp, best)) why.push(`highest worst-case profit in range ${inr(b.minProfit)}`);
  if (lead(rr, best) && b.rewardRisk) why.push(`best reward:risk 1 : ${(1 / b.rewardRisk).toFixed(2)}`);
  if (lead(rom, best) && b.returnOnMargin) why.push(`best return on margin ${(b.returnOnMargin * 100).toFixed(1)}%`);
  if (!why.length) why.push("best balance of profit, loss and return");
  return { index: best, reason: why.slice(0, 3).join(" · ") };
}
