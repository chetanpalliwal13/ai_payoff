# Live builder UI plan: Upstox Pro review, compare rail, and the multi-asset Plan

Status: proposal, nothing built. Written 2026-12-20.

Evidence used, and its limits:
- One screenshot of the Upstox Pro strategy builder (BANKNIFTY long straddle), supplied by the product owner. All Upstox observations below come from that image only. I did not open Upstox, and sizes and colors are estimated by eye, not measured.
- Our own Live builder, opened on the local MOCK build at 1280 pixels wide with an iron condor loaded.
- Earlier research in this repo: `docs/ui-redesign-v3.md` (Sensibull and Dhan style), `docs/1lyoptions-design-tokens.md`, `docs/deep-research/reports/Trader features and multi strategy compare.md`, `docs/multi-asset-plan.md`. Competitor claims in those files are partly vendor-written or from search snippets. Treat them as leads, not facts.

## 1. What the Upstox Pro builder does well

Layout
- Two panes under a thin chrome. A narrow left pane (about a third of the width) holds only the legs. A wide right pane holds numbers, chart and simulators. Nothing else competes for the screen.
- The whole builder fits on one screen at 1763 by 938. The chart, the key numbers and the what-if sliders are all visible together, with no scrolling.
- Chrome is two thin rows: a market ticker (index, price, change, expiry) and a nav bar (product switcher, account P&L, text links, search, Funds).
- A dismissible banner sits over the right pane, and it does not push the layout.

Left pane
- A context strip under the instrument name: Futures price, DTE, PCR, Max Pain, IV, India VIX. One line, small, grey labels with dark values.
- Each leg is one row of 36 to 40 pixels: checkbox (include or not), a square B or S toggle, type select (CE or PE), lots stepper, expiry select, strike stepper, price box with a "Mkt" tag. Delete icon at the end.
- One full-width "Add leg(s)" bar under the rows, not a toolbar of five buttons.
- A pinned footer: Net premium payable, Required margin with a refresh icon, Available balance, and one primary button (Add funds). The money numbers never scroll away.

Right pane
- KPI block: a fixed 4 by 2 grid. Max Profit and Max Loss are the only items with a colored chip. POP, Breakevens (two values side by side), Risk/Reward, Days to expiry, Est. Margin and Net debit are plain text. Label small and grey, value larger and dark.
- Tabs Payoff, Table, Greeks as plain text with a thin underline on the active one.
- Chart: light grid, solid expiry line, dotted "today" line, pale green and red fills, black dots on breakevens, round slider handles. No card chrome around it.
- Greeks as one thin row under the chart: Delta, Theta, Gamma, Vega.
- Three what-if sliders under the chart, each paired with an input box: Days to expiry (shows a date), Implied Volatility, Underlying Range (spot). Moving a slider redraws the "today" line.

Type and controls (estimated)
- One neutral sans, similar to Inter. Body 12 to 14 pixels. Weights 400, 500, 600 only. Numbers use tabular figures and are right aligned in columns.
- Radius is small, about 4 to 6 pixels. Borders are 1 pixel hairlines. There is almost no shadow and no nested card inside a card.
- One brand accent (purple) used for the active tab, the primary button and links. Profit and loss use green and red.
- Buttons come in three clear levels: filled primary (one per region), outlined secondary, text-only tertiary ("Reset prices", "Clear all").

What it does not do, which we already do better
- No plain-language summary and no max-loss-equals-max-profit weighting. Its "Unlimited" green chip is bigger than the loss chip.
- No multi-strategy compare. One strategy at a time.
- Its P&L math is an estimate with no stated method. Ours is exact at expiry and says so.

## 2. Our Live builder today (1280 pixel screenshot, iron condor)

What works: BUY and SELL badges, a premium chip, a payoff chart with profit and loss zones and in-chart labels, KPI strip, tabs, zoom chips, Greeks, up to 8 strategy slots, futures strip, roll helper, version history.

