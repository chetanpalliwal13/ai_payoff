import { useEffect, useRef, useState } from "react";
import { Activity, AlertTriangle, BarChart3, Crosshair, LineChart } from "lucide-react";
import { api, type HistoryReport } from "../api";
import { useApp } from "../App";
import { Button, Card, EmptyState, ErrorNote, FeatureTile, Pill, Segmented, Spinner } from "../components/ui";
import { pct } from "../lib/format";

const P = ["50", "60", "70", "80", "90", "95", "99"];

function Histogram({ data }: { data: HistoryReport["histogram"] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div>
      <div className="relative flex h-40 items-end gap-[2px]" role="img" aria-label="Distribution of weekly close-to-close moves">
        {data.map((d, i) => (
          <div key={i} className="relative flex-1" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="w-full rounded-t-[4px]" style={{ height: `${(d.count / max) * 150}px`, background: d.to_pct <= 0 ? "var(--series-2)" : "var(--series-1)", opacity: hover === null || hover === i ? 1 : 0.55 }} />
          </div>
        ))}
        {hover !== null && (
          <div className="num absolute -top-2 left-1/2 -translate-x-1/2 rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs shadow">
            {pct(data[hover].from_pct, 1)} to {pct(data[hover].to_pct, 1)}: <b>{data[hover].count}</b> weeks
          </div>
        )}
      </div>
      <div className="num mt-1 flex justify-between text-xs text-[var(--ink-2)]"><span>≤ −8%</span><span>0%</span><span>≥ +8%</span></div>
      <div className="mt-1 flex gap-4 text-xs text-[var(--ink-2)]">
        <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm" style={{ background: "var(--series-2)" }} /> Down weeks</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm" style={{ background: "var(--series-1)" }} /> Up weeks</span>
      </div>
    </div>
  );
}

