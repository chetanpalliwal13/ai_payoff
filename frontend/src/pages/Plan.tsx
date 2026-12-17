import { useEffect, useRef, useState } from "react";
import { CheckCircle, Timer, Trophy, WarningCircle } from "@phosphor-icons/react";
import { api, riskOf, type HistoryReport, type IndexInfo, type OptimizeRequest, type OptimizeResult } from "../api";
import { useApp } from "../App";
import { pickBest } from "../lib/best";
import PlanForm, { type Profile } from "../components/plan/PlanForm";
import { Reveal } from "../lib/motion";
import StrategyCard from "../components/plan/StrategyCard";
import StrategyView from "../components/plan/StrategyView";
import CompareTable, { type CompareRow } from "../components/plan/CompareTable";
import { DataBadge, ErrorNote } from "../components/ui";
import { Seg } from "../components/plan/RangeInput";
import PlanSidePanel from "../components/plan/PlanSidePanel";
import ViewBar from "../components/plan/ViewBar";
import EmptySlotsNote from "../components/plan/EmptySlotsNote";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/shadcn/sheet";
import OptimizeProgress from "../components/plan/OptimizeProgress";
import { inr, lvl, pct, legAction, mergeLeg } from "../lib/format";

const PROFILE_DEFAULTS: Record<Exclude<Profile, "custom">, { down: number; up: number; definedOnly: boolean; legs: number; coverage: number }> = {
  conservative: { down: -3, up: 3, definedOnly: false, legs: 4, coverage: 85 },
  balanced: { down: -2, up: 2, definedOnly: false, legs: 4, coverage: 70 },
  aggressive: { down: -1.5, up: 1.5, definedOnly: false, legs: 6, coverage: 60 },
};

const DEFAULT_REQ: OptimizeRequest = {
  down_pct: -2, up_pct: 2, target_profit: 10000, capital: 500000, max_lots_per_strike: 3, limit_scope: "instrument",
  max_total_lots: null, max_legs: 4, expiries: null, auto_expiries: 3, risk_profile: "balanced", max_loss: null,
  defined_risk_only: false, require_bid_ask: true, max_spread_pct: 0.35, stress_points: [], num_strategies: 5,
  underlying: "NIFTY", lot_size: null,
};

const STORE = "qd_plan_v1";
const loadSaved = (): { req?: Partial<OptimizeRequest>; profile?: Profile } => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || "{}");
    // One-time reset: naked strategies are now shown by default (older saved settings hid them).
    if (v.req && !localStorage.getItem("qd_plan_naked_shown")) { v.req.defined_risk_only = false; localStorage.setItem("qd_plan_naked_shown", "1"); }
    return v;
  } catch { return {}; }
};