What gets in the way
1. The leg table has a horizontal scrollbar and the Price column is clipped at the right edge. The left pane is too narrow for eight columns plus an eye toggle.
2. The left pane is long: legs, a premium chip, four buttons, a status line, then three tabs (Option chain, Ready-made ideas, Edit history) with the chain pushed below. The chart and the chain are never on screen together.
3. The right pane starts with a "Compare strategies" header and, when compare is on, a full-width table above the chart. The chart moves down every time a strategy is added.
4. After the chart come four more full-width blocks (plain words, roll helper, hedges and repairs, futures). The page is several screens tall and the payoff is out of sight when you work in the lower blocks.
5. Cards inside cards, each with an icon tile and a 16 pixel title. This is heavier than the reference, and it spends vertical space on chrome.
6. No what-if controls beside the chart. "Value today" is a toggle, but days to expiry, IV and spot cannot be dragged.
7. The index selector is seven pill chips plus a stats strip, about 150 pixels of height before the builder starts.

## 3. Direction

Keep: our token system (dark and light, `--accent`, series colors), plain-words summary, exact expiry payoff, loss shown with the same weight as profit, multi-slot workspace.
Borrow from Upstox (the layout ideas, not its brand): density, one screen, pinned money footer, fixed KPI grid, simulators under the chart, hairlines instead of shadows.
Do not copy: purple, the logo, icons, exact wording. Our identity stays our own.

### 3.1 Target layout, desktop 1280 and wider

```
+--------------------------------------------------------------------------------+
| header + ticker (unchanged)                                                    |
+--------------------------------------------------------------------------------+
| NIFTY v  26,040 +0.54%  Fut 26,310  DTE 3  PCR 1.03  Max pain 26,000  ATM IV 11.6%  Lot 65 |   context strip, 40px
+-----------------------+----------------------------------------------+---------+
| [A][B][C] +           | Max profit | Breakevens | Max loss | Net credit |  rail   |
| Legs (compact rows)   | Risk/rew   | Est margin | DTE      | Min in range|        |
|  [x] BUY PE 25650 ... | [Payoff] [P&L table] [Greeks]   zoom chips   |  A  +1.5k|
|  [x] SELL PE 25800... |                                              |  -9.4k  |
|  [x] SELL CE 26300... |            payoff chart                      |  B       |
|  [x] BUY CE 26450 ... |                                              |  C       |
|  + Add leg(s)         | Delta  Theta  Gamma  Vega                    |  +       |
|                       | Days ----o----  IV ----o----  Spot ----o---- |         |
|-----------------------|----------------------------------------------|         |
| Net credit 1,953      | Insights: [Plain words][Hedges][Roll][Futures]|         |
| Est. margin 9,4xx     |                                              |         |
| [Save] [Recalculate]  |                                              |         |
+-----------------------+----------------------------------------------+---------+
| Option chain dock (resizable, collapsible)   [Chain] [Ready-made ideas] [History] |
+--------------------------------------------------------------------------------+
```

Rules
- The left pane is a fixed 400 to 440 pixels, so the leg row never scrolls sideways. At 1280 the chart column still gets about 560 pixels plus the rail.
- The pinned footer holds net premium, estimated margin (labelled estimate) and the one primary action. Max loss appears in the footer next to max profit, same size.
- The chain moves into a resizable dock under both columns (the repo already has `components/shadcn/resizable.tsx`). Clicking a bid or ask still adds a leg, and the payoff is on screen while you click. The dock can collapse to a 36 pixel bar.
- "Ready-made ideas" and "Edit history" live in the dock tabs, so the left pane is legs only.
- The four lower blocks become one "Insights" area with tabs: Plain words, Hedges and repairs, Roll helper, Futures. Only one is open at a time, so the chart column stays short.
- Index selection becomes one dropdown in the context strip. The seven chips stay in the Plan page and the header ticker.

