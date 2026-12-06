/** One-click lots control for every leg: + adds a lot to each leg, − removes a lot from each leg (never below 1 lot; use ✕ to drop a leg). */
export default function AllLegsLots({ lots, maxLots, onStep }: { lots: number[]; maxLots: number; onStep: (delta: 1 | -1) => void }) {
  if (!lots.length) return null;
  const lo = Math.min(...lots), hi = Math.max(...lots);
  const canDown = hi > 1, canUp = lo < maxLots;
  const btn = "flex h-9 w-9 items-center justify-center rounded-lg text-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-30";
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
      <span className="text-sm font-semibold">All legs</span>
      <div className="flex items-center overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
        <button className={`${btn} hover:bg-[var(--bad-fill)]`} disabled={!canDown} onClick={() => onStep(-1)} aria-label="Remove 1 lot from every leg" title="Remove 1 lot from every leg (minimum 1)">−</button>
        <span className="num min-w-[4.5rem] border-x border-[var(--line)] px-2 text-center text-sm font-semibold">{lo === hi ? `${lo} lot${lo > 1 ? "s" : ""}` : `${lo}–${hi} lots`}</span>
        <button className={`${btn} hover:bg-[var(--good-fill)]`} disabled={!canUp} onClick={() => onStep(1)} aria-label="Add 1 lot to every leg" title={`Add 1 lot to every leg (max ${maxLots})`}>+</button>
      </div>
      <span className="text-xs text-[var(--ink-2)]">changes every leg by 1 lot per click · min 1 · max {maxLots}</span>
    </div>
  );
}
