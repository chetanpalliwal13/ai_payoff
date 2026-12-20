import { AnimatePresence, motion } from "framer-motion";
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { api, summaryOf, type Analysis, type IndexInfo, type IndexQuote, type LegIn, type OptionChain, type OptionQuote, type Right, type FutureQuote } from "../api";
import { useApp } from "../App";
import VersionHistory from "../components/VersionHistory";
import { useVersions } from "../hooks/useVersions";
import { describeLegs, describeParams, joinLabel } from "../lib/versionLabels";
import ManualLegForm from "../components/ManualLegForm";
import StrategyGallery from "../components/StrategyGallery";
import { futureFor, legLots, ordinal, templateByName } from "../lib/templates";
import { StrategyDetail } from "../components/Strategy";
import RollHelper from "../components/builder/RollHelper";
import Explorer from "../components/Explorer";
import { UnderlyingCtx } from "../lib/underlying";
import { Button, Card, Chip, DataBadge, ErrorNote, Field, NumberInput, Spinner } from "../components/ui";
import { useMarket } from "../hooks/useMarket";
import { ago, daysTo, fmtDate, inr, lvl, pct, legName, legAction, mergeLeg } from "../lib/format";
import FuturesStrip from "../components/builder/FuturesStrip";
import RightTag, { strikeText } from "../components/RightTag";
import DeleteButton from "../components/builder/ConfirmDelete";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../components/shadcn/dropdown-menu";
import { cn } from "@/lib/utils";
import { Change, Level, Px } from "../components/Live";
import { fadeSwap, spring } from "../lib/motion";
import { indexLook } from "../components/plan/IndexPicker";
import { ArrowsClockwise, FlagBanner, ArrowUUpLeft, ArrowUUpRight, CaretDown, CaretUp, ChartLineUp, ChatText, CheckCircle, ClockCounterClockwise, FloppyDisk, Lightbulb, ListBullets, Plus, Eye, EyeSlash, PencilSimple, SlidersHorizontal, Stack, WarningCircle } from "@phosphor-icons/react";
import { PRIMARY_BTN, TOOL_BTN, TOOL_ICON_BTN } from "../components/builder/buttons";
import { Popover, PopoverContent, PopoverTrigger } from "../components/shadcn/popover";
import Hint from "../components/builder/Tip";
import { Skeleton } from "../components/shadcn/skeleton";
import { GreeksStrip, KpiStrip } from "../components/builder/KeyStrip";
import { LEG_EVENT, takeLegRequest } from "../lib/addLeg";
import { toneStyle, type Tone } from "../components/plan/RangeInput";
import { useWorkspace, type WorkspaceApi } from "../hooks/useWorkspace";
import { MAX_SLOTS, onLegs, type StrategySlot } from "../lib/slots";
import { plainSummary } from "../lib/plainSummary";
import CompareRail from "../components/builder/CompareRail";
import { useCompareModel, type CompareModel } from "../hooks/useCompareModel";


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
    if (a === "loading") return <p className="text-[13px] text-[var(--ink-2)]">Calculating</p>;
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

/** Square B / S letter badge (local copy of the shared SideBadge markup). */
function SideBadge({ buy }: { buy: boolean }) {
  return <span className={cn("inline-flex h-6 min-w-[3rem] items-center justify-center rounded-md px-2 text-[11.5px] font-bold tracking-wide text-white shadow-[inset_0_1px_0_rgba(255,255,255,.2)]", buy ? "bg-[var(--accent)]" : "bg-[var(--bad)]")}>{buy ? "BUY" : "SELL"}</span>;
}

/** Label / value rows in a grid (local copy of the shared StatGrid markup). */
function StatGrid({ items, cols = 3 }: { items: { label: ReactNode; value: ReactNode; tone?: "good" | "bad"; hint?: string }[]; cols?: number }) {
  return (
    <div className="grid gap-2.5 max-sm:!grid-cols-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {items.map((it, i) => (
        <div key={i} className={cn("min-w-0 rounded-[8px] px-3 py-2.5", it.tone === "good" ? "bg-[var(--good-soft)]" : it.tone === "bad" ? "bg-[var(--bad-soft)]" : "bg-[var(--sunken)]")} title={it.hint}>
          <div className="text-[12.5px] font-medium text-[var(--ink-2)]">{it.label}</div>
          <div className={cn("num mt-0.5 break-words text-[16px] font-semibold leading-tight", it.tone === "good" && "text-[var(--good-ink)]", it.tone === "bad" && "text-[var(--bad-ink)]")}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

const OUTLINE_BTN = TOOL_BTN;

function IndexBar({ infos, quotes, value, onChange, chain, spot, info }: {
  infos: IndexInfo[]; quotes: IndexQuote[]; value: string; onChange: (c: string) => void; chain: OptionChain | null; spot: number | null; info?: IndexInfo;
}) {
  const st = chainStats(chain, spot);
  const list = useMemo<IndexInfo[]>(() => (infos.length ? infos : [{ code: "NIFTY", name: "Nifty 50", exchange: "NSE", available: true } as IndexInfo]), [infos]);
  const usable = list.filter((i) => i.available);
  const move = (dir: number) => {
    const at = usable.findIndex((i) => i.code === value);
    const next = usable[(at + dir + usable.length) % usable.length];
    if (next) onChange(next.code);
  };
  const quote = quotes.find((x) => x.code === value);
  const item = (label: string, v: string, title?: string, tone?: Tone) => (
    <div className="shrink-0 border-l border-[var(--line)] px-4" title={title} style={tone ? toneStyle(tone) : undefined}>
      <div className="text-[12px] text-[var(--ink-3)]">{label}</div>
      <div className="num text-[15px] font-semibold" style={tone ? { color: "var(--t)" } : undefined}>{v}</div>
    </div>
  );
  return (
    <div className="card p-4">
      <div role="radiogroup" aria-label="Index" className="no-scrollbar flex gap-1.5 overflow-x-auto"
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); } }}>
        {list.map((i) => {
          const on = i.code === value;
          const look = indexLook(i.code);
          return (
            <button key={i.code} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={!i.available}
              title={i.available ? `${i.name}, lot ${i.lot_size ?? "?"}, ${i.weekly ? "weekly" : "monthly"} expiry` : (i.unavailable_reason || "Not available on this data source yet (switch to Mock on the Connect page)")}
              onClick={() => onChange(i.code)} style={toneStyle(look.tone)}
              className={cn("inline-flex h-8 shrink-0 items-center gap-2 rounded-full pl-1 pr-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45",
                on ? "bg-[color-mix(in_srgb,var(--t)_13%,var(--surface))] font-semibold text-[var(--ink)] shadow-[inset_0_0_0_1.5px_var(--t)]" : "bg-[var(--sunken)] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]")}>
              <span className="grid size-6 place-items-center rounded-full bg-[color-mix(in_srgb,var(--t)_16%,transparent)] text-[9.5px] font-bold text-[var(--t)]">{look.mark}</span>
              {i.code}
            </button>
          );
        })}
      </div>
      <div className="no-scrollbar mt-3 flex items-center overflow-x-auto border-t border-[var(--line)] pt-3">
        <div className="mr-4 shrink-0 self-center">
          <div className="text-[12px] text-[var(--ink-3)]">{info?.name ?? value}</div>
          <div className="flex items-baseline gap-2"><Level value={spot} className="text-[20px] font-semibold leading-6" /><Change value={quote?.change_pct} className="text-[13px]" /></div>
        </div>
        {item("Lot size", String(chain?.lot_size ?? info?.lot_size ?? "—"), info ? `strike step ${info.strike_step}` : undefined)}
        {item("ATM IV", st?.iv ? `${st.iv.toFixed(1)}%` : "—", st ? `strike ${st.atm}` : undefined)}
        {item("Implied move", st?.movePct ? `±${st.movePct.toFixed(2)}%` : "—", st?.straddle ? `ATM straddle ₹${st.straddle.toFixed(0)}` : undefined)}
        {item("PCR", st?.pcr ? st.pcr.toFixed(2) : "—", st?.pcr ? (st.pcr > 1.1 ? "more puts written" : st.pcr < 0.9 ? "more calls written" : "balanced") : undefined)}
        {item("Call OI wall", st?.callWall ? String(st.callWall) : "—", "most open interest above", "bad")}
        {item("Put OI wall", st?.putWall ? String(st.putWall) : "—", "most open interest below", "good")}
      </div>
    </div>
  );
}

