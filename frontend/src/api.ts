// Typed client for the QuantDrift FastAPI backend. All calls go through the Vite proxy (/api, /ws).
import type { RiskMetrics } from "./lib/best";

export type DataStatus = "LIVE" | "DELAYED" | "FROZEN" | "STALE" | "REPLAY" | "MOCK" | "UNAVAILABLE";
export type Right = "C" | "P" | "F";   // F = index future (strike unused, sent as 0)

export interface AdapterStatus {
  adapter: string;
  connected: boolean;
  status: DataStatus;
  message: string;
  spot: number | null;
  spot_updated_at: string | null;
  market_data_type: string | null;
  details: { errors?: { at: string; code: number; message: string }[]; [k: string]: unknown };
}

export interface OptionQuote {
  expiry: string; strike: number; right: Right;
  bid: number | null; ask: number | null; ltp: number | null;
  bid_size: number | null; ask_size: number | null;
  volume: number | null; open_interest: number | null; iv: number | null; delta: number | null;
  updated_at: string | null; status: DataStatus;
}

export interface OptionChain {
  underlying: string; spot: number | null; spot_status: DataStatus; spot_updated_at: string | null;
  expiry: string; lot_size: number; quotes: OptionQuote[]; source: string; status: DataStatus;
  as_of: string; notes: string[];
}

export interface FutureQuote {
  underlying: string; expiry: string; bid: number | null; ask: number | null; ltp: number | null;
  status: DataStatus; updated_at: string | null; source: string; contract: string | null; note: string | null;
}

export interface CostConfig {
  brokerage_open_per_order: number; brokerage_close_per_order: number;
  close_mode: "square_off" | "settle";
  stt_sell_rate: number; stt_exercise_rate: number; exchange_txn_rate: number; sebi_rate: number;
  ipft_rate: number; stamp_buy_rate: number; gst_rate: number; slippage_per_unit: number;
  fut_stt_sell_rate: number; fut_exchange_txn_rate: number; fut_stamp_buy_rate: number; fut_slippage_per_unit: number;
  fut_basis_start: number; fut_basis_end: number;
  rates_effective_date: string; rates_verified_on: string;
}

export interface PricedLeg {
  expiry: string; strike: number; right: Right; lots: number; entry_price: number;
  price_basis: string; iv: number | null; quote_bid: number | null; quote_ask: number | null; quote_ltp: number | null;
}

export interface LegOut {
  expiry: string; strike: number; right: Right; side: "BUY" | "SELL"; lots: number; quantity: number;
  bid: number | null; ask: number | null; ltp: number | null; entry_price: number; price_basis: string;
  premium_cashflow: number; entry_costs: number; iv: number | null;
  instrument?: "OPT" | "FUT"; notional?: number | null;
}

export interface StressRow { pct: number; nifty: number; expiry_pnl: number; mtm_now_pnl: number; mtm_now_iv_plus5: number; }

export interface Analysis {
  name: string; summary: string; legs: LegOut[]; expiries: string[]; valuation: string;
  reference_spot: number; range: { down_pct: number; up_pct: number; low: number; high: number };
  min_profit_in_range: number; min_profit_at: number; max_profit_in_range: number;
  range_check: { method: string; points_checked: number[] | null };
  meets_target: boolean; target: number | null;
  max_profit: number | null; max_profit_unlimited: boolean; max_loss: number | null; max_loss_unlimited: boolean;
  pnl_if_nifty_zero: number;
  breakevens: { level: number; pct: number }[];
  loss_start: { lower: number | null; lower_pct: number | null; upper: number | null; upper_pct: number | null; loss_at_reference: boolean };
  net_premium: number;
  costs: {
    orders: number; lots: number; brokerage_total: number; slippage_total: number; note: string;
    entry: Record<string, number>; close_at_reference: Record<string, number>;
  };
  margin: { estimate: number; method: string; label: string };
  return_on_margin: number | null; reward_risk: number | null;
  naked: boolean; risk_label: string; limit_warnings?: string[]; net_lots: { calls: number; puts: number; futures?: number; upside?: number; downside?: number };
  has_futures?: boolean; futures_note?: string | null;
  executable: boolean; pricing_label: string; data_status: string | null;
  greeks: { delta_units: number; theta_per_day: number; gamma_units?: number; vega_per_pct?: number; label: string };
  lot_size: number; stress: StressRow[];
  naked_safety?: {
    warning: string; max_downside_loss_if_nifty_zero: number; upside_unlimited: boolean;
    margin_if_market_moves: { pct: number; margin_estimate: number }[]; expiry_vs_mtm_note: string;
  };
  validation?: { engine_min_profit: number; optimizer_min_profit: number | null; consistent: boolean };
  source?: string; balanced_score?: number; notes?: string[]; priced_legs?: PricedLeg[];
  hedges?: Hedges;
  repairs?: Repairs;
  combos?: Analysis[];
  underlying?: string;
}