### 3.2 Compare as sticky notes on the right

The idea: every strategy slot becomes a note on a rail at the right edge. Hover to peek, click to expand.

Collapsed rail (always visible, about 72 pixels wide, sticks under the header and scrolls inside itself)
- One note per slot, in slot order. Each note shows: a color bar, the letter (A, B, C), a short name, and two numbers: best case and worst case, same size, with a plus or minus sign so color is never the only signal.
- The active slot has a filled outline and a check mark. A slot that is switched off in the overlay is dimmed and has a crossed eye.
- A final note shows a plus sign to add a strategy (opens "Duplicate to compare", "New strategy", "Open saved").
- Up to 8 slots fit. The rail scrolls if the screen is short.

Peek (hover or keyboard focus, about 280 pixels, floats left of the rail, does not move layout)
- Name, leg count, a mini payoff sketch on the shared scale, then Min profit in range, Max loss, Breakevens, Net credit or debit, Est. margin.
- A one-line status: meets or misses your target.

Expanded (click a note, or press its number)
- A 360 pixel drawer that slides over the right edge, with a pin button. When pinned, the chart column shrinks to make room, so nothing is hidden. When not pinned, it overlays and closes on Escape or an outside click.
- Content, top to bottom: metrics table for all included strategies side by side, with best-per-row marks (exists in the current compare table, reuse it); a foldable leg list per strategy; actions per strategy: Make active, Duplicate, Rename, Remove; a switch for "Show on chart" per strategy; and a "Combined book" switch (exists today).
- Selecting a strategy to "Make active" swaps it into the left pane. It does not navigate away.

Overlay on the chart
- Every included strategy is drawn on the main chart in its slot color with a legend. Profit and loss zones switch off while more than one line is drawn (already the plan from the multi-strategy research).
- Line style differs by slot (solid, dashed, dotted, dash-dot) so it works in grayscale and for color-blind users.

Small screens
- Below 1280 pixels the rail becomes a bottom bar of the same notes. Tapping one opens a bottom sheet with the expanded content. Below 768 pixels the builder becomes three segments: Legs, Chart, Compare.

Why this over the alternatives

| Option | For | Against |
| --- | --- | --- |
| Rail plus drawer (recommended) | Always visible, never moves the chart, scales to 8 slots, no extra page | One more moving part to build and test |
| Table above the chart (today) | Already built | Pushes the chart down; the chart is the most important thing |
| Column per strategy | Great for two strategies | Breaks at 4 or more; each column duplicates controls |
| Bottom tray | Familiar | Competes with the chain dock for the same space |
| Separate Compare page | Simple | Loses the live link between editing and comparing |

### 3.3 Visual system

Tokens (keep ours, tighten the use)
- Radius: 6 pixels for controls and panels, 8 for the rail notes and drawers. Remove the 10 pixel `.card` radius inside the builder.
- Panels: 1 pixel `--line` borders, no shadow, except floating layers (peek, drawer, menus) which keep a soft shadow.
- No card inside a card. Section titles are 13 to 14 pixels semibold text with an optional 16 pixel icon, not a 32 pixel tinted tile.
- Dense controls 28 to 32 pixels high, minimum hit area 24 pixels (WCAG 2.2 target size). Primary button 36 to 40.
- Dark stays the default. Light uses the same layout.

Type
- Keep the current sans (Inter for body, Bricolage Grotesque for display). Use the display face only for page titles.
- Scale: 11.5 labels, 12.5 dense table text, 13.5 body, 15 key values, 20 hero numbers. Weights 400, 500, 600.
- All numbers tabular and right aligned. Labels in sentence case (no uppercase, per `docs/ui-redesign-v3.md`).
- No "·" or "…" as separators in UI text (CLAUDE.md rule). Use commas or "to".

