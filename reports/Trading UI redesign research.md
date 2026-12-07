# Trading UI redesign research

Observed live (Claude in Chrome, 2026-12-07): Zerodha Kite terminal (user's own workspace, view only), Sensibull strategy builder and option chain. Tradetron and generic Behance/Pinterest/X ideas were reviewed in the earlier session. Findings below are my observations of those screens, not vendor claims.

## What the best trading UIs share

1. **Workspace, not pages.** Kite: top index ticker strip, left option chain, centre chart, right stacked option charts, bottom order ticket, all docked panels with tabs (Option chain / Orders / Positions). Sensibull: left = builder, right = results. Nothing needs a page change to finish a task.
2. **Density with hierarchy.** Small type (11-13px), tabular numerals, 1px hairlines, 4-8px radius, almost no shadow. Premium comes from alignment and restraint, not big rounded cards.
3. **Data inside the control.** Kite/Sensibull put OI as thin bars behind option-chain cells; ATM row highlighted; strike column centred and visually distinct. Payoff chart in Sensibull carries OI bars as an overlay.
4. **Legs are a table, not a form.** Sensibull: one row per leg: checkbox, B/S pill, expiry, strike stepper, CE/PE, lots stepper, price. Edit in place; totals update live.
5. **Result strip on top.** Max profit, max loss, reward/risk, POP, breakevens, margin in one horizontal strip above the chart. Green/red only for P&L.
6. **Ready-made strategies behind a filter.** Bullish / Bearish / Neutral / Others pills + expiry select, tiles with payoff icon. One click loads legs.
7. **Time/spot scrubbers under the chart.** Target spot slider and date slider with reset links.
8. **Semantic colour.** Neutral grey UI; blue = buy, orange/red = sell (Kite); green/red = P&L only; one accent.
9. **Keyboard + quick actions.** Kite hover row actions (B / S buttons appear on the row).

## Why our UI feels off now

- Big rounded glass cards, large type and padding: reads as a landing page, not a terminal.
- Each page is a separate card stack; user scrolls and navigates instead of working in one view.
- Results (5 strategies) and builder are separate trips.
- Chart is not the hero; KPIs are scattered.

## Recommended redesign

**Direction:** "Dense pro terminal", black theme, hairline panels, 13px base, tabular numerals, accent only for primary action and selection.

1. **Shell:** slim 40px top bar (logo, tabs, live NIFTY ticker, ⌘K, theme). Drop the page header block.
2. **Plan page = two panes.** Left 320px: compact form (view, range, target, limits) as a dense label/value list. Right: ranked strategies as a table-like list; selecting one shows payoff chart + KPI strip + legs table in the same pane (no new page).
3. **Live builder = Sensibull-style workspace.** Left: leg table + ready-made tabs. Right: KPI strip, payoff chart with OI overlay, target/date sliders, greeks table. Option chain as a docked tab with inline OI bars and ATM highlight.
4. **Static builder:** same layout as live builder, premium fields typed by hand.
5. **History/Saved/Connect:** single-column dense panels with tables.
6. **Component set (shadcn):** Table, Tabs, Toggle Group (B/S, CE/PE), Input with stepper, Select, Badge, Tooltip, Resizable panels (react-resizable-panels) for draggable docking.

## Gaps

Tradetron could not be re-checked this turn (login wall earlier). Pinterest/X were not scraped; guidance above rests on the three live trading screens.
