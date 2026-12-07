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

export function RiskBadge({ a }: { a: Analysis }) {
  return a.naked
    ? <span className="rounded-md bg-[var(--bad)] px-2 py-0.5 text-xs font-bold text-white">HIGH RISK</span>
    : <span className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-medium text-[var(--ink-2)]">Defined risk</span>;
}

function Th({ k, children, right, cur, dir, onSort }: { k?: SortKey; children: string; right?: boolean; cur: SortKey; dir: 1 | -1; onSort: (k: SortKey) => void }) {
  return (
    <th scope="col" aria-sort={k && k === cur ? (dir === 1 ? "ascending" : "descending") : undefined}
      className={`whitespace-nowrap px-3 py-2 text-xs font-medium uppercase tracking-wide text-[var(--ink-2)] ${right ? "text-right" : "text-left"}`}>
      {k ? (
        <button onClick={() => onSort(k)} className={`inline-flex items-center gap-1 uppercase hover:text-[var(--ink)] ${k === cur ? "text-[var(--ink)]" : ""}`}>
          {children}<span aria-hidden>{k === cur ? (dir === 1 ? "▲" : "▼") : ""}</span>
        </button>
      ) : children}
    </th>
  );
}

/** Sortable side-by-side comparison of the strategies; clicking a row selects it. */
export default function CompareTable({ rows, selected, bestRank, onSelect }: {
  rows: CompareRow[]; selected: number | null; bestRank: number | null; onSelect: (rank: number) => void;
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
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-sm">
        <thead className="border-b border-[var(--line)] bg-[var(--surface-2)]">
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
                className={`cursor-pointer border-b border-[var(--line)] last:border-0 hover:bg-[var(--surface-2)] ${on ? "bg-[var(--accent-soft)]" : ""}`}>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ${a.naked ? "bg-[var(--bad)]" : "brand-gradient"}`}>{r.rank}</span>
                    <div className="min-w-0">
                      <div className="font-medium">{r.rank === bestRank && <span className="mr-1 text-[var(--good-ink)]" title="Best on risk">★</span>}{a.name}</div>
                      <div className="text-xs text-[var(--ink-2)]">{r.title}</div>
                    </div>
                  </div>
                </td>
                <td className="num px-3 py-2.5 text-right text-[var(--good-ink)]">{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit)}</td>
                <td className="num px-3 py-2.5 text-right text-[var(--bad-ink)]">{a.max_loss_unlimited ? "Unlimited" : inr(a.max_loss)}</td>
                <td className="num px-3 py-2.5 text-xs">{a.breakevens.length ? a.breakevens.map((b) => `${lvl(b.level)} (${pct(b.pct)})`).join(" · ") : "none"}</td>
                <td className="num px-3 py-2.5 text-right">{inr(Math.abs(a.net_premium))} <span className="text-xs text-[var(--ink-2)]">{a.net_premium >= 0 ? "credit" : "debit"}</span></td>
                <td className="num px-3 py-2.5 text-right">{inr(a.margin.estimate)}</td>
                <td className="num px-3 py-2.5 text-right">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</td>
                <td className="px-3 py-2.5"><RiskBadge a={a} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