interface Handoff { original: BState; label: string; note?: string }

/** Shell: owns the index and the workspace of up to four strategies; the editor below is re-created per strategy. */
export default function Builder() {
  const { builderLegs, setBuilderLegs, builderMeta, planIndex } = useApp();
  const [index, setIndexState] = useState<string>(() => localStorage.getItem("qd_live_index") ?? planIndex);
  const setIndex = (c: string) => { setIndexState(c); localStorage.setItem("qd_live_index", c); };
  const wsApi = useWorkspace(index);
  const model = useCompareModel(wsApi, index);
  const [railOpen, setRailOpen] = useState(false);
  const handoffs = useRef(new Map<string, Handoff>());
  const [pending, setPending] = useState<{ legs: LegIn[]; meta: typeof builderMeta } | null>(null);

  // a strategy sent from Plan arrives as a NEW slot, so what you were building is never overwritten
  useEffect(() => {
    if (!builderLegs) return;
    setPending({ legs: builderLegs, meta: builderMeta });
    if (planIndex !== index) setIndex(planIndex);
    setBuilderLegs(null);
  }, [builderLegs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pending || index !== planIndex) return;
    const m = pending.meta;
    const lots = Math.max(3, ...pending.legs.map((l) => Math.abs(l.lots)), ...(m?.original ?? []).map((l) => Math.abs(l.lots)));
    const over = {
      legs: pending.legs, down: m?.params?.down ?? -2, up: m?.params?.up ?? 2, target: m?.params ? m.params.target : 10000,
      maxLots: Math.max(m?.params?.maxLots ?? 3, lots), name: (m?.originalLabel ?? "From Plan").replace(/^Original:\s*/i, "").slice(0, 28),
    };
    if (wsApi.slots.length >= MAX_SLOTS) wsApi.remove(wsApi.slots[wsApi.slots.length - 1].id);
    const id = wsApi.add(over);
    if (id && m) handoffs.current.set(id, { original: { legs: m.original, down: over.down, up: over.up, target: over.target, maxLots: over.maxLots, underlying: planIndex }, label: m.originalLabel, note: m.appliedLabel });
    setPending(null);
  }, [pending, index]); // eslint-disable-line react-hooks/exhaustive-deps

  return <SlotBuilder key={`${index}:${wsApi.active.id}`} slot={wsApi.active} wsApi={wsApi} model={model} railOpen={railOpen} setRailOpen={setRailOpen} index={index} setIndex={setIndex} handoff={handoffs.current.get(wsApi.active.id)} onHandoffUsed={() => handoffs.current.delete(wsApi.active.id)} />;
}

