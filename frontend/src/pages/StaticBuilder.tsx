import { useEffect, useMemo, useRef, useState } from "react";
import { api, summaryOf, type Analysis, type Right } from "../api";
import { useApp } from "../App";
import VersionHistory from "../components/VersionHistory";
import AllLegsLots from "../components/AllLegsLots";
import { useVersions } from "../hooks/useVersions";
import { describeLegs, describeParams, joinLabel } from "../lib/versionLabels";
import { StrategySection } from "../components/Strategy";
import { Button, Card, Chip, ErrorNote, Field, NumberInput, Spinner } from "../components/ui";
import StrategyGallery from "../components/StrategyGallery";
import { bsPrice } from "../lib/bs";
import { TEMPLATES, templateByName } from "../lib/templates";
import { daysTo, futExpiryCovering, futGap, legAction, legName } from "../lib/format";

/** `expiry` overrides the page expiry for this row (futures, next-expiry hedges). A future (right "F") has no strike. */
interface Row { id: number; side: "BUY" | "SELL"; right: Right; strike: number; lots: number; premium: number | null; manual?: boolean; expiry?: string }

function nextTuesday(): string {
  const d = new Date();
  const add = (2 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + add);
  return d.toISOString().slice(0, 10);
}

let nextId = 1;

interface SState { rows: Row[]; spot: number; expiry: string; lot: number; step: number; iv: number; down: number; up: number; target: number | null; maxLots: number }
const rowLeg = (r: Row) => ({ strike: r.right === "F" ? 0 : r.strike, right: r.right, lots: r.side === "BUY" ? r.lots : -r.lots, expiry: r.expiry ?? "" });
const rowKey = (r: Row, exp: string) => `${r.expiry ?? exp}|${r.right === "F" ? 0 : r.strike}|${r.right}`;
const toApiLeg = (r: Row, exp: string, iv: number) => ({ expiry: r.expiry ?? exp, strike: r.right === "F" ? 0 : r.strike, right: r.right, lots: r.side === "BUY" ? r.lots : -r.lots, entry_price: r.premium, iv: r.right === "F" ? null : iv / 100 });
const fetchS = (st: SState) => {
  const names = new Set<string>();
  if (!st.rows.length || st.rows.some((r) => r.premium === null || names.has(rowKey(r, st.expiry)) || !names.add(rowKey(r, st.expiry)))) return Promise.resolve(null);
  return api.analyzeStatic({
    legs: st.rows.map((r) => toApiLeg(r, st.expiry, st.iv)),
    reference_spot: st.spot, lot_size: st.lot, down_pct: st.down, up_pct: st.up, target_profit: st.target, max_lots_per_strike: st.maxLots, light: true,
  }).then(summaryOf);
};
const describeS = (a: SState | null, b: SState) => {
  if (a === null) return "Original: starting point";
  const parts = describeLegs(a.rows.map(rowLeg), b.rows.map(rowLeg));
  const prem = b.rows.filter((r) => { const o = a.rows.find((x) => rowKey(x, a.expiry) === rowKey(r, b.expiry)); return o && o.premium !== r.premium; });
  if (prem.length) parts.push(`Price changed on ${prem.map((r) => `${legName(r)}`).join(", ")}`);
  return joinLabel([...parts, ...describeParams([["Spot", a.spot, b.spot], ["Expiry", a.expiry, b.expiry], ["Lot size", a.lot, b.lot], ["IV", a.iv, b.iv],
    ["Range down", a.down, b.down], ["Range up", a.up, b.up], ["Target", a.target, b.target], ["Max lots", a.maxLots, b.maxLots]])]);
};

