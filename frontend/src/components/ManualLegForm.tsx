import { useState } from "react";
import type { LegIn, Right } from "../api";
import { fmtDate } from "../lib/format";
import { Button, NumberInput } from "./ui";

/** Add one leg by hand: Buy/Sell, CE/PE, expiry, strike, lots and (optional) your own price. */
export default function ManualLegForm({ expiries, defaultExpiry, defaultStrike, step = 50, maxLots, existing, onAdd }: {
  expiries: string[]; defaultExpiry: string | null; defaultStrike: number | null; step?: number; maxLots: number;
  existing: LegIn[]; onAdd: (leg: LegIn) => void;
}) {
  const [side, setSide] = useState<1 | -1>(-1);
  const [right, setRight] = useState<Right>("C");
  const [exp, setExp] = useState<string | null>(null);
  const [strike, setStrike] = useState<number | null>(null);
  const [lots, setLots] = useState<number | null>(1);
  const [price, setPrice] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const e = exp ?? defaultExpiry ?? expiries[0] ?? "";
  const k = strike ?? defaultStrike ?? 0;

  const submit = () => {
    const n = Math.round(lots ?? 0);
    if (!e) return setMsg("Pick an expiry.");
    if (!k || k <= 0) return setMsg("Enter a strike.");
    if (n < 1) return setMsg("Lots must be at least 1.");
    if (n > maxLots) return setMsg(`Max ${maxLots} lots per strike (change the limit below).`);
    if (existing.some((l) => l.expiry === e && l.strike === k && l.right === right)) {
      return setMsg(`${k} ${right}E ${e} is already in the strategy. Change its lots in the list above.`);
    }
    onAdd({ expiry: e, strike: k, right, lots: side * n, price });
    setMsg(null);
  };

  return (
    <div className="mt-3 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent-soft)] p-3">
      <div className="mb-2 text-sm font-semibold">+ Add your own leg</div>
      <div className="flex flex-wrap items-end gap-2">
        <button onClick={() => setSide((s) => (s === 1 ? -1 : 1))} title="Flip buy / sell"
          className={`h-9 w-16 rounded-lg text-sm font-bold ${side > 0 ? "bg-[var(--accent)] text-white" : "bg-[var(--ink)] text-[var(--surface)]"}`}>{side > 0 ? "BUY" : "SELL"}</button>
        <select className="h-9 px-2 text-sm" value={right} onChange={(ev) => setRight(ev.target.value as Right)} aria-label="Call or put">
          <option value="C">CE (call)</option><option value="P">PE (put)</option>
        </select>
        <select className="h-9 px-2 text-sm" value={e} onChange={(ev) => setExp(ev.target.value)} aria-label="Expiry">
          {expiries.map((x) => <option key={x} value={x}>{fmtDate(x)}</option>)}
        </select>
        <label className="text-xs text-[var(--ink-2)]">Strike
          <NumberInput className="w-32" value={k || null} step={step} onChange={(v) => setStrike(v)} />
        </label>
        <label className="text-xs text-[var(--ink-2)]">Lots
          <NumberInput className="w-20" value={lots} min={1} max={maxLots} onChange={setLots} />
        </label>
        <label className="text-xs text-[var(--ink-2)]">Price (optional)
          <NumberInput className="w-28" value={price} prefix="₹" step={0.05} allowEmpty placeholder="auto" onChange={setPrice} />
        </label>
        <Button kind="primary" onClick={submit}>Add leg</Button>
      </div>
      {msg && <p className="mt-2 text-sm text-[var(--bad-ink)]">{msg}</p>}
      <p className="mt-2 text-xs text-[var(--ink-2)]">Leave the price empty to use the live bid/ask (or a model price if the strike is not in the loaded chain). You can also click bid/ask prices in the option chain.</p>
    </div>
  );
}