Buttons (three levels, per region)
- Primary: solid `--accent`, white text, one per region (Recalculate or Save).
- Secondary: outlined, `--line` border, hover fill. Used for Add leg, Assumptions, Adjust all.
- Tertiary: text only, for Reset and Clear all.
- Icon buttons have a tooltip and an `aria-label`. Destructive actions are red only on hover or in the confirm dialog (already the case for delete).

Numbers and meaning
- KPI grid is fixed at four columns by two rows in one order, so the eye learns where Max loss is. Max profit and Max loss have the same type size and equal chip weight. "Unlimited" is shown as text with a warning icon, not a bigger green chip.
- Never rely on red and green alone: keep the plus and minus signs and the "Profit" and "Loss" zone labels.

Motion
- Keep the existing spring in `lib/motion.tsx`. The rail drawer slides 200 ms. Respect `prefers-reduced-motion`.

### 3.4 What-if controls under the chart

Three sliders, each with a number box, as in the reference:
- Days to expiry: moves the "today" line forward. Backed by the existing `mtm_days_forward` on `POST /api/payoff/curve`.
- Implied volatility shift: moves the "today" line up or down. The engine already takes `iv_shift` in `PayoffEngine.pnl_mtm`. The curve API does not expose it yet, so add one optional field `iv_shift` to `CurveIn` and pass it through.
- Spot: moves the marker and the "P&L at this level" readout. This is what the Explorer slider does today.

All three label the result "estimate, Black-Scholes". The expiry line stays exact and does not move.

### 3.5 Numbers worth adding to the context strip

| Item | Source | Effort |
| --- | --- | --- |
| Futures price | already served by `GET /api/market/futures` | small |
| Days to expiry | already known client-side | small |
| PCR, call and put OI walls | already in `chainStats` | small |
| Max pain | compute from the chain open interest in `chainStats` | small |
| ATM IV, implied move | already in `chainStats` | small |
| India VIX | needs a data source; MOCK has none, IBKR unverified | skip until a source exists |
| POP (probability of profit) | model value from a lognormal at ATM IV | decision needed, see section 5 |

## 4. Live builder phases

Effort: S is days, M about a week.

### L0. Quick fixes (S)
- Leg table: no horizontal scroll at 1280. Fix column widths, drop the eye column into the row's checkbox, move Delete to a row menu on narrow widths.
- Move the compare table off the top of the right column (hide it until the rail exists, keep it reachable from a button).
- KPI strip becomes the fixed 4 by 2 grid with equal weight for profit and loss.
- Acceptance: at 1280 and 1440 there is no horizontal scrollbar in the leg table, the chart is fully visible without scrolling.

### L1. Layout reflow (M)
- Split `pages/Builder.tsx` (about 880 lines, over the 800 line ceiling in the project rules) into: `ContextStrip`, `LegsPanel` (with pinned footer), `ChainDock`, `InsightsTabs`, and keep the page as a thin shell.
- Add the resizable chain dock, the context strip, and the Insights tabs.
- Acceptance: legs, chart, KPIs and chain visible together at 1440 by 900. All existing actions still work: add by chain click, templates, hedges, roll helper, save, history. `pnpm exec tsc --noEmit -p .` and `pnpm test` pass.

### L2. Compare rail (M)
- `CompareRail` with notes, peek, drawer and pin, using the existing `useWorkspace`, `useSlotData`, `StrategyTable` metrics and `mergeLegs` code. No new backend calls: the data hook already fetches one analysis and one curve per slot.
- Overlay legend and line styles on `PayoffChart`.
- Keyboard: `[` and `]` cycle the active strategy, `C` toggles the drawer, number keys jump to a slot, Escape closes.
- Acceptance: with 4 strategies the chart does not move when the drawer opens (unpinned), best-per-row marks match the current table, grayscale screenshot still tells the lines apart, focus returns to the note after Escape.