function SlotBuilder({ slot, wsApi, model, railOpen, setRailOpen, index, setIndex, handoff, onHandoffUsed }: { slot: StrategySlot; wsApi: WorkspaceApi; model: CompareModel; railOpen: boolean; setRailOpen: (v: boolean) => void; index: string; setIndex: (c: string) => void; handoff?: Handoff; onHandoffUsed: () => void }) {
  const { backTo, goBack, capital, setCapital, quotes } = useApp();
  const [adjOpen, setAdjOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [infos, setInfos] = useState<IndexInfo[]>([]);
  const [expiries, setExpiries] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<string | null>(slot.legs[0]?.expiry ?? null);
  const { chain: chainRaw, chainError, status } = useMarket(expiry, index);
  const chain = chainRaw && chainRaw.underlying === index ? chainRaw : null;
  const info = infos.find((i) => i.code === index);
  const [legs, setLegs] = useState<LegIn[]>(slot.legs);
  const [maxLots, setMaxLots] = useState(slot.maxLots);
  const [down, setDown] = useState(slot.down);
  const [up, setUp] = useState(slot.up);
  const [target, setTarget] = useState<number | null>(slot.target);
  const chainBox = useRef<HTMLDivElement>(null);
  const centredFor = useRef("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysisKey, setAnalysisKey] = useState("");
  const [manual, setManual] = useState<string[]>(slot.manual);
  const [tick, setTick] = useState(0);
  const force = useRef(false);
  const [okAt, setOkAt] = useState<number | null>(null);
  const touch = (...keys: string[]) => setManual((m) => [...new Set([...m, ...keys])]);
  const ver = useVersions<BState>(slot.versionKey, fetchB, normB);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [setOpen, setSetOpen] = useState(false);
  const [lowTab, setLowTab] = useState<"chain" | "ready">("chain");
  /** open interest and IV columns are off by default so Bid and Ask read clearly */
  const [showOiIv, setShowOiIv] = useState(false);
  /** on phones the chain drops its LTP columns so Calls, Strike and Puts fit without sideways scrolling */
  const [phone, setPhone] = useState(() => matchMedia("(max-width: 639px)").matches);
  useEffect(() => {
    const m = matchMedia("(max-width: 639px)");
    const f = () => setPhone(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  const chainCols = ["OI", "IV", "LTP", "Bid", "Ask"].filter((h) => (showOiIv || (h !== "OI" && h !== "IV")) && !(phone && h === "LTP"));
  const nCols = chainCols.length;
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  /** each index has its own workspace, so switching keeps every strategy and brings the other index's back */
  const switchIndex = (c: string) => { if (c !== index) setIndex(c); };
  useEffect(() => { api.indices().then((r) => setInfos(r.indices)).catch(() => undefined); }, []);
  const [futs, setFuts] = useState<FutureQuote[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => api.futures(index).then((r) => live && setFuts(r.futures)).catch(() => live && setFuts([]));
    load();
    const t = setInterval(load, 10000);
    return () => { live = false; clearInterval(t); };
  }, [status?.adapter, index]);

  useEffect(() => {
    api.expiries(index).then((e) => { setExpiries(e.expiries); setExpiry((x) => x ?? e.expiries[0] ?? null); setErr(null); }).catch((e) => setErr(String(e.message)));
  }, [status?.adapter, index]);
  // a strategy sent from Plan: the Original is the strategy as it was BEFORE the hedge or suggestion was applied
  useEffect(() => {
    if (!handoff) return;
    ver.reset(handoff.original, handoff.label);
    if (handoff.note) ver.setNote(handoff.note);
    onHandoffUsed();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the workspace copy of this strategy current (it is what Compare and the next visit read)
  useEffect(() => {
    wsApi.patch(slot.id, { legs, down, up, target, maxLots, manual });
  }, [JSON.stringify(legs), down, up, target, maxLots, JSON.stringify(manual)]); // eslint-disable-line react-hooks/exhaustive-deps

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
    setLegs(st.legs); setDown(st.down); setUp(st.up); setTarget(st.target); setMaxLots(st.maxLots); setManual(st.manual ?? []);
    if (st.legs[0]) setExpiry(st.legs[0].expiry);
  };

  // no legs: back to the option chain; otherwise the last chosen tab stays
  useEffect(() => { if (!legs.length) setLowTab("chain"); }, [legs.length]);
  const originalItem = ver.items.find((v) => v.original) ?? null;
  const fromPlan = !!originalItem?.label.includes("from Plan");
  const recalc = () => { force.current = true; setTick((t) => t + 1); };
  // the strategy's own name is the saved name once you have given it one
  const startSave = () => { setSaveName(/^Strategy [A-H]( copy)?$/.test(slot.name) ? `${index} ${legs.length}-leg, ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}` : slot.name); setSaveOpen(true); };
  const doSave = async () => {
    if (!analysis?.priced_legs?.length || !saveName.trim()) return;
    setSaving(true);
    try {
      await api.save({ name: saveName.trim(), legs: analysis.priced_legs, reference_spot: analysis.reference_spot, down_pct: down, up_pct: up, target_profit: target, underlying: index, lot_size: analysis.lot_size });
      wsApi.rename(slot.id, saveName.trim().slice(0, 40));
      toast.success(`Saved “${saveName.trim()}”`, { description: "Reopen it any time with Open saved above the strategy table, or from the Saved page." });
      setSaveOpen(false);
    } catch (e) { toast.error(`Could not save: ${e instanceof Error ? e.message : e}`); }
    finally { setSaving(false); }
  };

  // evaluate whenever legs/range change (debounced)
  useEffect(() => {
    const used = onLegs(legs);
    if (!used.length) { setAnalysis(null); return; }
    let cancel = false;
    setBusy(true);
    const t = setTimeout(() => {
      api.evaluate({ legs: used, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots, underlying: index })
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
    const m: Record<string, number> = { C: 1, P: 1 };
    chain?.quotes.forEach((x) => { m[x.right] = Math.max(m[x.right], x.open_interest ?? 0); });
    return m;
  }, [chain]);
  const centreOnSpot = (smooth = false) => {
    const box = chainBox.current, row = box?.querySelector<HTMLElement>("tr[data-atm]");
    if (box && row) box.scrollTo({ top: row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => { if (lowTab !== "chain") centredFor.current = ""; }, [lowTab]);
  useEffect(() => {
    const key = `${index}|${expiry}`;
    if (lowTab !== "chain" || !strikes.length || centredFor.current === key) return;
    centredFor.current = key;
    requestAnimationFrame(() => centreOnSpot());
  }, [strikes.length, index, expiry, lowTab]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const L0 = hypo(tip.k, tip.r, tip.dir);
    if (!L0) { setTipA("maxed"); return; }
    const L = onLegs(L0);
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
    const had = legs.find((l) => l.expiry === expiry && l.strike === k && l.right === r);
    const what = `${k} ${r === "C" ? "CE" : "PE"}`;
    if (!had) toast(`${dir > 0 ? "Bought" : "Sold"} 1 lot ${what}`, { id: "chain-add", duration: 1800, description: `Added to ${slot.name}. Click the same price again to add a lot.` });
    else if (Math.abs(had.lots + dir) > maxLots) toast.warning(`Lot limit reached for ${what}`, { id: "chain-add", duration: 2200, description: `One instrument can hold up to ${maxLots} lots.` });
    else if (had.lots + dir === 0) toast(`Removed ${what}`, { id: "chain-add", duration: 1800 });
    else toast(`${what} is now ${had.lots + dir > 0 ? "bought" : "sold"} ${Math.abs(had.lots + dir)} lot${Math.abs(had.lots + dir) === 1 ? "" : "s"}`, { id: "chain-add", duration: 1800 });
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
    let exp = expiry;
    if (t.expiryIndex !== undefined) {
      const e = expiries[t.expiryIndex];
      if (!e) { toast.warning(`${t.name} needs the ${ordinal(t.expiryIndex + 1)} expiry`, { description: `Only ${expiries.length} expiries are listed right now.` }); return; }
      exp = e;
      setExpiry(e);
    }
    const futExp = futureFor(exp, futs.map((f) => f.expiry));
    const hasFut = t.legs.some((l) => l[1] === "F");
    if (hasFut && !futExp) toast.warning("No index future is listed, so the futures leg was left out", { description: "Connect a data source that lists futures, or add it later from the futures strip." });
    const next = t.legs.filter((l) => l[1] !== "F" || futExp)
      .map((l) => (l[1] === "F" ? { expiry: futExp as string, strike: 0, right: l[1], lots: legLots(l) } : { expiry: exp, strike: atmStrike + l[0] * s, right: l[1], lots: legLots(l) }));
    ver.setNote(`Template: ${t.name}`);
    setLegs(next);
  };

  /** A leg typed into the command palette ("buy 24500 CE") lands here once the chain has an expiry to put it on. */
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    const take = () => { if (!expiry) return; const r = takeLegRequest(); if (r) addRef.current(r.strike, r.right, r.dir); };
    take();
    addEventListener(LEG_EVENT, take);
    return () => removeEventListener(LEG_EVENT, take);
  }, [expiry]);

  const cell = (quote: OptionQuote | undefined, k: number, r: Right) => {
    const pos = legs.find((l) => l.expiry === expiry && l.strike === k && l.right === r);
    const itm = spot !== null && (r === "C" ? k < spot : k > spot);
    const sold = !!pos && pos.lots < 0, bought = !!pos && pos.lots > 0;
    const bidBtn = (
      <button disabled={!quote?.bid && !quote?.ltp} onClick={() => add(k, r, -1)} {...hoverProps(k, r, -1, quote?.bid)} title="Sell at bid" aria-label={`Sell 1 lot ${k} ${r === "C" ? "call" : "put"} at bid ${quote?.bid ?? "n/a"}${sold ? ", currently sold" : ""}`}
        className={cn("num w-full rounded px-1.5 max-sm:px-0.5 py-1 text-right text-[12px] font-medium transition-colors max-sm:py-2.5 hover:bg-[var(--bad-fill)] disabled:opacity-40", sold && `${SELL_CLS} font-semibold`)}><Px value={quote?.bid} /></button>
    );
    const askBtn = (
      <button disabled={!quote?.ask && !quote?.ltp} onClick={() => add(k, r, 1)} {...hoverProps(k, r, 1, quote?.ask)} title="Buy at ask" aria-label={`Buy 1 lot ${k} ${r === "C" ? "call" : "put"} at ask ${quote?.ask ?? "n/a"}${bought ? ", currently bought" : ""}`}
        className={cn("num w-full rounded px-1.5 max-sm:px-0.5 py-1 text-right text-[12px] font-medium transition-colors max-sm:py-2.5 hover:bg-[var(--accent-soft)] disabled:opacity-40", bought && `${BUY_CLS} font-semibold`)}><Px value={quote?.ask} /></button>
    );
    const bg = itm ? "bg-[var(--itm-fill)]" : "";
    const oiPct = quote?.open_interest ? Math.min(100, (quote.open_interest / maxOI[r]) * 100) : 0;
    const oiBar = { backgroundImage: `linear-gradient(to ${r === "C" ? "right" : "left"}, color-mix(in srgb, var(${r === "C" ? "--bad" : "--good"}) 24%, transparent) ${oiPct}%, transparent ${oiPct}%)` };
    const cols = [
      <td key="oi" className={`num px-2 py-1 text-right text-[12px] text-[var(--ink-2)] ${bg}`} style={oiBar}>{fmtOI(quote?.open_interest ?? null)}</td>,
      <td key="iv" className={`num px-2 py-1 text-right text-[12px] text-[var(--ink-2)] ${bg}`}>{quote?.iv ? (quote.iv * 100).toFixed(1) : "—"}</td>,
      <td key="ltp" className={`num px-2 py-1 text-right text-[12px] font-semibold ${bg}`}><Px value={quote?.ltp} /></td>,
      <td key="bid" className={`px-0.5 max-sm:px-0 ${bg}`}>{bidBtn}</td>,
      <td key="ask" className={`px-0.5 max-sm:px-0 ${bg}`}>{askBtn}</td>,
    ];
    const tag = pos ? <span className={cn("rounded px-1 text-[12px] font-semibold", pos.lots > 0 ? BUY_CLS : SELL_CLS)}>{pos.lots > 0 ? "B" : "S"}{Math.abs(pos.lots)}</span> : null;
    const shown = cols.filter((c) => (showOiIv || (c.key !== "oi" && c.key !== "iv")) && !(phone && c.key === "ltp"));
    return { cells: r === "C" ? shown : [...shown].reverse(), tag };
  };

  const mapLegs = (add: { expiry: string; strike: number; right: Right; lots: number }[], title?: string) => {
    ver.setNote(`Suggestion: ${title ?? "added legs"}`);
    setLegs((ls) => add.reduce((acc, n) => mergeLeg(acc, { expiry: n.expiry, strike: n.right === "F" ? 0 : n.strike, right: n.right, lots: n.lots }), ls));
  };

  const lot = analysis?.lot_size ?? chain?.lot_size ?? 0;
  const pricedLegs = legs.map((l) => {
    const pl = analysis?.priced_legs?.find((x) => x.strike === l.strike && x.right === l.right && x.expiry === l.expiry);
    return { l, pl, px: l.price ?? pl?.entry_price ?? null };
  });
  const usedPriced = pricedLegs.filter((p) => !p.l.off && p.l.right !== "F");   // option premium only: a future has no premium
  const netPerUnit = usedPriced.length && usedPriced.every((p) => p.px !== null)
    ? usedPriced.reduce((s, p) => s + (p.l.lots < 0 ? 1 : -1) * (p.px as number) * Math.abs(p.l.lots), 0) : null;
  const netPrem = analysis?.net_premium ?? (netPerUnit !== null && lot ? netPerUnit * lot : null);
  const tone = (v: number): "good" | "bad" => (v >= 0 ? "good" : "bad");
  const lots = legs.map((l) => Math.abs(l.lots));
  const stepAll = (d: 1 | -1) => {
    touch(...legs.map(legKey));
    ver.setNote(`All legs ${d > 0 ? "+" : "−"}1 lot`);
    setLegs((ls) => ls.map((x) => ({ ...x, lots: Math.sign(x.lots) * Math.min(maxLots, Math.max(1, Math.abs(x.lots) + d)) })));
  };
  const loLots = lots.length ? Math.min(...lots) : 0, hiLots = lots.length ? Math.max(...lots) : 0;
  // "Adjust all": whole-strategy edits, like TradingView's Adjust and Sensibull's Shift
  const step = info?.strike_step ?? 50;
  const flipAll = () => { touch(...legs.map(legKey)); ver.setNote("Flipped every leg"); setLegs((ls) => ls.map((l) => ({ ...l, lots: -l.lots }))); setAdjOpen(false); };
  const canShift = (d: 1 | -1) => legs.some((l) => l.right !== "F") && legs.every((l) => l.right === "F" || !strikes.length || l.expiry !== expiry || strikes.includes(l.strike + d * step));
  const shiftAll = (d: 1 | -1) => {
    if (!canShift(d)) return;
    touch(...legs.map(legKey));
    ver.setNote(`Shifted every strike ${d > 0 ? "up" : "down"} ${step}`);
    setLegs((ls) => ls.map((l) => (l.right === "F" ? l : { ...l, strike: l.strike + d * step, price: null })));
  };
  const useLivePrices = () => { ver.setNote("Back to live prices"); setLegs((ls) => ls.map((l) => ({ ...l, price: null }))); setAdjOpen(false); };
  // per-leg edits: step the strike or move the expiry without deleting and re-adding the leg
  const strikeFree = (l: LegIn, strike: number, expiryTo: string) => !legs.some((x) => legKey(x) === legKey({ ...l, strike, expiry: expiryTo }));
  const canStepLeg = (l: LegIn, d: 1 | -1) => l.right !== "F" && (!strikes.length || l.expiry !== expiry || strikes.includes(l.strike + d * step)) && strikeFree(l, l.strike + d * step, l.expiry);
  const stepLeg = (i: number, d: 1 | -1) => {
    const l = legs[i];
    if (!l || !canStepLeg(l, d)) return;
    const next = { ...l, strike: l.strike + d * step, price: null };
    touch(legKey(next)); ver.setNote(`Moved ${legName(l)} to ${next.strike}`);
    setLegs((ls) => ls.map((x, j) => (j === i ? next : x)));
  };
  const moveLegExpiry = (i: number, to: string) => {
    const l = legs[i];
    if (!l || to === l.expiry || !strikeFree(l, l.strike, to)) return;
    const next = { ...l, expiry: to, price: null };
    touch(legKey(next)); ver.setNote(`Moved ${legName(l)} to expiry ${fmtDate(to)}`);
    setLegs((ls) => ls.map((x, j) => (j === i ? next : x)));
  };
  const flipLeg = (i: number) => { const l = legs[i]; if (!l) return; touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: -x.lots } : x))); };
  const onRowKey = (e: React.KeyboardEvent<HTMLTableRowElement>, i: number) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "arrowup" || k === "arrowdown") { e.preventDefault(); stepLeg(i, k === "arrowup" ? 1 : -1); }
    else if (k === "b" || k === "s") { e.preventDefault(); flipLeg(i); }
  };
  // undo and redo walk the version list one step at a time
  const verIdx = ver.items.findIndex((v) => v.id === ver.currentId);
  const undoItem = verIdx > 0 ? ver.items[verIdx - 1] : null;
  const redoItem = verIdx >= 0 && verIdx < ver.items.length - 1 ? ver.items[verIdx + 1] : null;
  const restorePoints = [...ver.items.filter((v) => v.original), ...ver.items.filter((v) => v.point).reverse()];
  const setRestorePoint = () => {
    if (ver.items.find((v) => v.id === ver.currentId)?.original) { toast("This is already the original", { description: "The original is always kept. Change something, then set a restore point." }); return; }
    const n = ver.items.filter((v) => v.point).length + 1;
    ver.mark(bstate, `Restore point ${n}`);
    toast(`Restore point ${n} set`, { description: "Find it under Restore in the strategy header." });
  };
  const undoRef = useRef<() => void>(() => {}), redoRef = useRef<() => void>(() => {});
  undoRef.current = () => { if (undoItem) restore(undoItem.id); };
  redoRef.current = () => { if (redoItem) restore(redoItem.id); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      (e.shiftKey ? redoRef : undoRef).current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const historyPanel = (
    ver.items.length === 0 ? <p className="px-4 py-8 text-center text-[13px] text-[var(--ink-3)]">Steps appear here as you build. You can restore any of them.</p> : (
      
              <VersionHistory embedded items={ver.items} currentId={ver.currentId} onRestore={restore} onClear={ver.clear}
                describe={(st: BState) => `${st.legs.length} legs, ${st.down}% to +${st.up}%, target ${st.target ?? "none"}, max ${st.maxLots} lots`}
                detail={(st: BState, prev: BState | null) => ({
                  changes: prev ? [...describeLegs(prev.legs, st.legs), ...describeParams([["Range down", prev.down, st.down], ["Range up", prev.up, st.up], ["Target", prev.target, st.target], ["Max lots", prev.maxLots, st.maxLots]])] : [],
                  legs: st.legs.map((l) => ({ buy: l.lots > 0, lots: Math.abs(l.lots), text: `${legName(l)}, ${fmtDate(l.expiry)}`, price: l.price })),
                  params: `Range ${st.down}% to +${st.up}%, target ${st.target === null ? "none" : inr(st.target)}, max ${st.maxLots} lots per strike`,
                })} />)
  );
  const lowTabs: { id: "chain" | "ready"; label: string; icon: ReactNode }[] = [
    { id: "chain", label: "Option chain", icon: <ListBullets weight="bold" /> }, { id: "ready", label: "Ready-made ideas", icon: <Lightbulb weight="bold" /> },
  ];
  const statItems = (a: Analysis) => {
    const mp = a.max_profit_unlimited ? null : a.max_profit, ml = a.max_loss_unlimited || a.max_loss === null ? null : Math.abs(a.max_loss);
    return [
      { label: "Max profit", value: a.max_profit_unlimited ? "Unlimited" : inr(a.max_profit ?? a.max_profit_in_range, { sign: true }), tone: "good" as const },
      { label: "Max loss", value: ml === null ? "Unlimited" : inr(-ml), tone: "bad" as const },
      { label: "Breakeven(s)", value: a.breakevens.length ? <span className="flex flex-col gap-0.5 text-[14px]">{a.breakevens.map((b, i) => (
          <span key={i} className="flex items-baseline gap-2">{lvl(b.level)}<span className={cn("text-[12px] font-medium", b.pct < 0 ? "text-[var(--bad-ink)]" : "text-[var(--good-ink)]")}>{b.pct >= 0 ? "+" : "−"}{Math.abs(b.pct).toFixed(1)}%</span></span>))}</span> : "—", hint: a.breakevens.length ? undefined : "none in range" },
      { label: "Risk / reward", value: mp !== null && ml !== null && ml > 0 ? (Math.abs(mp) / ml).toFixed(2) : "—" },
      { label: a.net_premium >= 0 ? "Net credit" : "Net debit", value: inr(Math.abs(a.net_premium)), tone: tone(a.net_premium) },
      { label: "Margin (est.)", value: inr(a.margin.estimate), hint: a.margin.label },
      { label: "Best in range", value: inr(a.max_profit_in_range, { sign: true }), tone: tone(a.max_profit_in_range) },
      { label: "Worst in range", value: inr(a.min_profit_in_range, { sign: true }), tone: tone(a.min_profit_in_range) },
      { label: "Theta/day", value: `${a.greeks.theta_per_day >= 0 ? "+" : "−"}${inr(Math.abs(a.greeks.theta_per_day))}`, tone: tone(a.greeks.theta_per_day) },
    ];
  };
  const stepBtn = "flex h-7 w-7 items-center justify-center text-base font-medium transition-colors hover:bg-[var(--hover)] disabled:cursor-not-allowed disabled:opacity-30";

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
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(35.5rem,6fr)_minmax(0,7fr)_auto]">
      {/* ---------- left: the strategy being built ---------- */}
      <section className="card min-w-0 overflow-hidden p-0 xl:sticky xl:top-[calc(var(--header-h,56px)+12px)] xl:max-h-[calc(100vh-var(--header-h,56px)-24px)] xl:overflow-y-auto no-scrollbar" aria-label={slot.name}>
        <header className="relative px-4 pb-3 pt-3.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
            {renaming ? (
              <input autoFocus value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} aria-label="Strategy name" maxLength={40}
                onBlur={() => { wsApi.rename(slot.id, nameDraft); setRenaming(false); }}
                onKeyDown={(e) => { if (e.key === "Enter") { wsApi.rename(slot.id, nameDraft); setRenaming(false); } if (e.key === "Escape") setRenaming(false); }}
                className="h-8 w-56 rounded-[8px] border border-[var(--accent)] bg-[var(--surface)] px-2.5 text-[14px] font-semibold focus:outline-none" />
            ) : (
              <button type="button" onClick={() => { setNameDraft(slot.name); setRenaming(true); }} className="group inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-[8px] py-1 pr-2 text-left hover:bg-[var(--hover)]" title="Rename this strategy">
                <span className="grid size-8 shrink-0 place-items-center rounded-[9px]" style={{ background: `color-mix(in srgb, ${slot.color} 16%, transparent)`, color: slot.color }} aria-hidden><Stack weight="fill" className="size-[18px]" /></span>
                <h2 className="truncate text-[16px] font-semibold">{slot.name}</h2>
                <PencilSimple className="size-4 shrink-0 text-[var(--ink-3)] group-hover:text-[var(--ink)]" aria-hidden />
              </button>
            )}
            <span className="num text-[12.5px] text-[var(--ink-3)]">{legs.length} leg{legs.length === 1 ? "" : "s"}{legs.some((l) => l.off) ? `, ${legs.filter((l) => l.off).length} off` : ""}</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Hint label={undoItem ? `Undo: ${undoItem.label}` : "Nothing to undo"}><button type="button" className={TOOL_ICON_BTN} onClick={() => undoItem && restore(undoItem.id)} disabled={!undoItem} aria-label="Undo"><ArrowUUpLeft className="size-4" aria-hidden /></button></Hint>
              <Hint label={redoItem ? `Redo: ${redoItem.label}` : "Nothing to redo"}><button type="button" className={TOOL_ICON_BTN} onClick={() => redoItem && restore(redoItem.id)} disabled={!redoItem} aria-label="Redo"><ArrowUUpRight className="size-4" aria-hidden /></button></Hint>
              <Popover>
                <PopoverTrigger asChild><button type="button" className={TOOL_BTN} title="Every step you took, with numbers. Click one to go back to it."><ClockCounterClockwise className="size-4" aria-hidden />History<span className="num text-[var(--ink-3)]">{ver.items.length}</span></button></PopoverTrigger>
                <PopoverContent align="end" className="max-h-[70vh] w-[min(30rem,92vw)] overflow-y-auto p-0">{historyPanel}</PopoverContent>
              </Popover>
              <DropdownMenu open={adjOpen} onOpenChange={setAdjOpen}>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={cn(TOOL_BTN, !legs.length && "!hidden")} disabled={!legs.length} title="Change every leg at once"><SlidersHorizontal className="size-4" aria-hidden />Adjust all</button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Change every leg at once</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={flipAll}><span className="font-medium">Flip buy and sell</span><span className="text-[12px] text-[var(--ink-3)]">Every bought leg becomes sold and the other way round</span></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={!canShift(-1)} onSelect={() => shiftAll(-1)}><span className="font-medium">Shift all strikes down</span><span className="text-[12px] text-[var(--ink-3)]">{step} points, the shape stays the same</span></DropdownMenuItem>
                  <DropdownMenuItem disabled={!canShift(1)} onSelect={() => shiftAll(1)}><span className="font-medium">Shift all strikes up</span><span className="text-[12px] text-[var(--ink-3)]">{step} points, the shape stays the same</span></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={!legs.some((l) => l.price !== undefined && l.price !== null)} onSelect={useLivePrices}><span className="font-medium">Use live prices</span><span className="text-[12px] text-[var(--ink-3)]">Remove every price you typed in</span></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setLegs([])}><span className="font-medium text-[var(--bad-ink)]">Clear all legs</span><span className="text-[12px] text-[var(--ink-3)]">Remove every leg from this strategy</span></DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={TOOL_BTN} title="Go back to the original or to a point you set"><FlagBanner className="size-4" aria-hidden />Restore{restorePoints.length > 0 && <span className="num text-[var(--ink-3)]">{restorePoints.length}</span>}</button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                  <DropdownMenuLabel>Restore points</DropdownMenuLabel>
                  <DropdownMenuItem disabled={!legs.length} onSelect={setRestorePoint}><span className="font-medium">Set a restore point here</span><span className="text-[12px] text-[var(--ink-3)]">Keeps this exact strategy so you can come back to it later</span></DropdownMenuItem>
                  {restorePoints.length > 0 && <DropdownMenuSeparator />}
                  {restorePoints.map((v) => (
                    <DropdownMenuItem key={v.id} disabled={v.id === ver.currentId} onSelect={() => { restore(v.id); toast(`Restored: ${v.label}`, { action: { label: "Undo", onClick: () => undoRef.current() } }); }}>
                      <span className="font-medium">{v.original ? (fromPlan ? "Ours, as we gave it" : "Original") : v.label}{v.id === ver.currentId ? ", shown now" : ""}</span>
                      <span className="num text-[12px] text-[var(--ink-3)]">{new Date(v.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}, {v.state.legs.length} leg{v.state.legs.length === 1 ? "" : "s"}{v.summary?.maxLoss != null ? `, max loss ${inr(v.summary.maxLoss)}` : v.summary?.unlimited ? ", loss unlimited" : ""}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <button type="button" onClick={() => document.getElementById("payoff-card")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent)] hover:underline xl:hidden">See payoff</button>
        </header>
        {legs.length === 0 ? (
          <div className="border-t border-[var(--line-soft)] px-4 py-6 text-center">
            <div className="text-[14px] font-semibold">No legs yet</div>
            <p className="mx-auto mt-1 max-w-xs text-[13px] text-[var(--ink-3)]">Click a bid or ask in the option chain below, or pick an idea under Ready-made.</p>
          </div>
        ) : <div className="overflow-x-auto">
          <table className="tbl tbl-premium tbl-legs min-w-[460px] text-[13px]" aria-label="Strategy legs">
            <thead>
              <tr>
                <th className="w-9"><span className="sr-only">Include in the calculation</span></th>
                <th className="w-10">B/S</th>
                <th>Expiry</th>
                <th>Strike</th>
                <th>Type</th>
                <th>Lots</th>
                <th className="text-right">Price</th>
                <th className="w-10"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {pricedLegs.map(({ l, pl, px }, i) => {
                  const buy = l.lots > 0;
                  const dte = Math.max(0, Math.round(daysTo(l.expiry)));
                  const ivRaw = pl?.iv ?? (l.expiry === expiry ? q(l.strike, l.right)?.iv : null) ?? null;
                  const iv = ivRaw ? (ivRaw < 3 ? ivRaw * 100 : ivRaw) : null;
                  const isManual = manual.includes(legKey(l));
                  return (
                    <motion.tr key={`${l.expiry}${l.strike}${l.right}`} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -12 }} transition={spring} tabIndex={0} onKeyDown={(e) => onRowKey(e, i)} className={cn(l.off && "opacity-50")}>
                      <td>
                        <button type="button" onClick={() => { ver.setNote(`${l.off ? "Switched on" : "Switched off"} ${legName(l)}`); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, off: !x.off } : x))); }}
                          className="inline-flex size-7 items-center justify-center rounded-[5px] text-[var(--ink-2)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)]" aria-pressed={!l.off}
                          title={l.off ? "Switched off: left out of the numbers and the chart. Click to include it." : "Included. Click to leave it out without deleting it."} aria-label={`${l.off ? "Include" : "Leave out"} ${legName(l)}`}>
                          {l.off ? <EyeSlash className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                        </button>
                      </td>
                      <td>
                        <button onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: -x.lots } : x))); }}
                          className="rounded-[4px] transition-[filter] hover:brightness-95" title={`${buy ? "Bought" : "Sold"}: click to flip`} aria-label={`${buy ? "Buy" : "Sell"}, click to flip`}>
                          <SideBadge buy={buy} />
                        </button>
                      </td>
                      <td className="num whitespace-nowrap text-[12.5px] !font-normal" title={`${dte} day${dte === 1 ? "" : "s"} left${iv ? `, IV ${iv.toFixed(1)}%` : ""}`}>
                        {l.right === "F" ? fmtDate(l.expiry) : (
                          <select value={l.expiry} onChange={(e) => moveLegExpiry(i, e.target.value)} aria-label={`Expiry of ${legName(l)}`}
                            className="num h-7 w-[6rem] cursor-pointer rounded-[6px] border border-transparent bg-transparent px-0.5 text-[12.5px] hover:bg-[var(--hover)] focus:border-[var(--accent)] focus:outline-none">
                            {(expiries.includes(l.expiry) ? expiries : [l.expiry, ...expiries]).map((e) => <option key={e} value={e}>{fmtDate(e).replace(/^\w+, /, "")}</option>)}
                          </select>
                        )}
                      </td>
                      <td className={cn("num !font-semibold", l.right === "F" && "!font-normal text-[var(--ink-2)]")}>
                        {l.right === "F" ? strikeText(l) : (
                          <span className="inline-flex items-center">
                            <button type="button" className="inline-flex size-5 items-center justify-center rounded-[5px] text-[var(--ink-3)] hover:bg-[var(--hover)] hover:text-[var(--ink)] disabled:opacity-30" disabled={!canStepLeg(l, -1)} onClick={() => stepLeg(i, -1)} aria-label={`Strike down one step for ${legName(l)}`} title="Strike down (or press the down arrow on the row)"><CaretDown className="size-3.5" aria-hidden /></button>
                            <span className="min-w-[2.7rem] text-center">{strikeText(l)}</span>
                            <button type="button" className="inline-flex size-5 items-center justify-center rounded-[5px] text-[var(--ink-3)] hover:bg-[var(--hover)] hover:text-[var(--ink)] disabled:opacity-30" disabled={!canStepLeg(l, 1)} onClick={() => stepLeg(i, 1)} aria-label={`Strike up one step for ${legName(l)}`} title="Strike up (or press the up arrow on the row)"><CaretUp className="size-3.5" aria-hidden /></button>
                          </span>
                        )}
                      </td>
                      <td className="!font-normal"><RightTag right={l.right} /></td>
                      <td>
                        <div className="inline-flex h-7 items-center overflow-hidden rounded-[6px] bg-[var(--sunken)]">
                          <button className="h-full w-5 transition-colors hover:bg-[var(--hover)] disabled:opacity-30" aria-label="One lot fewer" disabled={Math.abs(l.lots) <= 1} onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: Math.sign(x.lots) * Math.max(1, Math.abs(x.lots) - 1) } : x))); }}>−</button>
                          <span className="num w-6 text-center text-[12.5px] font-medium" aria-label={`${Math.abs(l.lots)} lot${Math.abs(l.lots) > 1 ? "s" : ""}`}>{Math.abs(l.lots)}</span>
                          <button className="h-full w-5 transition-colors hover:bg-[var(--hover)] disabled:opacity-30" aria-label="One lot more" disabled={Math.abs(l.lots) >= maxLots} onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: Math.sign(x.lots) * Math.min(maxLots, Math.abs(x.lots) + 1) } : x))); }}>+</button>
                        </div>
                      </td>
                      <td className="text-right">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          {isManual && <span className="order-2 size-1.5 shrink-0 rounded-full bg-[var(--warn)]" title="Added or changed by you" aria-label="Added or changed by you" />}
                          <label className="inline-block">
                            <span className="sr-only">Price override for {legName(l)}</span>
                            <input className="num h-7 w-[4rem] rounded-[6px] border border-transparent bg-[var(--sunken)] px-2 text-right text-[13px] !font-normal placeholder:text-[var(--ink-2)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none" inputMode="decimal" placeholder={px !== null ? px.toFixed(2) : "auto"} title="Manual price override (marks the result indicative); empty = live bid/ask"
                              value={l.price ?? ""} onChange={(e) => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, price: e.target.value === "" ? null : Number(e.target.value) } : x))); }} />
                          </label>
                        </span>
                      </td>
                      <td className="text-right">
                        <DeleteButton label={`Delete ${legName(l)} leg`} onDelete={() => setLegs((ls) => ls.filter((_, j) => j !== i))} />
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>}
        <div className="flex flex-wrap items-stretch gap-2 border-t border-[var(--line-soft)] px-4 py-3 text-[13px]">
          {legs.length > 0 ? <>
            <div className="flex items-center gap-2 rounded-[8px] bg-[var(--sunken)] px-3 py-2"><span className="text-[12.5px] font-medium text-[var(--ink-2)]">Multiplier</span>
              <div className="inline-flex items-center overflow-hidden rounded-[6px] bg-[var(--surface)] shadow-[0_1px_2px_rgba(15,23,42,.1)]">
                <button className={stepBtn} disabled={hiLots <= 1} onClick={() => stepAll(-1)} aria-label="Remove 1 lot from every leg" title="Remove 1 lot from every leg (minimum 1)">−</button>
                <span className="num min-w-[3.5rem] px-1.5 text-center text-[12.5px] font-medium">{loLots === hiLots ? `${loLots} lot${loLots > 1 ? "s" : ""}` : `${loLots}–${hiLots} lots`}</span>
                <button className={stepBtn} disabled={loLots >= maxLots} onClick={() => stepAll(1)} aria-label="Add 1 lot to every leg" title={`Add 1 lot to every leg (max ${maxLots})`}>+</button>
              </div>
            </div>
            <div className={cn("ml-auto rounded-[8px] px-3 py-1.5 text-right", netPrem === null ? "bg-[var(--sunken)]" : netPrem >= 0 ? "bg-[var(--good-soft)]" : "bg-[var(--bad-soft)]")}>
              <div className="text-[12px] font-medium text-[var(--ink-2)]">Premium</div>
              {netPrem === null ? <span className="text-[var(--ink-3)]">{busy ? "Pricing" : "—"}</span> : <b className={cn("num text-[15px]", netPrem >= 0 ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]")}>{netPrem >= 0 ? "Get" : "Pay"} {inr(Math.abs(netPrem))}</b>}
              {netPerUnit !== null && <div className="num text-[12px] text-[var(--ink-3)]">₹{Math.abs(netPerUnit).toFixed(2)} per unit</div>}
            </div>
          </> : <span className="text-[var(--ink-3)]">No position yet</span>}
        </div>
        <div className="flex flex-wrap gap-2 px-4 pb-3 pt-1">
          <button type="button" className={OUTLINE_BTN} aria-expanded={addOpen} onClick={() => setAddOpen((v) => !v)}>{addOpen ? <CaretUp className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}{addOpen ? "Hide leg form" : "Add leg"}</button>
          <button type="button" className={OUTLINE_BTN} aria-expanded={setOpen} onClick={() => setSetOpen((v) => !v)} title={`ATM IV ${atmIv ? `${atmIv.toFixed(1)}%` : "—"}, lot ${lot || "—"}`}><SlidersHorizontal className="size-4" aria-hidden />Assumptions</button>
          <Hint label="Keep this strategy on the Saved page"><button type="button" className={cn(PRIMARY_BTN, "min-w-[8rem] flex-1")} onClick={startSave} disabled={!analysis?.priced_legs?.length || busy}><FloppyDisk className="size-4" aria-hidden />Save</button></Hint>
          <Hint label="Numbers update as you edit. Use this to fetch fresh quotes and re-run every section."><button type="button" className={TOOL_BTN} onClick={recalc} disabled={!legs.length || busy} aria-label="Refresh quotes and recalculate">{busy ? <Spinner /> : <ArrowsClockwise className="size-4" aria-hidden />}Refresh</button></Hint>
        </div>
        {saveOpen && (
          <form onSubmit={(e) => { e.preventDefault(); void doSave(); }} className="mx-4 mb-3 flex flex-wrap items-center gap-2 rounded-[6px] bg-[var(--accent-soft)] p-2.5">
            <input autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} aria-label="Strategy name" placeholder="Name this strategy"
              onKeyDown={(e) => { if (e.key === "Escape") setSaveOpen(false); }}
              className="h-9 min-w-[10rem] flex-1 rounded-[6px] bg-[var(--surface)] px-3 text-sm" />
            <Button size="sm" kind="primary" type="submit" loading={saving} disabled={!saveName.trim()}>Save strategy</Button>
            <Button size="sm" kind="ghost" onClick={() => setSaveOpen(false)}>Cancel</Button>
          </form>
        )}
        {addOpen && <div className="border-t border-[var(--line-soft)] px-4 py-3">
          <ManualLegForm expiries={expiries} defaultExpiry={expiry} defaultStrike={atmStrike} maxLots={maxLots} existing={legs}
            futureExpiries={futs.map((f) => f.expiry)}
            onAdd={(leg) => { touch(legKey(leg)); ver.setNote(`Manual leg: ${legAction(leg)}`); setLegs((ls) => [...ls, leg]); }} />
        </div>}
        {setOpen && <div className="border-t border-[var(--line-soft)] px-4 py-3">
          <p className="mb-3 text-[12.5px] text-[var(--ink-3)]">Range {pct(down)} to {pct(up)}, target {target === null ? "none" : inr(target)}, max {maxLots} lots per strike, capital {capital ? inr(capital) : "no limit"}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Range down"><NumberInput value={down} step={0.25} suffix="%" onChange={(v) => setDown(Math.min(0, v ?? 0))} /></Field>
            <Field label="Range up"><NumberInput value={up} step={0.25} suffix="%" onChange={(v) => setUp(Math.max(0, v ?? 0))} /></Field>
            <Field label="Target profit"><NumberInput value={target} prefix="₹" step={1000} allowEmpty onChange={setTarget} /></Field>
            <Field label="Max lots / strike"><NumberInput value={maxLots} min={1} onChange={(v) => setMaxLots(Math.max(1, v ?? 1))} /></Field>
            <Field label="Trading capital" hint="stress test shows P&L as % of this"><NumberInput value={capital} prefix="₹" step={50000} allowEmpty onChange={setCapital} /></Field>
          </div>
        </div>}
        {(busy || (okAt && analysis) || err || (analysis && analysis.target !== null)) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line-soft)] px-4 py-3">
            {busy ? <span className="inline-flex items-center gap-2 rounded-full bg-[var(--sunken)] px-3 py-1 text-[12.5px] font-medium text-[var(--ink-2)]"><Spinner /> Recalculating every section</span>
              : okAt && analysis ? <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--ink-3)]"><CheckCircle className="size-4" aria-hidden />Updated {new Date(okAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}{manual.length ? `, ${manual.length} manual change${manual.length > 1 ? "s" : ""}` : ""}</span> : null}
            {analysis && analysis.target !== null && (
              <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--sunken)] px-3 py-1 text-[12.5px] font-medium text-[var(--ink-2)]" title="The profit target carried over from the Plan page. Change it under Assumptions.">
                {analysis.meets_target ? <CheckCircle weight="fill" className="size-4" aria-hidden /> : <WarningCircle weight="fill" className="size-4" aria-hidden />}
                {analysis.meets_target ? `Target ${inr(analysis.target ?? 0)}: met across the range` : `Target ${inr(analysis.target ?? 0)}: not met across the range`}
              </span>
            )}
            {err && <div className="w-full"><ErrorNote>{err}</ErrorNote></div>}
          </div>)}

        <div className="border-t border-[var(--line)] px-4 pt-3">
          <div role="tablist" aria-label="Strategy tools" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-[var(--line)]">
            {lowTabs.map((t) => {
              const on = lowTab === t.id;
              return (
                <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setLowTab(t.id)}
                  className={cn("relative -mb-px h-10 shrink-0 whitespace-nowrap rounded-t-[8px] px-4 max-sm:px-3 text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] after:absolute after:inset-x-3 after:bottom-0 after:h-[2.5px] after:rounded-full after:transition-colors", on ? "font-semibold text-[var(--ink)] after:bg-[var(--accent)]" : "font-medium text-[var(--ink-2)] after:bg-transparent hover:bg-[var(--hover)] hover:text-[var(--ink)]")}>
                  <span className="inline-flex items-center gap-2"><span aria-hidden className={cn("inline-flex max-sm:hidden [&_svg]:size-4", on ? "text-[var(--accent)]" : "text-[var(--ink-3)]")}>{t.icon}</span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {lowTab === "chain" && (
            <motion.div key="chain" {...fadeSwap} role="tabpanel" className="p-4">
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <DataBadge status={chain?.status} />
                <span className="num text-[12.5px] text-[var(--ink-3)]">{index} {lvl(spot)}, lot {chain?.lot_size ?? "—"}, {ago(chain?.as_of)}</span>
                {wsApi.slots.length > 1 && <span className="inline-flex items-center gap-2 text-[12.5px] text-[var(--ink-2)]"><span className="size-2.5 rounded-full" style={{ background: slot.color }} aria-hidden />Adding to {slot.name}</span>}
                <button type="button" role="switch" aria-checked={showOiIv} onClick={() => setShowOiIv((v) => !v)} title="Show open interest and implied volatility columns"
                  className={cn("ml-auto inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)]", showOiIv ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--ink-2)] hover:bg-[var(--hover)]")}>
                  {showOiIv ? "Hide OI and IV" : "Show OI and IV"}
                </button>
              </div>
              <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Expiry">
                {expiries.slice(0, 8).map((e) => (
                  <Chip key={e} on={e === expiry} onClick={() => setExpiry(e)} className="shrink-0">
                    <span className="num">{fmtDate(e)}</span> <span className={cn("num font-normal", e === expiry ? "opacity-80" : "text-[var(--ink-2)]")}>{daysTo(e).toFixed(0)}d</span>
                  </Chip>
                ))}
              </div>
              {chainError && <ErrorNote>{chainError}</ErrorNote>}
              {chain && chain.notes.length > 0 && <p className="t-caption mb-1">{chain.notes.join(" ")}</p>}
              <div className="mb-4"><FuturesStrip futures={futs} lot={chain?.lot_size ?? lot}
                held={Object.fromEntries(legs.filter((l) => l.right === "F" && !l.off).map((l) => [l.expiry, l.lots]))}
                onAdd={(e, dir) => { const leg = { expiry: e, strike: 0, right: "F" as Right, lots: dir }; touch(legKey(leg)); ver.setNote(`Futures: ${legAction(leg)}`); setLegs((ls) => mergeLeg(ls, leg)); }} /></div>
              <p className="t-caption mb-3">Click a <b className="text-[var(--bad-ink)]">bid</b> to sell or an <b className="text-[var(--accent)]">ask</b> to buy 1 lot. Click again to add lots (max {maxLots} per strike).</p>
              <div ref={chainBox} className="no-scrollbar relative max-h-[22rem] overflow-auto rounded-[6px] xl:max-h-[560px] border border-[var(--line)]">
                <table className="w-full text-sm max-sm:text-[13px]" aria-label={`${index} option chain`}>
                  <thead className="sticky top-0 z-10 bg-[var(--sunken)] shadow-[0_2px_0_var(--line)]">
                    <tr><th colSpan={nCols} className="bg-[var(--bad-soft)] py-1 text-center text-[12px] font-semibold text-[var(--bad-ink)]">Calls</th><th className="bg-[var(--surface)]" /><th colSpan={nCols} className="bg-[var(--good-soft)] py-1 text-center text-[12px] font-semibold text-[var(--good-ink)]">Puts</th></tr>
                    <tr className="bg-[var(--sunken)] text-right">
                      {chainCols.map((h) => <th key={`c${h}`} className="px-2 max-sm:px-1 py-1.5 text-[12px] font-medium text-[var(--ink-2)]">{h}</th>)}
                      <th className="px-2 max-sm:px-1 py-1.5 text-center text-[12px] font-semibold text-[var(--ink)]">Strike</th>
                      {[...chainCols].reverse().map((h) => <th key={`p${h}`} className="px-2 max-sm:px-1 py-1.5 text-[12px] font-medium text-[var(--ink-2)]">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {!chain && <tr><td colSpan={nCols * 2 + 1} className="py-6 text-center"><Spinner /></td></tr>}
                    {strikes.map((k, i) => {
                      const c = cell(q(k, "C"), k, "C");
                      const p = cell(q(k, "P"), k, "P");
                      return (
                        <Fragment key={k}>
                        <tr data-atm={k === atmStrike ? "" : undefined} className={cn("border-t border-[var(--line-soft)] transition-colors hover:bg-[var(--surface-2)] [&:hover_td.strike]:font-bold", k === atmStrike && "border-t-2 border-t-[var(--atm-line)] bg-[color-mix(in_srgb,var(--accent-soft)_55%,transparent)]")}>
                          {c.cells}
                          <td className={cn("strike num px-2 max-sm:px-1 py-1 text-center text-[12px] font-semibold whitespace-nowrap border-x border-[var(--line)]", k === atmStrike ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--surface)]")}><span className="inline-flex items-center justify-center gap-1.5">{c.tag}{k}{p.tag}</span></td>
                          {p.cells}
                        </tr>
                        {spot !== null && k <= spot && strikes[i + 1] > spot && (
                          <tr aria-hidden><td colSpan={nCols * 2 + 1} className="relative h-0 p-0">
                            <span className="absolute inset-x-0 top-0 h-px bg-[var(--accent)] opacity-60" />
                            <span className="num absolute left-1/2 top-0 z-[5] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded bg-[var(--accent)] px-2 py-0.5 text-[12px] font-semibold text-white">
                              {index} <Level value={spot} />
                              {(() => { const c = quotes.find((x) => x.code === index)?.change_pct; return c === null || c === undefined ? null : <span className="opacity-90 max-sm:hidden">{c >= 0 ? "+" : "−"}{Math.abs(c).toFixed(2)}%</span>; })()}
                            </span>
                          </td></tr>
                        )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="t-small mt-3 flex items-center justify-between">
                <button type="button" className={OUTLINE_BTN} onClick={() => centreOnSpot(true)}>Jump to spot</button>
                <span className="t-caption">{strikes.length} strikes, shaded rows are in the money</span>
              </div>
            </motion.div>
          )}
          {lowTab === "ready" && (
            <motion.div key="ready" {...fadeSwap} role="tabpanel" className="p-4">
              <StrategyGallery onPick={(n) => template(n)} title="Start from an idea, or click prices in the chain" />
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* ---------- right: what the position looks like ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        <div id="payoff-card" className="scroll-mt-20">
        {analysis?.priced_legs?.length ? (
          <Card icon={<ChartLineUp weight="fill" />} title={<span className="flex items-center gap-2 text-[16px]">Payoff of {slot.name} {busy && <Spinner />}</span>} right={<span className="num t-caption">{analysis.lot_size ? `lot ${analysis.lot_size}` : ""}</span>}>
            <KpiStrip a={analysis} />
            <Explorer compact greeks={analysis.greeks} legs={analysis.priced_legs} reference={analysis.reference_spot} range={[analysis.range.low, analysis.range.high]} sigma={sigma} lotSize={analysis.lot_size} />
            <GreeksStrip a={analysis} capital={capital} />
          </Card>
        ) : (
          <Card title="Payoff">{busy && legs.length > 0 ? <div className="grid min-h-[22rem] gap-3 p-2" aria-busy="true" aria-label="Pricing the strategy"><Skeleton className="h-6 w-1/3" /><Skeleton className="min-h-[16rem] w-full" /><Skeleton className="h-4 w-2/3" /></div> : <div className="grid min-h-[22rem] place-items-center text-center"><div><div className="t-title">Your payoff appears here</div><p className="t-body muted mt-1 max-w-xs">Click a bid or ask in the option chain, or pick an idea under Ready-made.</p></div></div>}</Card>
        )}
        </div>
        {legs.length > 0 && (
          <div className="card p-4">
            <div className="mb-3 flex items-center gap-2.5">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[18px] text-[var(--accent)]"><ChatText weight="fill" /></span>
              <h2 className="text-[16px] font-semibold">In plain words</h2>
            </div>
            {analysis ? <>
              <p className="rounded-[8px] bg-[var(--sunken)] px-3.5 py-3 text-[14px] leading-6 text-[var(--ink-2)]">{plainSummary(analysis).join(" ")}</p>
              <div className="mt-3"><StatGrid cols={2} items={statItems(analysis).filter((s) => s.label === "Best in range" || s.label === "Worst in range")} /></div>
            </>
              : <div className="flex items-center gap-2 text-[13px] text-[var(--ink-3)]">{busy ? <><Spinner /> Pricing</> : onLegs(legs).length ? "Pricing" : "Every leg is switched off. Switch one on to see the payoff."}</div>}
          </div>
        )}
      </div>
      <CompareRail wsApi={wsApi} index={index} model={model} open={railOpen} onOpenChange={setRailOpen} />
    </div>
    {analysis && <RollHelper legs={legs} a={analysis} expiries={expiries} step={step}
      preview={(L) => api.evaluate({ legs: L, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: Math.max(maxLots, ...L.map((l) => Math.abs(l.lots))), light: true, underlying: index })}
      onAdd={(add) => { ver.setNote(`Roll: ${add.map(legAction).join(", ")}`); setLegs((ls) => add.reduce((acc, n) => mergeLeg(acc, n), ls)); }} />}
    {analysis && <StrategyDetail key={tick} hideChart a={analysis} onMap={mapLegs} onApplyHedge={(h) => { ver.setNote(`Add hedge: ${legAction(h)}`); setLegs((ls) => mergeLeg(ls, { expiry: h.expiry, strike: h.right === "F" ? 0 : h.strike, right: h.right, lots: h.lots })); }} />}
    </div>
    </UnderlyingCtx.Provider>
  );
}
