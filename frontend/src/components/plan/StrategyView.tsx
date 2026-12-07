import { useState, type ReactNode } from "react";
import { Copy, Download, Pencil, Save, ShieldCheck, Star, TriangleAlert } from "lucide-react";
import { useApp } from "../../App";
import { api, toPricedLegs, type Analysis, type RepairLeg } from "../../api";
import { inr, lvl, pct } from "../../lib/format";
import Explorer from "../Explorer";
import { UnderlyingCtx } from "../../lib/underlying";
import { MaxLossSugs } from "../Repairs";
import { CostPanel, HedgePanel, NakedWarning, StressTable, type HedgeLeg } from "../Strategy";
import { Button, DataBadge, Pill, Segmented } from "../ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/shadcn/tabs";
import { cn } from "@/lib/utils";

const good = "text-[var(--good-ink)]";
const bad = "text-[var(--bad-ink)]";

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

/** Orders as a proper table: action, contract, size, bid/ask, limit price, cashflow; totals underneath. */
function OrdersTable({ a }: { a: Analysis }) {
  const [copied, setCopied] = useState(false);
  const text = a.legs.map((l) => `${l.side} ${l.lots} lot (${l.quantity} qty) ${a.underlying ?? "NIFTY"} ${l.expiry} ${l.strike} ${l.right}E @ limit ${l.entry_price.toFixed(2)}`).join("\n");
  const charges = Object.values(a.costs.entry).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
  const credit = a.net_premium >= 0;
  const th = "px-3 py-2 text-xs font-normal text-[var(--ink-2)]";
  return (
    <Panel title="Orders to place" right={
      <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
        {copied ? "Copied" : "Copy orders"}
      </Button>}>
      <div className="overflow-x-auto">
        <table className="num w-full text-sm">
          <thead><tr className="border-b border-[var(--line)] text-left">
            <th className={th}>Action</th><th className={th}>Contract</th><th className={cn(th, "text-right")}>Lots</th><th className={cn(th, "text-right")}>Qty</th>
            <th className={cn(th, "text-right")}>Bid / Ask</th><th className={cn(th, "text-right")}>Limit price</th><th className={cn(th, "text-right")}>Cashflow</th>
          </tr></thead>
          <tbody>
            {a.legs.map((l, i) => (
              <tr key={i} className="border-b border-[var(--line)] last:border-0">
                <td className="px-3 py-2.5"><span className={cn("inline-block w-14 rounded-full py-0.5 text-center text-[11px] font-bold", l.side === "BUY" ? "bg-[var(--good-fill)] text-[var(--good-ink)]" : "bg-[var(--bad-fill)] text-[var(--bad-ink)]")}>{l.side}</span></td>
                <td className="px-3 py-2.5 font-medium">{a.underlying ?? "NIFTY"} {l.strike} {l.right === "C" ? "CE" : "PE"} <span className="font-normal text-[var(--ink-2)]">{l.expiry}</span></td>
                <td className="px-3 py-2.5 text-right">{l.lots}</td>
                <td className="px-3 py-2.5 text-right">{l.quantity}</td>
                <td className="px-3 py-2.5 text-right text-[var(--ink-2)]">{l.bid?.toFixed(2) ?? "—"} / {l.ask?.toFixed(2) ?? "—"}</td>
                <td className="px-3 py-2.5 text-right font-semibold">₹{l.entry_price.toFixed(2)}</td>
                <td className={cn("px-3 py-2.5 text-right", l.premium_cashflow < 0 ? bad : good)}>{inr(l.premium_cashflow, { sign: true })}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-[var(--line)]">
              <td colSpan={6} className="px-3 py-2 font-medium">{credit ? "Net credit" : "Net debit"}</td>
              <td className={cn("px-3 py-2 text-right font-semibold", credit ? good : bad)}>{inr(a.net_premium, { sign: true })}</td>
            </tr>
            <tr>
              <td colSpan={6} className="px-3 py-1 text-[var(--ink-2)]">Estimated charges to open (brokerage, taxes, fees)</td>
              <td className="px-3 py-1 text-right text-[var(--ink-2)]">{inr(charges)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-xs text-[var(--ink-2)]">Manual execution. QuantDrift never sends orders.</p>
    </Panel>
  );
}

interface Props {
  a: Analysis; rank: number; title: string; best?: string;
  combos: Analysis[]; comboIdx: number; all?: CompareRow[]; onCombo: (i: number) => void; onPick?: (rank: number) => void;
  onEdit?: () => void; onApplyHedge: (h: HedgeLeg) => void; onMap: (add: RepairLeg[], title?: string) => void;
}

/** What the strategy does, in one sentence, with the numbers set in colour. */
function Outcome({ a }: { a: Analysis }) {
  const loss = a.max_loss_unlimited || a.max_loss === null ? "unlimited" : inr(Math.abs(a.max_loss));
  const ok = a.min_profit_in_range >= 0;
  return (
    <p className="mt-3 max-w-4xl text-[15px] leading-relaxed text-[var(--ink-2)]">
      {ok ? "Makes at least " : "Loses up to "}
      <b className={cn("num text-base", ok ? good : bad)}>{inr(Math.abs(a.min_profit_in_range))}</b>
      {" "}anywhere between <b className="num text-[var(--ink)]">{lvl(a.range.low)}</b> and <b className="num text-[var(--ink)]">{lvl(a.range.high)}</b>
      <span className="num"> ({pct(a.range.down_pct)} to {pct(a.range.up_pct)})</span>.
      {" "}Worst case: <b className={cn("num", bad)}>{loss}</b>, on <b className="num text-[var(--ink)]">{inr(a.margin.estimate)}</b> margin.
    </p>
  );
}

/** Max profit vs max loss as one split bar. */
function RiskBar({ a }: { a: Analysis }) {
  const p = a.max_profit_unlimited || a.max_profit === null ? null : Math.max(a.max_profit, 0);
  const l = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
  let pw = 50;
  if (p !== null && l !== null) pw = p + l > 0 ? Math.min(92, Math.max(8, (p / (p + l)) * 100)) : 50;
  else if (p === null && l !== null) pw = 85;
  else if (l === null && p !== null) pw = 15;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-[var(--surface-2)]" role="img" aria-label="Maximum profit compared with maximum loss">
        <div className="h-full bg-[var(--good)]" style={{ width: `${pw}%` }} />
        <div className="h-full flex-1 bg-[var(--bad)]" />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3">
        <div><div className="text-xs text-[var(--ink-2)]">Max profit</div><div className={cn("num text-lg font-semibold", good)}>{p === null ? "Unlimited" : inr(p)}</div></div>
        <div className="text-right"><div className="text-xs text-[var(--ink-2)]">Max loss</div><div className={cn("num text-lg font-semibold", bad)}>{l === null ? "Unlimited" : inr(l)}</div></div>
      </div>
    </div>
  );
}

/** Margin as a share of your capital: green under 60%, amber to 90%, red above. */
function CapitalBar({ margin, capital }: { margin: number; capital: number }) {
  const used = margin / capital;
  const tone = used > 0.9 ? "var(--bad)" : used > 0.6 ? "var(--warn)" : "var(--good)";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-[var(--ink-2)]">Capital used</span>
        <span className="num"><b>{(used * 100).toFixed(0)}%</b> <span className="text-[var(--ink-2)]">{inr(margin)} of {inr(capital)}</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" role="meter" aria-label="Capital used" aria-valuenow={Math.round(used * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, used * 100)}%`, background: tone }} />
      </div>
    </div>
  );
}

function Row({ k, v, tone }: { k: ReactNode; v: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[13px] text-[var(--ink-2)]">{k}</dt>
      <dd className={cn("num text-sm font-medium", tone === "good" && good, tone === "bad" && bad)}>{v}</dd>
    </div>
  );
}

/** Right column: risk and reward at a glance, three emphasised numbers, everything else as a compact list. */
function RiskReward({ a, capital }: { a: Analysis; capital: number | null | undefined }) {
  const near = (pc: number) => {
    const best = (a.stress ?? []).reduce<(typeof a.stress)[number] | null>((m, s) => (m === null || Math.abs(s.pct - pc) < Math.abs(m.pct - pc) ? s : m), null);
    return best && Math.abs(best.pct - pc) <= 0.01 ? best.expiry_pnl : undefined;
  };
  const low = near(a.range.down_pct);
  const high = near(a.range.up_pct);
  const tn = (v: number) => (v >= 0 ? "good" as const : "bad" as const);
  const rr = a.reward_risk === null ? "—" : `1 : ${(1 / a.reward_risk).toFixed(2)}`;
  const ok = a.min_profit_in_range >= 0;
  return (
    <section className="card flex flex-col gap-5 p-5">
      <h3 className="text-[15px] font-medium">Risk and reward</h3>
      <div className={cn("rounded-2xl px-4 py-3.5", ok ? "bg-[var(--good-fill)]" : "bg-[var(--bad-fill)]")}>
        <div className="text-[13px] text-[var(--ink-2)]">Min profit in your range</div>
        <div className={cn("num-hero text-3xl font-semibold tracking-tight", ok ? good : bad)}>{inr(a.min_profit_in_range)}</div>
        <div className="num mt-0.5 text-xs text-[var(--ink-2)]">at {lvl(a.min_profit_at)}{a.target !== null && <> · target {inr(a.target)}</>}</div>
      </div>
      <RiskBar a={a} />
      <div className="grid grid-cols-2 gap-3 border-y border-[var(--line)] py-3">
        <div><div className="text-xs text-[var(--ink-2)]">Return on margin</div><div className="num text-xl font-semibold">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</div></div>
        <div><div className="text-xs text-[var(--ink-2)]">Reward : risk</div><div className="num text-xl font-semibold">{rr}</div></div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-[var(--ink-2)]">Breakevens</span>
        <div className="flex flex-wrap gap-1.5">
          {a.breakevens.length ? a.breakevens.map((b) => (
            <span key={b.level} className="num inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2.5 py-1 text-xs"><span className="size-2 rounded-full border-2 border-[var(--ink)]" />{lvl(b.level)} <span className="text-[var(--ink-2)]">{pct(b.pct)}</span></span>
          )) : <span className="text-sm text-[var(--ink-2)]">none</span>}
        </div>
      </div>
      {capital ? <CapitalBar margin={a.margin.estimate} capital={capital} /> : null}
      <dl className="divide-y divide-[var(--line)]">
        <Row k="Margin (est.)" v={inr(a.margin.estimate)} />
        {low !== undefined && <Row k={`At range low · ${lvl(a.range.low)}`} v={inr(low, { sign: true })} tone={tn(low)} />}
        {high !== undefined && <Row k={`At range high · ${lvl(a.range.high)}`} v={inr(high, { sign: true })} tone={tn(high)} />}
        <Row k="Best in range" v={inr(a.max_profit_in_range, { sign: true })} tone={tn(a.max_profit_in_range)} />
        <Row k="Net delta · theta/day" v={`${a.greeks.delta_units} · ${inr(a.greeks.theta_per_day)}`} />
      </dl>
    </section>
  );
}

/** Selected strategy: headline + actions; payoff chart as the hero with risk/reward beside it; orders; analysis tabs. */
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
  const u = a.underlying ?? "NIFTY";
  return (
    <UnderlyingCtx.Provider value={u}>
    <div className="flex flex-col gap-4">
      {/* header band */}
      <div className={cn("card relative overflow-hidden p-5 pl-7", best && "ring-1 ring-[var(--good)]")}>
        <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", a.naked ? "bg-[var(--bad)]" : a.meets_target || a.target === null ? "bg-[var(--good)]" : "bg-[var(--warn)]")} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="num inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--ink)] px-1.5 text-xs font-bold text-[var(--page)]">{rank}</span>
              <span className="text-[13px] text-[var(--ink-2)]">{title}</span>
              {best && <span title={best} className="inline-flex items-center gap-1 rounded-full bg-[var(--good-fill)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--good-ink)]"><Star className="size-3 fill-current" /> Best on risk</span>}
            </div>
            <h2 className="text-3xl font-medium tracking-tight">{a.name}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {a.naked ? <Pill tone="bad">⚠ High risk · uncovered</Pill> : <Pill tone="accent">Defined risk</Pill>}
              {a.target !== null && (a.meets_target ? <Pill tone="good">✓ Meets target</Pill> : <Pill tone="warn">✕ Target not met</Pill>)}
              <DataBadge status={a.data_status?.split("/")[0]} />
              {!a.executable && <Pill tone="warn" title={a.pricing_label}>Indicative</Pill>}
              <span className="num text-xs text-[var(--ink-2)]">{a.legs.length} legs · {a.expiries.join(", ")} · spot {lvl(a.reference_spot)}</span>
            </div>
            <Outcome a={a} />
            {a.summary && <p className="mt-1.5 max-w-4xl text-xs leading-relaxed text-[var(--ink-2)]">{a.summary}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {note && <span className={cn("text-sm", good)}>{note}</span>}
            <Button icon={<Save className="size-4" />} onClick={save}>Save</Button>
            <Button icon={<Download className="size-4" />} onClick={exportReport}>Report</Button>
            <Button kind="primary" icon={<Pencil className="size-4" />} onClick={onEdit} disabled={!onEdit} title={onEdit ? undefined : "The builders are NIFTY-only for now. Use Save or Report."}>Edit in builder</Button>
          </div>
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

      {a.naked && <NakedWarning a={a} />}

      {/* hero: chart first, risk and reward beside it */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel className="min-w-0" title="Payoff at expiry" right={<span className="hidden text-xs text-[var(--ink-2)] md:block">Click the chart or drag the slider to test any level</span>}>
          <Explorer hero legs={legs} reference={a.reference_spot} range={[a.range.low, a.range.high]} lotSize={a.lot_size} />
        </Panel>
        <aside className="flex min-w-0 flex-col gap-4"><RiskReward a={a} capital={capital} /></aside>
      </div>

      <OrdersTable a={a} />

      <MaxLossSugs a={a} onMap={onMap} />

      <Tabs defaultValue="stress" className="card gap-0 p-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <TabsList className="bg-transparent">
            <TabsTrigger value="stress">Stress test</TabsTrigger>
            {a.hedges && <TabsTrigger value="hedges">Hedges</TabsTrigger>}
            <TabsTrigger value="costs">Costs and margin</TabsTrigger>
            <TabsTrigger value="check">Validation</TabsTrigger>
            {all && all.length > 1 && <TabsTrigger value="compare">Compare 5</TabsTrigger>}
          </TabsList>
        </div>
        <TabsContent value="stress" className="p-4"><StressTable a={a} onMap={onMap} /></TabsContent>
        {a.hedges && <TabsContent value="hedges" className="p-4"><HedgePanel a={a} onApply={onApplyHedge} /></TabsContent>}
        <TabsContent value="costs" className="max-w-2xl p-4"><CostPanel a={a} /></TabsContent>
        {all && all.length > 1 && <TabsContent value="compare" className="p-4"><CompareTable rows={all} current={rank} onPick={onPick} /></TabsContent>}
        <TabsContent value="check" className="p-4">
          {a.validation ? (
            <p className="flex items-start gap-2 text-sm text-[var(--ink-2)]">
              {a.validation.consistent ? <ShieldCheck className={cn("mt-0.5 size-4 shrink-0", good)} /> : <TriangleAlert className={cn("mt-0.5 size-4 shrink-0", bad)} />}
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
