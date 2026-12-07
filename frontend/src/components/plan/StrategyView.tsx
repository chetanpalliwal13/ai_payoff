import { useState, type ReactNode } from "react";
import { Copy, Download, Pencil, Save, ShieldCheck, TriangleAlert } from "lucide-react";
import { useApp } from "../../App";
import { api, toPricedLegs, type Analysis, type RepairLeg } from "../../api";
import { inr, lvl, pct } from "../../lib/format";
import Explorer from "../Explorer";
import { UnderlyingCtx } from "../../lib/underlying";
import { MaxLossSugs } from "../Repairs";
import { CostPanel, HedgePanel, NakedWarning, StressTable, type HedgeLeg } from "../Strategy";
import { Button, DataBadge, KpiTile, Pill, Segmented } from "../ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/shadcn/tabs";
import { cn } from "@/lib/utils";

function Panel({ title, right, children, className = "" }: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("card overflow-hidden", className)}>
      <header className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
        <h3 className="text-[15px] font-medium">{title}</h3>
        {right}
      </header>
      <div className="px-5 pb-5 pt-2">{children}</div>
    </section>
  );
}

/** Orders as compact leg cards: side chip, contract, size, price, premium. */
function LegList({ a }: { a: Analysis }) {
  const [copied, setCopied] = useState(false);
  const text = a.legs.map((l) => `${l.side} ${l.lots} lot (${l.quantity} qty) ${a.underlying ?? "NIFTY"} ${l.expiry} ${l.strike} ${l.right}E @ limit ${l.entry_price.toFixed(2)}`).join("\n");
  return (
    <div className="flex flex-col gap-2">
      {a.legs.map((l, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] px-3.5 py-3">
          <span className={cn("w-12 rounded-full py-1 text-center text-[11px] font-bold", l.side === "BUY" ? "bg-[var(--good)] text-black" : "bg-[var(--bad)] text-white")}>{l.side}</span>
          <div className="min-w-0 flex-1">
            <div className="num truncate text-sm font-semibold">{l.strike} {l.right}E <span className="text-xs font-normal text-[var(--ink-2)]">{l.expiry}</span></div>
            <div className="num text-xs text-[var(--ink-2)]">{l.lots} lot · {l.quantity} qty · {l.bid?.toFixed(2) ?? "—"} / {l.ask?.toFixed(2) ?? "—"}</div>
          </div>
          <div className="text-right">
            <div className="num text-sm font-semibold">₹{l.entry_price.toFixed(2)}</div>
            <div className={cn("num text-xs", l.premium_cashflow < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]")}>{inr(l.premium_cashflow, { sign: true })}</div>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between pt-1">
        <span className="text-xs text-[var(--ink-2)]">Manual execution. QuantDrift never sends orders.</span>
        <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
          {copied ? "Copied" : "Copy orders"}
        </Button>
      </div>
    </div>
  );
}

interface Props {
  a: Analysis; rank: number; title: string; best?: string;
  combos: Analysis[]; comboIdx: number; all?: CompareRow[]; onCombo: (i: number) => void; onPick?: (rank: number) => void;
  onEdit?: () => void; onApplyHedge: (h: HedgeLeg) => void; onMap: (add: RepairLeg[], title?: string) => void;
}

/** Selected strategy: headline + actions, KPI strip, payoff explorer; orders & costs beside; analysis tabs below. */
export default function StrategyView({ a, rank, title, best, combos, comboIdx, onCombo, onEdit, onApplyHedge, onMap, all, onPick }: Props) {
  const { capital } = useApp();
  const [note, setNote] = useState<string | null>(null);
  const legs = toPricedLegs(a);
  const save = async () => {
    const name = prompt("Name this strategy", `${a.name} ${new Date().toLocaleDateString("en-IN")}`);
    if (!name) return;
    const r = await api.save({ name, legs, reference_spot: a.reference_spot, down_pct: a.range.down_pct, up_pct: a.range.up_pct, target_profit: a.target });
    setNote(`Saved as #${r.id}`);
  };
  const exportReport = async () => {
    const curve = await api.curve({ legs, reference_spot: a.reference_spot, center: a.reference_spot, window_pct: 15, step_pct: 0.25, include_mtm: true, mtm_days_forward: 0, lot_size: a.lot_size }).catch(() => null);
    const html = await api.report(a, `QuantDrift · ${a.name}`, curve, capital);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const link = document.createElement("a");
    link.href = url; link.download = `quantdrift-${a.name.replace(/\s+/g, "-").toLowerCase()}.html`; link.click();
    URL.revokeObjectURL(url);
  };
  const unl = (v: number | null, u: boolean) => (u || v === null ? "Unlimited" : inr(v));
  const u = a.underlying ?? "NIFTY";
  return (
    <UnderlyingCtx.Provider value={u}>
    <div className="flex flex-col gap-4">
      {/* headline */}
      <div className="card flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[var(--ink-2)]">#{rank} · {title}</span>
            {best && <span title={best} className="rounded-full bg-[var(--good-fill)] px-2 py-0.5 text-[11px] font-semibold text-[var(--good-ink)]">★ Best on risk</span>}
          </div>
          <h2 className="text-3xl font-medium tracking-tight">{a.name}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-2)]">{a.summary}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {a.naked ? <Pill tone="bad">⚠ High risk · uncovered</Pill> : <Pill>Defined risk</Pill>}
            {a.target !== null && (a.meets_target ? <Pill tone="good">✓ Meets target</Pill> : <Pill tone="warn">✕ Target not met</Pill>)}
            <DataBadge status={a.data_status?.split("/")[0]} />
            {!a.executable && <Pill tone="warn" title={a.pricing_label}>Indicative</Pill>}
            <span className="num text-xs text-[var(--ink-2)]">{a.legs.length} legs · {a.expiries.join(", ")} · spot {lvl(a.reference_spot)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {note && <span className="text-sm text-[var(--good-ink)]">{note}</span>}
          <Button icon={<Save className="size-4" />} onClick={save}>Save</Button>
          <Button icon={<Download className="size-4" />} onClick={exportReport}>Report</Button>
          <Button kind="primary" icon={<Pencil className="size-4" />} onClick={onEdit} disabled={!onEdit} title={onEdit ? undefined : "The builders are NIFTY-only for now. Use Save or Report."}>Edit in builder</Button>
        </div>
      </div>

      {combos.length > 1 && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-[var(--ink-2)]">Ways to reach your target</span>
          <Segmented size="sm" value={comboIdx} onChange={onCombo} options={combos.map((c, i) => ({
            value: i, label: <span className="num">Combo {i + 1} · {inr(c.min_profit_in_range)}</span>,
            title: c.legs.map((l) => `${l.side === "BUY" ? "+" : "−"}${l.lots}×${l.strike}${l.right}`).join(" "),
          }))} />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {a.naked && <NakedWarning a={a} />}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 2xl:grid-cols-6">
            <KpiTile label="Min profit in range" value={inr(a.min_profit_in_range)} tone={a.min_profit_in_range >= 0 ? "good" : "bad"} />
            <KpiTile label="Max profit" value={unl(a.max_profit, a.max_profit_unlimited)} tone="good" />
            <KpiTile label="Max loss" value={unl(a.max_loss, a.max_loss_unlimited)} tone="bad" />
            <KpiTile label="Margin (est.)" value={inr(a.margin.estimate)} />
            <KpiTile label="Return on margin" value={a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`} />
            <KpiTile label="Reward : risk" value={a.reward_risk === null ? "—" : `1 : ${(1 / a.reward_risk).toFixed(2)}`} />
          </div>
          <div className="num flex flex-wrap items-center gap-2 text-xs text-[var(--ink-2)]">
            Breakevens
            {a.breakevens.length ? a.breakevens.map((b) => <span key={b.level} className="rounded-full bg-[var(--surface)] px-3 py-1 text-[var(--ink)]">{lvl(b.level)} <span className="text-[var(--ink-2)]">{pct(b.pct)}</span></span>) : "none"}
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            <Scenarios a={a} />
            {capital ? <CapitalBar margin={a.margin.estimate} capital={capital} /> : null}
          </div>
          <MaxLossSugs a={a} onMap={onMap} />
          <Panel title="Payoff explorer" right={<span className="hidden text-xs text-[var(--ink-2)] md:block">Click the chart or drag the slider to test any level</span>}><Explorer legs={legs} reference={a.reference_spot} range={[a.range.low, a.range.high]} lotSize={a.lot_size} /></Panel>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <Panel title="Orders to place"><LegList a={a} /></Panel>
          <Panel title="Costs & margin"><CostPanel a={a} /></Panel>
        </aside>
      </div>

      <Tabs defaultValue="stress" className="card gap-0 p-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <TabsList className="bg-transparent">
            <TabsTrigger value="stress">Stress test</TabsTrigger>
            {a.hedges && <TabsTrigger value="hedges">Hedges</TabsTrigger>}
            <TabsTrigger value="check">Validation</TabsTrigger>
            {all && all.length > 1 && <TabsTrigger value="compare">Compare 5</TabsTrigger>}
          </TabsList>
          <span className="num hidden text-xs text-[var(--ink-2)] md:block">Net delta {a.greeks.delta_units} · theta {inr(a.greeks.theta_per_day)}/day</span>
        </div>
        <TabsContent value="stress" className="p-4"><StressTable a={a} onMap={onMap} /></TabsContent>
        {a.hedges && <TabsContent value="hedges" className="p-4"><HedgePanel a={a} onApply={onApplyHedge} /></TabsContent>}
        {all && all.length > 1 && <TabsContent value="compare" className="p-4"><CompareTable rows={all} current={rank} onPick={onPick} /></TabsContent>}
        <TabsContent value="check" className="p-4">
          {a.validation ? (
            <p className="flex items-start gap-2 text-sm text-[var(--ink-2)]">
              {a.validation.consistent ? <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[var(--good-ink)]" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--bad-ink)]" />}
              Profit checked at both ends of the range and at every strike inside it. Optimizer {inr(a.validation.optimizer_min_profit)} vs. engine {inr(a.validation.engine_min_profit)}: {a.validation.consistent ? "consistent" : "mismatch"}.
            </p>
          ) : <p className="text-sm text-[var(--ink-2)]">No validation data for this strategy.</p>}
        </TabsContent>
      </Tabs>
    </div>
    </UnderlyingCtx.Provider>
  );
}

export interface CompareRow { rank: number; title: string; a: Analysis }

/** Margin as a share of your capital: green under 60%, amber to 90%, red above. */
function CapitalBar({ margin, capital }: { margin: number; capital: number }) {
  const used = margin / capital;
  const tone = used > 0.9 ? "var(--bad)" : used > 0.6 ? "var(--warn)" : "var(--good)";
  return (
    <div className="flex flex-col justify-center gap-2 rounded-2xl bg-[var(--surface)] px-4 py-3">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-[var(--ink-2)]">Capital used</span>
        <span className="num"><b>{(used * 100).toFixed(0)}%</b> <span className="text-[var(--ink-2)]">{inr(margin)} of {inr(capital)}</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" role="meter" aria-valuenow={Math.round(used * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, used * 100)}%`, background: tone }} />
      </div>
    </div>
  );
}

/** Profit and loss at the three levels people ask about: range low, today, range high. */
function Scenarios({ a }: { a: Analysis }) {
  const pts = [
    { label: "Range low", at: a.range.low, pnl: a.stress?.find((s) => s.pct <= a.range.down_pct + 0.01)?.expiry_pnl },
    { label: "Range high", at: a.range.high, pnl: a.stress?.find((s) => s.pct >= a.range.up_pct - 0.01)?.expiry_pnl },
  ].filter((p) => p.pnl !== undefined);
  if (!pts.length) return null;
  return (
    <>
      {pts.map((p) => (
        <KpiTile key={p.label} label={`${p.label} · ${lvl(p.at)}`} value={inr(p.pnl!)} tone={p.pnl! >= 0 ? "good" : "bad"} />
      ))}
    </>
  );
}

/** All five strategies side by side; click a row to open it. */
function CompareTable({ rows, current, onPick }: { rows: CompareRow[]; current: number; onPick?: (rank: number) => void }) {
  const cell = "px-3 py-2 text-right num";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-[var(--ink-2)]">
          <th className="px-3 py-2">Strategy</th><th className={cell}>Min profit</th><th className={cell}>Max loss</th><th className={cell}>Margin</th><th className={cell}>Return</th><th className={cell}>Reward : risk</th><th className="px-3 py-2">Expiry</th>
        </tr></thead>
        <tbody>
          {rows.map(({ rank, title, a }) => (
            <tr key={rank} onClick={() => onPick?.(rank)} className={cn("cursor-pointer border-t border-[var(--line)] hover:bg-[var(--surface-2)]", rank === current && "bg-[var(--surface-2)]")}>
              <td className="px-3 py-2"><span className="text-[var(--ink-2)]">#{rank}</span> {a.name}<div className="text-xs text-[var(--ink-2)]">{title}</div></td>
              <td className={cn(cell, a.min_profit_in_range >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(a.min_profit_in_range)}</td>
              <td className={cell}>{a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : inr(a.max_loss)}</td>
              <td className={cell}>{inr(a.margin.estimate)}</td>
              <td className={cell}>{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</td>
              <td className={cell}>{a.reward_risk === null ? "—" : `1 : ${(1 / a.reward_risk).toFixed(2)}`}</td>
              <td className="num px-3 py-2">{a.expiries.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