export interface HedgeMetrics {
  min_profit_in_range: number; worst_in_stress_band: number; worst_downside: number; worst_upside: number;
  pnl_down_band: number; pnl_up_band: number; max_loss: number | null; max_loss_unlimited: boolean; pnl_at_zero?: number;
}
export interface AddLeg { expiry: string; strike: number; right: Right; lots: number; price: number | null; price_basis: string }
export interface FuturesWeek {
  date: string; days_to_fut_expiry: number; gap: number; event: string | null; is_settlement: boolean;
  without: number[]; hedge: number[]; with: number[];
}
export interface FuturesHedge {
  contract: { expiry: string; name: string | null; bid: number | null; ask: number | null; ltp: number | null; status: string; source: string; basis_points: number | null; note: string | null };
  lot_size: number; delta_now_lots: number; hedge_ratio: number;
  gap_model: { start: number; end: number; cycle_days: number; gap_today: number; step_days: number };
  charges_per_lot: number; scenarios: { pct: number; level: number }[]; settle_date: string;
  recommended: null | {
    lots: number; title: string; entry_price: number; pricing: string; add_leg: AddLeg;
    worst_without: number; worst_with: number; loss_cut_after_charges: number;
    range_min_without: number; range_min_with: number; delta_after_lots: number; verdict: string; close_note: string;
  };
  weeks: FuturesWeek[]; no_hedge_reason: string | null; assumptions: string[];
}
export interface TimeHedge {
  side: "upside" | "downside"; kind: "calendar" | "next_expiry_wing"; title: string; add_leg: AddLeg; hedge_cost: number;
  hedge_delta_units: number; hedge_theta_per_day: number; same_expiry_theta_per_day: number;
  decay_pct_per_day: number | null; same_expiry_decay_pct_per_day: number | null;
  days_to_hedge_expiry: number; days_held_after_near_expiry: number; residual_value_at_near_expiry: number;
  stress_loss_reduced_by: number; worst_before: number; worst_after: number; min_profit_given_up: number;
  before: HedgeMetrics; after: HedgeMetrics;
  curve: { x: number[]; without_hedge: number[]; at_near_expiry: number[]; held_to_hedge_expiry: number[] };
  roll_plan: string; pricing: string;
}
export interface TimeHedges { near_expiry?: string; later_expiries?: string[]; suggestions: TimeHedge[]; no_hedge_reason: string | null; assumptions: string[] }
export interface Hedges {
  band_pct: number; before: HedgeMetrics; rules: string[]; note: string; no_hedge_reason: string | null;
  suggestions: {
    side: "upside" | "downside"; title: string; hedge_cost: number; stress_loss_reduced_by: number;
    worst_before: number; worst_after: number; min_profit_given_up: number; still_meets_range_profit: boolean;
    pricing: string; before: HedgeMetrics; after: HedgeMetrics;
    add_leg: { expiry: string; strike: number; right: Right; lots: number; price: number; price_basis: string };
  }[];
  futures?: FuturesHedge;
  time_hedges?: TimeHedges;
}

export interface Slot {
  rank: number; title: string; strategy: Analysis | null; flag: string | null; empty_reason: string | null;
}

export interface OptimizeResult {
  found_qualifying: boolean; headline: string; slots: Slot[]; excluded_count: number; notes: string[];
  stats: { candidates_validated: number; milp_solves: number; expiries_searched: string[]; seconds: number };
  reference_spot: number; spot_status: DataStatus; spot_updated_at: string | null; data_status: string[];
  chain_as_of: Record<string, string>; disclaimer: string;
  underlying?: string; lot_size?: number;
  futures_alternative?: Analysis | null; futures_alternative_note?: string | null;
}

