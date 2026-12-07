/** One-click lots control for every leg: + adds a lot to each leg, − removes a lot from each leg (never below 1 lot; use ✕ to drop a leg). */
export default function AllLegsLots({ lots, maxLots, onStep }: { lots: number[]; maxLots: number; onStep: (delta: 1 | -1) => void }) {
  if (!lots.length) return null;
  const lo = Math.min(...lots), hi = Math.max(...lots);
  const canDown = hi > 1, canUp = lo < maxLots;
  const btn = "flex h-8 w-9 items-center justify-center text-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-30";
  return (
    <div className="mb-2 flex flex-wrap items-center gap-3 py-1">
      <span className="t-label">All legs</span>
      <div className="flex items-center overflow-hidden rounded-lg bg-[var(--surface-2)]">
        <button className={`${btn} hover:bg-[var(--bad-fill)]`} disabled={!canDown} onClick={() => onStep(-1)} aria-label="Remove 1 lot from every leg" title="Remove 1 lot from every leg (minimum 1)">−</button>
        <span className="num min-w-[4.5rem] px-2 text-center text-[13px] font-medium">{lo === hi ? `${lo} lot${lo > 1 ? "s" : ""}` : `${lo}–${hi} lots`}</span>
        <button className={`${btn} hover:bg-[var(--good-fill)]`} disabled={!canUp} onClick={() => onStep(1)} aria-label="Add 1 lot to every leg" title={`Add 1 lot to every leg (max ${maxLots})`}>+</button>
      </div>
      <span className="t-caption">changes every leg by 1 lot per click · min 1 · max {maxLots}</span>
    </div>
  );
}
