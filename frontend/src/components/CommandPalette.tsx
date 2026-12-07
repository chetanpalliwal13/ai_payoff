import { useEffect, useState, type ReactNode } from "react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/shadcn/command";

export interface PaletteItem { id: string; label: string; hint?: string; icon?: ReactNode; shortcut?: string; group: string; run: () => void }

/** Cmd/Ctrl+K quick jump: every page and action reachable in two keystrokes. */
export default function CommandPalette({ items }: { items: PaletteItem[] }) {
  const [open, setOpen] = useState(false);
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
      <CommandInput placeholder="Jump to a page or action…" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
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
