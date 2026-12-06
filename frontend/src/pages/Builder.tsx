import { useEffect, useMemo, useRef, useState } from "react";
import { api, summaryOf, type Analysis, type LegIn, type OptionQuote, type Right } from "../api";
import { useApp } from "../App";
import VersionHistory from "../components/VersionHistory";
import AllLegsLots from "../components/AllLegsLots";
import { useVersions } from "../hooks/useVersions";
import { describeLegs, describeParams, joinLabel } from "../lib/versionLabels";
import ManualLegForm from "../components/ManualLegForm";
import { StrategyDetail } from "../components/Strategy";
import { Button, Card, DataBadge, ErrorNote, Field, NumberInput, Spinner } from "../components/ui";
import { useMarket } from "../hooks/useMarket";
import { ago, daysTo, fmtDate, lvl } from "../lib/format";

const fmt = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toFixed(d));
const fmtOI = (x: number | null) => (x === null ? "—" : x >= 1e5 ? `${(x / 1e5).toFixed(1)}L` : x.toLocaleString("en-IN"));

interface BState { legs: LegIn[]; down: number; up: number; target: number | null; maxLots: number; manual?: string[] }
const legKey = (l: { expiry: string; strike: number; right: string }) => `${l.expiry}|${l.strike}|${l.right}`;
const describeB = (a: BState | null, b: BState) => a === null ? "Original: starting point" : joinLabel([
  ...describeLegs(a.legs, b.legs),
  ...describeParams([["Range down", a.down, b.down], ["Range up", a.up, b.up], ["Target", a.target, b.target], ["Max lots", a.maxLots, b.maxLots]]),
]);

const normB = (st: BState): BState => ({ ...st, manual: st.manual ?? [] });
const fetchB = (st: BState) => {
  const today = new Date().toISOString().slice(0, 10);
  if (!st.legs.length || st.legs.some((l) => l.expiry < today)) return Promise.resolve(null);   // expired: nothing to price
  return api.evaluate({ legs: st.legs, down_pct: st.down, up_pct: st.up, target_profit: st.target, max_lots_per_strike: st.maxLots, light: true }).then(summaryOf);
};

