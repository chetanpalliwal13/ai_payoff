import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** One muted line for slots without a qualifying strategy, with a disclosure of each reason. */
export default function EmptySlotsNote({ slots }: { slots: { rank: number; title: string; empty_reason?: string | null }[] }) {
  const [open, setOpen] = useState(false);
  if (!slots.length) return null;
  return (
    <div className="t-small text-[var(--ink-2)]">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex flex-wrap items-center gap-x-1.5 text-left hover:text-[var(--ink)]">
        <span>{slots.length} slot{slots.length > 1 ? "s" : ""} had no qualifying strategy: {slots.map((s) => s.title).join(", ")}.</span>
        <span className="flex items-center gap-0.5 underline">why? <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} /></span>
      </button>
      {open && (
        <ul className="mt-2 t-caption flex flex-col gap-1.5 border-l border-[var(--line)] pl-3">
          {slots.map((s) => <li key={s.rank}><span className="font-medium text-[var(--ink)]">#{s.rank} {s.title}:</span> {s.empty_reason ?? "No strategy met the target."}</li>)}
        </ul>
      )}
    </div>
  );
}
