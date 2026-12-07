import { useMemo, useState } from "react";
import type { Analysis } from "../../api";
import { inr, lvl, pct } from "../../lib/format";

export interface CompareRow { rank: number; title: string; a: Analysis; }

type SortKey = "rank" | "maxProfit" | "maxLoss" | "premium" | "margin" | "roi";

const val = (r: CompareRow, k: SortKey): number => {
  const a = r.a;
  switch (k) {
    case "rank": return r.rank;
    case "maxProfit": return a.max_profit_unlimited ? Infinity : a.max_profit ?? -Infinity;
    case "maxLoss": return a.max_loss_unlimited ? Infinity : a.max_loss ?? 0;
    case "premium": return a.net_premium;
    case "margin": return a.margin.estimate;
    case "roi": return a.return_on_margin ?? -Infinity;
  }
};

function Th({ k, children, right, cur, dir, onSort }: { k?: SortKey; children: string; right?: boolean; cur: SortKey; dir: 1 | -1; onSort: (k: SortKey) => void }) {
  return (
    <th scope="col" aria-sort={k && k === cur ? (dir === 1 ? "ascending" : "descending") : undefined}
      className={`sticky top-0 z-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-xs font-normal text-[var(--ink-2)] ${right ? "text-right" : "text-left"}`}>
      {k ? (
        <button onClick={() => onSort(k)} className={`inline-flex items-center gap-1 hover:text-[var(--ink)] ${k === cur ? "font-medium text-[var(--ink)]" : ""}`}>
          {children}<span aria-hidden className="w-2 text-[9px]">{k === cur ? (dir === 1 ? "▲" : "▼") : ""}</span>
        </button>
      ) : children}
    </th>
  );
}

/** Sortable side-by-side comparison; hairline rows, aligned numbers, sticky header. Click a row to open it. */
export default function CompareTable({ rows, selected, bestRank, onSelect, flat }: {
  rows: CompareRow[]; selected: number | null; bestRank: number | null; onSelect: (rank: number) => void;
  /** no card chrome (when already inside a section) */
  flat?: boolean;
}) {
  const [key, setKey] = useState<SortKey>("rank");
  const [dir, setDir] = useState<1 | -1>(1);
  const sorted = useMemo(() => [...rows].sort((x, y) => {
    const p = val(x, key), q = val(y, key);
    return (p === q ? 0 : p < q ? -1 : 1) * dir;
  }), [rows, key, dir]);
  const sortBy = (k: SortKey) => {
    if (k === key) setDir((d) => (d === 1 ? -1 : 1));
    else { setKey(k); setDir(k === "rank" || k === "maxLoss" || k === "margin" ? 1 : -1); }
  };
  const th = { cur: key, dir, onSort: sortBy };
  return (
    <div className={flat ? "max-h-[32rem] overflow-auto" : "card max-h-[32rem] overflow-auto px-3 py-1"}>
      <table className="w-full min-w-[960px] border-collapse text-sm">
        <thead>
          <tr>
            <Th k="rank" {...th}>Strategy</Th>
            <Th k="maxProfit" right {...th}>Max profit</Th>
            <Th k="maxLoss" right {...th}>Max loss</Th>
            <Th {...th}>Breakevens</Th>
            <Th k="premium" right {...th}>Net premium</Th>
            <Th k="margin" right {...th}>Margin (est.)</Th>
            <Th k="roi" right {...th}>Return on margin</Th>
            <Th {...th}>Risk</Th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const a = r.a, on = r.rank === selected;
            return (
              <tr key={r.rank} tabIndex={0} onClick={() => onSelect(r.rank)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(r.rank); } }}
                aria-selected={on}
                className={`cursor-pointer border-b border-[var(--line)] last:border-0 hover:bg-[var(--surface-2)] ${on ? "bg-[var(--surface-2)]" : ""}`}>
                <td className={`px-3 py-3 ${on ? "shadow-[inset_2px_0_0_var(--ink)]" : ""}`}>
                  <div className="flex items-baseline gap-2">
                    <span className="num w-4 shrink-0 text-[13px] text-[var(--ink-2)]">{r.rank}</span>
                    <div className="min-w-0">
                      <div className="font-medium">{a.name}{r.rank === bestRank && <span className="ml-2 text-xs font-medium text-[var(--good-ink)]">Best on risk</span>}</div>
                      <div className="text-xs text-[var(--ink-2)]">{r.title}</div>
                    </div>
                  </div>
                </td>
                <td className="num px-3 py-3 text-right text-[var(--good-ink)]">{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit)}</td>
                <td className="num px-3 py-3 text-right text-[var(--bad-ink)]">{a.max_loss_unlimited ? "Unlimited" : inr(a.max_loss)}</td>
                <td className="num px-3 py-3 text-[13px] text-[var(--ink-2)]">{a.breakevens.length ? a.breakevens.map((b) => `${lvl(b.level)} (${pct(b.pct)})`).join(" · ") : "none"}</td>
                <td className="num px-3 py-3 text-right">{inr(Math.abs(a.net_premium))} <span className="text-xs text-[var(--ink-2)]">{a.net_premium >= 0 ? "cr" : "dr"}</span></td>
                <td className="num px-3 py-3 text-right">{inr(a.margin.estimate)}</td>
                <td className="num px-3 py-3 text-right">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</td>
                <td className={`px-3 py-3 text-[13px] ${a.naked ? "font-medium text-[var(--bad-ink)]" : "text-[var(--ink-2)]"}`}>{a.naked ? "High risk" : "Defined"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
