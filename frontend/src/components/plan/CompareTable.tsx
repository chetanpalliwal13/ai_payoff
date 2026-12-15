import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, Trophy, Warning } from "@phosphor-icons/react";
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
  const body = children;
  return (
    <th scope="col" aria-sort={k && k === cur ? (dir === 1 ? "ascending" : "descending") : undefined}
      className={`!border-b-2 !border-[var(--line)] !bg-[linear-gradient(180deg,var(--sunken),color-mix(in_srgb,var(--sunken)_55%,var(--surface)))] !py-3.5 !text-[13.5px] !font-semibold !tracking-[0.01em] !text-[var(--ink)] first:rounded-tl-[9px] last:rounded-tr-[9px] ${right ? "text-right" : ""}`}>
      {k ? (
        <button onClick={() => onSort(k)} className={`inline-flex items-center gap-1.5 rounded-md transition-colors hover:text-[var(--ink)] ${k === cur ? "text-[var(--ink)]" : ""}`}>
          {body}<span aria-hidden className={`text-[12px] ${k === cur ? "text-[var(--accent)]" : "text-[var(--ink-3)] opacity-60"}`}>{k === cur ? (dir === 1 ? "▲" : "▼") : "⇅"}</span>
        </button>
      ) : body}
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
    <div className={flat ? "max-h-[32rem] overflow-auto" : "card max-h-[32rem] overflow-auto"}>
      <table className="tbl min-w-[960px]">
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
          {sorted.map((r, i) => {
            const a = r.a, on = r.rank === selected;
            return (
              <motion.tr key={r.rank} tabIndex={0} onClick={() => onSelect(r.rank)}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, delay: Math.min(i, 4) * 0.04 }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(r.rank); } }}
                aria-selected={on}
                className="cursor-pointer">
                <td className="min-w-[15rem]">
                  <div className="flex items-center gap-3">
                    <span className={`num grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${r.rank === bestRank ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--accent-soft)] text-[var(--accent)]"}`}>{r.rank === bestRank ? <Trophy weight="fill" className="size-3.5" /> : r.rank}</span>
                    <div className="min-w-0">
                      <div className="t-body font-medium">{a.name}</div>
                      <div className="t-caption">{r.rank === bestRank && <span className="font-medium !text-[var(--good-ink)]">Best on risk, </span>}{r.title}</div>
                    </div>
                  </div>
                </td>
                <td className="text-right font-medium text-[var(--good-ink)]">{a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit)}</td>
                <td className="text-right font-medium text-[var(--bad-ink)]">{a.max_loss_unlimited ? "Unlimited" : inr(a.max_loss)}</td>
                <td>{a.breakevens.length ? <div className="flex flex-col gap-0.5">{a.breakevens.map((b, j) => <div key={j} className="flex items-baseline gap-2"><span className="font-medium">{lvl(b.level)}</span><span className={`text-xs ${b.pct < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]"}`}>{pct(b.pct)}</span></div>)}</div> : <span className="text-[var(--ink-3)]">none</span>}</td>
                <td className="text-right">{inr(Math.abs(a.net_premium))} <span className="t-caption">{a.net_premium >= 0 ? "cr" : "dr"}</span></td>
                <td className="text-right">{inr(a.margin.estimate)}</td>
                <td className="text-right font-medium">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</td>
                <td><span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium ${a.naked ? "bg-[var(--bad-soft)] text-[var(--bad-ink)]" : "bg-[var(--good-soft)] text-[var(--good-ink)]"}`}>{a.naked ? <Warning weight="fill" className="size-3" /> : <ShieldCheck weight="fill" className="size-3" />}{a.naked ? "High risk" : "Defined"}</span></td>
              </motion.tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
