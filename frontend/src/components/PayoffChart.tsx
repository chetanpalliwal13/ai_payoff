import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DrawPath } from "../lib/motion";
import { inr, inrShort, lvl, pct } from "../lib/format";
import { interp } from "../lib/interp";
import { useUnderlying } from "../lib/underlying";

export interface Series {
  name: string;
  x: number[];
  y: number[];
  color: string;          // CSS var
  dashed?: boolean;
  width?: number;
  primary?: boolean;      // gets profit / loss zone fill
  faint?: boolean;
  split?: boolean;        // primary line: --good above zero, --bad below
}

interface Props {
  series: Series[];
  reference: number;                 // original reference spot (never changes on recentre)
  range?: [number, number] | null;   // user's expected range
  sigma?: number | null;             // one standard move in index points (from implied vol): draws 1σ / 2σ bands
  breakevens?: number[];
  marker?: number | null;            // slider position (NIFTY level)
  highlight?: number | null;         // level being hovered elsewhere (e.g. a stress-table row)
  domain?: [number, number];         // visible x window (zoom)
  onPick?: (x: number) => void;
  height?: number;
  label?: string;
  /** several strategies drawn together: no profit/loss fill or best/worst guides (they would follow one line only),
   *  every line keeps its own colour and name in the hover card */
  overlay?: boolean;
}

const M = { l: 84, r: 18, t: 22, b: 58 };

