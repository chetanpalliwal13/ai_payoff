import { Pencil } from "lucide-react";
import { Button } from "../ui";
import { inr, pct } from "../../lib/format";
import type { OptimizeRequest } from "../../api";

/** Slim sticky bar shown after a run: the view as chips, plus Edit / Re-run. */
export default function ViewBar({ req, index, lotSize, busy, canRun, onEdit, onRerun, expiries }: {
  expiries?: string[]; req: OptimizeRequest; index: string; lotSize?: number | null; busy: boolean; canRun: boolean; onEdit: () => void; onRerun: () => void;
}) {
  const chip = "num whitespace-nowrap rounded-lg border border-[var(--line)] px-3 py-1 t-small";
  return (
    <div className="sticky top-[calc(var(--header-h,68px)+8px)] z-10 flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)]/95 px-3 py-2 backdrop-blur">
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
        <span className={`${chip} !border-[var(--ink)] font-medium`}>{index} {pct(req.down_pct)} … {pct(req.up_pct)}</span>
        {expiries && expiries.length > 0 && <span className={chip}>{expiries.length} expir{expiries.length > 1 ? "ies" : "y"}</span>}
        <span className={chip}>min profit {inr(req.target_profit)}</span>
        <span className={chip}>capital {req.capital ? inr(req.capital) : "no limit"}</span>
        <span className={chip}>{lotSize ? `lot ${lotSize} · ` : ""}{req.max_lots_per_strike} lots · {req.max_legs} legs</span>
        {req.defined_risk_only && <span className={chip}>defined risk</span>}
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" className="h-9 rounded-lg text-[13px]" icon={<Pencil className="size-3.5" />} onClick={onEdit}>Edit view</Button>
        <Button size="sm" kind="primary" className="h-9 rounded-lg text-[13px]" loading={busy} onClick={onRerun} disabled={busy || !canRun}>Re-run</Button>
      </div>
    </div>
  );
}
