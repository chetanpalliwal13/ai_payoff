# Multi-strategy workspace in the QuantDrift Live builder (codebase investigation)

Sources are repo files, cited as `path:line` (paths relative to the worktree root `D:\project\ai_payoff\.claude\worktrees\remote-branches-e77d53`). No web research; code-reading only. No source files were modified.

## Q1. What state is per-strategy vs shared today, and what would a `StrategySlot` look like?

### Takeaway
Everything a user edits lives in a handful of `useState`s inside `Builder()` (one strategy only); index, chain, expiry list and quotes are shared market context. Slots can be introduced by lifting the per-strategy fields into one `StrategySlot` object and keeping one `useVersions` instance per slot (with a per-slot storage key).

### Cited Findings
- Per-strategy state in `Builder()`: `legs`, `maxLots`, `down`, `up`, `target` (`frontend/src/pages/Builder.tsx:216-220`), `analysis` + `analysisKey` (`:223-224`), `manual` (`:225`, `touch()` at `:229`), `okAt`, `err`, `busy` (`:228,231,232`), `ver = useVersions<BState>("qd_versions_build", fetchB, normB)` (`:230`), `saveName`/`saveOpen` (`:233,237`). `tick`/`force` ref is the recalc trigger (`:226-227,294`).
- `BState` (the versioned snapshot) = `{legs, down, up, target, maxLots, manual?, underlying?}` (`:30`). Snapshots are debounced 600 ms and committed via `ver.commit` (`:271-276`); `ver.annotate` attaches summary metrics once an analysis arrives (`:277-280`).
- Shared, not per-strategy: `index` (state, persisted `localStorage["qd_live_index"]`, `:209,239`), `infos` (`:210`), `expiries` list (`:211`), the chart expiry chip `expiry` (`:212`; it is really a "chain view" cursor, not a strategy property: legs carry their own `expiry`), `chain`/`chainError`/`status` from `useMarket(expiry, index)` (`:213`), `spot`, `atmIv`, `sigma`, `strikes`, `maxOI` (`:322-335`), `lowTab`, `tip`/`tipA`/`tipCache` hover preview (`:349-353`), `capital` (App context, `qd_capital`).
- `Builder` page is re-mounted on every nav (`App.tsx:224-230` renders it only when `page==="build"`), so all slot state must be persisted to survive navigation; only `Plan` is kept mounted (`App.tsx:223`).
- Existing persistence: `qd_versions_build` + `qd_versions_build:cur` (history, max 30 + Original, `useVersions.ts:7,19-37`), `qd_live_index`, `qd_index` (plan index), `qd_capital`, Plan form under `STORE` (`Plan.tsx:34,63`). `useVersions` takes a `storageKey`, so multiple instances with different keys work out of the box; but it is a hook, so a variable number of instances is not possible inside one component.
- `useVersions` internals that matter: `commit` closes over `currentId` (`:51-63`); background scorer `useEffect` (`:89-103`) fires `fetchSummary` (evaluate with `light:true`) for the Original + newest 8 unscored steps, one at a time, 2.5 s idle, skipping `document.hidden`; `busy` is per hook instance, so N slots = N concurrent background scorers.
- Stateless analysis: `api.evaluate` is `POST /api/strategy/evaluate` (`api.ts:165`); body is `{legs, down_pct, up_pct, target_profit, max_lots_per_strike, light?, underlying}`; backend reads only live chain/spot + cost settings, keeps no per-user strategy state (`backend/app/main.py:215-226,271-311`). So N slots = N independent calls.

