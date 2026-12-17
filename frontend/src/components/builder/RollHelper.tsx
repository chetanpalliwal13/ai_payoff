import { useEffect, useMemo, useState } from "react";
import { ArrowsClockwise } from "@phosphor-icons/react";
import type { Analysis, LegIn, PricedLeg } from "../../api";
import { inr, legAction, shortDate } from "../../lib/format";
import { Button, NumberInput, Pill, Spinner } from "../ui";

const liveOf = (p?: PricedLeg) => (!p ? null : p.quote_bid && p.quote_ask ? (p.quote_bid + p.quote_ask) / 2 : p.quote_ltp ?? null);

interface ShortRow { leg: LegIn; entry: number | null; now: number | null; decay: number | null; next: string | undefined }

/**
 * Roll helper for short options: once a short call or put has lost a set share of its value, suggest selling the
 * same strike in the next expiry (and, for puts, one more put a strike lower), and show the payoff with those legs.
 * Decay is measured from the price typed in the leg's price box (your fill); without one there is nothing to measure.
 */
export default function RollHelper({ legs, a, expiries, step, preview, onAdd }: {
  legs: LegIn[]; a: Analysis; expiries: string[]; step: number;
  preview: (legs: LegIn[]) => Promise<Analysis>; onAdd: (legs: LegIn[]) => void;
}) {
  const [threshold, setThreshold] = useState<number | null>(60);
  const [after, setAfter] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const rows: ShortRow[] = useMemo(() => legs.filter((l) => !l.off && l.right !== "F" && l.lots < 0).map((l) => {
    const p = a.priced_legs?.find((x) => x.expiry === l.expiry && x.strike === l.strike && x.right === l.right);
    const entry = l.price ?? null, now = liveOf(p);
    const i = expiries.indexOf(l.expiry);
    return { leg: l, entry, now, decay: entry && now !== null ? 1 - now / entry : null, next: i >= 0 ? expiries[i + 1] : undefined };
  }), [legs, a, expiries]);

  const th = (threshold ?? 60) / 100;
  const ready = rows.filter((r) => r.decay !== null && r.decay >= th && r.next);
  const adds: LegIn[] = useMemo(() => {
    const out: LegIn[] = [];
    const put = (l: LegIn) => { const i = out.findIndex((o) => o.expiry === l.expiry && o.strike === l.strike && o.right === l.right); if (i < 0) out.push(l); else out[i] = { ...out[i], lots: out[i].lots + l.lots }; };
    for (const r of ready) put({ expiry: r.next as string, strike: r.leg.strike, right: r.leg.right, lots: r.leg.lots });
    const puts = ready.filter((r) => r.leg.right === "P");
    if (puts.length) {
      const low = puts.reduce((b, r) => (r.leg.strike < b.leg.strike ? r : b));
      put({ expiry: low.next as string, strike: low.leg.strike - step, right: "P", lots: -1 });
    }
    return out;
  }, [ready.map((r) => `${r.leg.expiry}${r.leg.strike}${r.leg.right}`).join(), step]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!adds.length) { setAfter(null); return; }
    let live = true;
    setBusy(true); setErr(null);
    preview([...legs.filter((l) => !l.off), ...adds])
      .then((x) => live && setAfter(x)).catch((e) => live && setErr(String(e.message ?? e))).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [JSON.stringify(adds), JSON.stringify(legs)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows.length) return null;
  const noEntry = rows.some((r) => r.entry === null);
  const fmtMax = (x: Analysis, side: "p" | "l") => side === "p"
    ? (x.max_profit_unlimited ? "Unlimited" : inr(x.max_profit))
    : (x.max_loss_unlimited || x.max_loss === null ? "Unlimited" : inr(-Math.abs(x.max_loss)));
  const be = (x: Analysis) => x.breakevens.map((b) => b.level.toLocaleString("en-IN", { maximumFractionDigits: 0 }));

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[18px] text-[var(--accent)]"><ArrowsClockwise weight="bold" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold">Roll short options to the next expiry</h2>
          <p className="text-[13px] text-[var(--ink-3)]">When a short option has lost enough value, sell the same strike in the next expiry. Puts also get one more sell a strike lower.</p>
        </div>
        <label className="flex items-center gap-2 text-[13px] font-medium">Roll when value has fallen by
          <NumberInput value={threshold} onChange={setThreshold} min={10} max={95} step={5} suffix="%" className="w-24" />
        </label>
      </div>
      {noEntry && <p className="mb-2 rounded-[8px] bg-[var(--sunken)] px-3 py-2 text-[13px] text-[var(--warn-ink)]">Type your fill price in the price box of each short leg above. Decay is measured from that price, and legs without one are not checked.</p>}
      <div className="overflow-x-auto">
        <table className="tbl-premium w-full text-[13.5px] [&_td]:px-2.5 [&_td]:py-1.5">
          <thead><tr className="text-right"><th className="text-left">Short leg</th><th>Your price</th><th>Now</th><th>Lost</th><th className="text-left">Status</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const ok = r.decay !== null && r.decay >= th;
              return (
                <tr key={`${r.leg.expiry}${r.leg.strike}${r.leg.right}`} className="text-right num">
                  <td className="text-left">{legAction(r.leg)}</td>
                  <td>{r.entry?.toFixed(2) ?? "Not set"}</td>
                  <td>{r.now?.toFixed(2) ?? "—"}</td>
                  <td>{r.decay === null ? "—" : `${Math.round(r.decay * 100)}%`}</td>
                  <td className="text-left">{!r.next ? <Pill>No later expiry listed</Pill> : ok ? <Pill tone="accent">Ready to roll</Pill> : <Pill>Not yet</Pill>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {adds.length > 0 && (
        <div className="mt-4 rounded-[10px] bg-[var(--sunken)] px-3.5 py-3">
          <div className="text-[13.5px] font-semibold">Suggested roll</div>
          <ul className="mt-1 text-[13.5px]">{adds.map((l) => <li key={`${l.expiry}${l.strike}${l.right}`}>{legAction(l)}, {shortDate(l.expiry)}</li>)}</ul>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {busy && !after ? <span className="flex items-center gap-2 text-[13px] text-[var(--ink-3)]"><Spinner /> Pricing the roll</span> : after && ([
              ["Max profit", fmtMax(a, "p"), fmtMax(after, "p")],
              ["Max loss", fmtMax(a, "l"), fmtMax(after, "l")],
            ] as const).map(([k, b, n]) => (
              <div key={k}><div className="text-[12.5px] font-semibold text-[var(--ink-2)]">{k}</div>
                <div className="num text-[13px]"><span className="text-[var(--ink-3)]">{b}</span> to <b>{n}</b></div></div>
            ))}
            {after && (
              <div><div className="text-[12.5px] font-semibold text-[var(--ink-2)]">Breakevens after roll</div>
                <div className="num text-[13px]">{be(after).length ? be(after).map((x) => <div key={x}>{x}</div>) : "None"}</div></div>
            )}
          </div>
          {err && <p className="mt-2 text-[13px] text-[var(--bad-ink)]">{err}</p>}
          <p className="mt-2 text-[12.5px] text-[var(--ink-3)]">More short options add margin and can make losses bigger on a sharp move. Check the max loss before you add them.</p>
          <div className="mt-3"><Button kind="primary" onClick={() => onAdd(adds)} disabled={busy}>Add these legs to the strategy</Button></div>
        </div>
      )}
    </div>
  );
}