### L3. What-if sliders and polish (M)
- Three sliders under the chart, `iv_shift` on the curve API, a unit test for it.
- Light and dark check, density toggle check, mobile and tablet layouts (bottom bar and segments), reduced motion.
- Acceptance: screenshots at 1280, 1440, 1920, 768 and 390 pixels, both themes. Nothing overlaps, no sideways page scroll.

### Verification for every phase
- Backend: `pytest` (the lot size fix and futures tests must stay green).
- Frontend: type check, vitest, and a browser pass with the checklist above. Use the Browser pane at the five widths.
- Safety rules from CLAUDE.md apply: max loss with the same weight as max profit, no urgency copy, engine text not hard-coding NIFTY.

## 5. Decisions for the product owner (Live builder)

1. Show a probability of profit (POP)? Upstox, Sensibull and Dhan do. It is a model number and "Historical coverage is not a probability of profit" is already a product rule. Recommendation: show it only as "Model chance of profit" with the method in a tooltip, below the fold of the KPI grid, never next to a green chip. Or skip it.
2. Pin the chain in a dock (recommended) or keep it in a tab in the left pane.
3. Rail on the right (recommended, matches your request) or on the left edge of the chart column.
4. Keep up to 8 strategy slots, or lower to 4 for the rail. Eight notes fit on a 900 pixel screen, but four reads better. The code comment and the commit message say four, and the code allows eight.

## 6. Plan page with multiple assets

### 6.1 What the research already says
`docs/multi-asset-plan.md` (written 2026-12-14) proposed five phases and one key choice: model several underlyings with a beta to one driver (NIFTY) and show unhedged residual risk. Its verdict: build linear legs on one underlying first, then positions, then multi-underlying search, then brokers last.

### 6.2 Where we are now (checked against the code on 2026-12-20)

| Phase in that plan | Status |
| --- | --- |
| A. Foundations (leg kind, symbol, per-leg lot, costs per kind) | Partly. Index futures exist as a leg with `right: "F"`, with their own charges and gap model. There is no `kind` or `symbol` field, no per-leg lot size, and no stock support. The non-NIFTY lot size save bug is fixed. |
| B. Linear legs on one underlying | Index futures done, with futures hedges, next-expiry hedges and a futures template. Stock futures, equity holdings, covered call, protective put and collar are not built. |
| C. Positions in (manual, CSV, then broker) | Not started. No position or holdings code. |
| D. Multi-underlying plan (beta, universe, scenario grid) | Not started. |
| E. Margin accuracy | Not started. |

Data constraint: the IBKR adapter serves NIFTY only. Other indices and all stocks work only in MOCK. Real multi-asset data waits on the broker plan (Angel One is milestones M0 to M3 in `docs/broker-integration-plan.md`).

### 6.3 Recommendation: what multi-asset planning should look like

Keep two clear modes on the Plan page, so the simple path stays simple:

1. Find a strategy (today). One index, a range, a minimum profit, limits. Returns ranked strategies. Add index futures as an allowed instrument inside this mode (the optimizer already offers one futures alternative).
2. Protect my positions (new). The user brings what they hold. The system proposes a bounded set of added legs that cut the worst case.

"Protect my positions" flow
- Step 1, Positions: add by hand (instrument, side, lots, average price), paste or upload CSV, later fetch from a broker. A review table shows combined payoff and the risk numbers before any search.
- Step 2, Scenario: one driver, NIFTY by default. Range for the driver, for example minus 10 to plus 10 percent. Stocks move by beta to the driver. The page shows the beta used and says it is an estimate.
- Step 3, Goal and limits: worst loss to cut to (or by how much), maximum cost, maximum added margin, maximum new legs (default 3), allowed instruments (index options, index futures, stock options, stock futures), and which expiries.
- Results: up to five plans, each with before and after payoff on the scenario grid, cost, round-trip charges, extra margin estimate, and a line "Not hedged: stock-specific moves". Flags for physical delivery on stock derivatives held to expiry. The page lists the universe that was searched and what was left out.
- Same safety language as the rest of the product: warnings, not nudges. Max loss shown as loudly as the benefit.

