import { useState, type CSSProperties, type ReactNode } from "react";
import { ChartBar, Receipt, SealCheck, ShieldPlus, ArrowLineDown, ArrowLineUp, ChartPieSlice, Gauge, Trophy, TrendDown, Wallet, CheckCircle, ChartLineUp, Coins, Database, ShieldCheck as PhShield, Target, Warning, WarningCircle, Info, ListChecks, Percent, Scales, Skull, TrendUp } from "@phosphor-icons/react";
import { toneStyle, type Tone } from "./RangeInput";
import { Copy, Download, Pencil, Save, Star } from "lucide-react";
import { useApp } from "../../App";
import { api, toPricedLegs, type Analysis, type RepairLeg } from "../../api";
import { inr, lvl, pct } from "../../lib/format";
import Explorer from "../Explorer";
import { UnderlyingCtx } from "../../lib/underlying";
import { MaxLossSugs } from "../Repairs";
import { CostPanel, HedgePanel, NakedWarning, StressTable, type HedgeLeg } from "../Strategy";
import { Button, DataBadge } from "../ui";
import CompareTable, { type CompareRow } from "./CompareTable";
import StickyBar, { type NavSection } from "./StickyBar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/shadcn/tabs";
import { CountUp, Reveal } from "../../lib/motion";
import { cn } from "@/lib/utils";

export type { CompareRow };

const good = "text-[var(--good-ink)]";
const bad = "text-[var(--bad-ink)]";

/** Quiet outlined 8px tag: status, never a coloured pill. Only risk tones tint the text. */
function Tag({ children, tone, title, icon }: { children: ReactNode; tone?: "bad" | "warn" | "good"; title?: string; icon?: ReactNode }) {
  return (
    <span title={title} className={cn("inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] font-medium",
      tone === "bad" ? "border-[color-mix(in_srgb,var(--bad)_35%,var(--line))] bg-[var(--bad-soft)] text-[var(--bad-ink)]"
        : tone === "warn" ? "border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[var(--warn-soft,var(--sunken))] text-[var(--warn-ink)]"
        : tone === "good" ? "border-[color-mix(in_srgb,var(--good)_35%,var(--line))] bg-[var(--good-soft)] text-[var(--good-ink)]"
        : "border-[var(--line)] bg-[var(--sunken)] text-[var(--ink)]")}>{icon}{children}</span>
  );
}

