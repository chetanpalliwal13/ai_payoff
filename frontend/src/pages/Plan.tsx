import { useEffect, useState } from "react";
import { Activity, Bookmark, ChevronRight, History as HistoryIcon, Pencil, SlidersHorizontal, Sparkles } from "lucide-react";
import { api, riskOf, type HistoryReport, type IndexInfo, type OptimizeRequest, type OptimizeResult } from "../api";
import { useApp } from "../App";
import { pickBest } from "../lib/best";
import PlanForm, { type Profile } from "../components/plan/PlanForm";
import StrategyCard from "../components/plan/StrategyCard";
import StrategyView from "../components/plan/StrategyView";
import CompareTable, { type CompareRow } from "../components/plan/CompareTable";
import { Button, DataBadge, ErrorNote, KpiTile, Segmented } from "../components/ui";
import { Skeleton } from "@/components/shadcn/skeleton";
import { fmtDate, inr, lvl, pct } from "../lib/format";

const PROFILE_DEFAULTS: Record<Exclude<Profile, "custom">, { down: number; up: number; definedOnly: boolean; legs: number; coverage: number }> = {
  conservative: { down: -3, up: 3, definedOnly: true, legs: 4, coverage: 85 },
  balanced: { down: -2, up: 2, definedOnly: false, legs: 4, coverage: 70 },
  aggressive: { down: -1.5, up: 1.5, definedOnly: false, legs: 6, coverage: 60 },
};

const DEFAULT_REQ: OptimizeRequest = {
  down_pct: -2, up_pct: 2, target_profit: 10000, capital: 500000, max_lots_per_strike: 3, limit_scope: "instrument",
  max_total_lots: null, max_legs: 4, expiries: null, auto_expiries: 3, risk_profile: "balanced", max_loss: null,
  defined_risk_only: false, require_bid_ask: true, max_spread_pct: 0.35, stress_points: [],
  underlying: "NIFTY", lot_size: null,
};

