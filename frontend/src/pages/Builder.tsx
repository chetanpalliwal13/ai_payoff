import { AnimatePresence, motion } from "framer-motion";
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { api, summaryOf, type Analysis, type IndexInfo, type IndexQuote, type LegIn, type OptionChain, type OptionQuote, type Right } from "../api";
import { useApp } from "../App";
import VersionHistory from "../components/VersionHistory";
import IndexPicker from "../components/plan/IndexPicker";
import AllLegsLots from "../components/AllLegsLots";
import { useVersions } from "../hooks/useVersions";
import { describeLegs, describeParams, joinLabel } from "../lib/versionLabels";
import ManualLegForm from "../components/ManualLegForm";
import StrategyGallery from "../components/StrategyGallery";
import { templateByName } from "../lib/templates";
import { StrategyDetail } from "../components/Strategy";
import Explorer from "../components/Explorer";
import { UnderlyingCtx } from "../lib/underlying";
import { Button, Card, Chip, DataBadge, ErrorNote, Field, NumberInput, Segmented, Spinner } from "../components/ui";
import { useMarket } from "../hooks/useMarket";
import { ago, daysTo, fmtDate, inr, lvl, pct } from "../lib/format";
import { cn } from "@/lib/utils";
import { GreekTiles, Level, Px } from "../components/Live";
import { fadeSwap, spring } from "../lib/motion";


const fmtOI = (x: number | null) => (x === null ? "—" : x >= 1e5 ? `${(x / 1e5).toFixed(1)}L` : x.toLocaleString("en-IN"));

interface BState { legs: LegIn[]; down: number; up: number; target: number | null; maxLots: number; manual?: string[]; underlying?: string }
const BUY_CLS = "bg-[var(--accent-soft)] text-[var(--accent)]";
const SELL_CLS = "bg-[var(--bad-fill)] text-[var(--bad-ink)]";
const legKey = (l: { expiry: string; strike: number; right: string }) => `${l.expiry}|${l.strike}|${l.right}`;
const describeB = (a: BState | null, b: BState) => a === null ? "Original: starting point" : joinLabel([
  ...describeLegs(a.legs, b.legs),
  ...describeParams([["Range down", a.down, b.down], ["Range up", a.up, b.up], ["Target", a.target, b.target], ["Max lots", a.maxLots, b.maxLots]]),
]);

const normB = (st: BState): BState => ({ ...st, manual: st.manual ?? [] });
const fetchB = (st: BState) => {
  const today = new Date().toISOString().slice(0, 10);
  if (!st.legs.length || st.legs.some((l) => l.expiry < today)) return Promise.resolve(null);   // expired: nothing to price
  return api.evaluate({ legs: st.legs, down_pct: st.down, up_pct: st.up, target_profit: st.target, max_lots_per_strike: st.maxLots, light: true, underlying: st.underlying ?? "NIFTY" }).then(summaryOf);
};

const mid = (q?: OptionQuote) => (!q ? null : q.bid && q.ask ? (q.bid + q.ask) / 2 : q.ltp ?? null);

/** Quick read of the loaded expiry: ATM IV, the straddle's implied move, put/call OI ratio and the biggest OI strikes. */
function chainStats(chain: OptionChain | null, spot: number | null) {
  if (!chain || !spot || !chain.quotes.length) return null;
  const ks = [...new Set(chain.quotes.map((q) => q.strike))];
  const atm = ks.reduce((b, k) => (Math.abs(k - spot) < Math.abs(b - spot) ? k : b), ks[0]);
  const c = chain.quotes.find((q) => q.strike === atm && q.right === "C"), p = chain.quotes.find((q) => q.strike === atm && q.right === "P");
  const sc = mid(c), sp = mid(p);
  const straddle = sc !== null && sp !== null ? sc + sp : null;
  const ivs = [c?.iv, p?.iv].filter((x): x is number => !!x);
  const sum = (r: Right) => chain.quotes.filter((q) => q.right === r).reduce((a, q) => a + (q.open_interest ?? 0), 0);
  const top = (r: Right) => chain.quotes.filter((q) => q.right === r && q.open_interest).sort((a, b) => (b.open_interest ?? 0) - (a.open_interest ?? 0))[0]?.strike ?? null;
  return {
    atm, straddle, movePct: straddle !== null ? (straddle / spot) * 100 : null,
    iv: ivs.length ? (ivs.reduce((a, b) => a + b, 0) / ivs.length) * 100 : null,
    pcr: sum("C") ? sum("P") / sum("C") : null, callWall: top("C"), putWall: top("P"),
  };
}

