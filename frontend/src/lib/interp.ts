/**
 * Linear interpolation on sorted xs. For same-expiry strategies the backend returns every strike
 * (kink) inside the window, so linear interpolation between returned points is EXACT, not an
 * approximation. Values outside the window are clamped (the UI recentres instead of extrapolating).
 */
export function interp(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (n === 0) return NaN;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const t = (x - xs[lo]) / (xs[hi] - xs[lo]);
  return ys[lo] + t * (ys[hi] - ys[lo]);
}

/** Snap a % move to the 0.25% grid used by the slider. */
export const snapPct = (p: number, step = 0.25) => Math.round(p / step) * step;
