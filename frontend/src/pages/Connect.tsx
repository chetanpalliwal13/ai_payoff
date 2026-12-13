import { Fragment, useEffect, useState, type ReactNode } from "react";
import { ChevronRight, Laptop, Lock, Tag } from "lucide-react";
import { api, type CostConfig } from "../api";
import { useApp } from "../App";
import { Button, Card, DataBadge, ErrorNote, Field, NumberInput, Pill, Segmented, Spinner } from "../components/ui";
import { ago, lvl } from "../lib/format";

type Src = "ibkr" | "mock" | "replay" | "angelone";
type AuditRow = { at: string; event: string; detail: Record<string, unknown> };

/** "Today 9:31 am", "Yesterday 4:05 pm" or "7 Dec 1:17 pm". */
function when(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)/i, (m) => ` ${m.trim().toLowerCase()}`);
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - that.getTime()) / 86400000);
  if (diff === 0) return `Today ${time}`;
  if (diff === 1) return `Yesterday ${time}`;
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${time}`;
}

const titleCase = (s: string) => s.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;

/** Human summary from the audit JSON when known fields exist, else the first 80 characters. */
function summarize(detail: Record<string, unknown>): string {
  const d = detail ?? {};
  const parts: string[] = [];
  const sym = (d.underlying ?? d.symbol) as string | undefined;
  if (typeof sym === "string") parts.push(sym);
  if (typeof d.name === "string") parts.push(d.name);
  if (typeof d.adapter === "string") parts.push(d.adapter.toUpperCase());
  if (typeof d.down_pct === "number" && typeof d.up_pct === "number") parts.push(`${signed(d.down_pct)} to ${signed(d.up_pct)}`);
  if (typeof d.target_profit === "number") parts.push(`target ₹${d.target_profit.toLocaleString("en-IN")}`);
  if (typeof d.bars === "number") parts.push(`${d.bars} bars`);
  if (typeof d.chains === "number") parts.push(`${d.chains} expiries`);
  if (typeof d.legs === "number") parts.push(`${d.legs} legs`);
  else if (Array.isArray(d.legs)) parts.push(`${d.legs.length} legs`);
  if (parts.length) return parts.join(" · ");
  const raw = JSON.stringify(d);
  return raw.length > 80 ? `${raw.slice(0, 80)}…` : raw;
}

const SOURCES: { id: Src; name: string; line: string; disabled?: boolean }[] = [
  { id: "ibkr", name: "IBKR TWS", line: "Your own TWS, read-only" },
  { id: "mock", name: "Mock (testing)", line: "Synthetic prices" },
  { id: "replay", name: "Replay", line: "Recorded snapshot" },
  { id: "angelone", name: "Angel One", line: "Coming soon", disabled: true },
];

function Section({ title, desc, children, last }: { title: string; desc?: ReactNode; children?: ReactNode; last?: boolean }) {
  return (
    <section className={`grid gap-4 py-6 md:grid-cols-[260px_1fr] md:gap-8 ${last ? "" : "border-b border-[var(--line-soft)]"}`}>
      <div>
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {desc && <p className="mt-1 text-[13px] text-[var(--ink-3)]">{desc}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function Connect() {
  const { status } = useApp();
  const [src, setSrc] = useState<Src>("ibkr");
  const [host, setHost] = useState("127.0.0.1");
  const [port, setPort] = useState(7497);
  const [clientId, setClientId] = useState(17);
  const [mdt, setMdt] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [costs, setCosts] = useState<CostConfig | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [shown, setShown] = useState(10);
  const [openRow, setOpenRow] = useState<number | null>(null);

  useEffect(() => { api.costs().then(setCosts); api.audit().then(setAudit).catch(() => {}); }, []);
  useEffect(() => { if (status?.adapter) setSrc(status.adapter as Src); }, [status?.adapter]);

  const connect = async () => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const st = await api.connect(src === "ibkr" ? { adapter: src, ibkr_host: host, ibkr_port: port, ibkr_client_id: clientId, ibkr_market_data_type: mdt } : { adapter: src });
      if (st.connected) setMsg(st.message); else setErr(st.message);
      api.audit().then(setAudit);
    } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(false); }
  };
  const setC = <K extends keyof CostConfig>(k: K, v: CostConfig[K]) => setCosts((c) => (c ? { ...c, [k]: v } : c));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">Data &amp; costs</h1>
        <p className="text-[14px] text-[var(--ink-3)]">Where prices come from, and the charges used in every payoff.</p>
      </div>

      <Card bodyClassName="px-5 py-0">
        <Section title="Market data source" desc="Pick where option prices come from. You can switch any time.">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="radiogroup" aria-label="Market data source">
              {SOURCES.map((s) => {
                const sel = src === s.id;
                const live = status?.adapter === s.id && status.connected;
                return (
                  <button key={s.id} type="button" role="radio" aria-checked={sel} disabled={s.disabled} onClick={() => setSrc(s.id)}
                    className={`rounded-[12px] border bg-[var(--surface)] p-3 text-left transition-colors ${s.disabled ? "cursor-not-allowed opacity-55" : "hover:bg-[var(--hover)]"} ${sel ? "border-[var(--accent)] ring-[3px] ring-[var(--accent-soft)]" : "border-[var(--line)]"}`}>
                    <div className="text-[14px] font-semibold">{s.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[var(--ink-3)]">
                      {live && <span className="inline-block size-1.5 rounded-full bg-[var(--good)]" />}
                      {live ? "Connected" : s.line}
                    </div>
                  </button>
                );
              })}
            </div>

            {src === "ibkr" && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="Host"><input className="h-9 rounded-[8px] px-2 text-sm" value={host} onChange={(e) => setHost(e.target.value)} /></Field>
                  <Field label="Port" hint="7497 paper · 7496 live"><NumberInput value={port} onChange={(v) => setPort(v ?? 7497)} /></Field>
                  <Field label="Client ID" hint="unique per API app"><NumberInput value={clientId} onChange={(v) => setClientId(v ?? 17)} /></Field>
                  <Field label="Data type">
                    <select className="h-9 rounded-[8px] px-2 text-sm" value={mdt} onChange={(e) => setMdt(Number(e.target.value))}>
                      <option value={1}>Live</option><option value={2}>Frozen</option><option value={3}>Delayed</option><option value={4}>Delayed-frozen</option>
                    </select>
                  </Field>
                </div>
                <ol className="list-decimal space-y-1 pl-5 text-[13px] text-[var(--ink-3)]">
                  <li>Open TWS (or IB Gateway) and log in.</li>
                  <li>TWS: <b>File → Global Configuration → API → Settings</b>: tick <b>Enable ActiveX and Socket Clients</b>, keep <b>Read-Only API</b> ticked, set the socket port, and add 127.0.0.1 to <b>Trusted IPs</b>.</li>
                  <li>For real-time NIFTY quotes your IBKR account needs an NSE market-data subscription (otherwise you will see DELAYED or no data).</li>
                  <li>QuantDrift connects read-only: it cannot place orders.</li>
                </ol>
              </>
            )}
            {src === "mock" && <p className="text-[14px] text-[var(--ink-3)]">Synthetic option chain for testing the app without TWS. Every number is labelled MOCK and is not a market price.</p>}
            {src === "replay" && <p className="text-[14px] text-[var(--ink-3)]">Plays back a snapshot you recorded while connected to TWS (button below). Good for weekends and for comparing ideas on the same prices.</p>}
            {src === "angelone" && <p className="text-[14px] text-[var(--ink-3)]">Planned adapter. The data layer is modular, so Angel One, Zerodha and others plug in without changing the engine.</p>}

            <div className="flex flex-wrap items-center gap-2">
              <Button kind="primary" onClick={connect} disabled={busy}>{busy ? <Spinner /> : null}{status?.adapter === src && status.connected ? "Reconnect" : "Connect"}</Button>
              <Button onClick={() => api.disconnect().then(() => setMsg("Disconnected"))}>Disconnect</Button>
              {status?.connected && status.adapter !== "replay" && status.adapter !== "mock" && (
                <Button onClick={() => api.record().then((r) => setMsg(`Recorded ${r.chains} expiries at ${r.recorded_at}`)).catch((e) => setErr(String(e.message)))}>Record snapshot for replay</Button>
              )}
              <div className="ml-auto"><DataBadge status={status?.status} /></div>
            </div>
            {msg && <p className="text-[14px] text-[var(--good-ink)]">{msg}</p>}
            {err && <ErrorNote>{err}</ErrorNote>}
            {status && (
              <div className="rounded-[12px] bg-[var(--sunken)] p-4 text-[14px]">
                <div className="flex flex-wrap items-center gap-2"><b>{status.adapter.toUpperCase()}</b><DataBadge status={status.status} />{status.connected ? <Pill tone="good">● Connected</Pill> : <Pill tone="bad">○ Disconnected</Pill>}</div>
                <div className="num mt-1">NIFTY {lvl(status.spot)} · updated {ago(status.spot_updated_at)} · feed: {status.market_data_type ?? "—"}</div>
                <div className="mt-1 text-[13px] text-[var(--ink-3)]">{status.message}</div>
                {(status.details?.errors ?? []).length > 0 && (
                  <div className="mt-2 text-[13px]">
                    <div className="font-medium">Recent TWS messages</div>
                    <ul className="list-disc pl-4">{status.details.errors!.map((e, i) => <li key={i}><span className="num">{e.code}</span>: {e.message}</li>)}</ul>
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              {([[<Lock key="l" className="size-4" />, "Read-only", "QuantDrift cannot place, change or cancel orders."], [<Tag key="t" className="size-4" />, "Honest labels", "Every price shows LIVE, DELAYED, MOCK or REPLAY."], [<Laptop key="p" className="size-4" />, "Stays local", "Prices come from your own TWS; nothing leaves your PC."]] as [ReactNode, string, string][]).map(([i, t, d]) => (
                <div key={t} className="flex items-start gap-2.5 text-[13px]">
                  <span className="mt-0.5 text-[var(--ink-3)]">{i}</span>
                  <span><b className="font-semibold">{t}</b> <span className="text-[var(--ink-3)]">{d}</span></span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {costs && (
          <>
            <Section title="Brokerage & slippage" desc="Charged per order (one order per strike / instrument), not per lot. “Square off” charges the closing brokerage on every leg even if it expires worthless (conservative).">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Open, per order"><NumberInput prefix="₹" value={costs.brokerage_open_per_order} onChange={(v) => setC("brokerage_open_per_order", v ?? 0)} /></Field>
                <Field label="Close, per order"><NumberInput prefix="₹" value={costs.brokerage_close_per_order} onChange={(v) => setC("brokerage_close_per_order", v ?? 0)} /></Field>
                <Field label="Slippage per unit" hint="added to ask / taken off bid"><NumberInput prefix="₹" step={0.05} value={costs.slippage_per_unit} onChange={(v) => setC("slippage_per_unit", v ?? 0)} /></Field>
                <Field label="At expiry" className="sm:col-span-3">
                  <Segmented size="sm" value={costs.close_mode} onChange={(v) => setC("close_mode", v)} options={[{ value: "square_off", label: "Square off" }, { value: "settle", label: "Let settle" }]} />
                </Field>
              </div>
            </Section>

            <Section title="Taxes & exchange fees" desc={<>Defaults: STT 0.15% on sell premium (from 1 Apr 2026), NSE 0.03503%, SEBI ₹10/crore, stamp 0.003% on buys, GST 18%. Rates effective {costs.rates_effective_date}, verified {costs.rates_verified_on}.</>}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="STT on sell premium"><NumberInput suffix="%" step={0.005} value={+(costs.stt_sell_rate * 100).toFixed(4)} onChange={(v) => setC("stt_sell_rate", (v ?? 0) / 100)} /></Field>
                <Field label="STT on exercise"><NumberInput suffix="%" step={0.005} value={+(costs.stt_exercise_rate * 100).toFixed(4)} onChange={(v) => setC("stt_exercise_rate", (v ?? 0) / 100)} /></Field>
                <Field label="Exchange txn charge"><NumberInput suffix="%" step={0.0001} value={+(costs.exchange_txn_rate * 100).toFixed(5)} onChange={(v) => setC("exchange_txn_rate", (v ?? 0) / 100)} /></Field>
                <Field label="Stamp duty (buy)"><NumberInput suffix="%" step={0.001} value={+(costs.stamp_buy_rate * 100).toFixed(4)} onChange={(v) => setC("stamp_buy_rate", (v ?? 0) / 100)} /></Field>
                <Field label="SEBI fee"><NumberInput suffix="%" step={0.0001} value={+(costs.sebi_rate * 100).toFixed(5)} onChange={(v) => setC("sebi_rate", (v ?? 0) / 100)} /></Field>
                <Field label="GST"><NumberInput suffix="%" value={+(costs.gst_rate * 100).toFixed(2)} onChange={(v) => setC("gst_rate", (v ?? 0) / 100)} /></Field>
              </div>
            </Section>

            <Section title="Index futures" desc="Charged on the full futures value (notional), per order. Defaults: STT 0.05% on the sell side (from 1 Apr 2026), NSE 0.00173%, stamp 0.002% on buys. The gap model sets how far the future trades above the index: the start gap the day after the previous monthly expiry (typically 130 to 220 points), falling each week to the final-week gap (0 to 50), and 0 at expiry.">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Futures STT (sell)"><NumberInput suffix="%" step={0.005} value={+(costs.fut_stt_sell_rate * 100).toFixed(4)} onChange={(v) => setC("fut_stt_sell_rate", (v ?? 0) / 100)} /></Field>
                <Field label="Futures exchange charge"><NumberInput suffix="%" step={0.0001} value={+(costs.fut_exchange_txn_rate * 100).toFixed(5)} onChange={(v) => setC("fut_exchange_txn_rate", (v ?? 0) / 100)} /></Field>
                <Field label="Futures stamp duty (buy)"><NumberInput suffix="%" step={0.001} value={+(costs.fut_stamp_buy_rate * 100).toFixed(4)} onChange={(v) => setC("fut_stamp_buy_rate", (v ?? 0) / 100)} /></Field>
                <Field label="Futures slippage per unit" hint="index points"><NumberInput step={0.05} value={costs.fut_slippage_per_unit} onChange={(v) => setC("fut_slippage_per_unit", v ?? 0)} /></Field>
                <Field label="Gap after the last expiry" hint="points, typical 130 to 220"><NumberInput step={10} value={costs.fut_basis_start} onChange={(v) => setC("fut_basis_start", v ?? 200)} /></Field>
                <Field label="Gap in the final week" hint="points, typical 0 to 50"><NumberInput step={5} value={costs.fut_basis_end} onChange={(v) => setC("fut_basis_end", v ?? 25)} /></Field>
              </div>
            </Section>

            <section className="grid gap-4 py-6 md:grid-cols-[260px_1fr] md:gap-8">
              <div />
              <div><Button kind="primary" onClick={() => costs && api.saveCosts(costs).then(() => setMsg("Cost settings saved"))}>Save cost settings</Button></div>
            </section>
          </>
        )}
      </Card>

      <Card title={<span className="flex flex-wrap items-baseline gap-x-3">Activity log <span className="text-[13px] font-normal text-[var(--ink-3)]">Every request QuantDrift made</span></span>} bodyClassName="p-0">
        <div className="tbl-wrap overflow-x-auto"><table className="tbl">
          <thead><tr><th className="whitespace-nowrap">When</th><th>Action</th><th>Summary</th><th className="w-8" /></tr></thead>
          <tbody>
            {audit.slice(0, shown).map((a, i) => {
              const tone = a.event.startsWith("optimize") ? "accent" : a.event.startsWith("strategy.save") ? "good" : "neutral";
              const isOpen = openRow === i;
              return (
                <Fragment key={i}>
                  <tr className="cursor-pointer align-top" onClick={() => setOpenRow(isOpen ? null : i)}>
                    <td className="whitespace-nowrap text-[var(--ink-2)]">{when(a.at)}</td>
                    <td><Pill tone={tone}>{titleCase(a.event)}</Pill></td>
                    <td className="text-[var(--ink-2)]">{summarize(a.detail)}</td>
                    <td><ChevronRight className={`size-4 text-[var(--ink-3)] transition-transform ${isOpen ? "rotate-90" : ""}`} /></td>
                  </tr>
                  {isOpen && (
                    <tr key={`${i}-d`}><td colSpan={4}>
                      <pre className="overflow-x-auto rounded-[8px] bg-[var(--sunken)] p-3 font-mono text-[12px]">{JSON.stringify(a.detail, null, 2)}</pre>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
            {audit.length === 0 && <tr><td colSpan={4} className="text-[var(--ink-3)]">No activity yet.</td></tr>}
          </tbody>
        </table></div>
        {audit.length > shown && (
          <div className="border-t border-[var(--line-soft)] p-3"><Button className="w-full" onClick={() => setShown((n) => n + 10)}>Show more</Button></div>
        )}
      </Card>
    </div>
  );
}
