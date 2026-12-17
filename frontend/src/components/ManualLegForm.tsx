import { useState } from "react";
import type { LegIn, Right } from "../api";
import { fmtDate } from "../lib/format";
import { Button, NumberInput } from "./ui";
import { cn } from "@/lib/utils";

/** Add one leg by hand: Buy/Sell, CE/PE/FUT, expiry, strike, lots and (optional) your own price. */
export default function ManualLegForm({ expiries, defaultExpiry, defaultStrike, step = 50, maxLots, existing, onAdd, futureExpiries = [] }: {
  expiries: string[]; defaultExpiry: string | null; defaultStrike: number | null; step?: number; maxLots: number;
  existing: LegIn[]; onAdd: (leg: LegIn) => void; futureExpiries?: string[];
}) {
  const [side, setSide] = useState<1 | -1>(-1);
  const [right, setRight] = useState<Right>("C");
  const [exp, setExp] = useState<string | null>(null);
  const [strike, setStrike] = useState<number | null>(null);
  const [lots, setLots] = useState<number | null>(1);
  const [price, setPrice] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const fut = right === "F";
  const expList = fut ? futureExpiries : expiries;
  const e = (exp && expList.includes(exp) ? exp : null) ?? (fut ? futureExpiries[0] : defaultExpiry ?? expiries[0]) ?? "";
  const k = fut ? 0 : strike ?? defaultStrike ?? 0;

  const submit = () => {
    const n = Math.round(lots ?? 0);
    if (!e) return setMsg("Pick an expiry.");
    if (!fut && (!k || k <= 0)) return setMsg("Enter a strike.");
    if (n < 1) return setMsg("Lots must be at least 1.");
    if (n > maxLots) return setMsg(`Max ${maxLots} lots per strike (change the limit below).`);
    if (existing.some((l) => l.expiry === e && l.right === right && (fut || l.strike === k))) {
      return setMsg(`${fut ? "This future" : `${k} ${right}E`} ${e} is already in the strategy. Change its lots in the list above.`);
    }
    onAdd({ expiry: e, strike: k, right, lots: side * n, price });
    setMsg(null);
  };

  return (
    <div className="mt-4 rounded-md bg-[var(--surface-2)] p-4">
      <div className="t-title mb-3">Add your own leg</div>
      <div className="flex flex-wrap items-end gap-2">
        <button onClick={() => setSide((s) => (s === 1 ? -1 : 1))} title="Flip buy / sell"
          className={cn("h-10 w-16 rounded-lg text-[13px] font-semibold transition-colors", side > 0 ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--bad-fill)] text-[var(--bad-ink)]")}>{side > 0 ? "Buy" : "Sell"}</button>
        <select className="h-10 rounded-lg bg-[var(--surface)] px-2 text-sm" value={right} onChange={(ev) => setRight(ev.target.value as Right)} aria-label="Call, put or future">
          <option value="C">CE (call)</option><option value="P">PE (put)</option>
          {futureExpiries.length > 0 && <option value="F">FUT (index future)</option>}
        </select>
        <select className="h-10 rounded-lg bg-[var(--surface)] px-2 text-sm" value={e} onChange={(ev) => setExp(ev.target.value)} aria-label="Expiry">
          {expList.map((x) => <option key={x} value={x}>{fmtDate(x)}</option>)}
        </select>
        {!fut && <label className="t-caption">Strike
          <NumberInput className="w-32" value={k || null} step={step} onChange={(v) => setStrike(v)} />
        </label>}
        <label className="t-caption">Lots
          <NumberInput className="w-20" value={lots} min={1} max={maxLots} onChange={setLots} />
        </label>
        <label className="t-caption">Price (optional)
          <NumberInput className="w-28" value={price} prefix="₹" step={0.05} allowEmpty placeholder="auto" onChange={setPrice} />
        </label>
        <Button kind="primary" onClick={submit}>Add leg</Button>
      </div>
      {msg && <p className="t-small mt-2 text-[var(--bad-ink)]">{msg}</p>}
      <p className="t-caption mt-3">Leave the price empty to use the live bid/ask (or a model price if the strike is not in the loaded chain). You can also click bid/ask prices in the option chain. A future (FUT) has no strike: its price is the futures price and one lot is the index lot size.</p>
    </div>
  );
}