Order of work (each step ships on its own)
1. Finish single-underlying linear legs: stock futures, equity holdings, covered call, protective put, collar as Live builder templates. MOCK stock data first. Needs the dated instrument master and per-leg lot size from Phase A.
2. Manual and CSV positions with a combined payoff view, and repair search seeded from the user's positions (the repair engine already adds legs to a base position on a shared grid).
3. Multi-underlying scenario model with beta, a capped universe, and the "Protect my positions" mode.
4. Broker fetch of positions, one broker at a time, read-only, last.

Rough size: step 1 about 2 to 3 weeks, step 2 about 2 weeks, step 3 about 3 to 5 weeks, step 4 per broker.

### 6.4 Open questions (answers change the order)

1. Who is the first user: someone with index options and a few stocks, or an equity investor who wants a protective overlay? The first favors step 3 early; the second favors step 1 templates (collar, covered call) first. My recommendation: the first, because it matches the existing product.
2. Should the multi-asset mode be a separate Plan tab (recommended) or a mode inside the current form?
3. Is beta to NIFTY acceptable for the first release, with stock-specific risk shown but not hedged? Recommended: yes.
4. Is cash equity delivery in scope for the first release, or only futures and F&O stocks? Recommended: only F&O stocks and futures, since delivery adds holding-period tax and charge rules.
5. Which broker first for positions? The broker plan names Angel One; confirm.

## 8. Second pass: a critical review as a trader (2026-12-20, after L0)

Measured on the running app at 1440 by 900 with an iron condor loaded. The page is 7,049 pixels tall, about eight screens. Section start positions: payoff 311, compare 1504, plain words 1586, roll helper 1847, hedge ideas 2448, orders and costs 2674, hedge suggestions 3352, futures assumptions 4412, stress test 5912.

L0 status: committed as `ab28aa1`. The leg table fit and the KPI grid are good. Moving the compare table below the chart was wrong: it now starts at pixel 1504, so it is harder to find than before. It was a stop gap until the rail exists, and the rail should now be the next change.

### 8.1 What slows a trader down, in order of cost

A trader's loop is: pick an idea, set strikes, read the risk, try a variation, compare, decide. Every step below costs clicks or scrolling.

1. Changing a strike is slow. The leg row shows strike and expiry as plain text. The common move is "shift this wing one strike" or "roll this leg to next week". Today that appears to mean deleting the leg and clicking another price in the chain. Fix: a strike stepper (up and down arrows, also keyboard arrow keys on a focused row) and an expiry dropdown inside each row, as Upstox does. This is the single biggest speed gain. Each step re-prices the leg from the chain.
2. The chart is not the center. At 1440 by 900 the chart is cut off by the fold. Below it come two large sliders (NIFTY target, Target date) that take about 250 pixels, then the Greeks. Fix: one compact what-if bar under the chart (spot, days, IV), as in section 3.4, with "more controls" folded.
3. The chain, ready-made ideas and history are tabs under the legs. The chain is the main input device and sits below the fold when the leg table has four rows. Fix: the chain dock from section 3.1, or at minimum a docked, always visible mini ladder around the money.
4. Recalculation looks manual but is not. `Builder.tsx` already re-evaluates when legs or range change (debounced, line 343), and the Recalculate button only forces a re-fetch. The big primary button and the "Updated 12:11 am" line make a trader think the numbers are stale until they press it. Fix: drop it from the primary slot, show a small busy indicator while pricing, and keep a refresh icon for "re-fetch quotes". The primary slot goes to Save.
5. "Misses your target" in a red pill, with a target the user never set on this page (it is the ₹10,000 default carried from the Plan page). It reads as a verdict. Fix: show the target only when the user set one here, and show it as a neutral chip with the number.
6. The Price column is grey and looks disabled, but it is an input. Fix: normal text color, a visible edit affordance, and a "Mkt" or "Manual" tag per row so a manual price is not mistaken for a live one (the small amber dot is too quiet).
7. Eight screens of stacked cards: plain words, roll helper, hedge ideas, orders, costs, hedge suggestions, futures, stress test. A trader never reads them in this order. Fix: one tab group beside the payoff (Payoff, P&L table, Greeks, Stress), and an Insights tab group (Plain words, Hedge and repair, Roll, Futures) with a count badge on tabs that have suggestions. "Orders to place" and "Costs and margin" become one "Review" drawer opened from the footer button before saving.
8. No keyboard. Needed: B flips buy and sell on the focused row, arrow keys step strike, plus and minus step lots, Delete removes, Ctrl+Z and Ctrl+Shift+Z undo and redo, number keys switch strategy.