export default function Builder() {
  const { builderLegs, setBuilderLegs, builderMeta, backTo, goBack, capital, setCapital } = useApp();
  const [expiries, setExpiries] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<string | null>(null);
  const { chain, chainError, status } = useMarket(expiry);
  const [legs, setLegs] = useState<LegIn[]>([]);
  const [maxLots, setMaxLots] = useState(3);
  const [down, setDown] = useState(-2);
  const [up, setUp] = useState(2);
  const [target, setTarget] = useState<number | null>(10000);
  const [rows, setRows] = useState(12);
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

  useEffect(() => {
    api.expiries().then((e) => { setExpiries(e.expiries); setExpiry((x) => x ?? e.expiries[0] ?? null); }).catch((e) => setErr(String(e.message)));
  }, [status?.adapter]);
  // coming back later: continue from the state that was shown last
  useEffect(() => {
    if (!builderLegs && ver.current) { const st = ver.current.state; setLegs(st.legs); setDown(st.down); setUp(st.up); setTarget(st.target); setMaxLots(st.maxLots); setManual(st.manual ?? []); if (st.legs[0]) setExpiry(st.legs[0].expiry); }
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
    setManual([]); setLegs(builderLegs); setMaxLots((x) => Math.max(m?.params?.maxLots ?? x, lots));
    if (builderLegs[0]) setExpiry(builderLegs[0].expiry);
    setBuilderLegs(null);
  }, [builderLegs, setBuilderLegs]); // eslint-disable-line react-hooks/exhaustive-deps

  // snapshot every settled change (legs or any parameter)
  const bstate: BState = { legs, down, up, target, maxLots, manual };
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

  const originalItem = ver.items.find((v) => v.original) ?? null;
  const isOriginalShown = originalItem !== null && ver.currentId === originalItem.id;
  const fromPlan = !!originalItem?.label.includes("from Plan");
  const recalc = () => { force.current = true; setTick((t) => t + 1); };

  // evaluate whenever legs/range change (debounced)
  useEffect(() => {
    if (!legs.length) { setAnalysis(null); return; }
    let cancel = false;
    setBusy(true);
    const t = setTimeout(() => {
      api.evaluate({ legs, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots })
        .then((a) => { if (!cancel) { setAnalysis(a); setAnalysisKey(JSON.stringify({ legs, down, up, target, maxLots, manual })); setOkAt(Date.now()); setErr(null); } })
        .catch((e) => !cancel && setErr(String(e.message)))
        .finally(() => !cancel && setBusy(false));
    }, force.current ? 0 : 350);
    force.current = false;
    return () => { cancel = true; clearTimeout(t); };
  }, [JSON.stringify(legs), down, up, target, maxLots, tick, JSON.stringify(manual)]); // eslint-disable-line react-hooks/exhaustive-deps

  const spot = chain?.spot ?? status?.spot ?? null;
  const strikes = useMemo(() => {
    if (!chain) return [];
    const all = [...new Set(chain.quotes.map((q) => q.strike))].sort((a, b) => a - b);
    if (!spot) return all;
    const atm = all.reduce((b, k) => (Math.abs(k - spot) < Math.abs(b - spot) ? k : b), all[0]);
    const i = all.indexOf(atm);
    return all.slice(Math.max(0, i - rows), i + rows + 1);
  }, [chain, spot, rows]);
  const q = (k: number, r: Right) => chain?.quotes.find((x) => x.strike === k && x.right === r);
  const atmStrike = strikes.length && spot ? strikes.reduce((b, k) => (Math.abs(k - spot) < Math.abs(b - spot) ? k : b)) : null;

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
    if (!expiry || !atmStrike) return;
    const s = 50;
    const shapes: Record<string, [number, Right, number][]> = {
      "Iron condor": [[-10, "P", 1], [-6, "P", -1], [6, "C", -1], [10, "C", 1]],
      "Iron butterfly": [[-6, "P", 1], [0, "P", -1], [0, "C", -1], [6, "C", 1]],
      "Bull put spread": [[-6, "P", -1], [-10, "P", 1]],
      "Bear call spread": [[6, "C", -1], [10, "C", 1]],
      "Long straddle": [[0, "C", 1], [0, "P", 1]],
      "Short strangle (naked)": [[-8, "P", -1], [8, "C", -1]],
    };
    setLegs((shapes[name] ?? []).map(([o, r, l]) => ({ expiry, strike: atmStrike + o * s, right: r, lots: l })));
  };

  const cell = (quote: OptionQuote | undefined, k: number, r: Right) => {
    const pos = legs.find((l) => l.expiry === expiry && l.strike === k && l.right === r);
    const itm = spot !== null && (r === "C" ? k < spot : k > spot);
    const bidBtn = (
      <button disabled={!quote?.bid && !quote?.ltp} onClick={() => add(k, r, -1)} title="Sell at bid"
        className="num w-full rounded px-1.5 py-1.5 text-right hover:bg-[var(--bad-fill)] disabled:opacity-40">{fmt(quote?.bid)}</button>
    );
    const askBtn = (
      <button disabled={!quote?.ask && !quote?.ltp} onClick={() => add(k, r, 1)} title="Buy at ask"
        className="num w-full rounded px-1.5 py-1.5 text-right hover:bg-[var(--accent-soft)] disabled:opacity-40">{fmt(quote?.ask)}</button>
    );
    const bg = itm ? "bg-[var(--surface-2)]" : "";
    const cols = [
      <td key="oi" className={`num px-1.5 py-1.5 text-right text-[var(--ink-2)] ${bg}`}>{fmtOI(quote?.open_interest ?? null)}</td>,
      <td key="iv" className={`num px-1.5 py-1.5 text-right text-[var(--ink-2)] ${bg}`}>{quote?.iv ? (quote.iv * 100).toFixed(1) : "—"}</td>,
      <td key="ltp" className={`num px-1.5 py-1.5 text-right ${bg}`}>{fmt(quote?.ltp)}</td>,
      <td key="bid" className={`px-0.5 ${bg}`}>{bidBtn}</td>,
      <td key="ask" className={`px-0.5 ${bg}`}>{askBtn}</td>,
    ];
    const tag = pos ? <span className={`ml-1 rounded px-1 text-xs font-bold ${pos.lots > 0 ? "bg-[var(--accent)] text-white" : "bg-[var(--ink)] text-[var(--surface)]"}`}>{pos.lots > 0 ? "B" : "S"}{Math.abs(pos.lots)}</span> : null;
    return { cells: r === "C" ? cols : [...cols].reverse(), tag };
  };

  const mapLegs = (add: { expiry: string; strike: number; right: Right; lots: number }[], title?: string) => {
    ver.setNote(`Suggestion: ${title ?? "added legs"}`);
    setLegs((ls) => [...ls, ...add.filter((n) => !ls.some((l) => l.expiry === n.expiry && l.strike === n.strike && l.right === n.right))
      .map((n) => ({ expiry: n.expiry, strike: n.strike, right: n.right, lots: n.lots }))]);
  };

  return (
    <div className="flex flex-col gap-4">
    {backTo && (
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <Button kind="primary" onClick={goBack}>← Back to results</Button>
        <span className="text-sm text-[var(--ink-2)]">All legs of the chosen suggestion are loaded below. Adjust them freely, or go back to your 5 strategies.</span>
      </div>
    )}
    <div className="grid gap-5 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-1 flex-col" bodyClassName="flex min-h-0 flex-1 flex-col"
          title={<span className="flex items-center gap-2">Option chain <DataBadge status={chain?.status} /></span>}
          right={<span className="num text-xs text-[var(--ink-2)]">NIFTY {lvl(spot)} · lot {chain?.lot_size ?? "—"} · {ago(chain?.as_of)}</span>}
        >
          <div className="mb-2 flex flex-wrap gap-1">
            {expiries.slice(0, 8).map((e) => (
              <button key={e} onClick={() => setExpiry(e)}
                className={`num rounded-md border px-2.5 py-1 text-sm ${e === expiry ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)]"}`}>
                {fmtDate(e)} <span className="muted">{daysTo(e).toFixed(0)}d</span>
              </button>
            ))}
          </div>
          {chainError && <ErrorNote>{chainError}</ErrorNote>}
          {chain?.notes.map((n, i) => <p key={i} className="mb-1 text-sm text-[var(--ink-2)]">{n}</p>)}
          <p className="mb-2 text-sm text-[var(--ink-2)]">Click a <b>bid</b> to sell 1 lot, an <b>ask</b> to buy 1 lot. Click again to add lots (max {maxLots} per strike), or the opposite side to reduce.</p>
          <div className="relative h-[640px] min-h-[420px] xl:h-auto xl:min-h-[520px] xl:flex-1">
          <div className="absolute inset-0 overflow-auto rounded-lg border border-[var(--line)]">
            <table className="w-full text-[15px]">
              <thead className="sticky top-0 bg-[var(--surface)] text-[var(--ink-2)]">
                <tr><th colSpan={5} className="py-1 text-center">CALLS</th><th /><th colSpan={5} className="text-center">PUTS</th></tr>
                <tr className="text-right">
                  <th className="px-1.5 py-1.5">OI</th><th className="px-1.5 py-1.5">IV</th><th className="px-1.5 py-1.5">LTP</th><th className="px-1.5 py-1.5">Bid</th><th className="px-1.5 py-1.5">Ask</th>
                  <th className="px-1.5 py-1.5 text-center">Strike</th>
                  <th className="px-1.5 py-1.5">Ask</th><th className="px-1.5 py-1.5">Bid</th><th className="px-1.5 py-1.5">LTP</th><th className="px-1.5 py-1.5">IV</th><th className="px-1.5 py-1.5">OI</th>
                </tr>
              </thead>
              <tbody>
                {!chain && <tr><td colSpan={11} className="py-6 text-center"><Spinner /></td></tr>}
                {strikes.map((k) => {
                  const c = cell(q(k, "C"), k, "C");
                  const p = cell(q(k, "P"), k, "P");
                  return (
                    <tr key={k} className={`border-t border-[var(--line)] ${k === atmStrike ? "outline outline-1 outline-[var(--accent)]" : ""}`}>
                      {c.cells}
                      <td className="num bg-[var(--surface-2)] px-2 py-1.5 text-center text-base font-bold whitespace-nowrap">{c.tag}{k}{p.tag}</td>
                      {p.cells}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
          <div className="mt-2 flex justify-between text-sm">
            <button className="text-[var(--accent)] underline" onClick={() => setRows((r) => r + 6)}>Show more strikes</button>
            <span className="text-[var(--ink-2)]">Shaded = in the money</span>
          </div>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Your strategy" right={<div className="flex flex-wrap justify-end gap-2">
          {originalItem && <Button onClick={() => restore(originalItem.id)} disabled={isOriginalShown} title="Load the strategy exactly as we gave it to you, without your additions">↺ {fromPlan ? "Reset to our strategy" : "Reset to original"}</Button>}
          <Button kind="primary" onClick={recalc} disabled={!legs.length || busy} title="Re-run every section for the strategy as it is now">{busy ? <><Spinner /> Recalculating</> : "⟳ Recalculate all"}</Button>
          <Button kind="ghost" onClick={() => setLegs([])} disabled={!legs.length}>Clear</Button>
        </div>}>
          <div className="mb-3 flex flex-wrap gap-1">
            <span className="self-center text-sm text-[var(--ink-2)]">Quick start:</span>
            {["Iron condor", "Iron butterfly", "Bull put spread", "Bear call spread", "Long straddle", "Short strangle (naked)"].map((t) => (
              <button key={t} onClick={() => template(t)} className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-sm hover:bg-[var(--surface-2)]">{t}</button>
            ))}
          </div>
          {legs.length === 0 && <p className="py-3 text-sm text-[var(--ink-2)]">No legs yet. Pick a quick start or click prices in the chain.</p>}
          <AllLegsLots lots={legs.map((l) => Math.abs(l.lots))} maxLots={maxLots} onStep={(d) => {
            touch(...legs.map(legKey));
            ver.setNote(`All legs ${d > 0 ? "+" : "−"}1 lot`);
            setLegs((ls) => ls.map((x) => ({ ...x, lots: Math.sign(x.lots) * Math.min(maxLots, Math.max(1, Math.abs(x.lots) + d)) })));
          }} />
          {legs.map((l, i) => (
            <div key={`${l.expiry}${l.strike}${l.right}`} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] py-2 text-sm">
              <button onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: -x.lots } : x))); }}
                className={`w-14 rounded px-1 py-1 text-sm font-bold ${l.lots > 0 ? "bg-[var(--accent)] text-white" : "bg-[var(--ink)] text-[var(--surface)]"}`} title="Flip buy/sell">
                {l.lots > 0 ? "BUY" : "SELL"}
              </button>
              <div className="flex items-center rounded-md border border-[var(--line)]">
                <button className="px-2" onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: Math.sign(x.lots) * Math.max(1, Math.abs(x.lots) - 1) } : x))); }}>−</button>
                <span className="num w-6 text-center">{Math.abs(l.lots)}</span>
                <button className="px-2 disabled:opacity-30" disabled={Math.abs(l.lots) >= maxLots} onClick={() => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, lots: Math.sign(x.lots) * Math.min(maxLots, Math.abs(x.lots) + 1) } : x))); }}>+</button>
              </div>
              <span className="num text-base font-semibold">{l.strike} {l.right}E</span>
              <span className="num text-sm text-[var(--ink-2)]">{l.expiry}</span>
              {manual.includes(legKey(l)) && <span className="rounded-md border border-[var(--warn)] bg-[var(--warn-fill,rgba(251,179,21,0.15))] px-1.5 py-0.5 text-xs font-bold text-[var(--warn-ink)]" title="Added or changed by you">MANUAL</span>}
              <input className="num ml-auto w-28 px-2 py-1 text-sm" placeholder="auto price" title="Manual price override (marks the result indicative)"
                value={l.price ?? ""} onChange={(e) => { touch(legKey(l)); setLegs((ls) => ls.map((x, j) => (j === i ? { ...x, price: e.target.value === "" ? null : Number(e.target.value) } : x))); }} />
              <button className="text-[var(--ink-2)] hover:text-[var(--bad-ink)]" onClick={() => setLegs((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove leg">✕</button>
            </div>
          ))}
          <ManualLegForm expiries={expiries} defaultExpiry={expiry} defaultStrike={atmStrike} maxLots={maxLots} existing={legs}
            onAdd={(leg) => { touch(legKey(leg)); ver.setNote(`Manual leg: ${leg.lots > 0 ? "BUY" : "SELL"} ${Math.abs(leg.lots)} lot${Math.abs(leg.lots) > 1 ? "s" : ""} ${leg.strike} ${leg.right}E`); setLegs((ls) => [...ls, leg]); }} />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-5">
            <Field label="Range down"><NumberInput value={down} step={0.25} suffix="%" onChange={(v) => setDown(Math.min(0, v ?? 0))} /></Field>
            <Field label="Range up"><NumberInput value={up} step={0.25} suffix="%" onChange={(v) => setUp(Math.max(0, v ?? 0))} /></Field>
            <Field label="Target profit"><NumberInput value={target} prefix="₹" step={1000} allowEmpty onChange={setTarget} /></Field>
            <Field label="Max lots / strike"><NumberInput value={maxLots} min={1} onChange={(v) => setMaxLots(Math.max(1, v ?? 1))} /></Field>
            <Field label="Trading capital" hint="stress test shows P&L as % of this"><NumberInput value={capital} prefix="₹" step={50000} allowEmpty onChange={setCapital} /></Field>
          </div>
          {busy ? <div className="mt-2 flex items-center gap-2 text-xs text-[var(--ink-2)]"><Spinner /> recalculating every section…</div>
            : okAt && analysis ? <div className="mt-2 text-xs text-[var(--good-ink)]">✓ All sections are up to date for the legs above ({new Date(okAt).toLocaleTimeString("en-IN")}){manual.length ? ` · ${manual.length} manual change${manual.length > 1 ? "s" : ""}` : ""}</div> : null}
          {err && <div className="mt-2"><ErrorNote>{err}</ErrorNote></div>}
          {analysis && analysis.target !== null && (
            <p className={`mt-2 text-sm font-medium ${analysis.meets_target ? "text-[var(--good-ink)]" : "text-[var(--bad-ink)]"}`}>
              {analysis.meets_target ? "✓ Meets" : "✕ Does not meet"} your target across the whole range.
            </p>
          )}
        </Card>
        <VersionHistory items={ver.items} currentId={ver.currentId} onRestore={restore} onClear={ver.clear}
          describe={(st: BState) => `${st.legs.length} legs · ${st.down}% … +${st.up}% · target ${st.target ?? "none"} · max ${st.maxLots} lots`} />
      </div>
    </div>
    {analysis && <StrategyDetail key={tick} a={analysis} onMap={mapLegs} onApplyHedge={(h) => { ver.setNote(`Add hedge: BUY ${h.lots} lot${h.lots > 1 ? "s" : ""} ${h.strike} ${h.right}E`); setLegs((ls) => [...ls, { expiry: h.expiry, strike: h.strike, right: h.right, lots: h.lots }]); }} />}
    </div>
  );
}
