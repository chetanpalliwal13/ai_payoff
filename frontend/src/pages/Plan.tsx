import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { api, riskOf, type HistoryReport, type OptimizeRequest, type OptimizeResult } from "../api";
import { useApp } from "../App";
import { pickBest } from "../lib/best";
import { StrategySection } from "../components/Strategy";
import { Button, Chip, DataBadge, ErrorNote, Kbd, NumberInput, Segmented, Toggle } from "../components/ui";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/shadcn/resizable";
import { cn } from "@/lib/utils";
import { daysTo, fmtDate, inr, lvl, pct } from "../lib/format";

type Profile = "conservative" | "balanced" | "aggressive" | "custom";
const PROFILE_DEFAULTS: Record<Exclude<Profile, "custom">, { down: number; up: number; definedOnly: boolean; legs: number; coverage: number }> = {
  conservative: { down: -3, up: 3, definedOnly: true, legs: 4, coverage: 85 },
  balanced: { down: -2, up: 2, definedOnly: false, legs: 4, coverage: 70 },
  aggressive: { down: -1.5, up: 1.5, definedOnly: false, legs: 6, coverage: 60 },
};

/** One-click ranges in plain words, so nobody has to know what "-1.5 / +3" means. */
const QUICK_VIEWS: { label: string; title: string; down: number; up: number }[] = [
  { label: "Sideways", title: "NIFTY stays near today's level: -1.5% to +1.5%", down: -1.5, up: 1.5 },
  { label: "Leaning up", title: "NIFTY drifts higher: -1% to +3%", down: -1, up: 3 },
  { label: "Leaning down", title: "NIFTY drifts lower: -3% to +1%", down: -3, up: 1 },
  { label: "Wide swings", title: "NIFTY could move a lot either way: -3% to +3%", down: -3, up: 3 },
];

const DEFAULT_REQ: OptimizeRequest = {
  down_pct: -2, up_pct: 2, target_profit: 10000, capital: 500000, max_lots_per_strike: 3, limit_scope: "instrument",
  max_total_lots: null, max_legs: 4, expiries: null, auto_expiries: 3, risk_profile: "balanced", max_loss: null,
  defined_risk_only: false, require_bid_ask: true, max_spread_pct: 0.35, stress_points: [],
};

/** Dense docked-panel chrome (Kite-style): hairline border, tiny uppercase title bar. */
function Panel({ title, right, children, footer, className = "" }: { title: ReactNode; right?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <section className={cn("flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)]", className)}>
      <header className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-2)]/40 px-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">{title}</h2>
        {right}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer}
    </section>
  );
}

/** Group heading + hairline rows inside a panel. */
function Group({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <div className="border-b border-[var(--line)] px-3 py-2.5 last:border-b-0">
      <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"><span>{title}</span>{aside && <span className="font-normal normal-case tracking-normal">{aside}</span>}</div>
      {children}
    </div>
  );
}

/** Label left, compact control right. */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1" title={hint}>
      <span className="text-xs text-[var(--ink-2)]">{label}</span>
      <div className="w-28 shrink-0">{children}</div>
    </label>
  );
}

const DENSE = "!h-7 !rounded-lg text-xs";