### Inferences
- Proposed type (put in `frontend/src/lib/slots.ts`):
```ts
export interface StrategySlot {
  id: string;                 // uid, stable key for React + storage
  name: string;               // "Strategy A" / user rename / saved name
  color: string;              // CSS var, assigned from SLOT_COLORS by position at creation, kept stable
  legs: LegIn[];
  down: number; up: number; target: number | null; maxLots: number;
  manual: string[];           // legKey()s edited by the user
  includeInCompare: boolean;  // chip toggle for overlay + combined
  // not persisted (derived/in-memory): analysis, analysisKey, busy, err, okAt
}
interface Workspace { v: 1; index: string; activeId: string; slots: StrategySlot[]; compareOpen: boolean }
```
- Storage: `localStorage["qd_workspace_v1"]` holds `Workspace` (slots without analysis). History per slot: key `qd_versions_build:${slot.id}`; keep today's `qd_versions_build` as slot A's key on migration so existing history is not lost. Max 4 slots x 31 versions is small; but each `Version<BState>` embeds legs only (analysis summary is tiny) so quota is fine. On delete of a slot, `localStorage.removeItem` its version keys.
- Do NOT call `useVersions` N times. Instead make the hook keyed by `activeSlot.id`: `useVersions<BState>(\`qd_versions_build:${activeId}\`, ...)`. Hook state is initialised from storage in a lazy `useState`, so switching slots must remount the part that holds the hook: render `<SlotEditor key={slot.id} .../>` (or reload via a `key` on a small wrapper) so the hook re-initialises. Non-active slots then have no running background scorer, which also limits backend load. Their headline metrics for the Compare view come from the per-slot `analysis` cache (see Q3), not from version summaries.
- Cleanest refactor: split `Builder()` into (a) `Builder` shell: index, chain, workspace state, slot strip, Compare view; (b) `SlotEditor` (keyed by slot id): everything from line 216 onwards that is per-strategy (legs table, assumptions, save, versions, right column). Chain stays in the shell and receives `onAdd(k,r,dir)` that mutates the active slot.

