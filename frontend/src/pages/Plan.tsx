import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { api, riskOf, type HistoryReport, type OptimizeRequest, type OptimizeResult } from "../api";
import { useApp } from "../App";
import { pickBest } from "../lib/best";
import { StrategySection } from "../components/Strategy";
import { Button, Card, Chip, DataBadge, ErrorNote, Field, NumberInput, Segmented, Spinner, Toggle } from "../components/ui";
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

/** Numbered, titled group inside the sidebar. */
function SideSection({ n, title, aside, children }: { n: number; title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h4 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[11px] font-bold text-[var(--accent)]">{n}</span>
        <span className="min-w-0 flex-1 leading-tight">{title}</span>
        {aside && <span className="shrink-0 text-xs font-normal text-[var(--ink-2)]">{aside}</span>}
      </h4>
      {children}
    </section>
  );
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
  const [openSet, setOpenSet] = useState<Set<number>>(new Set());
  const toggleOpen = (r: number) => setOpenSet((o) => { const n = new Set(o); if (n.has(r)) n.delete(r); else n.add(r); return n; });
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


  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      {/* ------------------------------------------------ configuration */}
      <aside className="lg:sticky lg:top-[68px] lg:h-[calc(100vh-84px)]">
        <Card className="flex h-full flex-col" bodyClassName="flex min-h-0 flex-1 flex-col !p-0" title="Your view" right={<DataBadge status={status?.status} />}>
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4 pt-1">
            <SideSection n={1} title="Risk style">
              <Segmented value={profile} onChange={applyProfile} size="sm" cols={2} options={[
                { value: "conservative", label: "Conservative", title: "Wider range, defined risk only" },
                { value: "balanced", label: "Balanced" },
                { value: "aggressive", label: "Aggressive", title: "Narrower range, more legs; still within your limits" },
                { value: "custom", label: "Custom" },
              ]} />
            </SideSection>

            <SideSection n={2} title="Where will NIFTY be at expiry?">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick views">
                {QUICK_VIEWS.map((v) => (
                  <Chip key={v.label} title={v.title} on={req.down_pct === v.down && req.up_pct === v.up}
                    onClick={() => { set("down_pct", v.down); set("up_pct", v.up); setProfile("custom"); }}>{v.label}</Chip>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Down to"><NumberInput value={req.down_pct} step={0.25} max={0} suffix="%" onChange={(v) => { set("down_pct", Math.min(0, v ?? 0)); setProfile("custom"); }} /></Field>
                <Field label="Up to"><NumberInput value={req.up_pct} step={0.25} min={0} suffix="%" onChange={(v) => { set("up_pct", Math.max(0, v ?? 0)); setProfile("custom"); }} /></Field>
              </div>
              <RangeStrip spot={status?.spot ?? null} down={req.down_pct} up={req.up_pct} />
              <p className="text-xs leading-snug text-[var(--ink-2)]">{histNote}</p>
            </SideSection>

            <SideSection n={3} title="Target & limits">
              <Field label="Min profit anywhere in range" hint="Least you make at any NIFTY level in your range, after all costs.">
                <NumberInput value={req.target_profit} step={1000} prefix="₹" onChange={(v) => set("target_profit", v ?? 0)} />
              </Field>
              <Field label="Capital available" hint="Strategies needing more margin are skipped.">
                <NumberInput value={req.capital} step={50000} prefix="₹" allowEmpty onChange={(v) => set("capital", v)} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Max lots / strike"><NumberInput value={req.max_lots_per_strike} step={1} min={1} onChange={(v) => set("max_lots_per_strike", Math.max(1, v ?? 1))} /></Field>
                <Field label="Max legs"><NumberInput value={req.max_legs} step={1} min={1} max={8} onChange={(v) => set("max_legs", Math.min(8, Math.max(1, v ?? 1)))} /></Field>
              </div>
              <Toggle checked={req.defined_risk_only} onChange={(v) => set("defined_risk_only", v)} label="Defined-risk only (no naked)" />
            </SideSection>

            <SideSection n={4} title="Expiries to search" aside={chosen?.length ? `${chosen.length} selected` : `Auto: nearest ${req.auto_expiries}`}>
              <div className="flex flex-wrap gap-1.5">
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
            </SideSection>

            <div>
              <button className="flex w-full items-center justify-between text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)]" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
                Advanced limits <ChevronDown className={`size-4 transition-transform ${advanced ? "rotate-180" : ""}`} />
              </button>
              {advanced && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Field label="Max total lots"><NumberInput value={req.max_total_lots} allowEmpty onChange={(v) => set("max_total_lots", v)} /></Field>
                  <Field label="Max loss allowed"><NumberInput value={req.max_loss} prefix="₹" allowEmpty step={5000} onChange={(v) => set("max_loss", v)} /></Field>
                  <Field label="Lot limit applies to" className="col-span-2">
                    <Segmented size="sm" cols={2} value={req.limit_scope} onChange={(v) => set("limit_scope", v)} options={[
                      { value: "instrument", label: "Each CE / PE", title: "3 lots on 26000 CE and 3 lots on 26000 PE allowed" },
                      { value: "strike", label: "CE + PE per strike", title: "CE and PE lots at the same strike share the limit" },
                    ]} />
                  </Field>
                  <Field label="Skip spread above"><NumberInput value={Math.round(req.max_spread_pct * 100)} suffix="%" onChange={(v) => set("max_spread_pct", (v ?? 35) / 100)} /></Field>
                  <Field label="Stress points (%)"><input className="num px-2 py-1.5 text-sm" placeholder="e.g. -6, 8" onChange={(e) => set("stress_points", e.target.value.split(",").map(Number).filter((x) => !Number.isNaN(x) && x !== 0))} /></Field>
                  <div className="col-span-2"><Toggle checked={!req.require_bid_ask} onChange={(v) => set("require_bid_ask", !v)} label="Allow LTP-priced (indicative) legs" /></div>
                </div>
              )}
            </div>
          </div>
          <div className="border-t border-[var(--line)] p-4">
            <Button kind="primary" onClick={run} disabled={busy || !status?.spot} className="w-full py-2.5 text-base">
              {busy ? <><Spinner /> Searching…</> : "Find my 5 best strategies"}
            </Button>
            {!status?.spot && <p className="mt-2 text-xs text-[var(--bad-ink)]">No NIFTY price yet. Check the connection.</p>}
          </div>
        </Card>
      </aside>

      {/* ------------------------------------------------ results */}
      <section className="flex min-w-0 flex-col gap-4">
        {err && <ErrorNote>{err}</ErrorNote>}
        {!res && !busy && (
          <section className="card hero-bg fade-in flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-1 flex-col justify-center gap-6 px-6 py-10 sm:px-10">
              <span className="w-fit rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--ink-2)]">NIFTY options · optimizer + exact payoff engine</span>
              <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
                Tell us where NIFTY is heading. <span className="text-gradient">Get strategies proven to pay across that whole range.</span>
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-2)]">
                QuantDrift searches every strike, CE/PE, buy/sell and lot size within your limits. It prices each leg at the executable side of the book
                (sell at bid, buy at ask, plus slippage), deducts every charge, and checks the profit at both ends of your range and at every strike in
                between. You get up to five genuinely different strategies. Naked positions only ever appear at #5, clearly marked.
              </p>
              <div className="grid max-w-4xl grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                {[
                  ["1", "Your view", "Range, target profit, capital and lot limits on the left."],
                  ["2", "Five ranked ideas", "Plain-English summary, max loss, margin and orders for each."],
                  ["3", "Explore ±15%", "Drag the slider to see P&L at any NIFTY level, at expiry or today."],
                ].map(([n, t, d]) => (
                  <div key={n} className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-sm">
                    <div className="brand-gradient mb-2 flex h-7 w-7 items-center justify-center rounded-lg text-sm font-semibold text-white">{n}</div>
                    <div className="font-semibold">{t}</div>
                    <div className="text-sm text-[var(--ink-2)]">{d}</div>
                  </div>
                ))}
              </div>
              <div className="grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
                {([
                  ["NIFTY now", status?.spot ? lvl(status.spot) : "—"],
                  ["Data feed", status?.status ?? "—"],
                  ["Expiries found", expiries.length ? String(expiries.length) : "—"],
                  ["Nearest expiry", expiries[0] ? fmtDate(expiries[0]) : "—"],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-[var(--surface-2)] px-4 py-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-[var(--ink-2)]">{k}</div>
                    <div className="num mt-0.5 text-xl font-semibold">{v}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
        {busy && <Card><div className="flex items-center gap-3 py-6"><Spinner /><span className="text-sm">Solving the optimisation for each expiry and validating every candidate with the payoff engine…</span></div></Card>}
        {res && (
          <>
            <div className={`card flex flex-wrap items-center gap-3 p-3 ${res.found_qualifying ? "" : "border-[var(--warn)]"}`}>
              <span className="text-sm font-semibold">{res.found_qualifying ? "✓" : "!"} {res.headline}</span>
              <span className="ml-auto flex flex-wrap items-center gap-2 text-xs text-[var(--ink-2)]">
                {res.data_status.map((d) => <DataBadge key={d} status={d} />)}
                <span className="num">spot {lvl(res.reference_spot)} · {res.stats.candidates_validated} candidates validated · {res.stats.seconds}s</span>
              </span>
            </div>
            {/* jump bar */}
            <nav className="card sticky top-[64px] z-10 flex flex-wrap items-center gap-2 p-2" aria-label="Strategies">
              {res.slots.map((s) => (
                <a key={s.rank} href={`#strategy-${s.rank}`}
                  onClick={(e) => { e.preventDefault(); if (s.strategy) setOpenSet((o) => new Set(o).add(s.rank)); setTimeout(() => document.getElementById(`strategy-${s.rank}`)?.scrollIntoView({ behavior: "smooth" }), 50); }}
                  className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm transition hover:bg-[var(--surface-2)] ${s.strategy ? "" : "opacity-50"} ${s.rank === bestRank ? "border-2 border-[var(--good)] bg-[var(--good-fill)]" : ""}`}>
                  <span className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold text-white ${s.rank === 5 ? "bg-[var(--bad)]" : "brand-gradient"}`}>{s.rank}</span>
                  <span className="font-medium">{s.rank === bestRank && <span className="mr-1 text-[var(--good-ink)]" title={`Best on risk: ${bestPick?.reason}`}>★</span>}{s.strategy?.name ?? "—"}</span>
                  {s.strategy && <span className={`num ${s.strategy.min_profit_in_range >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>{inr(s.strategy.min_profit_in_range)}</span>}
                </a>
              ))}
              {bestRank !== null && <span className="ml-auto pr-2 text-xs text-[var(--ink-2)]"><span className="text-[var(--good-ink)]">★</span> best on risk: #{bestRank}</span>}
            </nav>
            {res.notes.length > 0 && (
              <details className="text-sm text-[var(--ink-2)]"><summary className="cursor-pointer">Data notes ({res.notes.length})</summary><ul className="mt-1 list-disc pl-5">{res.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></details>
            )}
            {res.slots.map((s) => {
              if (!s.strategy) return null;
              const list = [s.strategy, ...(s.strategy.combos ?? [])];
              const idx = Math.min(comboSel[s.rank] ?? 0, list.length - 1);
              const cur = list[idx];
              const meta = (rank: number, an: typeof cur) => ({
                original: toLegs(an), originalLabel: `Original: #${rank} ${an.name} from Plan`,
                params: { down: req.down_pct, up: req.up_pct, target: req.target_profit, maxLots: req.max_lots_per_strike },
              });
              const toLegs = (an: typeof cur) => an.legs.map((l) => ({ expiry: l.expiry, strike: l.strike, right: l.right, lots: l.side === "BUY" ? l.lots : -l.lots }));
              return (
                <motion.div key={s.rank} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 28, delay: Math.min(s.rank - 1, 4) * 0.07 }}>
                <StrategySection
                  key={s.rank} id={`strategy-${s.rank}`} a={cur} rank={s.rank} title={s.title} flag={s.flag} best={s.rank === bestRank ? bestPick!.reason : undefined}
                  collapsible open={openSet.has(s.rank)} onToggle={() => toggleOpen(s.rank)}
                  combos={list} comboIdx={idx} onCombo={(i) => setComboSel((c) => ({ ...c, [s.rank]: i }))}
                  onEdit={() => mapToBuilder(toLegs(cur), "plan", meta(s.rank, cur))}
                  onApplyHedge={(h) => mapToBuilder([...toLegs(cur), { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }], "plan",
                    { ...meta(s.rank, cur), appliedLabel: `Add hedge: BUY ${h.lots} lot${h.lots > 1 ? "s" : ""} ${h.strike} ${h.right}E` })}
                  onMap={(add, title) => mapToBuilder([...toLegs(cur), ...add.map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))], "plan",
                    { ...meta(s.rank, cur), appliedLabel: `Suggestion: ${title ?? "added legs"}` })}
                />
                </motion.div>
              );
            }).map((el, i) => el ?? (() => { const s = res.slots[i]; return (
                <section key={s.rank} id={`strategy-${s.rank}`} className="card flex items-center gap-4 border-dashed px-6 py-5 scroll-mt-24">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-xl font-bold text-[var(--ink-2)]">#{s.rank}</div>
                  <div><div className="font-semibold">{s.title}</div><div className="text-sm text-[var(--ink-2)]">{s.empty_reason}</div></div>
                </section>); })())}
            <p className="text-xs text-[var(--ink-2)]">Target {inr(req.target_profit)} minimum profit after costs. {res.disclaimer}</p>
          </>
        )}
      </section>
    </div>
  );
}