export interface IndexInfo { code: string; name: string; exchange: string; lot_size: number; strike_step: number; weekly: boolean; expiry_weekday: number; available: boolean; unavailable_reason?: string; popular?: boolean; group?: string }
export interface IndexQuote { code: string; name: string; spot: number; prev_close: number | null; change: number | null; change_pct: number | null; status: string; updated_at: string | null }

export interface OptimizeRequest {
  underlying: string; lot_size: number | null;
  down_pct: number; up_pct: number; target_profit: number; capital: number | null;
  max_lots_per_strike: number; limit_scope: "instrument" | "strike"; max_total_lots: number | null;
  max_legs: number; expiries: string[] | null; auto_expiries: number; risk_profile: string;
  max_loss: number | null; defined_risk_only: boolean; require_bid_ask: boolean; max_spread_pct: number;
  stress_points: number[]; num_strategies?: number;
}

export interface Curve {
  x: number[]; expiry: number[]; legs: number[][]; mtm?: number[]; mtm_as_of?: string;
  breakevens: number[]; kinks: number[]; expiry_exact: boolean; interpolation: string;
  reference_spot: number; center: number;
  max_profit: number | null; max_loss: number | null; max_profit_unlimited: boolean; max_loss_unlimited: boolean;
}

/** `off` is a UI-only flag: the leg stays in the table but is left out of every calculation (see onLegs in lib/slots). */
export interface LegIn { expiry: string; strike: number; right: Right; lots: number; price?: number | null; off?: boolean; }

