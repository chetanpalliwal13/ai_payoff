import { useEffect, useState, type ReactNode } from "react";
import { Laptop, Lock, Tag } from "lucide-react";
import { api, type CostConfig } from "../api";
import { useApp } from "../App";
import { Button, Card, DataBadge, ErrorNote, Field, NumberInput, Pill, Segmented, Spinner } from "../components/ui";
import { ago, lvl } from "../lib/format";

type Src = "ibkr" | "mock" | "replay" | "angelone";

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
  const [audit, setAudit] = useState<{ at: string; event: string; detail: Record<string, unknown> }[]>([]);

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
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="flex flex-col" bodyClassName="flex flex-1 flex-col" title="Market data source" right={<DataBadge status={status?.status} />}>
        <div className="flex flex-1 flex-col gap-4">
          <Segmented value={src} onChange={setSrc} options={[
            { value: "ibkr", label: "IBKR TWS" }, { value: "mock", label: "Mock (testing)" },
            { value: "replay", label: "Replay" }, { value: "angelone", label: "Angel One (soon)" },
          ]} />
          {src === "ibkr" && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Field label="Host"><input className="px-2 py-1.5 text-sm" value={host} onChange={(e) => setHost(e.target.value)} /></Field>
                <Field label="Port" hint="7497 paper · 7496 live"><NumberInput value={port} onChange={(v) => setPort(v ?? 7497)} /></Field>
                <Field label="Client ID" hint="unique per API app"><NumberInput value={clientId} onChange={(v) => setClientId(v ?? 17)} /></Field>
                <Field label="Data type">
                  <select className="px-2 py-1.5 text-sm" value={mdt} onChange={(e) => setMdt(Number(e.target.value))}>
                    <option value={1}>Live</option><option value={2}>Frozen</option><option value={3}>Delayed</option><option value={4}>Delayed-frozen</option>
                  </select>
                </Field>
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-xs text-[var(--ink-2)]">
                <li>Open TWS (or IB Gateway) and log in.</li>
                <li>TWS: <b>File → Global Configuration → API → Settings</b>: tick <b>Enable ActiveX and Socket Clients</b>, keep <b>Read-Only API</b> ticked, set the socket port, and add 127.0.0.1 to <b>Trusted IPs</b>.</li>
                <li>For real-time NIFTY quotes your IBKR account needs an NSE market-data subscription (otherwise you will see DELAYED or no data).</li>
                <li>QuantDrift connects read-only: it cannot place orders.</li>
              </ol>
            </>
          )}
          {src === "mock" && <p className="text-sm text-[var(--ink-2)]">Synthetic option chain for testing the app without TWS. Every number is labelled MOCK and is not a market price.</p>}
          {src === "replay" && <p className="text-sm text-[var(--ink-2)]">Plays back a snapshot you recorded while connected to TWS (button below). Good for weekends and for comparing ideas on the same prices.</p>}
          {src === "angelone" && <p className="text-sm text-[var(--ink-2)]">Planned adapter. The data layer is modular, so Angel One, Zerodha and others plug in without changing the engine.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button kind="primary" onClick={connect} disabled={busy}>{busy ? <Spinner /> : null}{status?.adapter === src && status.connected ? "Reconnect" : "Connect"}</Button>
            <Button onClick={() => api.disconnect().then(() => setMsg("Disconnected"))}>Disconnect</Button>
            {status?.connected && status.adapter !== "replay" && status.adapter !== "mock" && (
              <Button onClick={() => api.record().then((r) => setMsg(`Recorded ${r.chains} expiries at ${r.recorded_at}`)).catch((e) => setErr(String(e.message)))}>Record snapshot for replay</Button>
            )}
          </div>
          {msg && <p className="text-sm text-[var(--good-ink)]">{msg}</p>}
          {err && <ErrorNote>{err}</ErrorNote>}
          {status && (
            <div className="rounded-md bg-[var(--surface-2)] p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2"><b>{status.adapter.toUpperCase()}</b><DataBadge status={status.status} />{status.connected ? <Pill tone="good">● Connected</Pill> : <Pill tone="bad">○ Disconnected</Pill>}</div>
              <div className="num mt-1">NIFTY {lvl(status.spot)} · updated {ago(status.spot_updated_at)} · feed: {status.market_data_type ?? "—"}</div>
              <div className="mt-1 text-xs text-[var(--ink-2)]">{status.message}</div>
              {(status.details?.errors ?? []).length > 0 && (
                <div className="mt-2 text-xs">
                  <div className="font-medium">Recent TWS messages</div>
                  <ul className="list-disc pl-4">{status.details.errors!.map((e, i) => <li key={i}><span className="num">{e.code}</span>: {e.message}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          <div className="mt-auto grid gap-3 pt-2 sm:grid-cols-3">
            {([[<Lock key="l" className="size-4" />, "Read-only", "QuantDrift cannot place, change or cancel orders."], [<Tag key="t" className="size-4" />, "Honest labels", "Every price shows LIVE, DELAYED, MOCK or REPLAY."], [<Laptop key="p" className="size-4" />, "Stays local", "Prices come from your own TWS; nothing leaves your PC."]] as [ReactNode, string, string][]).map(([i, t, d]) => (
              <div key={t} className="rounded-md border border-[var(--line)] p-3">
                <div className="mb-1 text-[var(--ink-2)]">{i}</div><div className="text-sm font-semibold">{t}</div><div className="text-xs text-[var(--ink-2)]">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card title="Costs & charges" right={costs && <span className="text-xs text-[var(--ink-2)]">rates effective {costs.rates_effective_date}, verified {costs.rates_verified_on}</span>}>
        {costs && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Brokerage to open (per order)"><NumberInput prefix="₹" value={costs.brokerage_open_per_order} onChange={(v) => setC("brokerage_open_per_order", v ?? 0)} /></Field>
              <Field label="Brokerage to close (per order)"><NumberInput prefix="₹" value={costs.brokerage_close_per_order} onChange={(v) => setC("brokerage_close_per_order", v ?? 0)} /></Field>
              <Field label="Slippage per unit" hint="added to ask / taken off bid"><NumberInput prefix="₹" step={0.05} value={costs.slippage_per_unit} onChange={(v) => setC("slippage_per_unit", v ?? 0)} /></Field>
              <Field label="At expiry">
                <Segmented size="sm" value={costs.close_mode} onChange={(v) => setC("close_mode", v)} options={[{ value: "square_off", label: "Square off" }, { value: "settle", label: "Let settle" }]} />
              </Field>
              <Field label="STT on sell premium"><NumberInput suffix="%" step={0.005} value={+(costs.stt_sell_rate * 100).toFixed(4)} onChange={(v) => setC("stt_sell_rate", (v ?? 0) / 100)} /></Field>
              <Field label="STT on exercise"><NumberInput suffix="%" step={0.005} value={+(costs.stt_exercise_rate * 100).toFixed(4)} onChange={(v) => setC("stt_exercise_rate", (v ?? 0) / 100)} /></Field>
              <Field label="Exchange txn charge"><NumberInput suffix="%" step={0.0001} value={+(costs.exchange_txn_rate * 100).toFixed(5)} onChange={(v) => setC("exchange_txn_rate", (v ?? 0) / 100)} /></Field>
              <Field label="Stamp duty (buy)"><NumberInput suffix="%" step={0.001} value={+(costs.stamp_buy_rate * 100).toFixed(4)} onChange={(v) => setC("stamp_buy_rate", (v ?? 0) / 100)} /></Field>
              <Field label="SEBI fee"><NumberInput suffix="%" step={0.0001} value={+(costs.sebi_rate * 100).toFixed(5)} onChange={(v) => setC("sebi_rate", (v ?? 0) / 100)} /></Field>
              <Field label="GST"><NumberInput suffix="%" value={+(costs.gst_rate * 100).toFixed(2)} onChange={(v) => setC("gst_rate", (v ?? 0) / 100)} /></Field>
            </div>
            <p className="text-xs text-[var(--ink-2)]">Brokerage is charged per order (one order per strike / instrument), not per lot. “Square off” charges the closing brokerage on every leg even if it expires worthless (conservative). Defaults: STT 0.15% on sell premium (from 1 Apr 2026), NSE 0.03503%, SEBI ₹10/crore, stamp 0.003% on buys, GST 18%.</p>
            <div><Button kind="primary" onClick={() => costs && api.saveCosts(costs).then(() => setMsg("Cost settings saved"))}>Save cost settings</Button></div>
          </div>
        )}
      </Card>

      <Card title="Audit log" className="lg:col-span-2">
        <div className="max-h-64 overflow-auto">
          <div className="tbl-wrap"><table className="tbl">
            <tbody>
              {audit.map((a, i) => (
                <tr key={i} className="align-top"><td className="whitespace-nowrap">{new Date(a.at).toLocaleString("en-IN")}</td><td className="font-medium">{a.event}</td>
                  <td className="text-[var(--ink-2)]"><details><summary className="cursor-pointer truncate">{JSON.stringify(a.detail).slice(0, 100)}…</summary><pre className="mt-1 max-w-full overflow-x-auto whitespace-pre-wrap break-all">{JSON.stringify(a.detail, null, 2)}</pre></details></td></tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </Card>
    </div>
  );
}