/** Static strategy builder: type strikes and premiums yourself. Works with no market connection. */
export default function StaticBuilder() {
  const { status, capital, setCapital } = useApp();
  const [spot, setSpot] = useState<number>(Math.round(status?.spot ?? 26000));
  const [expiry, setExpiry] = useState(nextTuesday());
  const [lot, setLot] = useState(65);
  const [step, setStep] = useState(50);
  const [iv, setIv] = useState(13);
  const [down, setDown] = useState(-2);
  const [up, setUp] = useState(2);
  const [target, setTarget] = useState<number | null>(null);
  const [maxLots, setMaxLots] = useState(3);
  const [rows, setRows] = useState<Row[]>([]);
  const [a, setA] = useState<Analysis | null>(null);
  const [aKey, setAKey] = useState("");
  const [tick, setTick] = useState(0);
  const force = useRef(false);
  const [okAt, setOkAt] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ver = useVersions<SState>("qd_versions_static", fetchS);

  const atm = Math.round(spot / step) * step;
  const T = Math.max(daysTo(expiry), 0.01) / 365;
  const futExp = futExpiryCovering(expiry);
  // Futures: index plus the default futures gap model (same as the engine); options: Black-Scholes.
  const model = (k: number, r: Right, exp?: string) => {
    const t = Math.max(daysTo(exp ?? (r === "F" ? futExp : expiry)), 0.01) / 365;
    if (r === "F") return Math.round((spot + futGap(exp ?? futExp)) * 20) / 20;
    return Math.max(0.05, Math.round(bsPrice(spot, k, exp ? t : T, 0.065, iv / 100, r) * 20) / 20);
  };

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch, manual: true } : r)));
  const addRow = () => { ver.setNote("Manual leg added"); setRows((rs) => [...rs, { id: nextId++, side: "SELL", right: "C", strike: atm, lots: 1, premium: null, manual: true }]); };
  const template = (name: string) => {
    const t = templateByName(name);
    if (!t) return;
    // Weekly expiries are Tuesdays, so the Nth upcoming one is N-1 weeks after the next Tuesday.
    let exp = expiry;
    if (t.expiryIndex !== undefined) {
      const d = new Date(nextTuesday() + "T00:00:00");
      d.setDate(d.getDate() + 7 * t.expiryIndex);
      exp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      setExpiry(exp);
    }
    const fx = futExpiryCovering(exp);
    setRows(t.legs.map(([o, r, side, n]) => (r === "F"
      ? { id: nextId++, side, right: r, strike: 0, lots: n ?? 1, premium: Math.round((spot + futGap(fx)) * 20) / 20, expiry: fx }
      : { id: nextId++, side, right: r, strike: atm + o * step, lots: n ?? 1, premium: null })));
  };
  const fillModel = (onlyEmpty: boolean) => setRows((rs) => rs.map((r) => (onlyEmpty && r.premium !== null ? r : { ...r, premium: model(r.strike, r.right, r.expiry) })));
  const addFuture = (side: "BUY" | "SELL") => { ver.setNote(`${side} 1 lot future`); setRows((rs) => [...rs, { id: nextId++, side, right: "F", strike: 0, lots: 1, premium: model(0, "F", futExp), manual: true, expiry: futExp }]); };
  const applyAdd = (n: { expiry: string; strike: number; right: Right; lots: number; price: number | null }) => setRows((rs) => {
    const exp = n.expiry === expiry ? undefined : n.expiry;
    const i = rs.findIndex((r) => rowKey(r, expiry) === rowKey({ ...r, expiry: exp, strike: n.strike, right: n.right }, expiry));
    if (i >= 0) {
      const cur = rs[i], net = (cur.side === "BUY" ? cur.lots : -cur.lots) + n.lots;
      if (net === 0) return rs.filter((_, j) => j !== i);
      return rs.map((r, j) => (j === i ? { ...r, side: net > 0 ? "BUY" : "SELL", lots: Math.abs(net), manual: true } : r));
    }
    return [...rs, { id: nextId++, side: n.lots > 0 ? "BUY" : "SELL", right: n.right, strike: n.right === "F" ? 0 : n.strike, lots: Math.abs(n.lots), premium: n.price, expiry: exp, manual: true }];
  });

  const originalItem = ver.items.find((v) => v.original) ?? null;
  const isOriginalShown = originalItem !== null && ver.currentId === originalItem.id;
  const ready = rows.length > 0 && rows.every((r) => r.premium !== null && r.premium >= 0 && r.lots > 0 && (r.right === "F" || r.strike > 0));
  const dupes = useMemo(() => {
    const seen = new Set<string>();
    return rows.some((r) => { const k = rowKey(r, expiry); if (seen.has(k)) return true; seen.add(k); return false; });
  }, [rows, expiry]);

  // continue from the last shown state after a reload
  useEffect(() => {
    const st = ver.current?.state;
    if (st) { setRows(st.rows); setSpot(st.spot); setExpiry(st.expiry); setLot(st.lot); setStep(st.step); setIv(st.iv); setDown(st.down); setUp(st.up); setTarget(st.target); setMaxLots(st.maxLots); nextId = Math.max(nextId, ...st.rows.map((r) => r.id + 1)); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const sstate: SState = { rows, spot, expiry, lot, step, iv, down, up, target, maxLots };
  useEffect(() => {
    if (!rows.length && !ver.items.length) return;
    const t = setTimeout(() => ver.commit(sstate, describeS), 600);
    return () => clearTimeout(t);
  }, [JSON.stringify(sstate)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!a || !aKey) return;
    ver.annotate(summaryOf(a), aKey);
  }, [a, aKey, ver.items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = (id: number) => {
    const st = ver.restore(id);
    if (!st) return;
    setRows(st.rows); setSpot(st.spot); setExpiry(st.expiry); setLot(st.lot); setStep(st.step); setIv(st.iv); setDown(st.down); setUp(st.up); setTarget(st.target); setMaxLots(st.maxLots);
  };

  useEffect(() => {
    if (!ready || dupes) { setA(null); return; }
    let cancel = false;
    setBusy(true);
    const t = setTimeout(() => {
      api.analyzeStatic({
        legs: rows.map((r) => toApiLeg(r, expiry, iv)),
        reference_spot: spot, lot_size: lot, down_pct: down, up_pct: up, target_profit: target, max_lots_per_strike: maxLots,
      }).then((x) => { if (!cancel) { setA(x); setAKey(JSON.stringify({ rows, spot, expiry, lot, step, iv, down, up, target, maxLots })); setOkAt(Date.now()); setErr(null); } })
        .catch((e) => !cancel && setErr(String(e.message)))
        .finally(() => !cancel && setBusy(false));
    }, force.current ? 0 : 350);
    force.current = false;
    return () => { cancel = true; clearTimeout(t); };
  }, [JSON.stringify(rows), spot, expiry, lot, down, up, target, maxLots, iv, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-5">
      <Card title="Setup" right={<div className="flex flex-wrap justify-end gap-2">
        {originalItem && <Button onClick={() => restore(originalItem.id)} disabled={isOriginalShown} title="Load the strategy as it was when you started, without your changes">↺ Reset to original</Button>}
        <Button kind="primary" onClick={() => { force.current = true; setTick((t) => t + 1); }} disabled={!rows.length} title="Re-run every section for the strategy as it is now">{busy ? <><Spinner /> Recalculating</> : "⟳ Recalculate"}</Button>
      </div>}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <Field label="NIFTY spot"><NumberInput value={spot} step={step} onChange={(v) => setSpot(v ?? 0)} /></Field>
          <Field label="Expiry"><input type="date" className="num h-9 rounded-[8px] px-2 text-sm" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
          <Field label="Lot size"><NumberInput value={lot} onChange={(v) => setLot(Math.max(1, v ?? 1))} /></Field>
          <Field label="Strike step"><NumberInput value={step} onChange={(v) => setStep(Math.max(1, v ?? 50))} /></Field>
          <Field label="Range down"><NumberInput value={down} step={0.25} suffix="%" onChange={(v) => setDown(Math.min(0, v ?? 0))} /></Field>
          <Field label="Range up"><NumberInput value={up} step={0.25} suffix="%" onChange={(v) => setUp(Math.max(0, v ?? 0))} /></Field>
          <Field label="Target profit"><NumberInput value={target} prefix="₹" step={1000} allowEmpty onChange={setTarget} /></Field>
          <Field label="Max lots / strike"><NumberInput value={maxLots} onChange={(v) => setMaxLots(Math.max(1, v ?? 1))} /></Field>
          <Field label="Trading capital"><NumberInput value={capital} prefix="₹" step={50000} allowEmpty onChange={setCapital} /></Field>
        </div>

        <div className={`mt-4 flex flex-wrap items-center gap-2 ${rows.length === 0 ? "hidden" : ""}`}>
          <span className="text-[13px] font-medium text-[var(--ink-3)]">Start from:</span>
          {TEMPLATES.map((t) => (
            <Chip key={t.name} onClick={() => template(t.name)} title={t.hint}>{t.name}</Chip>
          ))}
        </div>

        {rows.length === 0 && (
          <div className="mt-5">
            <StrategyGallery onPick={template} title="Pick a starting point, or add your own legs" />
          </div>
        )}
        <div className="mt-4"><AllLegsLots lots={rows.map((r) => r.lots)} maxLots={maxLots} onStep={(d) => {
          ver.setNote(`All legs ${d > 0 ? "+" : "−"}1 lot`);
          setRows((rs) => rs.map((r) => ({ ...r, lots: Math.min(maxLots, Math.max(1, r.lots + d)), manual: true })));
        }} /></div>
        <div className={`overflow-x-auto ${rows.length === 0 ? "hidden" : ""}`}>
          <div className="tbl-wrap"><table className="tbl">
            <thead>
              <tr><th>Buy / Sell</th><th>Type</th><th>Strike</th><th>Expiry</th><th>Lots</th><th>Price (₹ per unit)</th><th>Model estimate</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} >
                  <td>
                    {r.manual && <span className="mb-1 block w-fit rounded-full bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] px-2 py-0.5 text-[12px] font-semibold text-[var(--warn-ink)]" title="Added or changed by you">Manual</span>}
                    <button onClick={() => update(r.id, { side: r.side === "BUY" ? "SELL" : "BUY" })} title="Click to flip buy / sell"
                      className={`h-[26px] w-11 rounded-[6px] text-[12px] font-bold ${r.side === "BUY" ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : "bg-[var(--bad-soft)] text-[var(--bad-ink)]"}`}>{r.side}</button>
                  </td>
                  <td>
                    <select className="h-8 rounded-[8px] px-2 text-[14px]" value={r.right} aria-label="Call, put or future"
                      onChange={(e) => { const v = e.target.value as Right; update(r.id, v === "F" ? { right: v, expiry: r.expiry ?? futExp, premium: model(0, "F", r.expiry ?? futExp) } : { right: v, premium: r.right === "F" ? null : r.premium }); }}>
                      <option value="C">CE (call)</option><option value="P">PE (put)</option><option value="F">FUT (index future)</option>
                    </select>
                  </td>
                  <td>
                    {r.right === "F" ? <span className="text-[14px] text-[var(--ink-2)]" title="A future has no strike: its P&L is (index at expiry minus your price) x quantity">No strike</span> :
                    <div className="flex items-center gap-1">
                      <button className="h-8 w-8 rounded-[8px] border border-[var(--line)] hover:bg-[var(--hover)]" onClick={() => update(r.id, { strike: r.strike - step, premium: null })}>−</button>
                      <input className="num h-8 w-24 rounded-[8px] px-2 text-[14px] font-semibold" value={r.strike} onChange={(e) => update(r.id, { strike: Number(e.target.value) || 0 })} />
                      <button className="h-8 w-8 rounded-[8px] border border-[var(--line)] hover:bg-[var(--hover)]" onClick={() => update(r.id, { strike: r.strike + step, premium: null })}>+</button>
                    </div>}
                  </td>
                  <td>
                    <input type="date" aria-label="Expiry for this leg" title={r.expiry ? "This leg has its own expiry" : "Uses the expiry above"}
                      className={`num h-8 rounded-[8px] px-2 text-[14px] ${r.expiry && r.expiry !== expiry ? "font-semibold" : "text-[var(--ink-3)]"}`}
                      value={r.expiry ?? expiry} onChange={(e) => update(r.id, { expiry: e.target.value === expiry ? undefined : e.target.value })} />
                  </td>
                  <td><input type="number" min={1} max={maxLots} className="num h-8 w-16 rounded-[8px] px-2 text-[14px]" value={r.lots} onChange={(e) => update(r.id, { lots: Math.min(maxLots, Math.max(1, Number(e.target.value) || 1)) })} /></td>
                  <td><input type="number" step={0.05} min={0} placeholder="enter" className={`num h-8 w-28 rounded-[8px] px-2 text-right text-[14px] ${r.premium === null ? "border-[var(--warn)]" : ""}`} value={r.premium ?? ""} onChange={(e) => update(r.id, { premium: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                  <td className="text-[var(--ink-3)]">
                    <button className="underline decoration-dotted" title="Use the Black-Scholes estimate" onClick={() => update(r.id, { premium: model(r.strike, r.right, r.expiry) })}>₹{model(r.strike, r.right, r.expiry).toFixed(2)}</button>
                  </td>
                  <td className="text-right"><button aria-label="Remove leg" className="size-8 rounded-[8px] text-[var(--ink-3)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad-ink)]" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={addRow}>+ Add leg</Button>
          <Button onClick={() => addFuture("BUY")} title={`Buy 1 lot of the ${futExp} index future at its fair value (edit the price)`}>+ Buy future</Button>
          <Button onClick={() => addFuture("SELL")} title={`Sell 1 lot of the ${futExp} index future at its fair value (edit the price)`}>+ Sell future</Button>
          <Button onClick={() => fillModel(true)} disabled={!rows.length}>Fill empty premiums with model</Button>
          <label className="flex items-center gap-2 text-[13px] text-[var(--ink-3)]">IV for estimates <NumberInput className="w-24" value={iv} suffix="%" onChange={(v) => setIv(v ?? 13)} /></label>
          {rows.length > 0 && <Button kind="ghost" onClick={() => setRows([])}>Clear</Button>}
          {busy && <Spinner />}
        </div>
        <p className="mt-2 text-[12.5px] text-[var(--ink-3)]">Premium = the price per unit you expect to get (sell) or pay (buy). Model estimates use Black-Scholes with the IV above; they are not market prices. Each strike + type can appear once per expiry. A future (FUT) is one lot of the index future: its price is the futures price, its model estimate is the index plus the expected futures gap (about 200 points just after the last monthly expiry, falling to 25 in the final week, 0 on expiry).</p>
        {dupes && <div className="mt-2"><ErrorNote>The same instrument appears twice. Combine them into one leg.</ErrorNote></div>}
        {err && <div className="mt-2"><ErrorNote>{err}</ErrorNote></div>}
        {a && okAt && !busy && <div className="mt-2 text-xs text-[var(--good-ink)]">✓ All sections are up to date for the legs above ({new Date(okAt).toLocaleTimeString("en-IN")}){rows.some((r) => r.manual) ? ` · ${rows.filter((r) => r.manual).length} manual leg${rows.filter((r) => r.manual).length > 1 ? "s" : ""}` : ""}</div>}
        {!ready && rows.length > 0 && !dupes && <p className="mt-2 text-sm text-[var(--warn-ink)]">Enter a premium for every leg to see the payoff.</p>}
      </Card>

      <VersionHistory items={ver.items} currentId={ver.currentId} onRestore={restore} onClear={ver.clear}
        describe={(st: SState) => `${st.rows.length} legs · spot ${st.spot} · ${st.down}% … +${st.up}% · target ${st.target ?? "none"}`} />
      {a && (
        <StrategySection
          key={tick} a={a} title="Your static strategy" lotSize={lot}
          onMap={(add, title) => { ver.setNote(`Suggestion: ${title ?? "added legs"}`); add.forEach((n) => applyAdd(n)); }}
          onApplyHedge={(h) => { ver.setNote(`Add hedge: ${legAction(h)}`); applyAdd(h); }}
        />
      )}
    </div>
  );
}
