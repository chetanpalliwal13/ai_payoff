import type { Analysis } from "../api";
import { inr, lvl } from "./format";

/**
 * A few plain sentences about a strategy, written from the same Analysis the numbers come from,
 * so the words and the figures cannot disagree. Loss is stated with the same weight as profit.
 */
export function plainSummary(a: Analysis): string[] {
  const out: string[] = [];
  out.push(a.net_premium >= 0 ? `You receive ${inr(a.net_premium)} when you open it.` : `You pay ${inr(Math.abs(a.net_premium))} when you open it.`);
  const profit = a.max_profit_unlimited ? "unlimited" : inr(a.max_profit ?? a.max_profit_in_range);
  const loss = a.max_loss_unlimited || a.max_loss === null ? "unlimited" : inr(Math.abs(a.max_loss));
  out.push(`The most you can make is ${profit}. The most you can lose is ${loss}.`);
  if (a.naked) out.push("It has a short leg with no protection, so a large move against you can cost more than the premium you collect.");
  out.push(a.breakevens.length
    ? `You break even at ${a.breakevens.map((b) => lvl(b.level)).join(" and ")}.`
    : "No breakeven falls inside the range shown.");
  out.push(`Inside your expected range, ${lvl(a.range.low)} to ${lvl(a.range.high)}, the result runs from ${inr(a.min_profit_in_range, { sign: true })} to ${inr(a.max_profit_in_range, { sign: true })}.`);
  if (a.target !== null) out.push(a.meets_target ? `It meets your ${inr(a.target)} target across that range.` : `It does not meet your ${inr(a.target)} target everywhere in that range.`);
  return out;
}