### Gaps
- `Builder.tsx` is 737 lines of dense inline code; I did not trace every closure (e.g. `tip` hover preview `hypo()` uses `legs`; it will just need the active slot's legs).

---

## Q2. UI design: slot chips, Compare view, overlay, combined portfolio, chain click-to-add

### Takeaway
Add a slot strip above the left card's legs table (chips: select, rename inline, duplicate, delete, "+", max 4) and a right-column "Compare" mode that reuses `CompareTable` styling, `PayoffChart` with N series, and an optional "Combined" curve. Chain click-to-add (`add()`) already operates on `legs`; it just needs to write into the active slot.

### Cited Findings
- Left card today: header "New strategy" with leg count + Reset/Clear (`Builder.tsx:495-502`), legs table (`:504-561`), multiplier/price/premium row (`:563-575`), buttons Add leg / Assumptions / Save / Recalculate (`:576-581`), save form (`:582-590`), status pills (`:605-616`), tabs chain/ready/saved (`:618-630`) with chain table (`:632-690`), Ready-made gallery (`:691-695`), version list (`:696-707`).
- Chain click path: `cell()` builds bid/ask buttons that call `add(k, r, ±1)` (`:417-424`); `add()` does `touch(legKey)` and `setLegs(ls => ...)` with net-per-instrument logic and `maxLots` cap (`:393-404`). Chain cells highlight the held position via `legs.find(...)` (`:414`) and show B/S tags; hover `TipCard` previews the post-click analysis vs `analysis` (`:490`, `:354-378`). Ready-made `template()` replaces `legs` (`:406-411`); `mapLegs()` appends suggestion legs (`:439-443`); `onApplyHedge` appends (`:733`).
- Right column: tinted stat grid via local `StatGrid` + `statItems(a)` (`:116-127,464-478,713-718`), `Explorer compact` payoff card (`:719-725`), Greeks card (`:726-730`), then `StrategyDetail hideChart` below (`:733`).
- `plan/CompareTable.tsx` takes `rows: {rank,title,a: Analysis}[]`, `selected`, `bestRank`, `onSelect(rank)`; columns: strategy, max profit, max loss, breakevens, net premium, margin, return on margin, risk (`CompareTable.tsx:7,38-100`). It is rank-based (number keys) and has `min-w-[960px]`, too wide for the 7/12 right column, and displays `r.title` + rank badge; it has no colour swatch or include toggle.
- `Saved.tsx` already implements the "overlay up to 3 payoffs" pattern: `COLORS = [--series-1,2,3]` (`:10`), `series = items.map((it,i)=>({name,x,y,color:COLORS[i],primary:i===0,width:2}))` (`:107`), legend of coloured dashes (`:195-199`), `<PayoffChart series reference breakevens={[]}/>` (`:200`), and a metrics table (`:201-215`). Max 3 with comment "palette stays distinguishable" (`:10,105`). Theme provides `--series-1..5` in both light and dark (`index.css:29-33,69-73`).
- `Plan.tsx` shows results with `view` cards/table, passes `all={shown.map(...)}` to `StrategyView` for the compare table; "Edit in builder" = `mapToBuilder(toLegs(cur), "plan", meta)` (`Plan.tsx:182,193-200`).

### Inferences
UI spec:
1. **Slot strip** (new component `frontend/src/components/builder/SlotStrip.tsx`) at top of the left card, between the header (`:495-502`) and the legs table. Chip = colour dot + name + leg count; active chip highlighted with the existing `Chip on` style (`ui.tsx`) or the pill-tab styling from `lowTabs` (`:619-629`). Actions: click = activate; double-click or pencil = inline rename; kebab or hover buttons = Duplicate (clones legs/params, new id, name "X copy", disabled at 4), Delete (confirm if legs>0; at least 1 slot always), "+" = new empty slot (disabled at 4). Checkbox/eye on each chip = `includeInCompare`. Header text becomes `{slot.name}` instead of fixed "New strategy" (`:496`), and the section `aria-label`.
2. **Right column mode switch**: pill tabs "Active strategy | Compare (n)" at the top of the right column (`:712`). "Active" = today's stat grid + Explorer + Greeks unchanged. "Compare" (enabled when >= 2 slots have legs) shows:
   - Header legend chips (colour = slot colour, name, include toggle, "Combined portfolio" toggle).
   - **Metrics table** (new `components/builder/SlotCompare.tsx`): rows = metrics, columns = slots (transpose of `CompareTable`; fits 7/12 width better than the row-per-strategy layout). Rows: Legs, Net credit/debit, Max profit, Max loss, Risk/reward, Breakevens, Min/Max in range, Margin, Return on margin, Theta/day, Delta, Meets target. Reuse `statItems(a)` logic (`:464-478`) by extracting it from `Builder` into `lib/statItems.tsx` so the single-strategy grid and the compare table share one definition; highlight best per row (higher profit, lower loss/margin) with the existing `good-soft` tone. If a simpler first cut is wanted, map slots to `CompareRow[]` (`rank = index+1`, `title = slot.name`) and render `CompareTable` with `flat`; add an optional `swatch?: string` field to `CompareRow` and drop `min-w-[960px]` to `min-w-[720px]`. Recommended: new transposed table, because CompareTable's rank/trophy semantics and sort do not fit.
   - **Overlay payoff chart** (Q3).
   - **Combined portfolio** card: net P&L of selected slots summed, with its own stat strip (max profit/loss from curve, breakevens, total margin = sum, total net premium = sum).
3. **Chain targeting**: the chain stays in the left card; `add()`, `cell()` (position highlight at `:414`), `hypo()` (`:354`), `template()`, `mapLegs()`, `onApplyHedge` all read/write the active slot only. Add a small label above the chain "Adding to: <chip colour> <slot name>" so intent is clear. Optional enhancement: in `cell()`, show faint dots for legs held in other slots at that strike (the "other slots" tag) so the user sees overlap; keep B/S tag for active slot only.
4. **Switching slots** just changes `activeId`; each slot's `analysis` is cached in a `Record<id, {analysis, key}>` in the shell so switching is instant and Compare can render without refetch.

### Gaps
- Mobile layout (<xl) was not assessed; the grid is single column below xl (`:492`), so the slot strip should be horizontally scrollable (`no-scrollbar overflow-x-auto`, as in `IndexBar` `:153`).

---

## Q3. Does the chart support multiple curves? What backend work is needed? Performance / hang risk?

### Takeaway
`PayoffChart` already renders N series, but zones/extremes/hover marker/tooltip rows are keyed to a single "primary" series and the tooltip labels are hardcoded; Explorer builds only 2-3 series from one curve. Backend needs no new endpoint: the frontend can call `/api/strategy/evaluate` once per slot (already needed for stats) and `/api/payoff/curve` once per slot (+ once for the combined legs). Perf caveat: `evaluate` does CPU work on the asyncio event loop, which is the likeliest cause of periodic hangs, so calls must be serialised/throttled.

### Cited Findings
- `PayoffChart` props: `series: Series[]` (name, x, y, color, dashed, width, primary, faint, split), `reference`, `range`, `sigma`, `breakevens`, `marker`, `highlight`, `domain`, `onPick`, `height` (`PayoffChart.tsx:7-31`). It draws every series (`:233-249`), computes the y-domain over all non-faint series (`:79-95`), but: profit/loss zone fills, extremes guides ("Best/Worst in view"), edge P&L dots, marker/highlight values, and hover circle all use `primary = series.find(s=>s.primary) ?? series[0]` (`:76,113-121,125-126,129-134,140,269-292,309-314`). `breakevens` is a single array drawn as black circles (`:251-257`). The hover tooltip lists all non-faint series but renames them: `s.split ? "P&L on expiry" : s.name.replace(/^Est\. MTM( today)?/, "P&L on target date")` (`:322-328`), so slot names would be replaced for the primary split series. Primary + `split` is coloured `--good/--bad` regardless of `color` (`:234-242`): not suitable for per-strategy colours.
- `Saved.tsx` proves multi-series works with `primary: i===0`, no `split`, one colour each (`Saved.tsx:107`), at the cost of zones following series 0 only and `breakevens={[]}`.
- `Explorer` is single-strategy: it takes `legs: PricedLeg[]`, fetches one curve (`Explorer.tsx:84-95`, `api.curve({legs, reference_spot, center, window_pct:15, step_pct:0.25, include_mtm:true, mtm_days_forward, lot_size})`), builds `series` = expiry (primary, split) + optional MTM + optional per-leg faint curves (`:130-139`), and owns slider/zoom/target-date/tabs/tables state. It has no concept of comparison. `LEG_COLORS` is a separate palette (`:38`).
- Backend `evaluate`: `async def strategy_evaluate` prices legs (awaiting `svc.chain` with `max_age=5.0` per leg, per-(underlying,expiry) `asyncio.Lock`, `services.py:105-120`), builds `PayoffEngine`, runs `analyze(...)` synchronously, and unless `light` also runs `suggest_hedges` and `suggest_repairs` synchronously (`main.py:271-311`). Only `/api/optimize` is offloaded with `asyncio.to_thread` (`main.py:409`); a grep for `to_thread|Semaphore|rate|slowapi` across `backend/app` found nothing else. No rate limiting or concurrency guard exists on any endpoint (only CORS middleware, `main.py:56`).
- `light:true` = cached chains only, no hedge/repair, "never touches the live feed" (`main.py:225,229-241,292-293`): this is what `fetchB` and the tip preview use (`Builder.tsx:43,373`).
- `/api/payoff/curve` (`main.py:346-369`) is a pure computation on `legs: list[Leg]` (needs `entry_price`; that is what `analysis.priced_legs` supplies), `reference_spot`, `center`, `window_pct`, `step_pct`, `include_mtm`, `mtm_days_forward`, `lot_size`. Defaults lot size to `service().lot_size` (NIFTY) if omitted (`:360`), so callers must pass `lot_size` for non-NIFTY (Explorer does, via `lotSize` prop `Builder.tsx:721`).
- Curve grid: `x` = `center*(1±k*step)` plus every strike and breakeven of THAT strategy (`engine/payoff.py:296-319`), so x arrays differ per strategy; `expiry` P&L is exact piecewise-linear between kinks, `curve.legs[i]` is each leg's P&L, `expiry` is their sum (`:303-308`).
- Existing client-side debounce: Builder evaluate effect 350 ms (`Builder.tsx:307-320`), Explorer curve 120 ms (`Explorer.tsx:88-93`), tip preview 160 ms with a 200-entry cache (`:353,372-377`), version scoring 2.5 s idle (`useVersions.ts:7-9`). Every leg-change fires evaluate + curve (+ tip + scoring) from the one active strategy already.
- The user report of the backend "hanging periodically" fits with sync CPU in async handlers (hedges/repairs/MTM) blocking the loop and the websocket/chain refresh in `main.py:172-198`; I did not profile this, so it is a hypothesis.

### Inferences
- **Overlay changes (frontend only)**:
  - `PayoffChart`: add `Series.label?: string` (tooltip text; fallback to the current rename logic only when `label` absent), `Series.noZone?: boolean`; add prop `zones?: "primary" | "none"` (default `"primary"`) so the overlay disables profit/loss fills and extremes (otherwise they follow only series 0 and mislead); add prop `breakevenMarks?: {x:number;color:string}[]` (or `breakevens` per series) to draw coloured ticks per slot; make the hover dot loop over series (colour each). Use `split:false` for slot lines so `color` is honoured. Legend: render outside the chart (like `Saved.tsx:195-199`) or add an in-chart legend prop; include/exclude toggles live in the legend chips and simply filter `series`.
  - New `components/builder/CompareChart.tsx`: props `{slots: {slot, curve}[], combined?: Curve, reference, range}`; builds `Series[]` with `color: slot.color`, adds combined as a dashed thick `--ink` line (`dashed:true,width:2.5`), passes `zones="none"`; reuse zoom chips from Explorer (`±15/10/5/3/1`) via a small extracted `ZoomChips`. It does not need Explorer's slider/MTM; keep Explorer for the Active mode untouched (Explorer stays a single-strategy component).
  - Colours: up to 4 slots -> `["--series-1","--series-2","--series-3","--series-4"]`; 5 is available but cap at 4 (matches "max 4"). `Saved.tsx` caps at 3 for distinguishability; verify colour-blind separation of series-3 (green #00b894) vs `--good` used for profit zone (they are close); drop the zone fills in overlay mode (above) to avoid confusion.
- **Backend**: no new endpoint required. Optional later: `POST /api/strategy/compare-live` accepting `[{id,legs,...}]` that evaluates all in one request (saves round trips, allows `asyncio.to_thread` once and a shared chain fetch). Not needed for v1.
- **Per-slot data fetching**: keep one `evaluate` per slot (non-light for the active slot, which feeds hedges/repairs/StrategyDetail; `light:true` for inactive included slots - it returns all metrics Compare needs: `max_profit`, `max_loss`, `breakevens`, `margin`, `net_premium`, `greeks`, `priced_legs`, `stress`; only hedges/repairs are missing). Plus one `curve` call per included slot (`mtm` off with `include_mtm:false` for speed in overlay; `window_pct:15`). Hold in `slotData: Record<id, {key, analysis, curve}>` keyed by `JSON.stringify({legs,down,up,target,maxLots,index})` so unchanged slots never refetch.
- **Combined portfolio**: preferred = one extra `api.curve` call with the concatenation of selected slots' `priced_legs` (backend sums leg P&L, applies exact kinks and MTM, correct lot size). Because `analysis.priced_legs` carries each leg's `entry_price`, no re-pricing is needed. Fallback client-side: resample each slot's `expiry` onto the union of all `x` arrays using `interp` (`lib/interp`), then add; exact for expiry because union contains every kink. MTM curves are not exactly summable on mismatched grids (model values, linear interpolation approximate: `payoff.py:312-314`), another reason to prefer the backend call. For combined stats (max profit/loss, breakevens), `/api/payoff/curve` already returns `breakevens`, `max_profit`, `max_loss`, `*_unlimited` (`main.py:363-368`). Combined margin: sum of slot margins is an upper bound (the engine margin for the merged legs would be lower if spreads net); label "sum of strategies (no netting)", or call `evaluate` on merged legs (light) for a netted margin. Recommended: one non-light-free `evaluate({legs: merged, light:true})` for the combined card: gives margin/greeks/breakevens/net_premium of the merged book in one call and its `priced_legs` feeds the curve call.
- **Perf plan**: (1) add a small client request queue `lib/queue.ts` (concurrency 2) wrapping `api.evaluate`/`api.curve` for slot refreshes; (2) only the active slot uses the 350 ms live debounce; inactive slots refresh lazily when Compare opens or when they become stale (key mismatch), staggered; (3) skip background `useVersions` scoring for non-active slots (they are not mounted); (4) bump `tipCache` key to include slot id? Not needed: key already includes legs; (5) backend hardening recommended in parallel (M): wrap the CPU parts of `strategy_evaluate` (`analyze`, `suggest_hedges`, `suggest_repairs`) in `await asyncio.to_thread(...)` and add a module-level `asyncio.Semaphore(3)` so N slots cannot starve the websocket; this is a pre-existing risk that multi-slot makes more visible.

### Gaps
- I did not measure evaluate/curve latency or find the cause of the reported hangs; sizing the queue concurrency needs a quick timing run.
- Did not read `engine/analysis.py`, `hedge.py`, `repair.py` internals to confirm which part dominates CPU time.

---

## Q4. One shared index per workspace, or an index per slot?

### Takeaway
Recommend one index per workspace (slots share the index). It matches the current architecture, avoids lot-size/currency/axis problems, and keeps the compare chart meaningful; offer "Duplicate to another index" later only as a separate workspace/tab.

### Cited Findings
- `switchIndex(c)` clears legs, manual, analysis, expiry, expiries and resets tab, because "legs from another index must never be priced against this chain" (`Builder.tsx:240-244`).
- `useMarket(expiry, index)` opens ONE websocket for ONE (index, expiry) chain; chain is discarded unless `chainRaw.underlying === index` (`useMarket.ts:5-41`, `Builder.tsx:213-214`). The option chain panel, `hypo`, ATM strike, `sigma`, `template()`, `strikes`, `maxOI` all derive from the single `chain`.
- Backend `evaluate` takes one `underlying` per request and uses `lot_for(und)` (`main.py:226,274-284`); NIFTY lot comes from the adapter, other indices from registry (`services.py:82-85`). `Analysis.underlying` and `lot_size` are returned (`api.ts:83,73`). `UnderlyingCtx` provides the index to children (`Builder.tsx:482`, `lib/underlying`), and `PayoffChart`/`Explorer` read it via `useUnderlying()` for labels (`PayoffChart.tsx:63`, `Explorer.tsx:57`).
- X axis = underlying level; two indices would not share an x axis (NIFTY ~ 24k vs BANKNIFTY ~ 52k). Only `pct`-from-spot would be comparable.
- BState already stores `underlying` (`Builder.tsx:30,271`), so a per-slot index is data-model-possible, and `StrategyDetail`/Explorer render with `UnderlyingCtx`.

### Inferences
- Shared index: on `switchIndex` with a non-empty workspace, show a confirm ("Switching to X will clear N strategies" or "Start a new workspace for X") and save the old workspace to `qd_workspace_v1:${index}`; i.e. store a workspace per index (`qd_workspace_v1:NIFTY`, ...), restoring when the user switches back. This is a cheap, safe improvement over today's destructive reset (legs lost; only version history remains) and lines up with `qd_live_index`.
- If per-slot index is ever wanted, it needs: per-slot chain subscription (N websockets, but IBKR streams one expiry at a time: `services.py:122-124`), overlay on a %-move axis, no combined portfolio. Not worth it.

### Gaps
- Product intent on cross-index comparison (e.g. "NIFTY straddle vs BANKNIFTY straddle") is unknown; if desired, it should be a %-based compare in Saved rather than Live builder.

---

## Q5. Edge cases

### Takeaway
Most edge cases reduce to: (a) combined view must use the merged leg list from one engine call, not summed numbers; (b) expiry and lot size differences are handled correctly by the engine but must be surfaced; (c) the Plan handoff and persistence need an explicit "new slot vs replace" rule.

### Cited Findings
- Mixed expiries: legs carry their own `expiry` (`LegIn`, `api.ts:131`; `Builder.tsx:397-401` keys net position by `expiry|strike|right`); curve is valued at the FIRST expiry with other legs model-valued (`curve.expiry_exact`, `interpolation` text, `payoff.py:303,311-313`; Explorer shows "Model value (mixed expiries)", `Explorer.tsx:194`). `firstExpiry` drives the MTM date slider (`Explorer.tsx:71-72`).
- Expired legs: `fetchB` returns null if any leg expiry `< today` (`Builder.tsx:41-42`); `useVersions` marks the step `failed`.
- Lot size: a single `lot_size` per analysis (`Analysis.lot_size`, `api.ts:73`); `curve` accepts `lot_size` (`main.py:354,360`). With one shared index there is one lot size for all slots. The chain shows `chain.lot_size` (`Builder.tsx:175,445`); NIFTY lot sourced from the adapter, can change between data sources.
- Duplicate legs across slots: `validate_legs(legs, max_lots, limit_scope)` enforces max lots per instrument per evaluate call (`main.py:279`), so merged legs where two slots hold the same instrument would be netted by lots only if merged first; `curve`/`analyze` on a leg list with duplicate instruments treats them as separate legs (cost per leg: brokerage per order is additive, `analysis.costs.orders`).
- Save: `doSave` posts `analysis.priced_legs` with name/ref spot/down/up/target (`Builder.tsx:296-305`); `POST /api/strategies` recomputes analysis server-side and stores it (`main.py:446-457`); Saved page lists them, compares up to 3 (`Saved.tsx:105`), and "Open in builder" in Saved only opens `StrategyDetail` below, not the builder (`Saved.tsx:182,220`).
- Plan handoff: `mapToBuilder(legs, from, meta)` sets `backTo`, `builderMeta`, `builderLegs`, navigates to "build" (`App.tsx:118-121`). In `Builder` the effect at `:255-268` consumes `builderLegs`: calls `ver.reset(...)` (wipes history, Original = plan strategy), sets legs/params, `adoptIndex(planIndex)`, sets expiry, then `setBuilderLegs(null)`. So today the handoff REPLACES the current strategy and its history. The "Back to results" banner uses `backTo` (`:484-489`). The mount effect at `:251-253` restores from `ver.current` only when no handoff is pending.
- Index mismatch on handoff: `adoptIndex(planIndex)` switches the Live index silently (`:265`), but unlike `switchIndex` it does not clear expiries/analysis.

### Inferences
- **Expiry mismatch across slots**: compare overlay/table is fine (each slot values at its own first expiry; label each slot's "valued at <first expiry>" in the legend, and mark "model value" when `!curve.expiry_exact`). For Combined with different first expiries, the engine's curve is valued at the earliest expiry with later legs modelled: show a caution chip "Combined is valued at <date>; later legs are estimates" and disable the Combined toggle only if a slot is expired. A slot with expired legs shows a warning chip and is excluded from Compare.
- **Lot sizes**: one index => one lot size, no conversion. Show `lot` in the Compare header; if `chain.lot_size` differs from a slot's stored `analysis.lot_size` (data-source switch), mark the slot stale and re-evaluate (key includes `lot_size`).
- **Duplicated legs in Combined**: merge by `legKey` before sending: sum lots (opposites cancel; keep `price` of the first), then call `evaluate({light:true, legs: merged, max_lots_per_strike: Infinity?})`. Note `maxLots` is per slot; for merged use `max(sum of slot maxLots)` or `Math.max(...abs lots)` so `validate_legs` doesn't 422. Show "Combined merges N overlapping legs" with a tooltip listing them. This also yields correct netted margin and costs.
- **Persistence**: workspace in one key (Q1), debounced write 400 ms on slot changes; include schema `v:1` and migration from `qd_versions_build` (create slot A from `ver.current.state` = what the mount effect at `:251-253` does today). Guard quota with try/catch like `useVersions.ts:33-37`. Add "Save workspace" later: store the slot list server-side as a named group, via the existing `SavedStrategy` table (one row per slot with a shared `group` tag; needs a DB column `group_id` -> backend change, defer) or client-only export/import JSON (S).
- **Handoff**: change `mapToBuilder` semantic to carry `mode: "new-slot" | "replace-active"` in `BuilderMeta` (`App.tsx:35-38`). Default `"new-slot"`: in the consumption effect (`Builder.tsx:255-268`) create a new slot (if < 4, else toast and replace active or ask), named from `m.originalLabel` (e.g. "#2 Iron Condor (Plan)"), with its own fresh `useVersions` key whose Original is `m.original` (replaces the current `ver.reset` call, applied only to the new slot's hook, which requires the new slot to be mounted: so create the slot, set `activeId`, and pass `initialOriginal` through a ref/prop consumed by `SlotEditor` on mount). Plan's "Edit in builder" (`Plan.tsx:196`) and `onApplyHedge`/`onMap` (`:197-200`) keep working; "Apply hedge/suggestion" from Plan should also create a new slot unless the user wants to modify the previously-handed-off slot: tag slot with `origin: {plan rank, idx}` and offer "Update that slot" if the same strategy re-maps. Index: `adoptIndex(planIndex)` must follow `switchIndex` semantics when the workspace is non-empty and the index differs (confirm or save-per-index workspace).
- **Back to results** banner: remains tied to `backTo`; clear it when the active slot is changed or deleted, otherwise it implies the active slot still equals the Plan strategy.
- **Reset to ours / Original** per slot works unchanged since `useVersions` is per slot.
- **Capital**: shared (`qd_capital`) used by Greeks panel and stress test; Compare should show margin % of capital per slot and for combined (sum vs capital).

### Gaps
- Did not read `Saved` backend `SavedStrategy` schema for a group column, `History.tsx` (page is NIFTY weekly-move statistics; not related to strategy history despite the name; I only skimmed the route list), or `plan/StrategyView.tsx` beyond the props used by `Plan.tsx`.

---

## Q6. Effort estimate, implementation order, exact files and functions

### Takeaway
Overall size: L (about 5-8 dev days), best delivered in 5 increments where each is independently shippable. Highest risk: refactoring `Builder()` into shell + keyed `SlotEditor`.

### Cited Findings
(none external; plan derived from the files above)

### Inferences
Suggested order (each with S/M/L):

1. **Backend hardening (S-M, independent, do first)** - `backend/app/main.py` `strategy_evaluate` (`:271-311`): move `analyze`, `suggest_hedges`, `suggest_repairs` and `payoff_curve` engine work into `asyncio.to_thread`, add module-level `asyncio.Semaphore(3)`; no API change. Reduces hang risk before the frontend issues N parallel calls. Verify with a quick latency run of evaluate non-light vs light.
2. **Data model + persistence (M)** - new `frontend/src/lib/slots.ts` (`StrategySlot`, `Workspace`, `SLOT_COLORS`, `newSlot()`, `cloneSlot()`, `loadWorkspace(index)`, `saveWorkspace()`, migration from `qd_versions_build`), new hook `frontend/src/hooks/useWorkspace.ts` (`slots`, `activeId`, `update(id, patch)`, `add`, `duplicate`, `rename`, `remove`, `setInclude`; per-index storage key `qd_workspace_v1:${index}`; cleanup of `qd_versions_build:${id}`).
3. **Refactor Builder into shell + SlotEditor (M-L, riskiest)** - in `frontend/src/pages/Builder.tsx`: keep in shell `index`, `infos`, `expiries`, `expiry`, `useMarket` (`:209-215`), `spot/atmIv/sigma/strikes/maxOI/atmStrike/centreOnSpot` (`:322-347`), `IndexBar`, chain table JSX (`:632-690`), `switchIndex` (`:241-244`), `backTo` banner (`:484-489`), TipCard host (`:350-390,490`). Move into `SlotEditor` (new `frontend/src/components/builder/SlotEditor.tsx`, rendered with `key={slot.id}`): legs state wired to the slot (`legs/down/up/target/maxLots/manual` at `:216-229` -> read from `slot` + `onChange(patch)`), `ver = useVersions(\`qd_versions_build:${slot.id}\`)` (`:230`), version commit/annotate/restore effects (`:270-287`), evaluate effect (`:307-320`), `add()` (`:393-404`), `template()`, `mapLegs()`, `cell()` (needs `legs` of active slot), legs table, params, save (`:296-305,563-616`), right column (`:712-733`). Chain-in-left-card is awkward to split: simplest is to keep chain inside the left `<section>` of the shell and pass `legs`/`add` down via context or a render-prop `renderChain({legs, add, hoverProps})`. Extract `statItems` (`:464-478`), `StatGrid` (`:116-127`), `SideBadge`, to `frontend/src/components/builder/shared.tsx`. Deliver as a no-behaviour-change PR with exactly one slot.
4. **Slot strip + slot lifecycle (S-M)** - new `frontend/src/components/builder/SlotStrip.tsx` (chips, rename, duplicate, delete, +, include toggle; cap 4); add into shell above legs table; `Clear` (`:500`) only clears the active slot; Save defaults name to slot name (`startSave` `:295`); confirm on delete. Handoff: change effect `:255-268` and `BuilderMeta` (`App.tsx:35-38`, add `mode?: "new-slot" | "replace-active"`; default new-slot) plus `mapToBuilder` unchanged signature (`App.tsx:119-121`) so `Plan.tsx:196-200` needs no change except optional `mode`. `switchIndex` (`:241-244`) and effect `:265` use workspace-per-index save/restore.
5. **Compare view (M-L)** - `frontend/src/components/builder/SlotCompare.tsx` (metrics table, legend + include toggles, Combined toggle), `frontend/src/components/builder/CompareChart.tsx`, `frontend/src/hooks/useSlotData.ts` (per-slot `evaluate light` + `curve`, keyed cache, concurrency-2 queue, abort via `cancel` flag as in `Builder.tsx:310-319`), `frontend/src/lib/combine.ts` (`mergeLegs(slots)`, `unionGrid`/`sumCurves` fallback using `interp`). Right-column pill switch at `Builder.tsx:712`. `PayoffChart.tsx`: add `Series.label`, `zones` prop (`:62` signature, `:113-121`, `:204-205`, `:206-217`), per-series hover dots (`:309-314`) and tooltip label (`:322-328`), per-series breakeven marks (`:251-257`). `plan/CompareTable.tsx`: optional `swatch` field only if reused. Extract `statItems`.
6. **Polish (S-M)** - chain overlay dots for other slots' legs in `cell()` (`:413-437`); "Adding to: <slot>" label (`:647`); stale/expired/lot-mismatch chips; export/import workspace JSON; `Saved.tsx` "Open in builder" -> actually create a slot via `mapToBuilder` (currently only renders `StrategyDetail`, `:182,220`); optional "Save all slots" calling `api.save` per slot; combined-portfolio "Save as one strategy".

Effort summary: backend hardening S-M; data model/persistence M; Builder refactor M-L; slot strip S-M; Compare table + overlay + combined M-L; polish S-M. Total L.

Risks / decisions to flag to the product owner:
- Max 4 slots (colour palette has 5 series colours; `Saved` uses 3).
- Chain panel inside the left card makes the shell/SlotEditor boundary non-trivial (decision: render-prop/context).
- Inactive slots do not run version background scoring; their history only advances when active (acceptable).
- Combined margin: use a merged-leg `evaluate` (netted), not the sum of slot margins.
- `PayoffChart` zone/extremes/hover logic assumes a primary series: the overlay must disable them.

### Gaps
- No tests found/inspected (did not look for a test suite); recommend a unit test for `mergeLegs` and `sumCurves` (pure functions) and a Playwright smoke test of add/duplicate/delete/compare.
- Effort numbers are rough engineer-day guesses from code size, not measured.
