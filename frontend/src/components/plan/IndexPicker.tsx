import { useMemo, useState } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import type { IndexInfo, IndexQuote } from "../../api";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/shadcn/command";
import { lvl } from "../../lib/format";
import { cn } from "@/lib/utils";

function Change({ q, className }: { q?: IndexQuote; className?: string }) {
  if (q?.change_pct == null) return null;
  const up = (q.change ?? q.change_pct) >= 0;
  return <span className={cn("num text-xs font-medium", up ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]", className)}>{up ? "+" : "−"}{Math.abs(q.change_pct).toFixed(2)}%</span>;
}

function unavailableWhy(i: IndexInfo) {
  return i.unavailable_reason || "Not available on this data source yet (switch to Mock on the Connect page)";
}

/** Pick the underlying with one searchable dropdown (like Sensibull's symbol box): name, live level and day change on the trigger; every index with its price in the list. */
export default function IndexPicker({ indices, quotes, value, onChange }: { indices: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (code: string) => void }) {
  const list = useMemo<IndexInfo[]>(() => (indices.length ? indices : [{ code: "NIFTY", name: "Nifty 50", exchange: "NSE", available: true } as IndexInfo]), [indices]);
  const [open, setOpen] = useState(false);
  const q = (code: string) => quotes.find((x) => x.code === code);
  const cur = list.find((i) => i.code === value);
  const curQ = q(value);

  const groups = useMemo(() => {
    const m = new Map<string, IndexInfo[]>();
    for (const i of list) {
      const g = i.group || i.exchange || "Indexes";
      m.set(g, [...(m.get(g) ?? []), i]);
    }
    return [...m.entries()];
  }, [list]);

  const pick = (i: IndexInfo) => { if (!i.available) return; onChange(i.code); setOpen(false); };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label="Index"
          className="flex h-10 w-full items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-transparent px-3 text-left transition-colors hover:border-[var(--ink)]/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink)]">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-[15px] font-semibold">{cur?.code ?? value}</span>
            <span className="truncate text-xs text-[var(--ink-2)]">{cur?.name}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {curQ?.spot ? <span className="num text-sm font-medium">{lvl(curQ.spot)}</span> : null}
            <Change q={curQ} />
            <ChevronDown className={cn("size-4 text-[var(--ink-2)] transition-transform", open && "rotate-180")} />
          </span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={6} collisionPadding={12}
          className="z-50 w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-xl">
          <Command className="!rounded-none !bg-transparent" filter={(v, s) => (v.toLowerCase().includes(s.toLowerCase()) ? 1 : 0)}>
            <CommandInput placeholder="Search indexes…" />
            <CommandList className="max-h-80">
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
                          <span className="truncate text-sm font-medium">{i.code}</span>
                          <span className="truncate text-xs text-[var(--ink-2)]">
                            {i.available ? `${i.name} · lot ${i.lot_size ?? "?"} · ${i.weekly ? "weekly" : "monthly"}` : unavailableWhy(i)}
                          </span>
                        </span>
                        <span className="flex flex-col items-end">
                          {qq?.spot ? <span className="num text-sm font-medium">{lvl(qq.spot)}</span> : null}
                          <Change q={qq} />
                        </span>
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
  );
}
