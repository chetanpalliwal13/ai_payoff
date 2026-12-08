# Sensibull (web.sensibull.com) visual and interaction design

Method: live inspection (Claude in Chrome, signed-in session, read-only, 2026-12-08) of Strategy Builder (NIFTY, Bull Call Spread loaded from ready-made list, no order placed) and Option Chain (Greeks view). Values below come from getComputedStyle / SVG attributes unless marked (screenshot) or (inference). Viewport during inspection ~1384x763 CSS px. Source for all observed items: [Strategy Builder](https://web.sensibull.com/option-strategy-builder?instrument_symbol=NIFTY) and [Option Chain](https://web.sensibull.com/option-chain?view=greeks), observed live. Note: a few reads were truncated by the tool (about 1000 chars per call), so some values (e.g. table header cell font, OI bar fill hex, sliders, Greeks accordion, Analyse pages) were not captured.

## Global system: palette, type, spacing, radii, borders, shadows

### Takeaway
Light-only, flat, restrained UI: one brand blue (#006CE6), one cool slate text colour (#344054), hairline #D8DCE3 borders, almost no shadows, 4px/6px radii, 12-14px type in IBM Plex Sans / Roboto. Colour is reserved for meaning (blue = action, green/red = P&L, yellow tint = ITM).

### Cited Findings (observed on live site)
- Fonts: body computed font-family is "IBM Plex Sans", sans-serif; the app root and most components use Roboto. Two families coexist. Nav/body text is 14px; secondary labels 12px; weights used are 400, 500, 600 (avatar initials), 700 (tabs "Ready-made" active). Base 16px browser default appears on containers but real text is 12 or 14.
- Page canvas: #F4F4F4 (rgb 244,244,244) with a 64px top padding that clears a fixed 64px white header (padding 0 32px). Cards/panels are #FFFFFF. (Strategy Builder.)
- Text: primary slate #344054 (52,64,84) for nav, labels, values; muted grey #6F7786 (111,119,134) for field labels ("Max Profit", "Expiry", hints, icons); default MUI black 0.87 appears only on unstyled wrappers.
- Brand/action blue: #006CE6 (0,108,230) for active nav, primary button fill, links, active tab text + underline, outline buttons, toggle on, on-expiry curve. Light blue tint #E5EFFB (229,239,251) for inactive pills and B (buy) badge fill.
- Green (positive): text #039855 (rgb 3,152,85); tint #F1FBF6 (241,251,246); border tint #CFEFDF (207,239,223). Red (negative/sell): text #C22E00 (194,46,0) in the app chrome; tint fills #FFF6F6 (255,246,246), #FFE2E3 (255,226,227); in Option Chain CALLS band text is #C85959 (200,89,89) on #FFF6F6. Chart expiry line uses orange-red #FF5722 and spot line #C85959.
- Yellow tint #FFFEE5 (255,254,229) marks ITM rows/cells in the option chain; "New" badge: #231B00 on #FFE178, 12px/500, 4px radius, padding 0 4px.
- Borders: 1px #D8DCE3 (216,220,227) on inputs, cards, search box, accordions; table grid lines 1px #E9ECF0 (233,236,240). Light grey #F9F9F9 for checkbox fill with 4px radius.
- Shadows: none measured on buttons, cards, accordions, pills (box-shadow none everywhere sampled). Elevation is expressed by border only.
- Radii: 6px for cards, inputs (search box), buttons, accordion headers, ready-made tiles; 4px for small badges (B/S 24x24, Info chip, Payoff-tab segments, expiry select, number inputs); 16px full pill for Bullish/Bearish/Neutral/Others; table cells 0px.
- Dark mode: none seen (page bg light; no toggle observed). (Not exhaustively checked in Settings.)

### Inferences
- Two font families suggest IBM Plex Sans is a legacy/global body font and Roboto the newer component font (MUI default); the effective look is Roboto 12/14px. (inference)
- A tiny palette (1 blue, 1 slate, 1 muted grey, 1 hairline, tints of green/red/yellow/blue) is the main driver of the calm look.

### Gaps
- Spacing scale not measured directly; observed paddings: header 0 32px, nav button 0 24px, search box 7px 12px, pills 1px 6px, tile 16px 8px 8px, panel gutter around 16px (screenshot).
- No tabular-numerals CSS found (font-variant-numeric: normal); numbers stay aligned via centred cells and fixed column widths, not tnum.

## Navigation and shell

### Takeaway
A 64px white header with logo + breadcrumb page title left, four text nav items centred, avatar right; the active item gets blue text and a 2-3px blue bottom underline. Below it, a compact symbol bar.

### Cited Findings
- Header: 64px high, white, padding 0 32px. Logo at left followed by a thin slash separator and page title H1 "Strategy Builder" 14px/500 #344054 (screenshot + computed).
- Nav items: "Trade" (with chevron), "Analyse" (chevron), "Watchlist" + yellow "New" badge, "Positions", "Orders". Buttons 14px/500, padding 0 24px, height 63px (fills header). Active = #006CE6 text, inactive #344054; active gets blue underline bar at header bottom (screenshot). Trade is active on Strategy Builder, Analyse on Option Chain.
- Avatar: teal circle (screenshot ~#6FD9C8) with white initials 14px/600 and chevron.
- Symbol search box: 438x42, white, 1px #D8DCE3, 6px radius, inner padding 7px 12px, magnifier icon 16px #6F7786. Content in one line: "NIFTY" 14px #344054, price bold, change "+0.87%" 12px/500 #039855 (green), then a small chart icon-button (outlined blue 28x20, 4px radius) and an "Info" chip (blue 12px text, 1px blue border, 4px radius, 30x20). (Strategy Builder)
- "Settings" button beside search: 128x40, white, 1px border, 6px radius, 14px/500 #344054 with gear icon.
- Option Chain top bar: single white strip split by 1px dividers: symbol search | "Expiry 08 Dec v" | "Synth Fut Price 25887.39 (i)" | "INDIAVIX 15 -0.1" (red) | "IVP 77" | "Per Lot" toggle (off = grey pill) (screenshot). Bottom fixed bar: "LTP View v | Greeks View (blue) v | All Column View v | Open with [OI][IV][Live Charts] | Settings (blue)".

### Inferences
- Header height equals nav button height, making the underline sit flush on the header's bottom border, which reads as an integrated tab bar. (inference)

### Gaps
- Dropdown contents of Trade/Analyse menus and Settings panel not opened.

## Controls

### Takeaway
Controls are compact (22-42px high), outlined with a single hairline, 4/6px radius, 12px text, blue only for selected/primary state.

### Cited Findings
- Primary button ("Build a new custom strategy"): 232x40, fill #006CE6, white 14px/500, 6px radius, no border/shadow. "Trade All": 152x32, same blue fill, 12px/500 white, 6px.
- Secondary/outline button ("Add/Edit", "Add to Drafts"): 153x32, white fill, 1px #006CE6 border, #006CE6 12px/500 text, 6px radius.
- Text link buttons ("Clear New Trades", "Reset Prices", "Learn Options Strategies", "Add Manual P/L"): #006CE6 12px/500, no chrome; disabled link state is pale blue #BFD7F2 (191,215,242).
- Direction pills (Bullish / Bearish / Neutral / Others): 62x28, fully rounded (16px), 12px; selected = #006CE6 fill + white text weight 500; unselected = #E5EFFB fill + #344054 text weight 400. No borders.
- Expiry selector (ready-made panel): label "Expiry" 12px #344054 + select 92x24, white, 1px #D8DCE3, 4px radius, 12px text "08 Dec" + chevron button. In the builder, in leg rows the expiry shows "08 Dec" in the same style.
- Segmented tabs (Payoff Graph / P&L Table / Greeks / Strategy Chart): each ~22px high 4px radius; selected = #006CE6 fill, white 12px/500; others white 12px/400 #344054 with transparent border; grouped inside a 1px bordered container (screenshot).
- Underline tabs (Ready-made / Positions / Saved Strategies / Draft Portfolios; Payoff Graph / Payoff Table): active = #006CE6 text, weight 700 (Ready-made), blue underline ~2px under label; inactive #344054 (screenshot).
- Buy/Sell badges: 24x24, 4px radius, 14px/500. B = #006CE6 on #E5EFFB; S = #C22E00 on #FFE2E3.
- Leg inputs: height 22-24px, 12px text, 1px #D8DCE3 border, mostly square (0px) with 4px on the select; Strike has "-" and "+" stepper buttons either side (square buttons 24px, border #D8DCE3); Qty is a number plus dropdown chevron; Type "CE" shown in a bordered box. Per-row icons: drag/menu and trash (grey). (screenshot + computed)
- Checkbox 16x16, #F9F9F9 fill, 1px #D8DCE3, 4px radius; checked = blue fill (screenshot). Toggle "Add Booked P&L": blue track when on with white thumb and check icon (screenshot).
- Shift / Width / Hedge steppers: label, "-" box, value, "+" box in a single row separated by thin vertical dividers (screenshot).

### Inferences
- Using the same blue for selected state across pills, segments, tabs, badges means the user never has to learn a second "selected" colour. (inference)

### Gaps
- Focus/hover/disabled states not measured except the disabled link colour.

## Strategy builder

### Takeaway
Two-column layout: left 438-578px column (symbol bar, New Strategy leg editor, then Ready-made/Positions/Saved/Drafts tabs with payoff-thumbnail tiles); right column of collapsible accordions (Summary, Charts and Graphs, Greeks and IVs) which expand into metrics tiles and the payoff chart.

### Cited Findings
- Empty state (no trades): flat doc illustration with pale mint circle and "No Trades Added" label, then the primary blue button, then a disabled "Manual P/L" checkbox row. Tone: instructional ("Please click on a ready-made strategy to load it").
- Ready-made tiles: 100x100, white, 1px #D8DCE3, 6px radius, padding 16px 8px 8px; thumbnail = tiny payoff line (green above zero, red/orange below, dashed zero line) with 11-12px label centred below, up to 2 lines; 4 columns with ~8-9px gaps; selected tile gets a blue outline (screenshot). Tiles list changes by Bullish/Bearish/Neutral/Others (Bullish shows: Buy Call, Sell Put, Bull Call Spread, Bull Put Spread, Call Ratio Back Spread, Long Calendar with Calls, Bull Condor, Bull Butterfly, Range Forward, Long Synthetic Future).
- Accordion headers (Summary, Charts and Graphs, Greeks and IVs): full-width white bars 50px high, 1px #D8DCE3, 6px radius, 14px label, ~8px vertical gap between them (screenshot).
- Leg table (New Strategy card): header row labels B/S, Expiry, Strike, Type, Qty, Price in 12px muted; each leg row ~36px with checkbox, B/S badge, expiry select, strike stepper, CE/PE chip, qty select, price input, menu and delete icons; below: Shift/Width/Hedge steppers, Multiplier select, "Price Pay 62.2 | Premium Pay 4,043 | Charges" line, action row (Add/Edit, Add to Drafts, Trade All, "..." overflow).
- Summary strip (when strategy loaded): left block "Max Profit 8,957(+24%)" in green chip (#039855 on #F1FBF6, 14px, 4px radius, 28 high) and "Max Loss -4,043(-11%)" red chip (#C22E00 on #FFF6F6); Breakeven with Target/Expiry segmented toggle; middle block Reward/Risk with 1/x chip, POP, Time Value, Intrinsic Value; right block "Funds & Margins" with gear button. Labels 12px #6F7786 with (?) info icons; values right-aligned 12-14px #344054. Blocks separated by 1px vertical dividers, one card.
- Payoff chart: SVG; expiry P&L line gradient (green above zero, red below), on-target-date curve solid #006CE6 2px; zero line and grid #D8DCE3; spot (current price) vertical line #C85959 with a tooltip pill "Current price: 25921.20"; profit zone fill #CFEFDF at 0.4 opacity, loss zone #FFE2E3 at 0.4; sigma bands drawn as hatched pattern rectangles (pattern fill opacity 0.48 and 0.24) with top axis labels -2SD, -1SD, 1SD, 2SD; OI bars overlaid (pink = call OI, green = put OI) with right axis "Open Interest 2Cr/1Cr/0". Axis text 12px #344054/#6F7786. Controls above: "SD Fixed" dropdown, "Open Interest" dropdown, legend "On Expiry / On Target Date", "Zoom Out" outlined button, "OI data at 25900 | Call OI 1.05Cr | Put OI 61.05L" strip.
- Floating blue circular refresh FAB (~48px) bottom-right of the builder (screenshot).
- Footer microcopy: "Prices last updated at --. (Prices are auto-refreshed every 30 seconds)".

### Inferences
- Thumbnails use the same green/red as the P&L chart, so the card list teaches the colour code. (inference)
- Date/spot sliders were not visible in the first viewport; probably below the chart (not verified).

### Gaps
- Sliders for spot/date, P&L table, Greeks tab, Strategy chart and Summary/Greeks accordion contents not captured (budget). Payoff table not captured.

## Data tables (option chain)

### Takeaway
Dense 24px rows, 12px #344054 numbers centred, 1px #E9ECF0 grid, pale red CALLS / pale green PUTS band headers, yellow ITM tint, centre Strike column as blue-grey chips, inline pill OI bars.

### Cited Findings
- Group band row 28px: "CALLS" 12px/500 #C85959 on #FFF6F6 (bottom border #FFE2E3), left half; "PUTS" #039855 on #F1FBF6 (border #CFEFDF), right half; a blank white gap above the Strike column. (Option Chain, Greeks view)
- Column header row 32px, white, 1px #E9ECF0 bottom border; labels (Gamma, Vega, Theta, Delta, OI-lakh, LTP, Strike) with small (?) help icons; "Call OI" / "Put OI" labels with a small coloured pill legend (red and green); sort arrow on Strike. The header style reads ~12px/500 (screenshot; computed value on wrapper was 16/700, so uncertain).
- Body rows 24px high, 1px #E9ECF0 horizontal and vertical hairlines, all cells centre-aligned 12px/400 #344054, no zebra. ITM side tinted #FFFEE5 (calls below spot strike, puts above) giving a stepped yellow block. 
- Strike cell: 112 column; an inner chip 24px high with #E5EFFB fill, #344054 12px/500; ATM row bold across all cells with light grey row fill and the strike chip brighter blue (screenshot).
- OI bars: inline rounded horizontal bars in the OI cell, pink (calls, grows right-to-left) and mint green (puts, left-to-right), value text overlapping/aligned at the outside edge; bar height ~12px, full pill ends (screenshot; hex approximated as same as chart tints #FFE2E3-ish / #CFEFDF).
- Hover row highlight observed under cursor as slightly grey row (screenshot, subtle).
- Sticky bottom toolbar 44px with view selectors (LTP View, Greeks View active in blue with dropdown chevron, All Column View) and "Open with OI / IV / Live Charts" outline buttons.
- "Per Lot" toggle: grey off state, white thumb.

### Inferences
- The thin hairline grid plus centre-aligned numbers is an old-school spreadsheet look; the premium feel comes from low-saturation tints, not from heavy styling. (inference)

### Gaps
- Exact OI bar hex, hover bg and header font-size/weight not captured.

## Empty, loading states and microcopy

### Takeaway
Plain, instructional, polite tone; friendly illustration for empty state.

### Cited Findings
- Empty builder: illustration + "No Trades Added" + CTA "Build a new custom strategy".
- Hints: "Please click on a ready-made strategy to load it", "Prices last updated at --. (Prices are auto-refreshed every 30 seconds)", "Learn Options Strategies" link with book icon, "Important info" collapsible footer.
- Loading state: the layout rendered with placeholder "--" for timestamps; no skeleton shimmer observed (screenshot).

### Gaps
- Error states and Analyse public pages were not checked.

## What creates the premium feel

### Takeaway
Restraint: one accent, flat surfaces, hairlines instead of shadows, tinted (not saturated) semantic colours, small consistent radii, small text sizes with strict muted/primary hierarchy, and a consistent selected-state rule.

### Cited Findings
- Same blue #006CE6 and slate #344054 used everywhere; muted label grey #6F7786 for all captions.
- Semantic colours always pair a dark text hex with a very light tint of the same hue (green #039855/#F1FBF6, red #C22E00/#FFF6F6, blue #006CE6/#E5EFFB, yellow #231B00/#FFE178).
- No box-shadows on measured components; borders are 1px #D8DCE3.
- Only two radii in common use (4px small, 6px large) plus the pill.
- Chart: translucent 0.4 zone fills and hatched sigma bands keep a data-heavy chart quiet.

### Inferences
- Density plus uniformity (everything 12px, 22-32px controls) conveys "professional tool" rather than "consumer app". (inference)

### Gaps
- No Sensibull-authored design write-up or case study was found in web search (query "Sensibull design case study UI redesign" returned only unrelated results); all findings above are from direct observation.

## Note on method hazard
During inspection another process shared my Chrome tab group and redirected my first tab to a Dhan page mid-session; I switched to a dedicated tab (my own tab was closed at the end). Tabs 1214932863-5 belonged to others and were left open.