const TOKEN_KEY = "qd_token"; // optional shared API token (only if QD_API_TOKEN is set on the server)

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const tok = sessionStorage.getItem(TOKEN_KEY);
  if (tok) headers["X-QD-Token"] = tok;
  const r = await fetch(path, { ...init, headers: { ...headers, ...(init?.headers as Record<string, string>) } });
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`;
    try {
      const j = await r.json();
      msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j);
    } catch { /* keep default */ }
    throw new Error(msg);
  }
  const ct = r.headers.get("content-type") ?? "";
  return (ct.includes("json") ? r.json() : r.text()) as Promise<T>;
}

const post = <T,>(p: string, body: unknown) => req<T>(p, { method: "POST", body: JSON.stringify(body) });

export const api = {
  health: () => req<{ ok: boolean; execution_enabled: boolean; disclaimer: string }>("/api/health"),
  meta: () => req<{ lot_size: number; strike_step: number; data_source: string; disclaimer: string; costs: CostConfig }>("/api/meta"),
  status: () => req<AdapterStatus>("/api/broker/status"),
  connect: (body: Record<string, unknown>) => post<AdapterStatus>("/api/broker/connect", body),
  disconnect: () => post<AdapterStatus>("/api/broker/disconnect", {}),
  expiries: (underlying = "NIFTY") => req<{ expiries: string[] }>(`/api/market/expiries?underlying=${underlying}`),
  indices: () => req<{ indices: IndexInfo[]; lot_size_note: string }>("/api/indices"),
  indexQuotes: () => req<{ quotes: IndexQuote[] }>("/api/market/indices"),
  futuresPlan: (body: Record<string, unknown>) => post<FuturesHedge>("/api/hedge/futures-plan", body),
  futures: (underlying = "NIFTY") => req<{ underlying: string; lot_size: number; futures: FutureQuote[] }>(`/api/market/futures?underlying=${underlying}`),
  chain: (expiry: string, underlying = "NIFTY") => req<OptionChain>(`/api/market/chain?expiry=${expiry}&underlying=${underlying}`),
  record: () => post<{ path: string; chains: number; recorded_at: string }>("/api/market/record", {}),
  evaluate: (body: Record<string, unknown>) => post<Analysis>("/api/strategy/evaluate", body),
  analyzeStatic: (body: Record<string, unknown>) => post<Analysis>("/api/strategy/analyze", body),
  curve: (body: Record<string, unknown>) => post<Curve>("/api/payoff/curve", body),
  optimize: (body: Partial<OptimizeRequest>) => post<OptimizeResult>("/api/optimize", body),
  strategies: () => req<SavedRow[]>("/api/strategies"),
  strategy: (id: number) => req<{ id: number; name: string; payload: { legs: LegIn[]; down_pct: number; up_pct: number; target_profit: number | null; underlying?: string | null } }>(`/api/strategies/${id}`),
  save: (body: Record<string, unknown>) => post<{ id: number }>("/api/strategies", body),
  remove: (id: number) => req<{ ok: boolean }>(`/api/strategies/${id}`, { method: "DELETE" }),
  compare: (ids: number[]) => post<{ reference_spot: number; items: { id: number; name: string; analysis: Analysis; curve: Curve }[] }>("/api/strategies/compare", { ids }),
  report: (analysis: Analysis, title?: string, curve?: Curve | null, capital?: number | null) => post<string>("/api/report", { analysis, title, curve, capital }),
  historyStats: (convention: string) => req<HistoryReport>(`/api/history/stats?convention=${convention}`),
  historyFetch: () => post<{ symbol: string; bars: number; source: string }>("/api/history/fetch?years=10", {}),
  historyImport: (csv: string) => post<{ bars: number }>("/api/history/import-csv", { csv }),
  costs: () => req<CostConfig>("/api/settings/costs"),
  saveCosts: (c: CostConfig) => req<CostConfig>("/api/settings/costs", { method: "PUT", body: JSON.stringify(c) }),
  audit: () => req<{ at: string; event: string; detail: Record<string, unknown> }[]>("/api/audit?limit=50"),
};

export interface SavedRow {
  id: number; name: string; created_at: string; reference_spot: number; data_source: string; summary: string;
  strategy_name: string; min_profit_in_range: number; max_loss: number | null; naked: boolean;
  /** index it was built on; absent for strategies saved before this was recorded */
  underlying?: string | null;
}

type Pcts = Record<string, number | null>;
export interface HistSummary {
  available: boolean; reason?: string; periods: number; from: string; to: string; mean_pct: number; std_pct: number;
  annualised_vol_pct: number; up_weeks: number; down_weeks: number;
  percentiles: { abs_close_to_close: Pcts; up_moves: Pcts; down_moves: Pcts; up_excursion: Pcts; down_excursion: Pcts; open_to_close_abs: Pcts };
  exceedance_pct_of_weeks: Record<string, { close_abs: number; close_up: number; close_down: number; intraperiod_up: number; intraperiod_down: number }>;
}
export interface HistoryReport {
  available: boolean; reason?: string; source: string; symbol: string; synthetic: boolean;
  methodology: { convention: string; anchor_weekday: number; definition: string };
  all: HistSummary; rolling: Record<string, HistSummary>;
  regime: { recent_13w_std_pct: number; long_std_pct: number; ratio: number | null; label: string | null };
  profiles: Record<string, { coverage_target_pct: number; down_pct: number; up_pct: number; observed_close_coverage_pct: number; observed_intraperiod_coverage_pct: number; note: string }>;
  recent_weeks: { start: string; end: string; close_to_close_pct: number; up_excursion_pct: number; down_excursion_pct: number }[];
  histogram: { from_pct: number; to_pct: number; count: number }[];
}

/** Convert analysis legs (side + lots) back to engine legs (signed lots) for curve/save calls. */
export function toPricedLegs(a: Analysis): PricedLeg[] {
  if (a.priced_legs) return a.priced_legs;
  return a.legs.map((l) => ({
    expiry: l.expiry, strike: l.strike, right: l.right, lots: l.side === "BUY" ? l.lots : -l.lots,
    entry_price: l.entry_price, price_basis: l.price_basis, iv: l.iv,
    quote_bid: l.bid, quote_ask: l.ask, quote_ltp: l.ltp,
  }));
}

export interface RepairLeg { expiry: string; strike: number; right: "C" | "P"; lots: number; price: number; price_basis: string }
export interface RepairState { min_profit_in_range: number; max_loss: number | null; max_loss_unlimited: boolean; levels: Record<string, number> }
export interface RepairSuggestion { id: string; title: string; add_legs: RepairLeg[]; premium: number; after: RepairState; pricing: string }
export interface Repairs {
  floor: number; before: RepairState; pool: Record<string, RepairSuggestion>;
  max_loss: string[]; levels: Record<string, string[]>; note: string;
}

export const riskOf = (a: Analysis): RiskMetrics => ({
  meets: a.target !== null ? a.meets_target : null, naked: a.naked, unlimited: a.max_loss_unlimited,
  minProfit: a.min_profit_in_range, maxLoss: a.max_loss, rewardRisk: a.reward_risk, returnOnMargin: a.return_on_margin,
});
export const summaryOf = (a: Analysis) => ({ ...riskOf(a), legs: a.legs.length });
