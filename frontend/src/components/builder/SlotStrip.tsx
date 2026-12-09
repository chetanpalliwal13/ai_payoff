import { Copy, Plus, X } from "@phosphor-icons/react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { WorkspaceApi } from "../../hooks/useWorkspace";
import { MAX_SLOTS } from "../../lib/slots";

const ICON_BTN = "inline-flex size-7items-center justify-center rounded-[5px] text-[var(--ink-3)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-30";

/** Up to four strategies on the same index. Click to switch, double-click the name to rename. */
export default function SlotStrip({ wsApi, onCards }: { wsApi: WorkspaceApi; onCards?: () => void }) {
  const { slots, active } = wsApi;
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const full = slots.length >= MAX_SLOTS;
  const done = () => { if (editing) wsApi.rename(editing, draft); setEditing(null); };
  return (
    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-4 pb-2" role="tablist" aria-label="Strategies in this workspace">
      {slots.map((s) => {
        const on = s.id === active.id;
        return (
          <div key={s.id} className={cn("group flex h-9 shrink-0 items-center gap-2 rounded-full pl-3.5 pr-2 text-[13.5px] transition-colors", on ? "border-2 bg-[var(--surface)] font-semibold shadow-[0_1px_3px_rgba(15,23,42,.14)]" : "border-2 border-transparent bg-[var(--sunken)] text-[var(--ink-2)] hover:text-[var(--ink)]")} style={on ? { borderColor: s.color } : undefined}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
            {editing === s.id ? (
              <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} aria-label="Strategy name"
                onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") setEditing(null); }}
                className="h-6 w-28 rounded bg-[var(--sunken)] px-1.5 text-[13px] font-medium focus:outline-none" />
            ) : (
              <button type="button" role="tab" aria-selected={on} onClick={() => wsApi.setActive(s.id)} onDoubleClick={() => { setEditing(s.id); setDraft(s.name); }}
                title="Click to open, double-click to rename" className="max-w-[10rem] truncate">
                {s.name} <span className="num font-normal text-[var(--ink-3)]">{s.legs.length} leg{s.legs.length === 1 ? "" : "s"}</span>
              </button>
            )}
            {on && <button type="button" className={ICON_BTN} onClick={() => wsApi.duplicate(s.id)} disabled={full} aria-label={`Duplicate ${s.name}`} title={full ? "Four strategies is the limit" : "Duplicate this strategy"}><Copy className="size-3.5" aria-hidden /></button>}
            <button type="button" className={ICON_BTN} onClick={() => { if (!s.legs.length || window.confirm(`Delete ${s.name} and its ${s.legs.length} legs?`)) wsApi.remove(s.id); }} aria-label={`Delete ${s.name}`} title="Delete this strategy"><X className="size-3.5" aria-hidden /></button>
          </div>
        );
      })}
      <button type="button" onClick={() => wsApi.add()} disabled={full} aria-label="New strategy" title={full ? "Four strategies is the limit" : "Start another strategy"}
        className="flex h-9 shrink-0 items-center gap-1 rounded-full border-2 border-dashed border-[var(--line)] px-3 text-[13px] font-medium text-[var(--ink-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40">
        <Plus className="size-3.5" aria-hidden />New
      </button>
      {onCards && slots.length > 1 && <button type="button" onClick={onCards} className="ml-auto h-9 shrink-0 rounded-full px-3 text-[13px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]" title="See every strategy's legs and payoff side by side">Show cards</button>}
    </div>
  );
}