### 8.2 Restore and history are hidden

Where it lives today: a small text tab "Edit history (1)" at the right end of the chain tabs, and a tool button "Restore original" inside the leg toolbar. A trader who made a wrong edit has no obvious way back, and nothing says that history exists.

Fix, in order of value:
- Undo and redo buttons in the strategy header, next to the name, with Ctrl+Z and Ctrl+Shift+Z. Every leg edit is one undo step. This is what traders expect from any editor.
- A "Versions" popover in the same header, not a tab: a short timeline (Original, each named change such as "Moved short call 26250 to 26300", Saved). Click a row to preview, a button to restore. The notes already exist (`ver.setNote(...)` is called on every edit), so the content is there and only the surface is missing.
- "Reset to original" next to Versions, with a one-step confirm toast and an Undo link.
- "Open saved" as a header button with a count, not inside the compare bar.

### 8.3 Compare on the right, as the rail

Agreed and already designed in section 3.2. Two changes after this critique:
- The header of the left card gets a "Compare" button with a count badge. Clicking it adds the current strategy to the rail. This replaces "Duplicate to compare" and "New strategy" in a bar that no longer exists.
- The rail is closed by default, shows one note per strategy, and opens on click. It must not push the chart. With one strategy the rail is hidden entirely, so single-strategy users lose nothing.

### 8.4 Index futures UI is poor, and why

What it is today: an "Index futures" block inside the Option chain tab, below the expiry chips, with a one-line explainer and three large cards (DEC, JAN, FEB). Each card repeats a "MOCK" badge, wraps the contract name onto two lines, and clips the bid and ask line ("Bid 26010.70 ask" is cut). Futures settings sit in a "Futures assumptions" details block at pixel 4412, eight screens away.

What a trader wants from a future on the same screen as the options:
- It is a row, not a card. At the top of the chain ladder, a "FUT" row for the selected expiry with bid, ask, last, and basis against spot. One click on bid or ask adds a leg, exactly like an option.
- Expiry follows the chain's expiry chips. Back and next month are reachable with the same chips, so there is no separate contract picker.
- Show what a future really means: notional value (lot 65 times price, about ₹17 lakh), margin estimate for that leg, and "unlimited loss in both directions on its own". Today none of it is on the card.
- The "delta about 1 per unit" explainer belongs in a tooltip.
- The futures assumptions (gap, basis) belong in the Assumptions popover with the other model inputs, because they decide the numbers. In MOCK or any model mode, the leg must say "model price".
- A futures leg in the leg table needs a distinct but quiet tag and no strike. It exists (`RightTag`), but check it at narrow widths.

### 8.5 Multi-asset in the Live builder: index plus futures plus equity

Short answer: index plus index futures, yes, now. Equity, yes, but as its own builder per stock. Mixing different underlyings in one editable chart, no.

Why index plus futures is easy and good
- Same underlying, same x-axis, linear leg, exact payoff. The engine and costs already support it. It covers the most common real trades: futures hedge for a short strangle, futures plus a protective option, ratio structures.

