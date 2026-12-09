import { useEffect, useState, type ReactNode } from "react";
import { parseLegQuery, type LegRequest } from "@/lib/addLeg";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/shadcn/command";

export interface PaletteItem { id: string; label: string; hint?: string; icon?: ReactNode; shortcut?: string; group: string; run: () => void }

/** Cmd/Ctrl+K quick jump: every page and action reachable in two keystrokes. */
export default function CommandPalette({ items, onLeg }: { items: PaletteItem[]; onLeg?: (r: LegRequest) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => { if (!open) setQ(""); }, [open]);
  const leg = onLeg ? parseLegQuery(q) : null;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Jump to" description="Search pages and actions">
      <CommandInput value={q} onValueChange={setQ} placeholder="Jump to a page, or type a leg such as buy 24500 CE" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        {leg && onLeg && (
          <CommandGroup heading="Add to Live builder">
            {([leg.dir, -leg.dir] as (1 | -1)[]).map((dir) => {
              const word = dir > 0 ? "Buy" : "Sell";
              const label = `${word} 1 lot ${leg.strike} ${leg.right === "C" ? "CE" : "PE"}`;
              return (
                <CommandItem key={dir} value={`${q} ${label}`} onSelect={() => { setOpen(false); onLeg({ ...leg, dir }); }}>
                  <span className={`inline-flex h-5 min-w-9 items-center justify-center rounded px-1.5 text-[11.5px] font-bold text-white ${dir > 0 ? "bg-[var(--accent)]" : "bg-[var(--bad)]"}`}>{word.toUpperCase()}</span>
                  <span>{label}</span>
                  <span className="ml-1 text-xs text-[var(--ink-2)]">added to the strategy you are editing</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {groups.map((g) => (
          <CommandGroup key={g} heading={g}>
            {items.filter((i) => i.group === g).map((i) => (
              <CommandItem key={i.id} value={`${i.label} ${i.hint ?? ""}`} onSelect={() => { setOpen(false); i.run(); }}>
                {i.icon}
                <span>{i.label}</span>
                {i.hint && <span className="ml-1 text-xs text-[var(--ink-2)]">{i.hint}</span>}
                {i.shortcut && <CommandShortcut>{i.shortcut}</CommandShortcut>}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}

export function openPalette() { dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true })); }
