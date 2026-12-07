import { useMemo, useState } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import type { IndexInfo, IndexQuote } from "../../api";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/shadcn/command";
import { cn } from "@/lib/utils";

const MAX_PILLS = 5;
const DEFAULT_POPULAR = ["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCPNIFTY"];

function Change({ q, className }: { q?: IndexQuote; className?: string }) {
  if (q?.change_pct == null) return null;
  const up = (q.change ?? q.change_pct) >= 0;
  return <span className={cn("num text-xs font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]", className)}>{up ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%</span>;
}

function unavailableWhy(i: IndexInfo) {
  return i.unavailable_reason || "Not available on this data source yet (switch to Mock on the Connect page)";
}

/** Pick the underlying: popular indexes as pills, everything else behind a searchable "More" list. */
export default function IndexPicker({ indices, quotes, value, onChange }: { indices: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (code: string) => void }) {
  const list = useMemo<IndexInfo[]>(() => (indices.length ? indices : [{ code: "NIFTY", name: "Nifty 50", exchange: "NSE", available: true } as IndexInfo]), [indices]);
  const [open, setOpen] = useState(false);
  const q = (code: string) => quotes.find((x) => x.code === code);
  const curInfo = list.find((i) => i.code === value);

  // Popular set: backend flag if present, else a sensible default; capped so pills fit one or two rows.
  const hasFlag = list.some((i) => i.popular !== undefined);
  let pills = list.filter((i) => (hasFlag ? i.popular : DEFAULT_POPULAR.includes(i.code))).slice(0, MAX_PILLS);
  if (!pills.length) pills = list.slice(0, MAX_PILLS);
  // The selected index is always visible as an active pill.
  if (curInfo && !pills.some((p) => p.code === value)) pills = [...pills, curInfo];
  const overflow = list.length > pills.length || list.some((i) => !pills.includes(i));

  const groups = useMemo(() => {
    const m = new Map<string, IndexInfo[]>();
    for (const i of list) {
      const g = i.group || i.exchange || "Indexes";
      m.set(g, [...(m.get(g) ?? []), i]);
    }
    return [...m.entries()];
  }, [list]);

  const caption = curInfo
    ? `${curInfo.name}${curInfo.lot_size ? ` · lot ${curInfo.lot_size}` : ""} · ${curInfo.weekly ? "weekly + monthly expiry" : "monthly expiry"}`
    : "";

  const pick = (i: IndexInfo) => { if (!i.available) return; onChange(i.code); setOpen(false); };

  // Roving arrow-key navigation across the enabled radios.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
    const idx = radios.findIndex((r) => r === document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    const next = radios[(idx + dir + radios.length) % radios.length];
    next.focus(); next.click();
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div role="radiogroup" aria-label="Index" className="flex flex-wrap gap-1.5" onKeyDown={onKeyDown}>
        {pills.map((i) => {
          const on = i.code === value;
          const qq = q(i.code);
          return (
            <button key={i.code} type="button" role="radio" aria-checked={on} tabIndex={on || (!pills.some((p) => p.code === value) && i === pills[0]) ? 0 : -1}
              disabled={!i.available} onClick={() => pick(i)}
              title={i.available ? `${i.name} · lot ${i.lot_size ?? "?"}` : `${i.name}: ${unavailableWhy(i)}`}
              className={cn("flex h-10 items-center gap-2 rounded-[10px] border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40",
                on ? "border-[var(--ink)] bg-[var(--surface-2)] font-semibold text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink)] hover:border-[var(--ink-2)]")}>
              {i.code}
              <Change q={qq} />
            </button>
          );
        })}
        {overflow && (
          <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
            <PopoverPrimitive.Trigger asChild>
              <button type="button" aria-haspopup="listbox" aria-expanded={open}
                className="flex h-10 items-center gap-1 rounded-[10px] border border-dashed border-[var(--line)] px-3.5 text-[13px] font-medium text-[var(--ink-2)] transition-colors hover:border-[var(--ink-2)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]">
                More <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
              </button>
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal>
              <PopoverPrimitive.Content align="start" sideOffset={6} collisionPadding={12}
                className="z-50 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-xl">
                <Command className="!rounded-none !bg-transparent" filter={(v, s) => (v.toLowerCase().includes(s.toLowerCase()) ? 1 : 0)}>
                  <CommandInput placeholder="Search indexes…" />
                  <CommandList className="max-h-72">
                    <CommandEmpty>No index matches.</CommandEmpty>
                    {groups.map(([g, items]) => (
                      <CommandGroup key={g} heading={groups.length > 1 ? g : undefined}>
                        {items.map((i) => {
                          const qq = q(i.code);
                          return (
                            <CommandItem key={i.code} value={`${i.code} ${i.name} ${i.exchange ?? ""}`} disabled={!i.available} onSelect={() => pick(i)}
                              className="flex items-center gap-2 py-2">
                              <Check className={cn("size-4 shrink-0", i.code === value ? "opacity-100" : "opacity-0")} />
                              <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-sm font-medium">{i.name}</span>
                                <span className="num truncate text-[11px] text-[var(--ink-2)]">
                                  {i.available ? (i.lot_size ? `lot ${i.lot_size}` : i.code) : unavailableWhy(i)}
                                </span>
                              </span>
                              {i.exchange && <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--ink-2)]">{i.exchange}</span>}
                              <Change q={qq} className="w-14 text-right" />
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    ))}
                  </CommandList>
                </Command>
              </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
          </PopoverPrimitive.Root>
        )}
      </div>
      {caption && <p className="num text-xs text-[var(--ink-2)]">{caption}</p>}
    </div>
  );
}
