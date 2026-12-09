import { BookmarkSimple, WarningCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { api, type SavedRow } from "../../api";
import { Popover, PopoverContent, PopoverTrigger } from "../shadcn/popover";
import type { StrategySlot } from "../../lib/slots";
import { Spinner } from "../ui";
import { TOOL_BTN } from "./buttons";

/** Opens a strategy from the Saved library as a new strategy in this workspace. */
export default function SavedPicker({ index, disabled, onOpen }: { index: string; disabled: boolean; onOpen: (over: Partial<StrategySlot>) => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<SavedRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) { setRows(null); setErr(null); api.strategies().then(setRows).catch((e) => setErr(e instanceof Error ? e.message : String(e))); }
  };
  const pick = async (r: SavedRow) => {
    setBusyId(r.id);
    try {
      const s = await api.strategy(r.id);
      const p = s.payload;
      const legs = p.legs.map((l) => ({ expiry: l.expiry, strike: l.strike, right: l.right, lots: l.lots, ...(l.price != null ? { price: l.price } : {}) }));
      onOpen({ name: r.name.slice(0, 40), legs, down: p.down_pct, up: p.up_pct, target: p.target_profit, maxLots: Math.max(3, ...legs.map((l) => Math.abs(l.lots))) });
      setOpen(false);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusyId(null); }
  };
  // strategies saved before the index was recorded are offered everywhere, the rest only on their own index
  const mine = (rows ?? []).filter((r) => !r.underlying || r.underlying === index);
  const hidden = (rows ?? []).length - mine.length;

  return (
    <Popover open={open} onOpenChange={(v) => { if (v !== open) toggle(); }}>
      <PopoverTrigger asChild>
        <button type="button" className={TOOL_BTN} disabled={disabled} title={disabled ? "The workspace is full" : "Open a strategy you saved earlier"}>
          <BookmarkSimple className="size-4" aria-hidden />Open saved
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Saved strategies">
        <div>
            <div className="px-3 pb-1 pt-2 text-[12.5px] font-medium text-[var(--ink-3)]">Saved strategies for {index}</div>
            {rows === null && !err && <div className="flex items-center gap-2 px-3 py-4 text-[13px] text-[var(--ink-3)]"><Spinner /> Loading</div>}
            {err && <div className="px-3 py-3 text-[13px] text-[var(--bad-ink)]">{err}</div>}
            {rows && mine.length === 0 && <div className="px-3 py-4 text-[13px] text-[var(--ink-3)]">Nothing saved for {index} yet. Use Save on a strategy and it will show up here.</div>}
            <ul className="max-h-[20rem] overflow-y-auto thin-scroll">
              {mine.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => void pick(r)} disabled={busyId !== null} className="flex w-full flex-col gap-0.5 rounded-[6px] px-3 py-2 text-left transition-colors hover:bg-[var(--hover)] disabled:opacity-60">
                    <span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.name}</span>{busyId === r.id && <Spinner />}
                      {r.naked && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--bad-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--bad-ink)]"><WarningCircle weight="fill" className="size-3" aria-hidden />Naked short</span>}</span>
                    <span className="truncate text-[12px] text-[var(--ink-3)]">{r.strategy_name || r.summary} saved {new Date(r.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}{r.underlying ? "" : ", index not recorded"}</span>
                  </button>
                </li>
              ))}
            </ul>
            {hidden > 0 && <div className="border-t border-[var(--line-soft)] px-3 py-2 text-[12px] text-[var(--ink-3)]">{hidden} saved on other indices are hidden.</div>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