/** The plain-English summary, one sentence per row with a status icon, instead of a wall of text. */
function SummaryList({ text }: { text: string }) {
  const parts = text.split(/(?<=\.)\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);
  return (
    <ul className="card grid overflow-hidden p-0 md:grid-cols-2 xl:grid-cols-4">
      {parts.map((t, i) => {
        const gain = /^Makes|^Profit|^Earns/i.test(t), worst = /^Worst/i.test(t);
        const tone = gain ? "good" : worst ? "bad" : "warn";
        return (
          <li key={i} className="relative flex items-start gap-3 bg-[var(--surface)] px-4 py-3.5 xl:[&:not(:first-child)]:before:absolute xl:[&:not(:first-child)]:before:left-0 xl:[&:not(:first-child)]:before:top-[22%] xl:[&:not(:first-child)]:before:h-[56%] xl:[&:not(:first-child)]:before:w-px xl:[&:not(:first-child)]:before:bg-[var(--line)]">
            <span style={toneStyle(tone as Tone) as CSSProperties} className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)]">
              {gain ? <CheckCircle weight="fill" className="size-[18px]" /> : worst ? <WarningCircle weight="fill" className="size-[18px]" /> : <Warning weight="fill" className="size-[18px]" />}
            </span>
            <span className="num t-body leading-snug text-[var(--ink-2)]">{t}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** One card: title row, hairline, content. The only container style on this screen. */
function Panel({ title, right, children, className = "", icon, tone = "accent" }: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string; icon?: ReactNode; tone?: Tone }) {
  return (
    <section className={cn("card overflow-hidden", className)}>
      <header className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
        <h3 className="t-title flex items-center gap-2.5">
          {icon && <span style={toneStyle(tone) as CSSProperties} className="grid size-8 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)]">{icon}</span>}
          {title}
        </h3>
        {right}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** Orders as a plain table: hairline rows, right-aligned numbers, totals row. */
function OrdersTable({ a }: { a: Analysis }) {
  const [copied, setCopied] = useState(false);
  const text = a.legs.map((l) => `${l.side} ${l.lots} lot (${l.quantity} qty) ${a.underlying ?? "NIFTY"} ${l.expiry} ${l.strike} ${l.right}E @ limit ${l.entry_price.toFixed(2)}`).join("\n");
  const charges = Object.values(a.costs.entry).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
  const credit = a.net_premium >= 0;
  const th = "";
  const r = "text-right";
  return (
    <Panel title="Orders to place" tone="violet" icon={<ListChecks weight="fill" className="size-[18px]" />} right={
      <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
        {copied ? "Copied" : "Copy orders"}
      </Button>}>
      <div className="tbl-wrap">
        <table className="tbl tbl-premium min-w-[620px]">
          <thead><tr>
            <th className={th}>Action</th><th className={th}>Contract</th><th className={cn(th, r)}>Lots</th><th className={cn(th, r)}>Qty</th>
            <th className={cn(th, r)}>Bid / Ask</th><th className={cn(th, r)}>Limit price</th><th className={cn(th, r)}>Cashflow</th>
          </tr></thead>
          <tbody>
            {a.legs.map((l, i) => (
              <tr key={i}>
                <td><span className={cn("inline-flex h-7 min-w-[52px] items-center justify-center rounded-md px-2.5 text-[12.5px] font-bold", l.side === "BUY" ? "bg-[var(--accent)] text-white" : "bg-[var(--bad)] text-white")}>{l.side === "BUY" ? "BUY" : "SELL"}</span></td>
                <td className="font-semibold"><span className="mr-2">{a.underlying ?? "NIFTY"} {l.strike}</span><span className={cn("mr-2 inline-flex h-5 items-center rounded px-1.5 text-[11.5px] font-bold", l.right === "C" ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")}>{l.right === "C" ? "CE" : "PE"}</span><span className="font-normal text-[var(--ink-2)]">{l.expiry}</span></td>
                <td className={r}>{l.lots}</td>
                <td className={r}>{l.quantity}</td>
                <td className={cn("text-[var(--ink-2)]", r)}>{l.bid?.toFixed(2) ?? "—"} / {l.ask?.toFixed(2) ?? "—"}</td>
                <td className={cn("font-medium", r)}>₹{l.entry_price.toFixed(2)}</td>
                <td className={cn("font-medium", r, l.premium_cashflow < 0 ? bad : good)}>{inr(l.premium_cashflow, { sign: true })}</td>
              </tr>
            ))}
          </tbody>

        </table>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className={cn("rounded-[10px] px-4 py-3", credit ? "bg-[var(--good-soft)]" : "bg-[var(--bad-soft)]")}>
          <div className="text-[13px] font-semibold text-[var(--ink-2)]">{credit ? "Net credit" : "Net debit"}</div>
          <div className={cn("num text-[22px] font-semibold leading-tight", credit ? good : bad)}>{inr(a.net_premium, { sign: true })}</div>
        </div>
        <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3">
          <div className="text-[13px] font-semibold text-[var(--ink-2)]">Estimated charges to open</div>
          <div className="num text-[22px] font-semibold leading-tight">{inr(charges)}</div>
          <div className="t-caption">Brokerage, taxes and fees</div>
        </div>
        <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3">
          <div className="text-[13px] font-semibold text-[var(--ink-2)]">Legs to place</div>
          <div className="num text-[22px] font-semibold leading-tight">{a.legs.length}</div>
          <div className="t-caption">Manual execution. QuantDrift never sends orders.</div>
        </div>
      </div>
    </Panel>
  );
}

interface Props {
  a: Analysis; rank: number; title: string; best?: string;
  combos: Analysis[]; comboIdx: number; all?: CompareRow[]; onCombo: (i: number) => void; onPick?: (rank: number) => void;
  onEdit?: () => void; onApplyHedge: (h: HedgeLeg) => void; onMap: (add: RepairLeg[], title?: string) => void;
}

/** Max profit vs max loss as one split bar: the single visual in the risk panel. */
function RiskBar({ a }: { a: Analysis }) {
  const p = a.max_profit_unlimited || a.max_profit === null ? null : Math.max(a.max_profit, 0);
  const l = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
  let pw = 50;
  if (p !== null && l !== null) pw = p + l > 0 ? Math.min(92, Math.max(8, (p / (p + l)) * 100)) : 50;
  else if (p === null && l !== null) pw = 85;
  else if (l === null && p !== null) pw = 15;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[10px] bg-[var(--good-soft)] px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-2)]"><TrendUp weight="fill" className={cn("size-4", good)} />Max profit</div>
          <div className={cn("num mt-0.5 text-[20px] font-semibold leading-tight", good)}>{p === null ? "Unlimited" : inr(p)}</div>
        </div>
        <div className="rounded-[10px] bg-[var(--bad-soft)] px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-2)]"><TrendDown weight="fill" className={cn("size-4", bad)} />Max loss</div>
          <div className={cn("num mt-0.5 text-[20px] font-semibold leading-tight", bad)}>{l === null ? "Unlimited" : inr(l)}</div>
        </div>
      </div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Maximum profit compared with maximum loss">
        <div className="h-full rounded-l-full bg-[var(--good)]" style={{ width: `${pw}%` }} />
        <div className="h-full flex-1 rounded-r-full bg-[var(--bad)]" />
      </div>
    </div>
  );
}

function Row({ k, v, tone, icon, c = "accent" }: { k: ReactNode; v: ReactNode; tone?: "good" | "bad"; icon?: ReactNode; c?: Tone }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[13.5px] font-medium text-[var(--ink-2)]">
        {icon && <span style={toneStyle(c) as CSSProperties} className="grid size-7 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)]">{icon}</span>}
        {k}
      </dt>
      <dd className={cn("num text-right text-[14.5px] font-semibold", tone === "good" && good, tone === "bad" && bad)}>{v}</dd>
    </div>
  );
}

/** Headline numbers in one band: the answer to "is this worth it?" before any chart or table. */
function StatStrip({ a }: { a: Analysis }) {
  const ok = a.min_profit_in_range >= 0;
  const loss = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
  const rr = a.reward_risk === null ? "—" : `1 : ${(1 / a.reward_risk).toFixed(2)}`;
  const cell = "relative flex min-w-0 flex-col gap-1 px-4 py-4 sm:px-5 sm:py-5 " + "sm:[&:not(:first-child)]:before:absolute sm:[&:not(:first-child)]:before:left-0 sm:[&:not(:first-child)]:before:top-[22%] sm:[&:not(:first-child)]:before:h-[56%] sm:[&:not(:first-child)]:before:w-px sm:[&:not(:first-child)]:before:bg-[var(--line)]";
  const lab = (icon: ReactNode, tone: Tone, text: string) => (
    <span className="t-label flex items-center gap-2">
      <span style={toneStyle(tone) as CSSProperties} className="grid size-6 place-items-center rounded-md bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)]">{icon}</span>{text}
    </span>
  );
  return (
    <section className="card grid grid-cols-2 sm:grid-cols-4 [&>div:nth-child(n+3)]:max-sm:border-t [&>div:nth-child(n+3)]:max-sm:border-[var(--line)]" aria-label="Key figures">
      <div className={cell}>
        {lab(<TrendUp weight="fill" className="size-3.5" />, ok ? "good" : "bad", "Min profit in your range")}
        <span className={cn("font-display text-[30px] font-semibold leading-[40px] tracking-[-0.035em] sm:text-[40px] sm:leading-[44px]", ok ? good : bad)}>
          <CountUp value={a.min_profit_in_range} format={(n) => inr(n, { sign: true })} />
        </span>
        <span className="num t-caption">{a.target !== null ? `target ${inr(a.target)}` : `at ${lvl(a.min_profit_at)}`}</span>
      </div>
      <div className={cell}>
        {lab(<Skull weight="fill" className="size-3.5" />, "bad", "Worst case")}
        <span className={cn("font-display text-[22px] font-semibold leading-[40px] tracking-[-0.03em] sm:text-[28px] sm:leading-[44px]", bad)}>{loss === null ? "Unlimited" : inr(-loss)}</span>
        <span className="num t-caption">reward : risk {rr}</span>
      </div>
      <div className={cell}>
        {lab(<Percent weight="bold" className="size-3.5" />, "violet", "Return on margin")}
        <span className="font-display text-[22px] font-semibold leading-[40px] tracking-[-0.03em] sm:text-[28px] sm:leading-[44px]">{a.return_on_margin === null ? "—" : `${(a.return_on_margin * 100).toFixed(1)}%`}</span>
        <span className="num t-caption">margin {inr(a.margin.estimate)}</span>
      </div>
      <div className={cell}>
        {lab(<Scales weight="fill" className="size-3.5" />, "warn", "Breakevens")}
        {a.breakevens.length ? (
          <div className="flex flex-col gap-1 pt-1">
            {a.breakevens.map((b, k) => (
              <div key={k} className="flex items-baseline gap-3">
                <span className="num font-display text-[22px] font-semibold leading-[30px] tracking-[-0.03em] sm:text-[26px] sm:leading-[34px]">{lvl(b.level)}</span>
                <span className={cn("num text-[14px] font-semibold", b.pct < 0 ? bad : good)}>{pct(b.pct)}</span>
              </div>
            ))}
          </div>
        ) : (
          <>
            <span className="font-display text-[22px] font-semibold leading-[40px] sm:text-[28px] sm:leading-[44px]">None</span>
            <span className="num t-caption">no loss region</span>
          </>
        )}
      </div>
    </section>
  );
}

/** Right column: one card, one hero number, one bar, then a plain definition list. */
function RiskReward({ a, capital }: { a: Analysis; capital: number | null | undefined }) {
  const near = (pc: number) => {
    const best = (a.stress ?? []).reduce<(typeof a.stress)[number] | null>((m, s) => (m === null || Math.abs(s.pct - pc) < Math.abs(m.pct - pc) ? s : m), null);
    return best && Math.abs(best.pct - pc) <= 0.01 ? best.expiry_pnl : undefined;
  };
  const low = near(a.range.down_pct);
  const high = near(a.range.up_pct);
  const tn = (v: number) => (v >= 0 ? "good" as const : "bad" as const);
  const used = capital ? a.margin.estimate / capital : null;
  return (
    <section className="card flex flex-col gap-5 p-5">
      <h3 className="t-title flex items-center gap-2.5"><span style={toneStyle("good") as CSSProperties} className="grid size-8 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--t)_14%,transparent)] text-[var(--t)]"><Coins weight="fill" className="size-[18px]" /></span>Risk and reward</h3>
      <RiskBar a={a} />
      <dl className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
        <Row k="Margin (est.)" c="cyan" icon={<Wallet weight="fill" className="size-3.5" />} v={inr(a.margin.estimate)} />
        {used !== null && <Row k="Share of your capital" c="violet" icon={<ChartPieSlice weight="fill" className="size-3.5" />} v={`${(used * 100).toFixed(0)}%`} />}
        {low !== undefined && <Row k={`At ${lvl(a.range.low)} (range low)`} c="rose" icon={<ArrowLineDown weight="bold" className="size-3.5" />} v={inr(low, { sign: true })} tone={tn(low)} />}
        {high !== undefined && <Row k={`At ${lvl(a.range.high)} (range high)`} c="teal" icon={<ArrowLineUp weight="bold" className="size-3.5" />} v={inr(high, { sign: true })} tone={tn(high)} />}
        <Row k="Best in range" c="good" icon={<Trophy weight="fill" className="size-3.5" />} v={inr(a.max_profit_in_range, { sign: true })} tone={tn(a.max_profit_in_range)} />
        <Row k="Delta, theta/day" c="warn" icon={<Gauge weight="fill" className="size-3.5" />} v={`${a.greeks.delta_units}, ${inr(a.greeks.theta_per_day)}`} />
      </dl>
    </section>
  );
}

/** Selected strategy: header, chart + risk/reward, orders, analysis tabs. Sections 24px apart. */
export default function StrategyView({ a, rank, title, best, combos, comboIdx, onCombo, onEdit, onApplyHedge, onMap, all, onPick }: Props) {
  const { capital } = useApp();
  const [note, setNote] = useState<string | null>(null);
  const [hoverLevel, setHoverLevel] = useState<number | null>(null);   // stress-table row under the pointer, shown on the chart
  const legs = toPricedLegs(a);
  const save = async () => {
    const name = prompt("Name this strategy", `${a.name} ${new Date().toLocaleDateString("en-IN")}`);
    if (!name) return;
    const r = await api.save({ name, legs, reference_spot: a.reference_spot, down_pct: a.range.down_pct, up_pct: a.range.up_pct, target_profit: a.target, underlying: a.underlying, lot_size: a.lot_size });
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
  const loss = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
  const sections: NavSection[] = [
    { id: "sv-overview", label: "Overview", icon: <Gauge weight="fill" className="size-4" /> },
    { id: "sv-payoff", label: "Payoff", icon: <ChartLineUp weight="fill" className="size-4" /> },
    { id: "sv-orders", label: "Orders", icon: <ListChecks weight="fill" className="size-4" /> },
    { id: "sv-analysis", label: "Analysis", icon: <ChartBar weight="fill" className="size-4" /> },
  ];
  const actionButtons = (
    <>
      <Button size="sm" icon={<Save className="size-3.5" />} onClick={save}>Save</Button>
      <Button size="sm" icon={<Download className="size-3.5" />} onClick={exportReport}>Report</Button>
      <Button size="sm" kind="primary" icon={<Pencil className="size-3.5" />} onClick={onEdit} disabled={!onEdit}>Edit</Button>
    </>
  );
  const tab = "h-auto flex-none gap-2 rounded-none px-1 py-3.5 text-[14.5px] font-semibold group-data-[orientation=horizontal]/tabs:after:bottom-[-1px]";
  const ti = "size-[18px]";
  return (
    <UnderlyingCtx.Provider value={u}>
    <Reveal className="flex flex-col gap-6">
      {/* header: plain content, no card */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="t-label flex flex-wrap items-center gap-2">
              <span className="num">#{rank}</span><span>{title}</span>
              {best && <span title={best} className="t-caption inline-flex items-center gap-1 font-medium text-[var(--good-ink)]"><Star className="size-3 fill-current" /> Best on risk</span>}
            </div>
            <h2 className="t-hero mt-1">{a.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {note && <span className={cn("t-body", good)}>{note}</span>}
            <Button icon={<Save className="size-4" />} onClick={save}>Save</Button>
            <Button icon={<Download className="size-4" />} onClick={exportReport}>Report</Button>
            <Button kind="primary" icon={<Pencil className="size-4" />} onClick={onEdit} disabled={!onEdit} title={onEdit ? undefined : "The builders are NIFTY-only for now. Use Save or Report."}>Edit in builder</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {a.naked ? <Tag tone="bad" icon={<Warning weight="fill" className="size-3.5" />}>High risk, uncovered</Tag> : <Tag tone="good" icon={<PhShield weight="fill" className="size-3.5" />}>Defined risk</Tag>}
          {a.target !== null && (a.meets_target ? <Tag tone="good" icon={<Target weight="fill" className="size-3.5" />}>Meets target</Tag> : <Tag tone="warn" icon={<Target weight="fill" className="size-3.5" />}>Target not met</Tag>)}
          <DataBadge status={a.data_status?.split("/")[0]} className="t-caption rounded-lg px-2 font-medium tracking-normal" />
          {!a.executable && <Tag tone="warn" title={a.pricing_label} icon={<Info weight="fill" className="size-3.5" />}>Indicative</Tag>}
          <span className="num t-small inline-flex items-center gap-1.5 text-[var(--ink-2)]"><Database weight="fill" className="size-3.5 text-[var(--ink-3)]" />{a.legs.length} legs, {a.expiries.join(", ")}, spot {lvl(a.reference_spot)}</span>
        </div>
        {a.summary && <SummaryList text={a.summary} />}
      </header>

      <StickyBar sections={sections} actions={actionButtons} summary={<>
        <span className="font-semibold">#{rank} {a.name}</span>
        <span className={a.min_profit_in_range >= 0 ? good : bad}>Min {inr(a.min_profit_in_range, { sign: true })}</span>
        <span className={bad}>Worst {loss === null ? "Unlimited" : inr(-loss)}</span>
      </>} />

      <div id="sv-overview" className="scroll-mt-32"><StatStrip a={a} /></div>

      {combos.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="t-label">Ways to reach your target</span>
          <div role="radiogroup" className="inline-flex gap-1">
            {combos.map((c, i) => (
              <button key={i} role="radio" aria-checked={i === comboIdx} onClick={() => onCombo(i)}
                title={c.legs.map((l) => `${l.side === "BUY" ? "+" : "−"}${l.lots}×${l.strike}${l.right}`).join(" ")}
                className={cn("num t-small h-8 whitespace-nowrap rounded-lg border px-3 font-medium transition-colors",
                  i === comboIdx ? "border-[var(--ink)] bg-[var(--surface-2)] text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]")}>
                Combo {i + 1}: {inr(c.min_profit_in_range)}
              </button>
            ))}
          </div>
        </div>
      )}

      {a.naked && <NakedWarning a={a} />}

      {/* 12-col grid: chart 8 / risk and reward 4 */}
      <div id="sv-payoff" className="grid scroll-mt-32 items-start gap-6 xl:grid-cols-12">
        <Panel className="min-w-0 xl:col-span-8" title="Payoff at expiry" icon={<ChartLineUp weight="fill" className="size-[18px]" />} right={<span className="t-caption hidden md:block">Click the chart or drag the slider to test any level</span>}>
          <Explorer hero highlight={hoverLevel} legs={legs} reference={a.reference_spot} range={[a.range.low, a.range.high]} lotSize={a.lot_size} />
        </Panel>
        <aside className="min-w-0 xl:col-span-4"><RiskReward a={a} capital={capital} /></aside>
      </div>

      <div id="sv-orders" className="scroll-mt-32"><OrdersTable a={a} /></div>

      <MaxLossSugs a={a} onMap={onMap} />

      <Tabs id="sv-analysis" defaultValue="stress" className="scroll-mt-32 gap-0">
        <TabsList variant="line" className="h-auto w-full justify-start gap-6 rounded-none border-b border-[var(--line)] p-0">
          <TabsTrigger className={tab} value="stress"><ChartBar weight="fill" className={ti} />Stress test</TabsTrigger>
          {a.hedges && <TabsTrigger className={tab} value="hedges"><ShieldPlus weight="fill" className={ti} />Hedges</TabsTrigger>}
          <TabsTrigger className={tab} value="costs"><Receipt weight="fill" className={ti} />Costs and margin</TabsTrigger>
          <TabsTrigger className={tab} value="check"><SealCheck weight="fill" className={ti} />Validation</TabsTrigger>
          {all && all.length > 1 && <TabsTrigger className={tab} value="compare"><Scales weight="fill" className={ti} />Compare {all.length}</TabsTrigger>}
        </TabsList>
        <TabsContent value="stress" className="pt-6"><StressTable a={a} onMap={onMap} onHover={setHoverLevel} /></TabsContent>
        {a.hedges && <TabsContent value="hedges" className="pt-6"><HedgePanel a={a} onApply={onApplyHedge} /></TabsContent>}
        <TabsContent value="costs" className="max-w-3xl pt-6"><CostPanel a={a} /></TabsContent>
        {all && all.length > 1 && <TabsContent value="compare" className="pt-6"><CompareTable flat rows={all} selected={rank} bestRank={best ? rank : null} onSelect={(r) => onPick?.(r)} /></TabsContent>}
        <TabsContent value="check" className="pt-6">
          {a.validation ? (
            <div className="flex flex-col gap-3">
              <div className={cn("flex items-center gap-3 rounded-[10px] px-4 py-3.5", a.validation.consistent ? "bg-[var(--good-soft)]" : "bg-[var(--bad-soft)]")}>
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg text-white", a.validation.consistent ? "bg-[var(--good)]" : "bg-[var(--bad)]")}>
                  {a.validation.consistent ? <SealCheck weight="fill" className="size-6" /> : <WarningCircle weight="fill" className="size-6" />}
                </span>
                <div>
                  <div className="text-[15px] font-semibold">{a.validation.consistent ? "Numbers agree" : "Numbers do not match"}</div>
                  <div className="t-small text-[var(--ink-2)]">Profit checked at both ends of the range and at every strike inside it.</div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3"><div className="text-[13px] font-semibold text-[var(--ink-2)]">Optimizer min profit</div><div className="num text-[22px] font-semibold leading-tight">{inr(a.validation.optimizer_min_profit)}</div></div>
                <div className="rounded-[10px] bg-[var(--sunken)] px-4 py-3"><div className="text-[13px] font-semibold text-[var(--ink-2)]">Engine min profit</div><div className="num text-[22px] font-semibold leading-tight">{inr(a.validation.engine_min_profit)}</div></div>
              </div>
            </div>
          ) : <p className="t-body text-[var(--ink-2)]">No validation data for this strategy.</p>}
        </TabsContent>
      </Tabs>
    </Reveal>
    </UnderlyingCtx.Provider>
  );
}