function useDesktop() {
  const q = "(min-width: 1024px)";
  const [on, setOn] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setOn(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return on;
}

function RangeStrip({ spot, down, up }: { spot: number | null; down: number; up: number }) {
  if (!spot) return null;
  const span = 8; // show ±8%
  const pos = (p: number) => `${((Math.max(-span, Math.min(span, p)) + span) / (2 * span)) * 100}%`;
  return (
    <div className="mt-1">
      <div className="relative h-7 rounded-md bg-[var(--surface-2)]">
        <div className="absolute inset-y-1 rounded bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]" style={{ left: pos(down), width: `calc(${pos(up)} - ${pos(down)})` }} />
        <div className="absolute inset-y-0 w-px bg-[var(--ink-2)]" style={{ left: pos(0) }} />
      </div>
      <div className="num mt-1 flex justify-between text-xs text-[var(--ink-2)]">
        <span>{lvl(spot * (1 + down / 100))} ({pct(down)})</span>
        <span>spot {lvl(spot)}</span>
        <span>{lvl(spot * (1 + up / 100))} ({pct(up)})</span>
      </div>
    </div>
  );
}

export default function Plan() {
  const { status, planRange, setPlanRange, mapToBuilder, go, capital, setCapital } = useApp();
  const [, setOpenSet] = useState<Set<number>>(new Set());
  const [comboSel, setComboSel] = useState<Record<number, number>>({});
  const [req, setReq] = useState<OptimizeRequest>(() => ({ ...DEFAULT_REQ, capital }));
  const [profile, setProfile] = useState<Profile>("balanced");
  const [expiries, setExpiries] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [hist, setHist] = useState<HistoryReport | null>(null);
  const [res, setRes] = useState<OptimizeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const desktop = useDesktop();
  const set = <K extends keyof OptimizeRequest>(k: K, v: OptimizeRequest[K]) => { if (k === "capital") setCapital(v as number | null); setReq((r) => ({ ...r, [k]: v })); };

  useEffect(() => { api.expiries().then((e) => setExpiries(e.expiries)).catch(() => setExpiries([])); }, [status?.adapter, status?.connected]);
  useEffect(() => { api.historyStats("expiry").then(setHist).catch(() => setHist(null)); }, []);
  useEffect(() => {
    if (planRange) { setReq((r) => ({ ...r, down_pct: planRange.down, up_pct: planRange.up })); setProfile("custom"); setPlanRange(null); }
  }, [planRange, setPlanRange]);

  const applyProfile = (p: Profile) => {
    setProfile(p);
    if (p === "custom") return;
    const d = PROFILE_DEFAULTS[p];
    const h = hist?.available && !hist.synthetic ? hist.profiles[p] : null;
    setReq((r) => ({
      ...r, risk_profile: p, defined_risk_only: d.definedOnly, max_legs: d.legs,
      down_pct: h ? Math.round(h.down_pct * 4) / 4 : d.down, up_pct: h ? Math.round(h.up_pct * 4) / 4 : d.up,
    }));
  };

  // the best strategy on risk among the five shown (uses the combo currently selected in each slot)
  const shown = res ? res.slots.filter((s) => s.strategy).map((s) => {
    const list = [s.strategy!, ...(s.strategy!.combos ?? [])];
    return { rank: s.rank, a: list[Math.min(comboSel[s.rank] ?? 0, list.length - 1)] };
  }) : [];
  const bestPick = pickBest(shown.map((x) => riskOf(x.a)));
  const bestRank = bestPick ? shown[bestPick.index].rank : null;

  const run = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api.optimize({ ...req, expiries: chosen && chosen.length ? chosen : null });
      setRes(r); setComboSel({}); setOpenSet(new Set());
      const ok = r.slots.filter((x) => x.strategy);
      setSelected(ok.length ? ok[0].rank : null);
    } catch (e) {
      setErr(String((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const histNote = hist?.available ? (
    <span>
      History{hist.synthetic ? " (SYNTHETIC demo data)" : ""}: {PROFILE_DEFAULTS[profile === "custom" ? "balanced" : profile].coverage}% of {hist.all.periods} past expiry-weeks closed within{" "}
      {pct(hist.profiles[profile === "custom" ? "balanced" : profile].down_pct)} … {pct(hist.profiles[profile === "custom" ? "balanced" : profile].up_pct)}. Coverage is not a probability of profit.
    </span>
  ) : <span>No history loaded yet: ranges are defaults. <button className="underline" onClick={() => go("history")}>Load history</button></span>;


  const toLegs = (an: OptimizeResult["slots"][number]["strategy"] & object) => an.legs.map((l) => ({ expiry: l.expiry, strike: l.strike, right: l.right, lots: l.side === "BUY" ? l.lots : -l.lots }));
  const slot = res?.slots.find((x) => x.rank === selected && x.strategy) ?? null;

  const params = (
    <Panel title="Your view" right={<DataBadge status={status?.status} />} className="min-w-0" footer={
      <div className="border-t border-[var(--line)] bg-[var(--surface)] p-2.5">
        <Button kind="primary" size="lg" loading={busy} onClick={run} disabled={!status?.spot} className="w-full">
          {busy ? "Searching…" : <>Find 5 best strategies <Kbd>↵</Kbd></>}
        </Button>
        {!status?.spot && <p className="mt-1.5 text-xs text-[var(--bad-ink)]">No NIFTY price yet. Check the connection.</p>}
      </div>}>
      <div onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && !busy && status?.spot) run(); }}>
        <Group title="Risk style">
          <Segmented value={profile} onChange={applyProfile} size="sm" cols={2} options={[
            { value: "conservative", label: "Conservative", title: "Wider range, defined risk only" },
            { value: "balanced", label: "Balanced" },
            { value: "aggressive", label: "Aggressive", title: "Narrower range, more legs; still within your limits" },
            { value: "custom", label: "Custom" },
          ]} />
        </Group>
        <Group title="NIFTY at expiry">
          <div className="mb-1.5 flex flex-wrap gap-1" role="group" aria-label="Quick views">
            {QUICK_VIEWS.map((v) => (
              <Chip key={v.label} title={v.title} on={req.down_pct === v.down && req.up_pct === v.up}
                onClick={() => { set("down_pct", v.down); set("up_pct", v.up); setProfile("custom"); }}>{v.label}</Chip>
            ))}
          </div>
          <Row label="Down to"><NumberInput className={DENSE} value={req.down_pct} step={0.25} max={0} suffix="%" onChange={(v) => { set("down_pct", Math.min(0, v ?? 0)); setProfile("custom"); }} /></Row>
          <Row label="Up to"><NumberInput className={DENSE} value={req.up_pct} step={0.25} min={0} suffix="%" onChange={(v) => { set("up_pct", Math.max(0, v ?? 0)); setProfile("custom"); }} /></Row>
          <RangeStrip spot={status?.spot ?? null} down={req.down_pct} up={req.up_pct} />
          <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-2)]">{histNote}</p>
        </Group>
        <Group title="Target & limits">
          <Row label="Min profit in range" hint="Least you make at any NIFTY level in your range, after all costs."><NumberInput className={DENSE} value={req.target_profit} step={1000} prefix="₹" onChange={(v) => set("target_profit", v ?? 0)} /></Row>
          <Row label="Capital" hint="Strategies needing more margin are skipped."><NumberInput className={DENSE} value={req.capital} step={50000} prefix="₹" allowEmpty onChange={(v) => set("capital", v)} /></Row>
          <Row label="Max lots / strike"><NumberInput className={DENSE} value={req.max_lots_per_strike} min={1} onChange={(v) => set("max_lots_per_strike", Math.max(1, v ?? 1))} /></Row>
          <Row label="Max legs"><NumberInput className={DENSE} value={req.max_legs} min={1} max={8} onChange={(v) => set("max_legs", Math.min(8, Math.max(1, v ?? 1)))} /></Row>
          <div className="pt-1.5"><Toggle checked={req.defined_risk_only} onChange={(v) => set("defined_risk_only", v)} label={<span className="text-xs">Defined-risk only (no naked)</span>} /></div>
        </Group>
        <Group title="Expiries" aside={chosen?.length ? `${chosen.length} selected` : `auto · nearest ${req.auto_expiries}`}>
          <div className="flex flex-wrap gap-1">
            {expiries.slice(0, 8).map((e) => {
              const on = chosen?.includes(e) ?? false;
              return (
                <Chip key={e} on={on} onClick={() => setChosen((c) => (on ? (c ?? []).filter((x) => x !== e) : [...(c ?? []), e]))}>
                  <span className="num">{fmtDate(e)}</span> <span className="opacity-60">{daysTo(e).toFixed(0)}d</span>
                </Chip>
              );
            })}
            {!expiries.length && <span className="text-xs text-[var(--ink-2)]">No expiries yet. Check the connection.</span>}
          </div>
        </Group>
        <div className="px-3 py-2">
          <button className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] hover:text-[var(--ink)]" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
            Advanced <ChevronDown className={`size-3.5 transition-transform ${advanced ? "rotate-180" : ""}`} />
          </button>
          {advanced && (
            <div className="mt-1.5">
              <Row label="Max total lots"><NumberInput className={DENSE} value={req.max_total_lots} allowEmpty onChange={(v) => set("max_total_lots", v)} /></Row>
              <Row label="Max loss"><NumberInput className={DENSE} value={req.max_loss} prefix="₹" allowEmpty step={5000} onChange={(v) => set("max_loss", v)} /></Row>
              <Row label="Skip spread above"><NumberInput className={DENSE} value={Math.round(req.max_spread_pct * 100)} suffix="%" onChange={(v) => set("max_spread_pct", (v ?? 35) / 100)} /></Row>
              <Row label="Stress points %"><input className="num h-7 w-full rounded-lg px-2 text-xs" placeholder="-6, 8" onChange={(e) => set("stress_points", e.target.value.split(",").map(Number).filter((x) => !Number.isNaN(x) && x !== 0))} /></Row>
              <div className="py-1"><Segmented size="sm" cols={2} value={req.limit_scope} onChange={(v) => set("limit_scope", v)} options={[
                { value: "instrument", label: "Each CE / PE", title: "3 lots on 26000 CE and 3 lots on 26000 PE allowed" },
                { value: "strike", label: "CE + PE / strike", title: "CE and PE lots at the same strike share the limit" },
              ]} /></div>
              <Toggle checked={!req.require_bid_ask} onChange={(v) => set("require_bid_ask", !v)} label={<span className="text-xs">Allow LTP-priced (indicative) legs</span>} />
            </div>
          )}
        </div>
      </div>
    </Panel>
  );

  const COLS = "grid grid-cols-[1.4rem_minmax(0,1fr)_4.6rem_4.6rem_4.6rem] items-center gap-2";
  const list = (
    <Panel title="Ranked strategies" right={res && <span className="num text-[11px] text-[var(--ink-2)]">{res.stats.candidates_validated} checked · {res.stats.seconds}s</span>}>
      {err && <div className="p-2"><ErrorNote>{err}</ErrorNote></div>}
      {busy && <div className="flex flex-col gap-1.5 p-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-11 animate-pulse rounded-md bg-[var(--surface-2)]" />)}</div>}
      {!res && !busy && (
        <div className="flex h-full flex-col justify-center gap-4 p-5">
          <div>
            <h1 className="text-lg font-semibold leading-snug tracking-tight">Set your NIFTY view, get <span className="text-gradient">5 strategies that hold across the whole range.</span></h1>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-2)]">Searches every strike, CE/PE, side and lot size within your limits. Prices at the executable side of the book, deducts all charges, checks profit at both range ends and every strike between. Naked positions only appear at #5.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([["NIFTY", status?.spot ? lvl(status.spot) : "—"], ["Feed", status?.status ?? "—"], ["Expiries", expiries.length ? String(expiries.length) : "—"], ["Nearest", expiries[0] ? fmtDate(expiries[0]) : "—"]] as [string, string][]).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/40 px-3 py-2"><div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">{k}</div><div className="num text-base font-semibold">{v}</div></div>
            ))}
          </div>
        </div>
      )}
      {res && (
        <>
          <div className={cn("border-b border-[var(--line)] px-3 py-2 text-xs", res.found_qualifying ? "" : "bg-[var(--warn)]/10")}>
            <b>{res.found_qualifying ? "✓" : "!"} {res.headline}</b>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">{res.data_status.map((d) => <DataBadge key={d} status={d} />)}<span className="num text-[var(--ink-2)]">spot {lvl(res.reference_spot)}</span></div>
          </div>
          <div className={cn(COLS, "sticky top-0 z-10 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]")}>
            <span>#</span><span>Strategy</span><span className="text-right">Min P&amp;L</span><span className="text-right">Max loss</span><span className="text-right">Margin</span>
          </div>
          {res.slots.map((sl) => {
            const a = sl.strategy ? [sl.strategy, ...(sl.strategy.combos ?? [])][Math.min(comboSel[sl.rank] ?? 0, (sl.strategy.combos?.length ?? 0))] : null;
            const on = sl.rank === selected;
            return (
              <button key={sl.rank} disabled={!a} onClick={() => setSelected(sl.rank)} aria-pressed={on}
                className={cn(COLS, "relative w-full border-b border-[var(--line)] px-3 py-2 text-left transition-colors disabled:cursor-default", on ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]/60", !a && "opacity-50")}>
                {on && <span className="absolute inset-y-0 left-0 w-0.5 bg-[var(--accent)]" />}
                <span className={cn("flex size-5 items-center justify-center rounded text-[11px] font-bold", sl.rank === 5 ? "bg-[var(--bad)] text-white" : "bg-[var(--surface-2)] text-[var(--ink)]")}>{sl.rank}</span>
                {a ? (
                  <>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">{sl.rank === bestRank && <span className="mr-1 text-[var(--good-ink)]" title={`Best on risk: ${bestPick?.reason}`}>★</span>}{a.name}</span>
                      <span className="num block truncate text-[11px] text-[var(--ink-2)]">{a.expiries.map(fmtDate).join(" · ")} · {a.legs.length} legs{a.naked ? " · HIGH RISK" : ""}</span>
                    </span>
                    <span className={cn("num text-right text-xs font-semibold", a.min_profit_in_range >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(a.min_profit_in_range)}</span>
                    <span className="num text-right text-xs text-[var(--bad-ink)]">{a.max_loss_unlimited ? "Unlimited" : a.max_loss === null ? "—" : inr(a.max_loss)}</span>
                    <span className="num text-right text-xs text-[var(--ink-2)]">{inr(a.margin.estimate)}</span>
                  </>
                ) : (
                  <span className="col-span-4 min-w-0"><span className="block truncate text-[13px] font-medium">{sl.title}</span><span className="block truncate text-[11px] text-[var(--ink-2)]">{sl.empty_reason}</span></span>
                )}
              </button>
            );
          })}
          {res.notes.length > 0 && <details className="px-3 py-2 text-[11px] text-[var(--ink-2)]"><summary className="cursor-pointer">Data notes ({res.notes.length})</summary><ul className="mt-1 list-disc pl-4">{res.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
          <p className="px-3 py-2 text-[11px] text-[var(--ink-2)]">Target {inr(req.target_profit)} min profit after costs. {res.disclaimer}</p>
        </>
      )}
    </Panel>
  );

  const detail = (
    <Panel title={slot ? `#${slot.rank} ${slot.title}` : "Strategy detail"}>
      {slot?.strategy ? (() => {
        const lst = [slot.strategy, ...(slot.strategy.combos ?? [])];
        const idx = Math.min(comboSel[slot.rank] ?? 0, lst.length - 1);
        const cur = lst[idx];
        const meta = {
          original: toLegs(cur), originalLabel: `Original: #${slot.rank} ${cur.name} from Plan`,
          params: { down: req.down_pct, up: req.up_pct, target: req.target_profit, maxLots: req.max_lots_per_strike },
        };
        return (
          <div className="p-2">
            <StrategySection key={slot.rank} id={`strategy-${slot.rank}`} a={cur} rank={slot.rank} title={slot.title} flag={slot.flag}
              best={slot.rank === bestRank ? bestPick!.reason : undefined}
              combos={lst} comboIdx={idx} onCombo={(i) => setComboSel((c) => ({ ...c, [slot.rank]: i }))}
              onEdit={() => mapToBuilder(toLegs(cur), "plan", meta)}
              onApplyHedge={(h) => mapToBuilder([...toLegs(cur), { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }], "plan",
                { ...meta, appliedLabel: `Add hedge: BUY ${h.lots} lot${h.lots > 1 ? "s" : ""} ${h.strike} ${h.right}E` })}
              onMap={(add, title) => mapToBuilder([...toLegs(cur), ...add.map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))], "plan",
                { ...meta, appliedLabel: `Suggestion: ${title ?? "added legs"}` })} />
          </div>
        );
      })() : (
        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--ink-2)]">Pick a strategy to see its payoff chart, legs, costs, stress test and hedges here.</div>
      )}
    </Panel>
  );

  if (!desktop) return <div className="flex flex-col gap-3">{params}{list}{detail}</div>;
  return (
    <ResizablePanelGroup orientation="horizontal" className="h-full gap-0">
      <ResizablePanel defaultSize="23%" minSize="18%" maxSize="34%">{params}</ResizablePanel>
      <ResizableHandle className="mx-0.5 w-1 bg-transparent hover:bg-[var(--accent)]/40" />
      <ResizablePanel defaultSize="31%" minSize="22%">{list}</ResizablePanel>
      <ResizableHandle className="mx-0.5 w-1 bg-transparent hover:bg-[var(--accent)]/40" />
      <ResizablePanel defaultSize="46%" minSize="28%">{detail}</ResizablePanel>
    </ResizablePanelGroup>
  );
}