Why equity on the same chart is hard
1. One x-axis. The chart axis is the NIFTY level. A stock leg needs a model to sit on that axis (stock move equals beta times index move). That makes a precise looking line out of an assumption, and a trader knows a stock can fall 8 percent on results while the index is flat. The combined line would be wrong on exactly the days that hurt.
2. No expiry for holdings. Delivery shares have no expiry, so "P&L at expiry" and "value today" have no meaning for them. They need a horizon date, and tax (short term or long term) depends on holding period.
3. Physical settlement. Stock options and stock futures settle by delivery. An in-the-money short stock option at expiry becomes an obligation to buy or sell shares, with large cash and margin needs. A cash payoff curve hides that. It needs a visible warning on every such leg.
4. Lots and units. Lot sizes differ per contract and change over time. The "Multiplier" and lots stepper mean different things per asset. Delta in "NIFTY units" cannot be added to stock units. It needs rupee delta or beta adjusted delta.
5. Margin. We cannot compute SPAN. Our margin is a labelled estimate for one index. A mixed book makes it wrong more often, and a trader may size positions on it.
6. Data. Only NIFTY has a real feed (IBKR). Stock chains are about 200 contracts each, so a per-stock chain is a new data problem. Stocks work in MOCK only.
7. UI weight. Every row needs an instrument column, the chain needs an underlying picker, compare slots become multi-underlying, and the optimizer is NIFTY centric. The screen is already crowded.
8. Safety. A mixed book invites the claim "this is hedged". With beta and basis risk it is not. The product rule is warnings, not nudges, so the residual must be shown as loudly as the hedge benefit.

What would be good for a trader
- Builder per underlying. A switcher at the top: NIFTY, a stock, and Portfolio. Each underlying has its own axis, so the payoff is exact. For a stock: holding plus covered call, collar, protective put, futures hedge. These are the strategies equity traders actually run.
- Portfolio as a read only dashboard, not a builder. It lists positions across underlyings, shows each one's payoff card, and one total under a clearly labelled scenario ("if every stock moves with the index, using these betas"). Betas are editable. Residual stock specific risk is shown as a separate line, never netted away.
- Hedging a portfolio goes through the Plan page flow in section 6.3, where the optimizer can search, instead of by hand in the builder.

Revised order
1. Speed fixes: strike and expiry steppers in the leg row, undo and redo, auto pricing, neutral target chip, price column style. Smallest change, largest daily effect.
2. Versions popover in the header and the compare rail (section 3.2, 8.2, 8.3).
3. Futures as a chain row with notional and margin (8.4). Assumptions into the Assumptions popover.
4. Layout reflow: chain dock, tabs for insights, compact what-if bar (sections 3.1 and 3.4).
5. Stock builder per underlying (covered call, collar, protective put), MOCK first, with physical settlement warnings.
6. Portfolio dashboard.

Open questions this raises
- Do traders in your target group hold stocks and trade index options together, or are they index only? Step 5 and 6 depend on it.

## 9. Risks

| Risk | Handling |
| --- | --- |
| Denser layout hurts readability on small screens | Density toggle stays. Three segment layout below 768 pixels. Test at five widths. |
| Rail hides important numbers | Notes always show best and worst case with signs. Peek and drawer show the rest. |
| Builder.tsx refactor breaks behavior | Split by moving code unchanged first, then restyle. Keep type check and tests green after each move. |
| Slider what-if values read as predictions | Label "estimate, Black-Scholes". Expiry line stays exact. |
| POP read as a promise | See decision 1. Label as a model value. |
| Multi-asset scope grows | Hard caps on underlyings, expiries, strikes, legs and lots, as in `docs/multi-asset-plan.md`. |
| Competitor facts wrong | Only the Upstox screenshot is first-hand. Re-verify any competitor claim before it shapes the product. |