/** Floating "what if I click this?" card: the position after the click, with the change against what you hold now. */
function TipCard({ tip, a, base }: { tip: { k: number; r: Right; dir: 1 | -1; px: number | null; rect: DOMRect }; a: Analysis | "loading" | "maxed" | null; base: Analysis | null }) {
  const W = 272;
  const cx = Math.min(window.innerWidth - W / 2 - 8, Math.max(W / 2 + 8, tip.rect.left + tip.rect.width / 2));
  const above = tip.rect.top > 250;
  const style: React.CSSProperties = { position: "fixed", left: cx, width: W, top: above ? tip.rect.top - 8 : tip.rect.bottom + 8, transform: above ? "translate(-50%,-100%)" : "translateX(-50%)", zIndex: 60, pointerEvents: "none" };
  const act = `${tip.dir > 0 ? "Buy" : "Sell"} 1 lot ${tip.k} ${tip.r === "C" ? "CE" : "PE"}`;
  const val = (x: number | null, unl: boolean, loss = false) => (unl || x === null ? "Unlimited" : inr(loss ? -Math.abs(x) : x, { sign: !loss }));
  const row = (label: string, now: string, delta: number | null, tone: string) => (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-[13px] text-[var(--ink-2)]">{label}</span>
      <span className="text-right"><span className={cn("num text-[15px] font-semibold", tone)}>{now}</span>
        {delta !== null && Math.abs(delta) >= 1 && <span className={cn("num ml-1.5 text-xs font-medium", delta > 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{delta > 0 ? "▲" : "▼"} {inr(Math.abs(delta))}</span>}
      </span>
    </div>
  );
  const body = () => {
    if (a === "maxed") return <p className="text-[13px] text-[var(--ink-2)]">Max lots per strike reached. Raise the limit to add more.</p>;
    if (a === null) return <p className="text-[13px] text-[var(--ink-2)]">Removes this leg.</p>;
    if (a === "loading") return <p className="text-[13px] text-[var(--ink-2)]">Calculating…</p>;
    const mp = a.min_profit_in_range, ml = a.max_loss_unlimited || a.max_loss === null ? null : -Math.abs(a.max_loss);
    const bl = base ? (base.max_loss_unlimited || base.max_loss === null ? null : -Math.abs(base.max_loss)) : null;
    const t = (v: number | null) => (v !== null && v < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]");
    return (
      <div className="divide-y divide-[var(--line)]">
        {row(a.net_premium >= 0 ? "Net credit" : "Net debit", inr(Math.abs(a.net_premium)), base ? a.net_premium - base.net_premium : null, a.net_premium >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
        {row("Min profit in range", inr(mp, { sign: true }), base ? mp - base.min_profit_in_range : null, t(mp))}
        {row("Max profit", val(a.max_profit, a.max_profit_unlimited), base && !a.max_profit_unlimited && !base.max_profit_unlimited && a.max_profit !== null && base.max_profit !== null ? a.max_profit - base.max_profit : null, "text-[var(--good-ink)]")}
        {row("Max loss", val(a.max_loss, a.max_loss_unlimited, true), base && ml !== null && bl !== null ? ml - bl : null, "text-[var(--bad-ink)]")}
        {a.target !== null && <div className={cn("pt-1.5 text-[13px] font-medium", a.meets_target ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{a.meets_target ? "✓ Meets" : "✕ Misses"} your target across the range</div>}
      </div>
    );
  };
  return (
    <div style={style} role="tooltip" className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-3.5 shadow-[0_18px_48px_-12px_rgba(0,0,0,.35)]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={cn("inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold", tip.dir > 0 ? BUY_CLS : SELL_CLS)}>{act}</span>
        {tip.px !== null && <span className="num whitespace-nowrap text-xs text-[var(--ink-2)]">@ {tip.px.toFixed(2)}</span>}
      </div>
      {body()}
    </div>
  );
}

function IndexBar({ infos, quotes, value, onChange, chain, spot, info }: {
  infos: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (c: string) => void; chain: OptionChain | null; spot: number | null; info?: IndexInfo;
}) {
  const st = chainStats(chain, spot);
  const cell = (label: string, v: string, sub?: string) => (
    <div className="px-4 py-3.5 sm:px-5"><div className="text-[13px] text-[var(--ink-2)]">{label}</div><div className="num t-title">{v}</div>{sub && <div className="text-[13px] leading-4 text-[var(--ink-2)]">{sub}</div>}</div>
  );
  return (
    <div className="card overflow-hidden">
      <div className="p-3"><IndexPicker indices={infos} quotes={quotes} value={value} onChange={onChange} /></div>
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--line)] border-t border-[var(--line)] sm:grid-cols-3 sm:divide-y xl:grid-cols-6 xl:divide-y-0">
        {cell("Lot size", String(chain?.lot_size ?? info?.lot_size ?? "—"), info ? `strike step ${info.strike_step}` : undefined)}
        {cell("ATM implied vol", st?.iv ? `${st.iv.toFixed(1)}%` : "—", st ? `strike ${st.atm}` : undefined)}
        {cell("Implied move", st?.movePct ? `±${st.movePct.toFixed(2)}%` : "—", st?.straddle ? `ATM straddle ₹${st.straddle.toFixed(0)}` : undefined)}
        {cell("Put/call OI", st?.pcr ? st.pcr.toFixed(2) : "—", st?.pcr ? (st.pcr > 1.1 ? "more puts written" : st.pcr < 0.9 ? "more calls written" : "balanced") : undefined)}
        {cell("Call OI wall", st?.callWall ? String(st.callWall) : "—", "most open interest above")}
        {cell("Put OI wall", st?.putWall ? String(st.putWall) : "—", "most open interest below")}
      </div>
    </div>
  );
}

/** Advanced read of the position: greeks, break-evens, risk and margin. Model values (Black-Scholes), labelled as such. */
function PositionPanel({ a, busy, capital }: { a: Analysis | null; busy: boolean; capital: number | null }) {
  if (!a) return <div className="rounded-[12px] bg-[var(--sunken)] p-4 text-[13px] text-[var(--ink-3)]">{busy ? "Pricing…" : "Add legs to see greeks, break-evens and margin."}</div>;
  const head = (t: string, note?: string) => <div className="mb-2 flex items-baseline justify-between"><h3 className="text-[13px] font-medium text-[var(--ink-3)]">{t}</h3>{note && <span className="text-[12px] text-[var(--ink-3)]">{note}</span>}</div>;
  const row = (label: string, v: ReactNode, tone?: string) => (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-[var(--line)] py-2 last:border-b-0">
      <span className="text-[13px] text-[var(--ink-2)]">{label}</span>
      <span className={cn("num text-right text-[14px] font-semibold", tone)}>{v}</span>
    </div>
  );
  const worst = a.min_profit_in_range;
  const margin = a.margin.estimate;
  const used = capital ? Math.min(100, (margin / capital) * 100) : null;
  return (
    <>
      <section>
        {head("Position greeks", "model estimate")}
        <GreekTiles g={a.greeks} />
      </section>
      <section>
        {head("Risk")}
        <div>
          {row("Best in range", inr(a.max_profit_in_range, { sign: true }), a.max_profit_in_range >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
          {row("Worst in range", inr(worst, { sign: true }), worst >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}
          {row("Break-evens", a.breakevens.length ? a.breakevens.map((b) => `${lvl(b.level)} (${b.pct >= 0 ? "+" : "−"}${Math.abs(b.pct).toFixed(1)}%)`).join(" · ") : <span className="font-normal text-[var(--ink-3)]">none in range</span>)}
        </div>
      </section>
      <section>
        {head("Margin use")}
        <div className="text-[13px] text-[var(--ink-2)]">
          <b className="num text-[var(--ink)]">{inr(margin)}</b>{capital ? <> of {inr(capital)} capital</> : <> estimated · set trading capital to see usage</>}
          {a.return_on_margin !== null && <span className="text-[var(--ink-3)]"> · {(a.return_on_margin * 100).toFixed(1)}% return on margin</span>}
        </div>
        {used !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--sunken)]" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)} aria-label="Margin as a share of capital"><div className="h-full rounded-full bg-[var(--accent)] transition-[width]" style={{ width: `${used}%` }} /></div>}
        <p className="mt-1.5 text-[12px] text-[var(--ink-3)]">{a.margin.label}</p>
      </section>
    </>
  );
}

export default function Builder() {
  const { builderLegs, setBuilderLegs, builderMeta, backTo, goBack, capital, setCapital, planIndex, quotes } = useApp();
  const [index, setIndexState] = useState<string>(() => localStorage.getItem("qd_live_index") ?? planIndex);
  const [infos, setInfos] = useState<IndexInfo[]>([]);
  const [expiries, setExpiries] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<string | null>(null);
  const { chain: chainRaw, chainError, status } = useMarket(expiry, index);
  const chain = chainRaw && chainRaw.underlying === index ? chainRaw : null;
  const info = infos.find((i) => i.code === index);
  const [legs, setLegs] = useState<LegIn[]>([]);
  const [maxLots, setMaxLots] = useState(3);
  const [down, setDown] = useState(-2);
  const [up, setUp] = useState(2);
  const [target, setTarget] = useState<number | null>(10000);
  const chainBox = useRef<HTMLDivElement>(null);
  const centredFor = useRef("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysisKey, setAnalysisKey] = useState("");
  const [manual, setManual] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const force = useRef(false);
  const [okAt, setOkAt] = useState<number | null>(null);
  const touch = (...keys: string[]) => setManual((m) => [...new Set([...m, ...keys])]);
  const ver = useVersions<BState>("qd_versions_build", fetchB, normB);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [setOpen, setSetOpen] = useState(false);
  const [leftTab, setLeftTab] = useState<"legs" | "ready">("ready");
  const tabInit = useRef(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const adoptIndex = (c: string) => { setIndexState(c); localStorage.setItem("qd_live_index", c); };
  /** switching index starts a fresh strategy: legs from another index must never be priced against this chain */
  const switchIndex = (c: string) => {
    if (c === index) return;
    adoptIndex(c); setLegs([]); setManual([]); setAnalysis(null); setExpiry(null); setExpiries([]); setErr(null);
  };
  useEffect(() => { api.indices().then((r) => setInfos(r.indices)).catch(() => undefined); }, []);

  useEffect(() => {
    api.expiries(index).then((e) => { setExpiries(e.expiries); setExpiry((x) => x ?? e.expiries[0] ?? null); setErr(null); }).catch((e) => setErr(String(e.message)));
  }, [status?.adapter, index]);
  // coming back later: continue from the state that was shown last
  useEffect(() => {
    if (!builderLegs && ver.current) { const st = ver.current.state; setLegs(st.legs); setDown(st.down); setUp(st.up); setTarget(st.target); setMaxLots(st.maxLots); setManual(st.manual ?? []); adoptIndex(st.underlying ?? "NIFTY"); if (st.legs[0]) setExpiry(st.legs[0].expiry); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!builderLegs) return;
    const m = builderMeta;
    const lots = Math.max(3, ...builderLegs.map((l) => Math.abs(l.lots)), ...(m?.original ?? []).map((l) => Math.abs(l.lots)));
    if (m) {
      // the Original is the strategy as it was BEFORE the hedge / suggestion was applied
      ver.reset({ legs: m.original, down: m.params?.down ?? down, up: m.params?.up ?? up, target: m.params ? m.params.target : target, maxLots: Math.max(m.params?.maxLots ?? 3, lots) }, m.originalLabel);
      if (m.appliedLabel) ver.setNote(m.appliedLabel);
      if (m.params) { setDown(m.params.down); setUp(m.params.up); setTarget(m.params.target); }
    }
    adoptIndex(planIndex); setManual([]); setLegs(builderLegs); setMaxLots((x) => Math.max(m?.params?.maxLots ?? x, lots));
    if (builderLegs[0]) setExpiry(builderLegs[0].expiry);
    setBuilderLegs(null);
  }, [builderLegs, setBuilderLegs]); // eslint-disable-line react-hooks/exhaustive-deps

  // snapshot every settled change (legs or any parameter)
  const bstate: BState = { legs, down, up, target, maxLots, manual, underlying: index };
  useEffect(() => {
    if (!legs.length && !ver.items.length) return;
    const t = setTimeout(() => ver.commit(bstate, describeB), 600);
    return () => clearTimeout(t);
  }, [JSON.stringify(bstate)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!analysis || !analysisKey) return;
    ver.annotate(summaryOf(analysis), analysisKey);
  }, [analysis, analysisKey, ver.items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = (id: number) => {
    const st = ver.restore(id);
    if (!st) return;
    adoptIndex(st.underlying ?? "NIFTY");
    setLegs(st.legs); setDown(st.down); setUp(st.up); setTarget(st.target); setMaxLots(st.maxLots); setManual(st.manual ?? []);
    if (st.legs[0]) setExpiry(st.legs[0].expiry);
  };

  // default tab: Ready-made while empty, Legs once there are legs (until the user chooses)
  useEffect(() => { if (legs.length && !tabInit.current) { tabInit.current = true; setLeftTab("legs"); } if (!legs.length) tabInit.current = false; }, [legs.length]);
  const originalItem = ver.items.find((v) => v.original) ?? null;
  const isOriginalShown = originalItem !== null && ver.currentId === originalItem.id;
  const fromPlan = !!originalItem?.label.includes("from Plan");
  const recalc = () => { force.current = true; setTick((t) => t + 1); };
  const startSave = () => { setSaveName(`${index} ${legs.length}-leg · ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}`); setSaveOpen(true); };
  const doSave = async () => {
    if (!analysis?.priced_legs?.length || !saveName.trim()) return;
    setSaving(true);
    try {
      await api.save({ name: saveName.trim(), legs: analysis.priced_legs, reference_spot: analysis.reference_spot, down_pct: down, up_pct: up, target_profit: target });
      toast.success(`Saved “${saveName.trim()}”`, { description: "Find it on the Saved page to compare or reopen." });
      setSaveOpen(false);
    } catch (e) { toast.error(`Could not save: ${e instanceof Error ? e.message : e}`); }
    finally { setSaving(false); }
  };

  // evaluate whenever legs/range change (debounced)
  useEffect(() => {
    if (!legs.length) { setAnalysis(null); return; }
    let cancel = false;
    setBusy(true);
    const t = setTimeout(() => {
      api.evaluate({ legs, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots, underlying: index })
        .then((a) => { if (!cancel) { setAnalysis(a); setAnalysisKey(JSON.stringify({ legs, down, up, target, maxLots, manual })); setOkAt(Date.now()); setErr(null); } })
        .catch((e) => !cancel && setErr(String(e.message)))
        .finally(() => !cancel && setBusy(false));
    }, force.current ? 0 : 350);
    force.current = false;
    return () => { cancel = true; clearTimeout(t); };
  }, [JSON.stringify(legs), down, up, target, maxLots, tick, JSON.stringify(manual), index]); // eslint-disable-line react-hooks/exhaustive-deps

  const spot = chain?.spot ?? quotes.find((x) => x.code === index)?.spot ?? (index === "NIFTY" ? status?.spot : null) ?? null;
  const atmIv = chainStats(chain, spot)?.iv ?? null;
  const sigma = atmIv && spot && expiry ? spot * (atmIv / 100) * Math.sqrt(Math.max(daysTo(expiry), 1) / 365) : null;
  const strikes = useMemo(() => {
    if (!chain) return [];
    const all = [...new Set(chain.quotes.map((q) => q.strike))].sort((a, b) => a - b);
    return all;
  }, [chain]);
  const q = (k: number, r: Right) => chain?.quotes.find((x) => x.strike === k && x.right === r);
  const maxOI = useMemo(() => {
    const m = { C: 1, P: 1 };
    chain?.quotes.forEach((x) => { m[x.right] = Math.max(m[x.right], x.open_interest ?? 0); });
    return m;
  }, [chain]);
  const centreOnSpot = (smooth = false) => {
    const box = chainBox.current, row = box?.querySelector<HTMLElement>("tr[data-atm]");
    if (box && row) box.scrollTo({ top: row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    const key = `${index}|${expiry}`;
    if (!strikes.length || centredFor.current === key) return;
    centredFor.current = key;
    requestAnimationFrame(() => centreOnSpot());
  }, [strikes.length, index, expiry]); // eslint-disable-line react-hooks/exhaustive-deps
  const atmStrike = strikes.length && spot ? strikes.reduce((b, k) => (Math.abs(k - spot) < Math.abs(b - spot) ? k : b)) : null;

  // ---- hover preview: what would the position look like after this click? ----
  type Tip = { k: number; r: Right; dir: 1 | -1; px: number | null; rect: DOMRect };
  const [tip, setTip] = useState<Tip | null>(null);
  const [tipA, setTipA] = useState<Analysis | "loading" | "maxed" | null>(null);
  const tipCache = useRef(new Map<string, Analysis>());
  const hypo = (k: number, r: Right, dir: 1 | -1): LegIn[] | null => {
    if (!expiry) return null;
    const i = legs.findIndex((l) => l.expiry === expiry && l.strike === k && l.right === r);
    if (i < 0) return [...legs, { expiry, strike: k, right: r, lots: dir }];
    const next = legs[i].lots + dir;
    if (Math.abs(next) > maxLots) return null;
    return next === 0 ? legs.filter((_, j) => j !== i) : legs.map((l, j) => (j === i ? { ...l, lots: next } : l));
  };
  useEffect(() => {
    if (!tip) { setTipA(null); return; }
    const L = hypo(tip.k, tip.r, tip.dir);
    if (!L) { setTipA("maxed"); return; }
    if (!L.length) { setTipA(null); return; }
    const key = JSON.stringify([L, down, up, target, maxLots, index]);
    const hit = tipCache.current.get(key);
    if (hit) { setTipA(hit); return; }
    setTipA("loading");
    let cancel = false;
    const t = setTimeout(() => {
      api.evaluate({ legs: L, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots, light: true, underlying: index })
        .then((a) => { if (cancel) return; if (tipCache.current.size > 200) tipCache.current.clear(); tipCache.current.set(key, a); setTipA(a); })
        .catch(() => !cancel && setTipA(null));
    }, 160);
    return () => { cancel = true; clearTimeout(t); };
  }, [tip?.k, tip?.r, tip?.dir, JSON.stringify(legs), down, up, target, maxLots, index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!tip) return;
    const off = () => setTip(null);
    window.addEventListener("scroll", off, true);
    return () => window.removeEventListener("scroll", off, true);
  }, [tip]);
  const hoverProps = (k: number, r: Right, dir: 1 | -1, px: number | null | undefined) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => setTip({ k, r, dir, px: px ?? null, rect: e.currentTarget.getBoundingClientRect() }),
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) => setTip({ k, r, dir, px: px ?? null, rect: e.currentTarget.getBoundingClientRect() }),
    onMouseLeave: () => setTip(null),
    onBlur: () => setTip(null),
  });

  /** Click bid = sell, click ask = buy. One net position per instrument; the lot limit is enforced here and on the server. */
  const add = (k: number, r: Right, dir: 1 | -1) => {
    if (!expiry) return;
    touch(legKey({ expiry, strike: k, right: r }));
    setLegs((ls) => {
      const i = ls.findIndex((l) => l.expiry === expiry && l.strike === k && l.right === r);
      if (i < 0) return [...ls, { expiry, strike: k, right: r, lots: dir }];
      const next = ls[i].lots + dir;
      if (Math.abs(next) > maxLots) return ls;
      if (next === 0) return ls.filter((_, j) => j !== i);
      return ls.map((l, j) => (j === i ? { ...l, lots: next } : l));
    });
  };

  const template = (name: string) => {
    const t = templateByName(name);
    if (!t || !expiry || !atmStrike) return;
    const s = info?.strike_step ?? 50;
    setLegs(t.legs.map(([o, r, side]) => ({ expiry, strike: atmStrike + o * s, right: r, lots: side === "BUY" ? 1 : -1 })));
  };

  const cell = (quote: OptionQuote | undefined, k: number, r: Right) => {
    const pos = legs.find((l) => l.expiry === expiry && l.strike === k && l.right === r);
    const itm = spot !== null && (r === "C" ? k < spot : k > spot);
    const sold = !!pos && pos.lots < 0, bought = !!pos && pos.lots > 0;
    const bidBtn = (
      <button disabled={!quote?.bid && !quote?.ltp} onClick={() => add(k, r, -1)} {...hoverProps(k, r, -1, quote?.bid)} title="Sell at bid" aria-label={`Sell 1 lot ${k} ${r === "C" ? "call" : "put"} at bid ${quote?.bid ?? "n/a"}${sold ? ", currently sold" : ""}`}
        className={cn("num w-full rounded px-1.5 py-1 text-right text-[12px] font-medium transition-colors max-sm:py-2.5 hover:bg-[var(--bad-fill)] disabled:opacity-40", sold && `${SELL_CLS} font-semibold`)}><Px value={quote?.bid} /></button>
    );
    const askBtn = (
      <button disabled={!quote?.ask && !quote?.ltp} onClick={() => add(k, r, 1)} {...hoverProps(k, r, 1, quote?.ask)} title="Buy at ask" aria-label={`Buy 1 lot ${k} ${r === "C" ? "call" : "put"} at ask ${quote?.ask ?? "n/a"}${bought ? ", currently bought" : ""}`}
        className={cn("num w-full rounded px-1.5 py-1 text-right text-[12px] font-medium transition-colors max-sm:py-2.5 hover:bg-[var(--accent-soft)] disabled:opacity-40", bought && `${BUY_CLS} font-semibold`)}><Px value={quote?.ask} /></button>
    );
    const bg = itm ? "bg-[var(--itm-fill)]" : "";
    const oiPct = quote?.open_interest ? Math.min(100, (quote.open_interest / maxOI[r]) * 100) : 0;
    const oiBar = { backgroundImage: `linear-gradient(to ${r === "C" ? "right" : "left"}, color-mix(in srgb, var(${r === "C" ? "--bad" : "--good"}) 24%, transparent) ${oiPct}%, transparent ${oiPct}%)` };
    const cols = [
      <td key="oi" className={`num px-2 py-1 text-right text-[12px] text-[var(--ink-2)] ${bg}`} style={oiBar}>{fmtOI(quote?.open_interest ?? null)}</td>,
      <td key="iv" className={`num px-2 py-1 text-right text-[12px] text-[var(--ink-2)] ${bg}`}>{quote?.iv ? (quote.iv * 100).toFixed(1) : "—"}</td>,
      <td key="ltp" className={`num px-2 py-1 text-right text-[12px] font-semibold ${bg}`}><Px value={quote?.ltp} /></td>,
      <td key="bid" className={`px-0.5 ${bg}`}>{bidBtn}</td>,
      <td key="ask" className={`px-0.5 ${bg}`}>{askBtn}</td>,
    ];
    const tag = pos ? <span className={cn("rounded px-1 text-[11px] font-semibold", pos.lots > 0 ? BUY_CLS : SELL_CLS)}>{pos.lots > 0 ? "B" : "S"}{Math.abs(pos.lots)}</span> : null;
    return { cells: r === "C" ? cols : [...cols].reverse(), tag };
  };

  const mapLegs = (add: { expiry: string; strike: number; right: Right; lots: number }[], title?: string) => {
    ver.setNote(`Suggestion: ${title ?? "added legs"}`);
    setLegs((ls) => [...ls, ...add.filter((n) => !ls.some((l) => l.expiry === n.expiry && l.strike === n.strike && l.right === n.right))
      .map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))]);
  };

  return (
    <UnderlyingCtx.Provider value={index}>
    <div className="flex flex-col gap-4">
    {backTo && (
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <Button kind="primary" onClick={goBack}>← Back to results</Button>
        <span className="text-sm text-[var(--ink-2)]">All legs of the chosen suggestion are loaded below. Adjust them freely, or go back to your 5 strategies.</span>
      </div>
    )}
    {tip && createPortal(<TipCard tip={tip} a={tipA} base={legs.length ? analysis : null} />, document.body)}
    <IndexBar infos={infos} quotes={quotes} value={index} onChange={switchIndex} chain={chain} spot={spot} info={info} />
    {legs.length > 0 && (() => {
      const a = analysis;
      const tone = (v: number) => (v >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]");
      const items: { label: string; value: string; sub?: string; tone?: string }[] = a ? [
        { label: "Max profit", value: a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit ?? a.max_profit_in_range, { sign: true }), sub: `best in range ${inr(a.max_profit_in_range, { sign: true })}`, tone: "text-[var(--good-ink)]" },
        { label: "Max loss", value: a.max_loss_unlimited || a.max_loss === null ? "Unlimited" : inr(-Math.abs(a.max_loss)), sub: a.max_loss_unlimited ? "open risk" : "defined risk", tone: "text-[var(--bad-ink)]" },
        { label: "Break-evens", value: a.breakevens.length ? a.breakevens.map((b) => lvl(b.level)).join(" · ") : "—", sub: a.breakevens.length ? a.breakevens.map((b) => `${b.pct >= 0 ? "+" : "−"}${Math.abs(b.pct).toFixed(1)}%`).join(" · ") : "none in range" },
        { label: a.net_premium >= 0 ? "Net credit" : "Net debit", value: inr(Math.abs(a.net_premium)), sub: a.net_premium >= 0 ? "you receive" : "you pay", tone: tone(a.net_premium) },
        { label: "Margin (est.)", value: inr(a.margin.estimate), sub: a.return_on_margin === null ? a.margin.label : `${(a.return_on_margin * 100).toFixed(1)}% return on margin` },
      ] : [];
      return (
        <div className="grid grid-cols-2 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--surface)] md:grid-cols-5">
          {a ? items.map((it) => (
            <div key={it.label} className="min-w-0 border-b border-r border-[var(--line-soft)] px-5 py-4 md:border-b-0 md:last:border-r-0">
              <div className="text-[12.5px] text-[var(--ink-3)]">{it.label}</div>
              <div className={cn("num truncate text-[20px] font-semibold leading-7", it.tone)}>{it.value}</div>
              {it.sub && <div className="truncate text-[12px] text-[var(--ink-3)]">{it.sub}</div>}
            </div>
          )) : <div className="col-span-full flex items-center gap-2 px-5 py-4 text-[13px] text-[var(--ink-3)]">{busy ? <><Spinner /> Pricing…</> : "Pricing…"}</div>}
        </div>
      );
    })()}
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-col" bodyClassName="flex min-h-0 flex-col"
          title={<span className="flex items-center gap-2">Option chain <DataBadge status={chain?.status} /></span>}
          right={<span className="num t-caption">{index} {lvl(spot)} · lot {chain?.lot_size ?? "—"} · {ago(chain?.as_of)}</span>}
        >
          <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Expiry">
            {expiries.slice(0, 8).map((e) => (
              <Chip key={e} on={e === expiry} onClick={() => setExpiry(e)} className="shrink-0">
                <span className="num">{fmtDate(e)}</span> <span className={cn("num font-normal", e === expiry ? "opacity-80" : "text-[var(--ink-2)]")}>{daysTo(e).toFixed(0)}d</span>
              </Chip>
            ))}
          </div>
          {chainError && <ErrorNote>{chainError}</ErrorNote>}
          {chain?.notes.map((n, i) => <p key={i} className="t-caption mb-1">{n}</p>)}
          <p className="t-caption mb-3">Click a <b className="text-[var(--bad-ink)]">bid</b> to sell 1 lot or an <b className="text-[var(--accent)]">ask</b> to buy 1 lot. Click again to add lots (max {maxLots} per strike) or the other side to reduce.</p>
          <div className="relative h-[640px] min-h-[420px] xl:h-[calc(100vh-var(--header-h,68px)-330px)] xl:min-h-[460px]">
          <div ref={chainBox} className="absolute inset-0 overflow-auto rounded-md border border-[var(--line)]">
            <table className="w-full text-sm" aria-label={`${index} option chain`}>
              <thead className="t-caption sticky top-0 z-10 bg-[var(--surface)] shadow-[0_1px_0_var(--line)]">
                <tr><th colSpan={5} className="bg-[var(--bad-soft)] py-1 text-center text-[11px] font-semibold tracking-wide text-[var(--bad-ink)]">CALLS</th><th className="bg-[var(--surface)]" /><th colSpan={5} className="bg-[var(--good-soft)] py-1 text-center text-[11px] font-semibold tracking-wide text-[var(--good-ink)]">PUTS</th></tr>
                <tr className="bg-[var(--surface)] text-right shadow-[0_1px_0_var(--line)]">
                  <th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">OI</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">IV</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">LTP</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">Bid</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">Ask</th>
                  <th className="px-2 py-1 text-center text-[11px] font-semibold text-[var(--ink)]">Strike</th>
                  <th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">Ask</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">Bid</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">LTP</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">IV</th><th className="px-2 py-1 text-[11px] font-medium text-[var(--ink-2)]">OI</th>
                </tr>
              </thead>
              <tbody>
                {!chain && <tr><td colSpan={11} className="py-6 text-center"><Spinner /></td></tr>}
                {strikes.map((k, i) => {
                  const c = cell(q(k, "C"), k, "C");
                  const p = cell(q(k, "P"), k, "P");
                  return (
                    <Fragment key={k}>
                    <tr data-atm={k === atmStrike ? "" : undefined} className={cn("border-t border-[var(--line-soft)] transition-colors hover:bg-[var(--surface-2)] [&:hover_td.strike]:font-bold", k === atmStrike && "border-t-2 border-t-[var(--atm-line)] bg-[color-mix(in_srgb,var(--accent-soft)_55%,transparent)]")}>
                      {c.cells}
                      <td className={cn("strike num px-2 py-1 text-center text-[12px] font-semibold whitespace-nowrap border-x border-[var(--line)]", k === atmStrike ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--surface)]")}><span className="inline-flex items-center justify-center gap-1.5">{c.tag}{k}{p.tag}</span></td>
                      {p.cells}
                    </tr>
                    {spot !== null && k <= spot && strikes[i + 1] > spot && (
                      <tr aria-hidden><td colSpan={11} className="relative h-0 p-0">
                        <span className="absolute inset-x-0 top-0 h-px bg-[var(--accent)] opacity-60" />
                        <span className="num absolute left-1/2 top-0 z-[5] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-white">
                          {index} <Level value={spot} />
                          {(() => { const c = quotes.find((x) => x.code === index)?.change_pct; return c === null || c === undefined ? null : <span className="opacity-90">{c >= 0 ? "+" : "−"}{Math.abs(c).toFixed(2)}%</span>; })()}
                        </span>
                      </td></tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
          <div className="t-small mt-3 flex items-center justify-between">
            <Button size="sm" onClick={() => centreOnSpot(true)}>Jump to spot</Button>
            <span className="t-caption">{strikes.length} strikes · shaded = in the money</span>
          </div>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {analysis?.priced_legs?.length ? (
          <Card title={<span className="flex items-center gap-2">Payoff {busy && <Spinner />}</span>} right={<span className="num t-caption">{analysis.lot_size ? `lot ${analysis.lot_size}` : ""}</span>}>
            <Explorer compact greeks={analysis.greeks} legs={analysis.priced_legs} reference={analysis.reference_spot} range={[analysis.range.low, analysis.range.high]} sigma={sigma} lotSize={analysis.lot_size} />
          </Card>
        ) : (
          <Card title="Payoff"><div className="grid min-h-[22rem] place-items-center text-center"><div><div className="t-title">Your payoff appears here</div><p className="t-body muted mt-1 max-w-xs">Click a bid or ask in the option chain, or pick an idea in the strategy builder below.</p></div></div></Card>
        )}
      </div>
    </div>
        <Card className="overflow-hidden" bodyClassName="p-0!"
          title={<span className="flex flex-wrap items-baseline gap-x-3">Strategy builder {busy && <Spinner />}<span className="text-[13px] font-normal text-[var(--ink-3)]">{index}{legs.length ? ` · ${legs.length} leg${legs.length > 1 ? "s" : ""}` : ""}{expiry ? ` · expiry ${fmtDate(expiry)}` : ""}</span></span>}
          right={<Segmented size="sm" value={leftTab} onChange={setLeftTab} options={[{ value: "legs", label: `Legs (${legs.length})` }, { value: "ready", label: "Ready-made" }]} />}>
          <div className="grid xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 xl:border-r xl:border-[var(--line-soft)]">
          {saveOpen && (
            <form onSubmit={(e) => { e.preventDefault(); void doSave(); }} className="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--accent-soft)] p-2.5">
              <input autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} aria-label="Strategy name" placeholder="Name this strategy"
                onKeyDown={(e) => { if (e.key === "Escape") setSaveOpen(false); }}
                className="h-9 min-w-[10rem] flex-1 rounded-[8px] bg-[var(--surface)] px-3 text-sm" />
              <Button size="sm" kind="primary" type="submit" loading={saving} disabled={!saveName.trim()}>Save strategy</Button>
              <Button size="sm" kind="ghost" onClick={() => setSaveOpen(false)}>Cancel</Button>
            </form>
          )}
          <AnimatePresence mode="wait" initial={false}>
          {leftTab === "ready" ? (
            <motion.div key="ready" {...fadeSwap} role="tabpanel" className="p-5">
              <StrategyGallery onPick={(n) => { template(n); setLeftTab("legs"); }} title="Start from an idea, or click prices in the chain" />
            </motion.div>
          ) : (
          <motion.div key="legs" {...fadeSwap} role="tabpanel">
          {legs.length > 0 && <div className="px-5 pt-3">
          <AllLegsLots lots={legs.map((l) => Math.abs(l.lots))} maxLots={maxLots} onStep={(d) => {
            touch(...legs.map(legKey));
            ver.setNote(`All legs ${d > 0 ? "+" : "−"}1 lot`);
            setLegs((ls) => ls.map((x) => ({ ...x, lots: Math.sign(x.lots) * Math.min(maxLots, Math.max(1, Math.abs(x.lots) + d)) })));
          }} />
          </div>}
          <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-[14px]" aria-label="Strategy legs">
            <thead>
              <tr className="bg-[var(--sunken)] text-left text-[12.5px] font-medium text-[var(--ink-3)]">
                <th className="py-2 pl-5 pr-3 font-medium">Side</th>
                <th className="px-3 py-2 font-medium">Contract</th>
                <th className="px-3 py-2 font-medium">Lots</th>
                <th className="px-3 py-2 text-right font-medium">Price</th>
                <th className="px-3 py-2 text-right font-medium">Value</th>
                <th className="w-12 py-2 pl-1 pr-4"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
          <AnimatePresence initial={false}>
          {legs.map((l, i) => {
            const pl = analysis?.priced_legs?.find((x) => x.strike === l.strike && x.right === l.right && x.expiry === l.expiry);
            const px = l.price ?? pl?.entry_price ?? null;
            const lot = analysis?.lot_size ?? chain?.lot_size ?? 0;
            const cash = px !== null && lot ? px * lot * Math.abs(l.lots) : null;
            const buy = l.lots > 0;
            const dte = Math.max(0, Math.round(daysTo(l.expiry)));
            const ivRaw = pl?.iv ?? (l.expiry === expiry ? q(l.strike, l.right)?.iv : null) ?? null;
            const iv = ivRaw ? (ivRaw < 3 ? ivRaw * 100 : ivRaw) : null;
            return (
            <motion.tr key={`${l.expiry}${l.strike}${l.right}`} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -12 }} transition={spring} className="border-b border-[var(--line-soft)] transition-colors hover:bg-[var(--hover)]">
              <td className="py-3.5 pl-5 pr-3">
                <button onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: -x.lots } : x))); }}
                  className={cn("grid h-[26px] w-11 place-items-center rounded-[6px] text-[12px] font-bold transition-[filter] hover:brightness-95", buy ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]")} title={`${buy ? "Bought" : "Sold"}: click to flip`} aria-label={`${buy ? "Buy" : "Sell"}, click to flip`}>
                  {buy ? "BUY" : "SELL"}
                </button>
              </td>
              <td className="px-3 py-3.5">
                <div className="flex items-center gap-1.5">
                  <span className="num text-[15px] font-semibold">{l.strike}</span>
                  <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[12px] font-semibold", l.right === "C" ? "bg-[var(--bad-soft)] text-[var(--bad-ink)]" : "bg-[var(--good-soft)] text-[var(--good-ink)]")}>{l.right}E</span>
                  {manual.includes(legKey(l)) && <span className="size-1.5 rounded-full bg-[var(--warn)]" title="Added or changed by you" aria-label="Added or changed by you" />}
                </div>
                <div className="num text-[12.5px] text-[var(--ink-3)]">{fmtDate(l.expiry)} · {dte} day{dte === 1 ? "" : "s"} left{iv ? ` · IV ${iv.toFixed(1)}%` : ""}</div>
              </td>
              <td className="px-3 py-3.5">
                <div className="inline-flex h-8 items-center overflow-hidden rounded-[8px] border border-[var(--line)] bg-[var(--surface)]">
                  <button className="h-full w-7 transition-colors hover:bg-[var(--hover)] disabled:opacity-30" aria-label="One lot fewer" disabled={Math.abs(l.lots) <= 1} onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: Math.sign(x.lots) * Math.max(1, Math.abs(x.lots) - 1) } : x))); }}>−</button>
                  <span className="num w-8 text-center text-[13px] font-medium" aria-label={`${Math.abs(l.lots)} lot${Math.abs(l.lots) > 1 ? "s" : ""}`}>{Math.abs(l.lots)}</span>
                  <button className="h-full w-7 transition-colors hover:bg-[var(--hover)] disabled:opacity-30" aria-label="One lot more" disabled={Math.abs(l.lots) >= maxLots} onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: Math.sign(x.lots) * Math.min(maxLots, Math.abs(x.lots) + 1) } : x))); }}>+</button>
                </div>
              </td>
              <td className="px-3 py-3.5 text-right">
                <label className="inline-block">
                  <span className="sr-only">Price override for {l.strike} {l.right}E</span>
                  <input className="num h-8 w-24 rounded-[8px] border border-[var(--line)] bg-[var(--surface)] px-2 text-right text-[13px] placeholder:text-[var(--ink-3)]" inputMode="decimal" placeholder={px !== null ? px.toFixed(2) : "auto"} title="Manual price override (marks the result indicative); empty = live bid/ask"
                    value={l.price ?? ""} onChange={(e) => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, price: e.target.value === "" ? null : Number(e.target.value) } : x))); }} />
                </label>
              </td>
              <td className="px-3 py-3.5 text-right leading-tight">
                <div className={cn("num text-[14.5px] font-semibold", buy ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]")}>{cash === null ? "…" : `${buy ? "−" : "+"}${inr(cash)}`}</div>
                <div className="text-[12px] text-[var(--ink-3)]">{buy ? "you pay" : "you receive"}</div>
              </td>
              <td className="py-3.5 pl-1 pr-4 text-right">
                <button className="inline-flex size-8 items-center justify-center rounded-[8px] text-[var(--ink-3)] transition-colors hover:bg-[var(--bad-soft)] hover:text-[var(--bad-ink)]" onClick={() => setLegs((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove leg">✕</button>
              </td>
            </motion.tr>
            );
          })}
          </AnimatePresence>
          {!legs.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-[13px] text-[var(--ink-3)]">No legs yet. Click a bid or ask in the option chain, or pick an idea under Ready-made.</td></tr>}
            </tbody>
          </table>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line-soft)] px-5 py-3.5">
            <Button size="sm" aria-expanded={addOpen} onClick={() => setAddOpen((v) => !v)}>{addOpen ? "− Hide manual leg" : "+ Add leg"}</Button>
            <Button size="sm" kind="ghost" aria-expanded={setOpen} onClick={() => setSetOpen((v) => !v)}>Assumptions · IV {atmIv ? `${atmIv.toFixed(1)}%` : "—"} · lot {analysis?.lot_size ?? chain?.lot_size ?? "—"}</Button>
          </div>
          {addOpen && <div className="border-b border-[var(--line-soft)] px-5 py-3.5">
          <ManualLegForm expiries={expiries} defaultExpiry={expiry} defaultStrike={atmStrike} maxLots={maxLots} existing={legs}
            onAdd={(leg) => { touch(legKey(leg)); ver.setNote(`Manual leg: ${leg.lots > 0 ? "BUY" : "SELL"} ${Math.abs(leg.lots)} lot${Math.abs(leg.lots) > 1 ? "s" : ""} ${leg.strike} ${leg.right}E`); setLegs((ls) => [...ls, leg]); }} />
          </div>}
          {setOpen && <div className="border-b border-[var(--line-soft)] px-5 py-3.5">
          <p className="mb-3 text-[12.5px] text-[var(--ink-3)]">Range {pct(down)} … {pct(up)} · target {target === null ? "none" : inr(target)} · max {maxLots} lots/strike · capital {capital ? inr(capital) : "no limit"}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
            <Field label="Range down"><NumberInput value={down} step={0.25} suffix="%" onChange={(v) => setDown(Math.min(0, v ?? 0))} /></Field>
            <Field label="Range up"><NumberInput value={up} step={0.25} suffix="%" onChange={(v) => setUp(Math.max(0, v ?? 0))} /></Field>
            <Field label="Target profit"><NumberInput value={target} prefix="₹" step={1000} allowEmpty onChange={setTarget} /></Field>
            <Field label="Max lots / strike"><NumberInput value={maxLots} min={1} onChange={(v) => setMaxLots(Math.max(1, v ?? 1))} /></Field>
            <Field label="Trading capital" hint="stress test shows P&L as % of this"><NumberInput value={capital} prefix="₹" step={50000} allowEmpty onChange={setCapital} /></Field>
          </div>
          </div>}
          </motion.div>
          )}
          </AnimatePresence>
          {(busy || (okAt && analysis) || err || (analysis && analysis.target !== null)) && (
          <div className="flex flex-col gap-1.5 px-5 py-3">
          {busy ? <div className="flex items-center gap-2 text-[12.5px] text-[var(--ink-3)]"><Spinner /> Recalculating every section…</div>
            : okAt && analysis ? <div className="text-[12.5px] text-[var(--good-ink)]">✓ All sections are up to date for the legs above ({new Date(okAt).toLocaleTimeString("en-IN")}){manual.length ? ` · ${manual.length} manual change${manual.length > 1 ? "s" : ""}` : ""}</div> : null}
          {err && <ErrorNote>{err}</ErrorNote>}
          {analysis && analysis.target !== null && (
            <p className={`text-sm font-medium ${analysis.meets_target ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>
              {analysis.meets_target ? "✓ Meets" : "✕ Does not meet"} your target across the whole range.
            </p>
          )}
          </div>)}
          {(() => {
            const n = analysis?.net_premium ?? null;
            return (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 bg-[var(--sunken)] px-5 py-4">
                <div>
                  <div className="text-[12.5px] font-medium text-[var(--ink-3)]">{n === null ? "Net position" : n >= 0 ? "You receive" : "You pay"}</div>
                  {n === null ? <div className="text-[14px] text-[var(--ink-3)]">{busy ? "Pricing…" : "No position yet"}</div>
                    : <div className={cn("num text-[18px] font-semibold", n >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{inr(Math.abs(n))}</div>}
                </div>
                {analysis?.margin && <div>
                  <div className="text-[12.5px] font-medium text-[var(--ink-3)]">Margin needed</div>
                  <div className="num text-[18px] font-semibold">{inr(analysis.margin.estimate)}</div>
                </div>}
                <div className="ml-auto flex flex-wrap justify-end gap-2">
                  <Button size="sm" kind="ghost" onClick={() => setLegs([])} disabled={!legs.length}>Clear</Button>
                  {originalItem && <Button size="sm" onClick={() => restore(originalItem.id)} disabled={isOriginalShown} title="Load the strategy exactly as we gave it to you, without your additions">↺ {fromPlan ? "Reset to ours" : "Reset prices"}</Button>}
                  <Button size="sm" onClick={recalc} disabled={!legs.length || busy} title="Re-run every section for the strategy as it is now">{busy ? <><Spinner /> Recalculating</> : "⟳ Recalculate"}</Button>
                  <Button size="sm" kind="primary" onClick={startSave} disabled={!analysis?.priced_legs?.length || busy} title="Keep this strategy on the Saved page">Save strategy</Button>
                </div>
              </div>
            );
          })()}
          </div>
          <aside className="flex min-w-0 flex-col gap-5 border-t border-[var(--line-soft)] p-5 xl:border-t-0"><PositionPanel a={analysis} busy={busy} capital={capital} /></aside>
          </div>
        </Card>
        <VersionHistory items={ver.items} currentId={ver.currentId} onRestore={restore} onClear={ver.clear}
          describe={(st: BState) => `${st.legs.length} legs · ${st.down}% … +${st.up}% · target ${st.target ?? "none"} · max ${st.maxLots} lots`}
          detail={(st: BState, prev: BState | null) => ({
            changes: prev ? [...describeLegs(prev.legs, st.legs), ...describeParams([["Range down", prev.down, st.down], ["Range up", prev.up, st.up], ["Target", prev.target, st.target], ["Max lots", prev.maxLots, st.maxLots]])] : [],
            legs: st.legs.map((l) => ({ buy: l.lots > 0, lots: Math.abs(l.lots), text: `${l.strike} ${l.right}E · ${fmtDate(l.expiry)}`, price: l.price })),
            params: `Range ${st.down}% … +${st.up}% · target ${st.target === null ? "none" : inr(st.target)} · max ${st.maxLots} lots per strike`,
          })} />
    {analysis && <StrategyDetail key={tick} hideChart a={analysis} onMap={mapLegs} onApplyHedge={(h) => { ver.setNote(`Add hedge: BUY ${h.lots} lot${h.lots > 1 ? "s" : ""} ${h.strike} ${h.right}E`); setLegs((ls) => [...ls, { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }]); }} />}
    </div>
    </UnderlyingCtx.Provider>
  );
}