function niceTicks(lo: number, hi: number, n: number): number[] {
  const span = hi - lo;
  if (span <= 0) return [lo];
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** Insert zero crossings so profit / loss fills split exactly at breakevens. */
function withCrossings(x: number[], y: number[]) {
  const X: number[] = [];
  const Y: number[] = [];
  for (let i = 0; i < x.length; i++) {
    if (i > 0 && (y[i - 1] < 0) !== (y[i] < 0) && y[i - 1] !== 0 && y[i] !== 0) {
      const t = y[i - 1] / (y[i - 1] - y[i]);
      X.push(x[i - 1] + t * (x[i] - x[i - 1]));
      Y.push(0);
    }
    X.push(x[i]);
    Y.push(y[i]);
  }
  return { X, Y };
}

export default function PayoffChart({ series, reference, range, sigma, breakevens = [], marker, highlight, domain, onPick, height = 340, label = "Payoff chart", overlay = false }: Props) {
  const u = useUnderlying();
  const cid = useId().replace(/:/g, "");
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(320, e[0].contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const primary = series.find((s) => s.primary) ?? series[0];
  const [x0, x1] = domain ?? [primary.x[0], primary.x[primary.x.length - 1]];

  const yDomain = useMemo(() => {
    let lo = 0;
    let hi = 0;
    for (const s of series) {
      if (s.faint) continue;
      s.x.forEach((xv, i) => {
        if (xv >= x0 && xv <= x1) {
          lo = Math.min(lo, s.y[i]);
          hi = Math.max(hi, s.y[i]);
        }
      });
      lo = Math.min(lo, interp(s.x, s.y, x0), interp(s.x, s.y, x1));
      hi = Math.max(hi, interp(s.x, s.y, x0), interp(s.x, s.y, x1));
    }
    const pad = (hi - lo || 1000) * 0.08;
    return [lo - pad, hi + pad] as [number, number];
  }, [series, x0, x1]);

  const iw = w - M.l - M.r;
  const ih = height - M.t - M.b;
  const sx = (x: number) => M.l + ((x - x0) / (x1 - x0)) * iw;
  const sy = (y: number) => M.t + (1 - (y - yDomain[0]) / (yDomain[1] - yDomain[0])) * ih;
  const inv = (px: number) => x0 + ((px - M.l) / iw) * (x1 - x0);

  const clip = (s: Series) => {
    const pts: [number, number][] = [];
    pts.push([x0, interp(s.x, s.y, x0)]);
    s.x.forEach((xv, i) => { if (xv > x0 && xv < x1) pts.push([xv, s.y[i]]); });
    pts.push([x1, interp(s.x, s.y, x1)]);
    return pts;
  };

  const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join("");

  const zones = useMemo(() => {
    const pts = clip(primary);
    const { X, Y } = withCrossings(pts.map((p) => p[0]), pts.map((p) => p[1]));
    const y0 = sy(0);
    const area = (f: (v: number) => number) =>
      `M${sx(X[0]).toFixed(1)},${y0}` + X.map((x, i) => `L${sx(x).toFixed(1)},${sy(f(Y[i])).toFixed(1)}`).join("") + `L${sx(X[X.length - 1]).toFixed(1)},${y0}Z`;
    return { pos: area((v) => Math.max(v, 0)), neg: area((v) => Math.min(v, 0)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary, x0, x1, w, yDomain, height]);

  const xt = niceTicks(x0, x1, Math.max(5, Math.floor(iw / 80)));
  const yt = niceTicks(yDomain[0], yDomain[1], 5);
  const hoverY = hover !== null ? interp(primary.x, primary.y, hover) : null;
  const markerY = marker != null ? interp(primary.x, primary.y, marker) : null;
  const inView = (x: number) => x >= x0 && x <= x1;
  // Highest and lowest P&L visible on the main curve: drawn as labelled guide lines.
  const extremes = useMemo(() => {
    const pts = clip(primary);
    const ys = pts.map((p) => p[1]);
    return { hi: Math.max(...ys), lo: Math.min(...ys) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary, x0, x1]);
  // A flat top (or bottom) means the P&L is capped there; a sloped end means it keeps growing.
  const guide = (v: number, kind: "max" | "min") => {
    const flat = Math.abs(v) > 1 && (kind === "max" ? v > 0 : v < 0);
    return flat && sy(v) > M.t + 2 && sy(v) < M.t + ih - 2;
  };
  const edgePnl = range ? ([range[0], range[1]] as const).filter(inView).map((x) => ({ x, y: interp(primary.x, primary.y, x) })) : [];
  const pointerX = (clientX: number, svg: SVGSVGElement) => {
    const x = inv(clientX - svg.getBoundingClientRect().left);
    setHover(x >= x0 && x <= x1 ? x : null);
  };

  return (
    <div ref={wrap} className="relative w-full select-none">
      <svg
        width={w} height={height} role="img" aria-label={label}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const x = inv(e.clientX - r.left);
          setHover(x >= x0 && x <= x1 ? x : null);
        }}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => pointerX(e.touches[0].clientX, e.currentTarget as SVGSVGElement)}
        onTouchMove={(e) => pointerX(e.touches[0].clientX, e.currentTarget as SVGSVGElement)}
        onClick={() => hover !== null && onPick?.(hover)}
        className={onPick ? "cursor-crosshair" : ""}
      >
        {/* grid */}
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line x1={M.l} x2={w - M.r} y1={sy(v)} y2={sy(v)} stroke="var(--line-soft)" strokeDasharray="3 4" />
            <text x={M.l - 10} y={sy(v)} dy="0.32em" textAnchor="end" fontSize="11.5" fill="var(--ink-3)" className="num">{inrShort(v)}</text>
          </g>
        ))}
        {xt.map((v) => (
          <g key={`x${v}`}>
            <text x={sx(v)} y={M.t + ih + 22} textAnchor="middle" fontSize="11.5" fill="var(--ink-3)" className="num">{lvl(v)}</text>
            <text x={sx(v)} y={M.t + ih + 40} textAnchor="middle" fontSize="11.5" fill="var(--ink-3)" opacity={0.8} className="num">{pct((v / reference - 1) * 100, 1)}</text>
          </g>
        ))}

        {/* statistical bands from implied vol: darker = 1σ, lighter = 2σ */}
        {sigma && sigma > 0 && [2, 1].map((n) => {
          const lo = Math.max(reference - n * sigma, x0), hi = Math.min(reference + n * sigma, x1);
          return hi > lo ? (
            <g key={`sg${n}`}>
              <rect x={sx(lo)} width={sx(hi) - sx(lo)} y={M.t} height={ih} fill="var(--series-1, #3b82f6)" opacity={n === 1 ? 0.09 : 0.05} />
              {reference + n * sigma <= x1 && <text x={sx(reference + n * sigma) - 4} y={M.t + ih - 6} textAnchor="end" fontSize="11" fill="var(--ink-2)">{n}σ</text>}
              {reference - n * sigma >= x0 && <text x={sx(reference - n * sigma) + 4} y={M.t + ih - 6} fontSize="11" fill="var(--ink-2)">{n}σ</text>}
            </g>
          ) : null;
        })}

        {/* user's expected range */}
        {range && (
          <g>
            <rect x={sx(Math.max(range[0], x0))} width={Math.max(0, sx(Math.min(range[1], x1)) - sx(Math.max(range[0], x0)))} y={M.t} height={ih} fill="var(--accent-soft)" opacity={0.3} />
            {inView(range[0]) && <text x={sx(Math.max(range[0], x0)) + 6} y={M.t + 14} fontSize="12" fill="var(--ink-2)">Your range</text>}
          </g>
        )}

        {/* profit & loss zones: low-opacity fills, labelled (never colour alone) */}
        <defs>
          <linearGradient id={`${cid}-gp`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={sy(0)} y2={sy(extremes.hi > 0 ? extremes.hi : 1)}>
            <stop offset="0" stopColor="var(--good)" stopOpacity={0.04} /><stop offset="1" stopColor="var(--good)" stopOpacity={0.3} />
          </linearGradient>
          <linearGradient id={`${cid}-gn`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={sy(0)} y2={sy(extremes.lo < 0 ? extremes.lo : -1)}>
            <stop offset="0" stopColor="var(--bad)" stopOpacity={0.04} /><stop offset="1" stopColor="var(--bad)" stopOpacity={0.3} />
          </linearGradient>
        </defs>
        {!overlay && <path d={zones.pos} fill={`url(#${cid}-gp)`} />}
        {!overlay && <path d={zones.neg} fill={`url(#${cid}-gn)`} />}
        {!overlay && guide(extremes.hi, "max") && (
          <g>
            <line x1={M.l} x2={w - M.r} y1={sy(extremes.hi)} y2={sy(extremes.hi)} stroke="var(--good)" strokeDasharray="5 4" opacity={0.7} />
            <text x={M.l + 6} y={sy(extremes.hi) - 6} fontSize="11.5" fontWeight={600} fill="var(--good-ink)" className="num" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">Best in view {inr(extremes.hi, { sign: true })}</text>
          </g>
        )}
        {!overlay && guide(extremes.lo, "min") && (
          <g>
            <line x1={M.l} x2={w - M.r} y1={sy(extremes.lo)} y2={sy(extremes.lo)} stroke="var(--bad)" strokeDasharray="5 4" opacity={0.7} />
            <text x={M.l + 6} y={sy(extremes.lo) + 15} fontSize="11.5" fontWeight={600} fill="var(--bad-ink)" className="num" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">Worst in view {inr(extremes.lo)}</text>
          </g>
        )}
        {!overlay && <text x={w - M.r - 6} y={M.t + 15} textAnchor="end" fontSize="12" fill="var(--good-ink)">▲ Profit</text>}
        {!overlay && <text x={w - M.r - 6} y={M.t + ih - 6} textAnchor="end" fontSize="12" fill="var(--bad-ink)">▼ Loss</text>}

        {/* zero line */}
        {yDomain[0] < 0 && yDomain[1] > 0 && <line x1={M.l} x2={w - M.r} y1={sy(0)} y2={sy(0)} stroke="var(--ink-2)" strokeWidth={1} opacity={0.55} />}

        {/* reference spot (original) */}
        {inView(reference) && (
          <g>
            <line x1={sx(reference)} x2={sx(reference)} y1={M.t} y2={M.t + ih} stroke="var(--ink-3)" strokeDasharray="4 4" />
            <rect x={sx(reference) - 40} y={M.t - 18} width={80} height={16} rx={4} fill="var(--surface-2)" stroke="var(--line)" />
            <text x={sx(reference)} y={M.t - 6} textAnchor="middle" fontSize="11" fill="var(--ink-2)" className="num">Spot {lvl(reference)}</text>
          </g>
        )}

        {/* series */}
        {series.map((s) => s.primary && s.split ? (
          <g key={s.name}>
            <defs>
              <clipPath id={`${cid}-up`}><rect x={M.l} y={0} width={iw} height={Math.max(0, Math.min(sy(0), height))} /></clipPath>
              <clipPath id={`${cid}-dn`}><rect x={M.l} y={Math.max(0, sy(0))} width={iw} height={height} /></clipPath>
            </defs>
            <g clipPath={`url(#${cid}-up)`}><DrawPath d={path(clip(s))} fill="none" stroke="var(--good)" strokeWidth={s.width ?? 2} strokeLinejoin="round" /></g>
            <g clipPath={`url(#${cid}-dn)`}><DrawPath d={path(clip(s))} fill="none" stroke="var(--bad)" strokeWidth={s.width ?? 2} strokeLinejoin="round" /></g>
          </g>
        ) : s.primary ? (
          <DrawPath key={s.name} d={path(clip(s))} fill="none" stroke={s.color} strokeWidth={s.width ?? 2}
            strokeDasharray={s.dashed ? "6 4" : undefined} opacity={s.faint ? 0.7 : 1} strokeLinejoin="round" />
        ) : (
          <path key={s.name} d={path(clip(s))} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.5}
            strokeDasharray={s.dashed ? "6 4" : undefined} opacity={s.faint ? 0.7 : 1} strokeLinejoin="round" />
        ))}

        {/* breakevens */}
        {breakevens.filter(inView).map((b, bi, arr) => (
          <g key={`be${b}`}>
            <circle cx={sx(b)} cy={sy(0)} r={4} fill="var(--surface)" stroke="var(--ink)" strokeWidth={1.5} />
            <text x={sx(b) + (arr.length > 1 ? (bi === 0 ? -6 : bi === arr.length - 1 ? 6 : 0) : 0)} y={sy(0) - 10} textAnchor={arr.length > 1 ? (bi === 0 ? "end" : bi === arr.length - 1 ? "start" : "middle") : "middle"} fontSize="12" fontWeight={500} fill="var(--ink)" className="num" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">Breakeven {lvl(b)}</text>
          </g>
        ))}

        {/* P&L at the two edges of your range */}
        {edgePnl.map((e, k) => (
          <g key={`re${k}`} pointerEvents="none">
            <circle cx={sx(e.x)} cy={sy(e.y)} r={3.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1.5} />
            <text x={sx(e.x) + (k === 0 ? -7 : 7)} y={sy(e.y) + (e.y >= 0 ? -8 : 15)} textAnchor={k === 0 ? "end" : "start"} fontSize="11" fontWeight={600} fill={e.y >= 0 ? "var(--good-ink)" : "var(--bad-ink)"} className="num" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">{inr(e.y, { sign: true })}</text>
          </g>
        ))}

        {/* level hovered in the stress table */}
        {highlight != null && inView(highlight) && (() => {
          const hy = interp(primary.x, primary.y, highlight);
          const lab = `${lvl(highlight)} · ${inr(hy, { sign: true })}`;
          const lx = Math.min(Math.max(sx(highlight), M.l + 62), w - M.r - 62);
          return (
            <g pointerEvents="none">
              <line x1={sx(highlight)} x2={sx(highlight)} y1={M.t} y2={M.t + ih} stroke="var(--warn)" strokeWidth={1.5} strokeDasharray="4 3" />
              <circle cx={sx(highlight)} cy={sy(hy)} r={6} fill="var(--warn)" stroke="var(--surface)" strokeWidth={2} />
              <g transform={`translate(${lx},${M.t + 44})`}>
                <rect x={-60} y={-1} width={120} height={17} rx={4} fill="var(--warn)" />
                <text y={11.5} textAnchor="middle" fontSize="11" fontWeight={600} fill="#1a1a1a" className="num">{lab}</text>
              </g>
            </g>
          );
        })()}

        {/* hovered level outside the zoomed window: a chip on the nearer edge says so */}
        {highlight != null && !inView(highlight) && (() => {
          const left = highlight < x0, hy = interp(primary.x, primary.y, highlight);
          const lab = `${left ? "◀" : ""} ${lvl(highlight)} · ${inr(hy, { sign: true })} ${left ? "" : "▶"}`;
          return (
            <g pointerEvents="none" transform={`translate(${left ? M.l + 8 : w - M.r - 8},${M.t + 44})`}>
              <rect x={left ? 0 : -150} y={-1} width={150} height={17} rx={4} fill="var(--warn)" />
              <text x={left ? 75 : -75} y={11.5} textAnchor="middle" fontSize="11" fontWeight={600} fill="#1a1a1a" className="num">{lab}</text>
            </g>
          );
        })()}

        {/* slider marker */}
        {marker != null && inView(marker) && markerY !== null && (
          <g>
            <line x1={sx(marker)} x2={sx(marker)} y1={M.t} y2={M.t + ih} stroke="var(--accent)" strokeWidth={1.5} />
            <circle cx={sx(marker)} cy={sy(markerY)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
            <g transform={`translate(${Math.min(Math.max(sx(marker), M.l + 56), w - M.r - 56)},${M.t + 22})`} pointerEvents="none">
              <rect x={-52} y={-1} width={104} height={17} rx={4} fill="var(--accent)" />
              <text y={11.5} textAnchor="middle" fontSize="11" fontWeight={600} fill="#fff" className="num">{lvl(marker)} · {inr(markerY, { sign: true })}</text>
            </g>
          </g>
        )}

        {/* hover crosshair */}
        {hover !== null && hoverY !== null && (
          <g pointerEvents="none">
            <line x1={sx(hover)} x2={sx(hover)} y1={M.t} y2={M.t + ih} stroke="var(--ink-3)" strokeWidth={0.75} strokeDasharray="3 3" />
            {overlay
              ? series.filter((s) => !s.faint).map((s) => <circle key={s.name} cx={sx(hover)} cy={sy(interp(s.x, s.y, hover))} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)
              : <circle cx={sx(hover)} cy={sy(hoverY)} r={4} fill={primary.color} stroke="var(--surface)" strokeWidth={2} />}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[12.5px]"
          style={{ left: Math.min(sx(hover) + 12, w - 220), top: M.t + 4 }}
        >
          <div className="num font-semibold">When {u} is at {lvl(hover)} <span className="font-normal text-[var(--ink-3)]">({pct((hover / reference - 1) * 100)})</span></div>
          {series.filter((s) => !s.faint).map((s) => (
            <div key={s.name} className="num flex items-center gap-2">
              <span className="inline-block h-0.5 w-3" style={{ background: s.color }} />
              <span className="text-[var(--ink-3)]">{overlay ? s.name : s.split ? "P&L on expiry" : s.name.replace(/^Est\. MTM( today)?/, "P&L on target date")}</span>
              <span className="ml-auto font-medium">{inr(interp(s.x, s.y, hover), { sign: true })}</span>
            </div>
          ))}
          {onPick && <div className="mt-1 text-[var(--ink-3)]">Click to move the slider here</div>}
        </div>
      )}
    </div>
  );
}