export default function Plan() {
  const { status, planRange, setPlanRange, mapToBuilder, go, capital, setCapital, quotes, planIndex, setPlanIndex } = useApp();
  const [, setOpenSet] = useState<Set<number>>(new Set());
  const [comboSel, setComboSel] = useState<Record<number, number>>({});
  const [req, setReq] = useState<OptimizeRequest>(() => ({ ...DEFAULT_REQ, capital, ...loadSaved().req, underlying: planIndex, expiries: null }));
  const [profile, setProfile] = useState<Profile>(() => loadSaved().profile ?? "balanced");
  const [indices, setIndices] = useState<IndexInfo[]>([]);
  const [expiries, setExpiries] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [hist, setHist] = useState<HistoryReport | null>(null);
  const [res, setRes] = useState<OptimizeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<"cards" | "table">("table");
  const [selected, setSelected] = useState<number | null>(null);
  const set = <K extends keyof OptimizeRequest>(k: K, v: OptimizeRequest[K]) => { if (k === "capital") setCapital(v as number | null); setReq((r) => ({ ...r, [k]: v })); };

  const isNifty = planIndex === "NIFTY";
  const q = quotes.find((x) => x.code === planIndex);
  const spot = q?.spot ?? (isNifty ? status?.spot ?? null : null);
  useEffect(() => { api.indices().then((r) => setIndices(r.indices)).catch(() => setIndices([])); }, [status?.adapter]);
  useEffect(() => {
    setReq((r) => ({ ...r, underlying: planIndex }));
    setChosen(null); setErr(null);
    api.expiries(planIndex).then((e) => setExpiries(e.expiries)).catch((e) => { setExpiries([]); setErr(String((e as Error).message)); });
  }, [planIndex, status?.adapter, status?.connected]);
  useEffect(() => { localStorage.setItem(STORE, JSON.stringify({ req: { ...req, expiries: null }, profile })); }, [req, profile]);
  useEffect(() => { if (isNifty) api.historyStats("expiry").then(setHist).catch(() => setHist(null)); else setHist(null); }, [isNifty]);
  const changeIndex = (c: string) => { setReq((r) => ({ ...r, lot_size: null })); setRes(null); setSelected(null); setPlanIndex(c); };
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

  // the best strategy on risk among the strategies shown (uses the combo currently selected in each slot)
  const shown = res ? res.slots.filter((s) => s.strategy).map((s) => {
    const list = [s.strategy!, ...(s.strategy!.combos ?? [])];
    return { rank: s.rank, a: list[Math.min(comboSel[s.rank] ?? 0, list.length - 1)] };
  }) : [];
  const bestPick = pickBest(shown.map((x) => riskOf(x.a)));
  const bestRank = bestPick ? shown[bestPick.index].rank : null;

  // api.optimize has no AbortSignal: Cancel just ignores the late result via a run id.
  const runId = useRef(0);
  const run = async () => {
    const id = ++runId.current;
    setBusy(true); setErr(null);
    try {
      const r = await api.optimize({ ...req, underlying: planIndex, expiries: chosen && chosen.length ? chosen : null });
      if (id !== runId.current) return;
      setRes(r); setComboSel({}); setOpenSet(new Set());
      const ok = r.slots.filter((x) => x.strategy);
      setSelected(ok.length ? ok[0].rank : null);
      setEditing(false);
    } catch (e) {
      if (id !== runId.current) return;
      setErr(String((e as Error).message));
    } finally {
      if (id === runId.current) setBusy(false);
    }
  };
  const cancel = () => { runId.current++; setBusy(false); };

  const histNote = hist?.available ? (
    <span>
      History{hist.synthetic ? " (SYNTHETIC demo data)" : ""}: {PROFILE_DEFAULTS[profile === "custom" ? "balanced" : profile].coverage}% of {hist.all.periods} past expiry-weeks closed within{" "}
      {pct(hist.profiles[profile === "custom" ? "balanced" : profile].down_pct)} to {pct(hist.profiles[profile === "custom" ? "balanced" : profile].up_pct)}. Coverage is not a probability of profit.
    </span>
  ) : !isNifty ? <span>History is NIFTY-only for now: ranges for {planIndex} are your own view.</span> : <span>No history loaded yet: ranges are defaults. <button className="underline" onClick={() => go("history")}>Load history</button></span>;


  const toLegs = (an: NonNullable<OptimizeResult["slots"][number]["strategy"]>) => an.legs.map((l) => ({ expiry: l.expiry, strike: l.strike, right: l.right, lots: l.side === "BUY" ? l.lots : -l.lots }));
  const slotAt = (rank: number) => res?.slots.find((x) => x.rank === rank);
  const currentOf = (rank: number) => { const sl = slotAt(rank); if (!sl?.strategy) return null; const lst = [sl.strategy, ...(sl.strategy.combos ?? [])]; return { sl, lst, idx: Math.min(comboSel[rank] ?? 0, lst.length - 1) }; };
  const sel = selected !== null ? currentOf(selected) : null;

  const renderForm = (hideRun: boolean) => (
    <PlanForm req={req} set={set} profile={profile} applyProfile={applyProfile} setProfile={setProfile} spot={spot}
      indices={indices} quotes={quotes} underlying={planIndex} setUnderlying={changeIndex}
      expiries={expiries} chosen={chosen} setChosen={setChosen} histNote={histNote} busy={busy} onRun={run} hideRun={hideRun} />
  );


  const rows: CompareRow[] = shown.map((x) => ({ rank: x.rank, title: slotAt(x.rank)!.title, a: x.a }));
  const examples = [
    { name: "Sideways", blurb: "Expect a quiet, range-bound stretch.", down: -1, up: 1 },
    { name: "Leaning up", blurb: "Mild drift higher, small dip risk.", down: -1, up: 3 },
    { name: "Wide swings", blurb: "A big move either way is possible.", down: -4, up: 4 },
  ];
  const applyExample = (e: { down: number; up: number }) => { setReq((r) => ({ ...r, down_pct: e.down, up_pct: e.up })); setProfile("custom"); };
  const hasRes = !!res;
  const wide = "mx-auto w-full max-w-[1920px]";

  const landing = (
    <div className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-5">
      {err && <ErrorNote>{err}</ErrorNote>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Reveal i={1}><div className="min-w-0">{renderForm(true)}</div></Reveal>
        <Reveal i={2} className="lg:sticky lg:top-[calc(var(--header-h,56px)+16px)]"><PlanSidePanel index={planIndex} spot={spot} feed={status?.status} expiries={expiries} examples={examples}
          down={req.down_pct} up={req.up_pct} onExample={applyExample}
          req={req} expiriesChosen={chosen && chosen.length ? chosen : expiries.slice(0, req.auto_expiries)} onRun={run} busy={busy} canRun={!!spot} /></Reveal>
      </div>
    </div>
  );

  const results = (
    <div className={`${wide} flex min-w-0 flex-col gap-6`}>
      <ViewBar expiries={chosen ?? expiries.slice(0, req.auto_expiries)} req={req} index={planIndex} lotSize={res?.lot_size} busy={busy} canRun={!!spot} onEdit={() => setEditing(true)} onRerun={run} />
      {err && <ErrorNote>{err}</ErrorNote>}
      {res && !busy && (
        <div className={`card flex flex-wrap items-center gap-3 px-4 py-3 ${res.found_qualifying ? "!border-[color-mix(in_srgb,var(--good)_35%,var(--line))] bg-[var(--good-soft)]" : "!border-[color-mix(in_srgb,var(--warn)_40%,var(--line))] bg-[var(--warn-soft,var(--sunken))]"}`}>
          <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${res.found_qualifying ? "bg-[var(--good)] text-white" : "bg-[var(--warn)] text-white"}`}>
            {res.found_qualifying ? <CheckCircle weight="fill" className="size-5" /> : <WarningCircle weight="fill" className="size-5" />}
          </span>
          <b className="t-body min-w-0 flex-1 text-[var(--ink)]">{res.headline}</b>
          {res.data_status.map((d) => <DataBadge key={d} status={d} />)}
          <span className="num t-caption inline-flex items-center gap-1"><Timer weight="fill" className="size-3.5" />{res.stats.candidates_validated} candidates in {res.stats.seconds}s, spot {lvl(res.reference_spot)}</span>
        </div>
      )}
      {!busy && <div className="flex flex-wrap items-center gap-3">
        <Seg value={view} onChange={setView} label="Result view" options={[{ value: "cards", label: "Cards" }, { value: "table", label: "Table" }]} />
        {bestRank !== null && <span className="t-caption inline-flex items-center gap-1"><Trophy weight="fill" className="size-3.5 text-[var(--good)]" /> Best on risk: #{bestRank}</span>}
      </div>}
      {busy ? (
        <OptimizeProgress index={planIndex} onCancel={cancel} />
      ) : view === "cards" ? (
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))" }}>
          {res?.slots.filter((sl) => sl.strategy).map((sl) => {
            const c = currentOf(sl.rank);
            return <Reveal key={sl.rank} i={sl.rank - 1} className={`h-full ${sl.rank === bestRank ? "order-first col-span-full" : ""}`}><StrategyCard featured={sl.rank === bestRank} rank={sl.rank} a={c ? c.lst[c.idx] : null} title={sl.title} emptyReason={sl.empty_reason}
              best={sl.rank === bestRank} selected={sl.rank === selected} onClick={() => setSelected(sl.rank)} /></Reveal>;
          })}
        </div>
      ) : (
        <>
          <CompareTable rows={rows} selected={selected} bestRank={bestRank} onSelect={setSelected} />
        </>
      )}
      {!busy && res && <EmptySlotsNote slots={res.slots.filter((s) => !s.strategy)} />}
      {!busy && sel && (() => {
        const cur = sel.lst[sel.idx];
        const meta = {
          original: toLegs(cur), originalLabel: `Original: #${sel.sl.rank} ${cur.name} from Plan`,
          params: { down: req.down_pct, up: req.up_pct, target: req.target_profit, maxLots: req.max_lots_per_strike },
        };
        return (
          <StrategyView key={`${sel.sl.rank}-${sel.idx}`} a={cur} rank={sel.sl.rank} title={sel.sl.title}
            best={sel.sl.rank === bestRank ? bestPick!.reason : undefined}
            combos={sel.lst} comboIdx={sel.idx} all={shown.map((x) => ({ rank: x.rank, title: slotAt(x.rank)!.title, a: x.a }))} onPick={setSelected} onCombo={(i) => setComboSel((c) => ({ ...c, [sel.sl.rank]: i }))}
            onEdit={() => mapToBuilder(toLegs(cur), "plan", meta)}
            onApplyHedge={(h) => mapToBuilder(mergeLeg(toLegs(cur), { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }), "plan",
              { ...meta, appliedLabel: `Add hedge: ${legAction(h)}` })}
            onMap={(add, title) => mapToBuilder([...toLegs(cur), ...add.map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))], "plan",
              { ...meta, appliedLabel: `Suggestion: ${title ?? "added legs"}` })} />
        );
      })()}
      {!busy && res && (res.futures_alternative ? (() => {
        const fa = res.futures_alternative!;
        const meta = {
          original: toLegs(fa), originalLabel: `Original: futures-based ${fa.name} from Plan`,
          params: { down: req.down_pct, up: req.up_pct, target: req.target_profit, maxLots: req.max_lots_per_strike },
        };
        return (
          <section className="flex flex-col gap-4 border-t border-[var(--line)] pt-8" aria-label="Futures-based alternative">
            <div>
              <h3 className="t-title">Futures-based alternative</h3>
              <p className="t-small muted mt-1">The best strategy that holds the index future, with long options covering it. Shown next to the ranked strategies, never instead of them.{fa.meets_target ? "" : " It does not meet your target."}</p>
            </div>
            <StrategyView key={`fut-${fa.name}`} a={fa} rank={(res?.slots.length ?? 5) + 1} title="Futures-based alternative" combos={[fa]} comboIdx={0} onCombo={() => undefined}
              onEdit={() => mapToBuilder(toLegs(fa), "plan", meta)}
              onApplyHedge={(h) => mapToBuilder(mergeLeg(toLegs(fa), { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }), "plan", { ...meta, appliedLabel: `Add hedge: ${legAction(h)}` })}
              onMap={(add, title) => mapToBuilder([...toLegs(fa), ...add.map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))], "plan", { ...meta, appliedLabel: `Suggestion: ${title ?? "added legs"}` })} />
          </section>
        );
      })() : res.futures_alternative_note ? <p className="t-small muted">{res.futures_alternative_note}</p> : null)}
      {res && res.notes.length > 0 && <details className="t-small muted"><summary className="cursor-pointer">Data notes ({res.notes.length})</summary><ul className="mt-1 list-disc pl-5">{res.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
      {res && <p className="t-caption">Target {inr(req.target_profit)} minimum profit after costs. {res.disclaimer}</p>}
    </div>
  );

  if (!hasRes && !busy) return landing;
  return (
    <>
      {results}
      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent side="right" className="w-full overflow-y-auto bg-[var(--surface)] p-0 text-[var(--ink)] sm:max-w-[760px]">
          <SheetHeader className="border-b border-[var(--line)] px-8 py-6 pr-14">
            <SheetTitle className="t-title">Edit view</SheetTitle>
            <SheetDescription className="t-small muted">Change the range or limits, then run again.</SheetDescription>
          </SheetHeader>
          <div className="px-8 pb-8">{editing && renderForm(false)}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
