import { useState } from "react";
import { NumberInput, Segmented } from "../ui";
import { lvl, pct } from "../../lib/format";

type Mode = "pct" | "pts" | "level";
const MODE_KEY = "qd_range_mode";
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** The expected range as %, as points from spot, or as exact index levels: all three edit the same range. */
export default function RangeInput({ downPct, upPct, spot, step, onChange }: {
  downPct: number; upPct: number; spot: number | null; step: number; onChange: (down: number, up: number) => void;
}) {
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) as Mode) || "pct");
  const setMode = (m: Mode) => { setModeState(m); localStorage.setItem(MODE_KEY, m); };
  const usable = spot !== null && spot > 0;
  const m: Mode = usable ? mode : "pct";
  const tile = "flex flex-col gap-0.5 rounded-2xl bg-[var(--surface-2)] px-4 py-3";
  const big = "!h-9 !rounded-none !border-0 !px-0 text-xl font-semibold focus-within:!ring-0";

  const toPct = (v: number, kind: "pts" | "level") => (kind === "pts" ? (v / spot!) * 100 : (v / spot! - 1) * 100);
  const setDown = (p: number) => onChange(r3(Math.min(0, p)), upPct);
  const setUp = (p: number) => onChange(downPct, r3(Math.max(0, p)));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Segmented size="sm" value={m} onChange={setMode} options={[
          { value: "pct", label: "%", title: "Percent move from today's level" },
          { value: "pts", label: "Points", title: "Index points from today's level" },
          { value: "level", label: "Price level", title: "Exact index levels you expect it to stay between" },
        ]} />
        {!usable && <span className="text-xs text-[var(--ink-2)]">Points and levels need a live price</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {m === "pct" && (<>
          <label className={tile}><span className="text-[13px] text-[var(--ink-2)]">Down to</span><NumberInput className={big} value={downPct} step={0.25} max={0} suffix="%" onChange={(v) => setDown(v ?? 0)} /></label>
          <label className={tile}><span className="text-[13px] text-[var(--ink-2)]">Up to</span><NumberInput className={big} value={upPct} step={0.25} min={0} suffix="%" onChange={(v) => setUp(v ?? 0)} /></label>
        </>)}
        {m === "pts" && (<>
          <label className={tile}><span className="text-[13px] text-[var(--ink-2)]">Down by</span><NumberInput className={big} value={Math.round((spot! * downPct) / 100)} step={step} max={0} suffix="pts" onChange={(v) => setDown(toPct(Math.min(0, v ?? 0), "pts"))} /></label>
          <label className={tile}><span className="text-[13px] text-[var(--ink-2)]">Up by</span><NumberInput className={big} value={Math.round((spot! * upPct) / 100)} step={step} min={0} suffix="pts" onChange={(v) => setUp(toPct(Math.max(0, v ?? 0), "pts"))} /></label>
        </>)}
        {m === "level" && (<>
          <label className={tile}><span className="text-[13px] text-[var(--ink-2)]">Low</span><NumberInput className={big} value={Math.round(spot! * (1 + downPct / 100))} step={step} max={Math.round(spot!)} onChange={(v) => setDown(toPct(Math.min(spot!, v ?? spot!), "level"))} /></label>
          <label className={tile}><span className="text-[13px] text-[var(--ink-2)]">High</span><NumberInput className={big} value={Math.round(spot! * (1 + upPct / 100))} step={step} min={Math.round(spot!)} onChange={(v) => setUp(toPct(Math.max(spot!, v ?? spot!), "level"))} /></label>
        </>)}
      </div>
      {usable && (
        <p className="num text-xs text-[var(--ink-2)]">
          {lvl(spot! * (1 + downPct / 100))} … {lvl(spot! * (1 + upPct / 100))} · {pct(downPct)} / {pct(upPct)} · {Math.round((spot! * downPct) / 100)} / +{Math.round((spot! * upPct) / 100)} pts
        </p>
      )}
    </div>
  );
}
