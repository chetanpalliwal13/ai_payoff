import type { CSSProperties, ReactNode } from "react";
import { ArrowsHorizontal, CalendarCheck, Coins, PencilSimple, ShieldCheck, Stack, Wallet, ArrowClockwise } from "@phosphor-icons/react";
import { Button } from "../ui";
import { inr, pct } from "../../lib/format";
import type { OptimizeRequest } from "../../api";
import { indexLook } from "./IndexPicker";
import { toneStyle, type Tone } from "./RangeInput";

function Chip({ icon, tone, children }: { icon: ReactNode; tone: Tone; children: ReactNode }) {
  return (
    <span style={toneStyle(tone) as CSSProperties}
      className="num inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[color-mix(in_srgb,var(--t)_22%,var(--line))] bg-[color-mix(in_srgb,var(--t)_8%,var(--surface))] pl-1.5 pr-3 text-[13px] font-medium">
      <span className="grid size-5 place-items-center rounded-full bg-[color-mix(in_srgb,var(--t)_18%,transparent)] text-[var(--t)]">{icon}</span>
      {children}
    </span>
  );
}

/** Summary of the run as tinted chips, plus Edit / Re-run. */
export default function ViewBar({ req, index, lotSize, busy, canRun, onEdit, onRerun, expiries }: {
  expiries?: string[]; req: OptimizeRequest; index: string; lotSize?: number | null; busy: boolean; canRun: boolean; onEdit: () => void; onRerun: () => void;
}) {
  const look = indexLook(index);
  const ic = "size-3.5";
  return (
    <div className="card flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 basis-[22rem] flex-wrap items-center gap-2">
        <Chip tone={look.tone} icon={<span className="text-[12px] font-bold">{look.mark.slice(0, 2)}</span>}>{index}</Chip>
        <Chip tone="rose" icon={<ArrowsHorizontal weight="bold" className={ic} />}>{pct(req.down_pct)} to {pct(req.up_pct)}</Chip>
        {expiries && expiries.length > 0 && <Chip tone="cyan" icon={<CalendarCheck weight="fill" className={ic} />}>{expiries.length} expir{expiries.length > 1 ? "ies" : "y"}</Chip>}
        <Chip tone="good" icon={<Coins weight="fill" className={ic} />}>Min profit {inr(req.target_profit)}</Chip>
        <Chip tone="violet" icon={<Wallet weight="fill" className={ic} />}>{req.capital ? `Capital ${inr(req.capital)}` : "No capital limit"}</Chip>
        <Chip tone="warn" icon={<Stack weight="fill" className={ic} />}>{lotSize ? `Lot ${lotSize}, ` : ""}{req.max_lots_per_strike} lots, {req.max_legs} legs</Chip>
        {req.defined_risk_only && <Chip tone="teal" icon={<ShieldCheck weight="fill" className={ic} />}>Defined risk</Chip>}
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" className="h-9 rounded-lg text-[13px]" icon={<PencilSimple weight="bold" className="size-3.5" />} onClick={onEdit}>Edit view</Button>
        <Button size="sm" kind="primary" className="h-9 rounded-lg text-[13px]" icon={<ArrowClockwise weight="bold" className="size-3.5" />} loading={busy} onClick={onRerun} disabled={busy || !canRun}>Re-run</Button>
      </div>
    </div>
  );
}