const STORE = "qd_plan_v1";
const loadSaved = (): { req?: Partial<OptimizeRequest>; profile?: Profile } => { try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; } };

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
  const [view, setView] = useState<"cards" | "table">("cards");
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
      const r = await api.optimize({ ...req, underlying: planIndex, expiries: chosen && chosen.length ? chosen : null });
      setRes(r); setComboSel({}); setOpenSet(new Set());
      const ok = r.slots.filter((x) => x.strategy);
      setSelected(ok.length ? ok[0].rank : null);
      setEditing(false);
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
  ) : !isNifty ? <span>History is NIFTY-only for now: ranges for {planIndex} are your own view.</span> : <span>No history loaded yet: ranges are defaults. <button className="underline" onClick={() => go("history")}>Load history</button></span>;


  const toLegs = (an: NonNullable<OptimizeResult["slots"][number]["strategy"]>) => an.legs.map((l) => ({ expiry: l.expiry, strike: l.strike, right: l.right, lots: l.side === "BUY" ? l.lots : -l.lots }));
  const slotAt = (rank: number) => res?.slots.find((x) => x.rank === rank);
  const currentOf = (rank: number) => { const sl = slotAt(rank); if (!sl?.strategy) return null; const lst = [sl.strategy, ...(sl.strategy.combos ?? [])]; return { sl, lst, idx: Math.min(comboSel[rank] ?? 0, lst.length - 1) }; };
  const sel = selected !== null ? currentOf(selected) : null;

  const form = (
    <PlanForm req={req} set={set} profile={profile} applyProfile={applyProfile} setProfile={setProfile} spot={spot}
      indices={indices} quotes={quotes} underlying={planIndex} setUnderlying={changeIndex}
      expiries={expiries} chosen={chosen} setChosen={setChosen} histNote={histNote} busy={busy} onRun={run} />
  );


  const rows: CompareRow[] = shown.map((x) => ({ rank: x.rank, title: slotAt(x.rank)!.title, a: x.a }));
  const examples = [
    { name: "Sideways", blurb: "Expect a quiet, range-bound stretch.", down: -1, up: 1 },
    { name: "Leaning up", blurb: "Mild drift higher, small dip risk.", down: -1, up: 3 },
    { name: "Wide swings", blurb: "A big move either way is possible.", down: -4, up: 4 },
  ];
  const applyExample = (e: { down: number; up: number }) => { setReq((r) => ({ ...r, down_pct: e.down, up_pct: e.up })); setProfile("custom"); };
  const chip = "rounded-full bg-[var(--surface-2)] px-3 py-1 text-[13px]";
  const h2 = "mb-2 text-[15px] font-medium";
  const hasRes = !!res;
  const railForm = !hasRes || editing;

  const rail = railForm ? (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium">Your view</h2>
        {hasRes && <Button size="sm" kind="ghost" onClick={() => setEditing(false)}>Collapse</Button>}
      </div>
      {form}
    </section>
  ) : (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="text-lg font-medium">Your view</h2>
      <div className="flex flex-wrap gap-1.5">
        <span className={`${chip} num font-semibold`}>{planIndex} {pct(req.down_pct)} … {pct(req.up_pct)}</span>
        <span className={`${chip} num`}>min profit {inr(req.target_profit)}</span>
        <span className={`${chip} num`}>capital {req.capital ? inr(req.capital) : "no limit"}</span>
        <span className={`${chip} num`}>{res?.lot_size ? `lot ${res.lot_size} · ` : ""}{req.max_lots_per_strike} lots · {req.max_legs} legs{req.defined_risk_only ? " · defined risk" : ""}</span>
      </div>
      <div className="flex gap-2">
        <Button size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)}>Edit view</Button>
        <Button size="sm" kind="primary" loading={busy} onClick={run} disabled={busy || !spot}>Re-run</Button>
      </div>
    </section>
  );

  const landing = (
    <div className="flex min-w-0 flex-col gap-5">
      <section className="card flex flex-col gap-1.5 px-7 py-6">
        <span className="flex items-center gap-1.5 text-[13px] text-[var(--ink-2)]"><Sparkles className="size-3.5" /> Optimizer + exact payoff engine</span>
        <h1 className="text-[26px] font-medium leading-tight tracking-tight">Plan your trade</h1>
        <p className="max-w-4xl text-sm leading-relaxed text-[var(--ink-2)]">Tell us where the index is going. We search every strike, side and lot size within your limits, price each leg at the executable side of the book after all charges, and show 5 strategies that hold across your whole range.</p>
      </section>
      {err && <ErrorNote>{err}</ErrorNote>}
      <section>
        <h2 className={h2}>Market</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiTile label={`${planIndex} now`} value={spot ? lvl(spot) : "—"} />
          <KpiTile label="Data feed" value={<DataBadge status={status?.status} className="border-0 bg-transparent p-0 text-base" />} />
          <KpiTile label="Nearest expiry" value={expiries[0] ? fmtDate(expiries[0]) : "—"} />
          <KpiTile label="Expiries found" value={expiries.length ? String(expiries.length) : "—"} />
        </div>
      </section>
      <section>
        <h2 className={h2}>Start from an example view</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {examples.map((e) => {
            const on = req.down_pct === e.down && req.up_pct === e.up;
            return (
              <button key={e.name} onClick={() => applyExample(e)} aria-pressed={on}
                className={`card p-4 text-left transition-colors hover:bg-[var(--surface-2)] ${on ? "ring-2 ring-[var(--accent)]" : ""}`}>
                <div className="font-medium">{e.name}</div>
                <div className="text-sm text-[var(--ink-2)]">{e.blurb}</div>
                <div className="num mt-2 text-xs text-[var(--ink-2)]">{pct(e.down)} … {pct(e.up)} · sets the range; then press search</div>
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <h2 className={h2}>How it works</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {[["1", "Set your view", "Range, target profit, capital and lot limits on the left."],
            ["2", "Five ranked ideas", "Summary, max loss, margin and orders for each strategy."],
            ["3", "Explore", "Drag the payoff slider to see P&L at any level, at expiry or today."]].map(([n, t, d]) => (
            <div key={n} className="card p-4"><div className="num mb-1 text-xs text-[var(--ink-2)]">Step {n}</div><div className="font-medium">{t}</div><div className="text-sm text-[var(--ink-2)]">{d}</div></div>
          ))}
        </div>
      </section>
      <section>
        <h2 className={h2}>Tools</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([["build", "Live builder", Activity], ["static", "Static builder", SlidersHorizontal], ["history", "History", HistoryIcon], ["saved", "Saved & compare", Bookmark]] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => go(id)} className="card flex items-center gap-3 px-4 py-3.5 text-left text-sm transition-colors hover:bg-[var(--surface-2)]">
              <Icon className="size-[18px] text-[var(--ink-2)]" /><span className="flex-1">{label}</span><ChevronRight className="size-4 text-[var(--ink-2)]" />
            </button>
          ))}
        </div>
      </section>
      <p className="px-1 text-xs leading-relaxed text-[var(--ink-2)]">{histNote}</p>
    </div>
  );

  const results = (
    <div className="flex min-w-0 flex-col gap-5">
      {err && <ErrorNote>{err}</ErrorNote>}
      {res && (
        <div className={`flex flex-wrap items-center gap-2 text-sm ${res.found_qualifying ? "text-[var(--ink)]" : "text-[var(--warn-ink)]"}`}>
          <b>{res.found_qualifying ? "✓" : "!"} {res.headline}</b>
          {res.data_status.map((d) => <DataBadge key={d} status={d} />)}
          <span className="num ml-auto text-xs text-[var(--ink-2)]">{res.stats.candidates_validated} candidates checked in {res.stats.seconds}s · spot {lvl(res.reference_spot)}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Segmented size="sm" value={view} onChange={setView} options={[{ value: "cards", label: "Cards" }, { value: "table", label: "Table" }]} />
        {bestRank !== null && <span className="text-xs text-[var(--ink-2)]"><span className="text-[var(--good-ink)]">★</span> best on risk: #{bestRank}</span>}
      </div>
      {view === "cards" || busy ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {busy && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
          {!busy && res?.slots.map((sl) => {
            const c = currentOf(sl.rank);
            return <StrategyCard key={sl.rank} rank={sl.rank} a={c ? c.lst[c.idx] : null} title={sl.title} emptyReason={sl.empty_reason}
              best={sl.rank === bestRank} selected={sl.rank === selected} onClick={() => setSelected(sl.rank)} />;
          })}
        </div>
      ) : (
        <>
          <CompareTable rows={rows} selected={selected} bestRank={bestRank} onSelect={setSelected} />
          {res?.slots.filter((s) => !s.strategy).map((s) => (
            <div key={s.rank} className="card border-dashed px-4 py-3 text-sm"><b>#{s.rank} {s.title}</b> <span className="text-[var(--ink-2)]">{s.empty_reason}</span></div>
          ))}
        </>
      )}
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
            onEdit={isNifty ? () => mapToBuilder(toLegs(cur), "plan", meta) : undefined}
            onApplyHedge={(h) => mapToBuilder([...toLegs(cur), { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }], "plan",
              { ...meta, appliedLabel: `Add hedge: BUY ${h.lots} lot${h.lots > 1 ? "s" : ""} ${h.strike} ${h.right}E` })}
            onMap={(add, title) => mapToBuilder([...toLegs(cur), ...add.map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))], "plan",
              { ...meta, appliedLabel: `Suggestion: ${title ?? "added legs"}` })} />
        );
      })()}
      {res && res.notes.length > 0 && <details className="text-sm text-[var(--ink-2)]"><summary className="cursor-pointer">Data notes ({res.notes.length})</summary><ul className="mt-1 list-disc pl-5">{res.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
      {res && <p className="text-xs text-[var(--ink-2)]">Target {inr(req.target_profit)} minimum profit after costs. {res.disclaimer}</p>}
    </div>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(400px,480px)_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-[68px] lg:max-h-[calc(100vh-84px)] lg:overflow-y-auto">{rail}</aside>
      {!res && !busy ? landing : results}
    </div>
  );
}