export default function History() {
  const { setPlanRange, go, status } = useApp();
  const [conv, setConv] = useState<"expiry" | "calendar">("expiry");
  const [rep, setRep] = useState<HistoryReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const load = () => api.historyStats(conv).then(setRep).catch((e) => setErr(String(e.message)));
  useEffect(() => { load(); }, [conv]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchIbkr = async () => {
    setBusy(true); setErr(null);
    try { await api.historyFetch(); await load(); } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(false); }
  };
  const importCsv = async (f: File) => {
    setBusy(true); setErr(null);
    try { await api.historyImport(await f.text()); await load(); } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">History</h1>
          <p className="text-[14px] text-[var(--ink-3)]">How far NIFTY has really moved in a week, and what range that suggests.</p>
        </div>
        <div className="ml-auto"><Segmented size="sm" value={conv} onChange={setConv} options={[{ value: "expiry", label: "Expiry weeks (Wed→Tue)" }, { value: "calendar", label: "Calendar weeks" }]} /></div>
      </div>
      <Card title="Data" bodyClassName="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={fetchIbkr} disabled={busy}>{busy ? <Spinner /> : null} Fetch 10 years from {status?.adapter === "ibkr" ? "IBKR" : "current source"}</Button>
          <Button onClick={() => file.current?.click()} disabled={busy}>Import CSV…</Button>
          <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} />
          <span className="text-[12.5px] text-[var(--ink-3)]">CSV with Date, Open, High, Low, Close (e.g. downloaded from niftyindices.com historical data).</span>
        </div>
        {err && <ErrorNote>{err}</ErrorNote>}
        {rep && !rep.available && rep.reason && <p className="text-[14px] text-[var(--ink-3)]">{rep.reason}</p>}
        {rep?.available && (
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--ink-3)]">
            {rep.synthetic ? <Pill tone="bad">SYNTHETIC demo data: not real NIFTY history</Pill> : <Pill>Source</Pill>}
            <span>{rep.source}</span>
            <span>· {rep.all.periods} periods, {rep.all.from} → {rep.all.to}</span>
          </div>
        )}
      </Card>

      {!rep?.available && (
        <>
          <EmptyState icon={<LineChart className="size-7" />} title="See how far NIFTY really moves in a week"
            action={<><Button kind="primary" onClick={fetchIbkr} disabled={busy}>{busy ? <Spinner /> : null} Fetch 10 years from {status?.adapter === "ibkr" ? "IBKR" : "current source"}</Button><Button onClick={() => file.current?.click()} disabled={busy}>Import CSV…</Button></>}>
            Load NIFTY history once and the Plan page can suggest a realistic range for each risk profile, instead of a default guess.
          </EmptyState>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <FeatureTile icon={<Crosshair className="size-5" />} title="Suggested ranges">Down and up limits for conservative, balanced and aggressive views, with how many past weeks stayed inside them.</FeatureTile>
            <FeatureTile icon={<BarChart3 className="size-5" />} title="Move distribution">A histogram of weekly moves, so you can see how fat the tails really are.</FeatureTile>
            <FeatureTile icon={<Activity className="size-5" />} title="Volatility regime">Is the market calmer or wilder than usual right now, using rolling windows.</FeatureTile>
            <FeatureTile icon={<AlertTriangle className="size-5" />} title="How often weeks exceed a move">The share of past weeks that broke out of ±1%, ±2%, ±3% and beyond.</FeatureTile>
          </div>
        </>
      )}

      {rep?.available && (
        <>
          <div className="grid grid-cols-2 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--surface)] md:grid-cols-4">
            {([
              ["Recent 13 weeks σ", `${rep.regime.recent_13w_std_pct.toFixed(2)}%`, undefined],
              ["Full-history σ", `${rep.regime.long_std_pct.toFixed(2)}%`, undefined],
              ["Ratio", rep.regime.ratio?.toFixed(2) ?? "—", undefined],
              ["Regime", rep.regime.label ?? "—", rep.regime.label === "HIGH" ? "Consider a wider range" : undefined],
            ] as [string, string, string | undefined][]).map(([l, v, sub], i) => (
              <div key={l} className={`border-[var(--line-soft)] px-5 py-4 ${i < 3 ? "border-r" : ""} ${i < 2 ? "border-b md:border-b-0" : ""}`}>
                <div className="text-[12.5px] font-medium text-[var(--ink-3)]">{l}</div>
                <div className={`num text-[20px] font-semibold ${l === "Regime" && v === "HIGH" ? "text-[var(--bad-ink)]" : ""}`}>{v}</div>
                {sub && <div className="text-[12px] text-[var(--ink-3)]">{sub}</div>}
              </div>
            ))}
          </div>

          <div>
            <Card title={<span className="flex flex-wrap items-baseline gap-x-3">Suggested ranges by profile <span className="text-[13px] font-normal text-[var(--ink-3)]">Close-to-close ranges from past weeks</span></span>}>
              <div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>Profile</th><th>Coverage target</th><th>Range (close-to-close)</th><th>Stayed inside intraweek</th><th /></tr></thead>
                <tbody>
                  {Object.entries(rep.profiles).map(([name, p]) => (
                    <tr key={name} >
                      <td className="capitalize">{name}</td>
                      <td>{p.coverage_target_pct}% of weeks</td>
                      <td className="font-semibold">{pct(p.down_pct)} … {pct(p.up_pct)}</td>
                      <td>{p.observed_intraperiod_coverage_pct}%</td>
                      <td className="text-right"><Button kind="ghost" onClick={() => { setPlanRange({ down: Math.round(p.down_pct * 4) / 4, up: Math.round(p.up_pct * 4) / 4 }); go("plan"); }}>Use in planner →</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <p className="mt-2 text-[12.5px] text-[var(--ink-3)]">Coverage = share of past weeks whose close-to-close move stayed in the range. It is <b>not</b> a probability of profit; markets change and the past does not repeat exactly.</p>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={<span className="flex flex-wrap items-baseline gap-x-3">Weekly move distribution <span className="text-[13px] font-normal text-[var(--ink-3)]">{rep.all.periods} weeks</span></span>}><Histogram data={rep.histogram} /></Card>
            <Card title="How often weeks exceed a move">
              <div className="tbl-wrap"><table className="tbl is-num">
                <thead><tr><th>Move</th><th>Closed beyond ±</th><th>Closed up &gt;</th><th>Closed down &gt;</th><th>Touched up</th><th>Touched down</th></tr></thead>
                <tbody>
                  {Object.entries(rep.all.exceedance_pct_of_weeks).map(([t, e]) => (
                    <tr key={t} ><td>{t}%</td><td>{e.close_abs}%</td><td>{e.close_up}%</td><td>{e.close_down}%</td><td>{e.intraperiod_up}%</td><td>{e.intraperiod_down}%</td></tr>
                  ))}
                </tbody>
              </table></div>
            </Card>
          </div>

          <Card title="Percentiles of weekly moves (%)">
            <div className="overflow-x-auto">
              <div className="tbl-wrap"><table className="tbl is-num">
                <thead><tr><th>Measure</th>{P.map((p) => <th key={p}>P{p}</th>)}</tr></thead>
                <tbody>
                  {([["Up weeks: close-to-close", "up_moves"], ["Down weeks: close-to-close (size)", "down_moves"], ["Any week: |close-to-close|", "abs_close_to_close"], ["Max rise during week (MFE)", "up_excursion"], ["Max fall during week (MAE)", "down_excursion"], ["|Open-to-close|", "open_to_close_abs"]] as const).map(([label, key]) => (
                    <tr key={key} ><td>{label}</td>{P.map((p) => <td key={p}>{rep.all.percentiles[key][p]?.toFixed(2) ?? "—"}</td>)}</tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          </Card>

          <Card title="Rolling windows">
            <div className="overflow-x-auto">
              <div className="tbl-wrap"><table className="tbl is-num">
                <thead><tr><th>Window</th><th>Weeks</th><th>Period</th><th>Weekly σ</th><th>Annualised vol</th><th>P70 |move|</th><th>P90 |move|</th><th>Weeks beyond ±2%</th></tr></thead>
                <tbody>
                  {Object.entries(rep.rolling).map(([w, s]) => (
                    <tr key={w} >
                      <td>{w}</td>
                      {s.available ? (<><td>{s.periods}</td><td>{s.from} → {s.to}</td><td>{s.std_pct.toFixed(2)}%</td><td>{s.annualised_vol_pct}%</td><td>{s.percentiles.abs_close_to_close["70"]?.toFixed(2)}%</td><td>{s.percentiles.abs_close_to_close["90"]?.toFixed(2)}%</td><td>{s.exceedance_pct_of_weeks["2"].close_abs}%</td></>)
                        : <td colSpan={7} className="text-[var(--ink-2)]">Unavailable: {s.reason}</td>}
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
            <details className="mt-2 text-xs text-[var(--ink-2)]"><summary className="cursor-pointer">Methodology</summary><pre className="mt-1 whitespace-pre-wrap">{rep.methodology.definition}</pre><p>Weeks are built from actual trading days, so holidays shorten a week instead of being filled in.</p></details>
          </Card>
        </>
      )}
    </div>
  );
}
