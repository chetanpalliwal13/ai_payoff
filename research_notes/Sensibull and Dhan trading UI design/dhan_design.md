# Dhan Options Trader / Strategy Builder: visual and interaction design

Evidence base and caveats (read first):
- Primary visual evidence: the user's screenshot `images/9.webp` (1323x861, read OK). It is a perspective-skewed marketing mock-up; data in it is dated (expiry "10 Aug 23", NIFTY 19,569.80, "Hello Super Trader"). The same image is used as the hero product shot on https://dhan.co/options-trader-web/ (observed live in a new tab, zoomed). So it is Dhan's own marketing depiction, NOT proof of the late-2026 live app.
- Colours below tagged "(px)" are sampled from that image by script and are approximate (JPEG/webp artefacts, skew, anti-aliasing; +/-8 per channel). Colours/fonts tagged "(CSS)" are real getComputedStyle values read from the public dhan.co marketing page. The web.dhan.co app is login-gated; I did NOT log in and have no computed styles from the app itself.
- Pixel sizes of in-app components (row height, stepper width) cannot be measured from the skewed image; relative proportions are described instead and marked as estimates.
- Side note: my shared Chrome tab group also contained other tabs (a signed-in Sensibull page and the user's localhost app) that belong to other work. I did not interact with them beyond seeing their titles/one screenshot; I opened and closed my own tab (id 1214932865).

## 1. What components are in the Dhan Strategy Builder screenshot (component-by-component)?

### Takeaway
It is a two-pane tool: left pane = strategy input (underlying tabs, live quote, leg table, execute bar, margin strip, funds), right pane = analysis (chart-type tabs, payoff chart with sigma bands, two orange sliders, IV). Everything sits on white with pale lilac/purple chrome, orange as the "interactive/target" accent, and green/red reserved for buy/sell and profit/loss.

### Cited Findings
Page chrome / top bar (screenshot, observed):
- Top bar: round purple logo tile with a Devanagari glyph, wordmark "Options Trader" in purple (px approx #7054a8); primary nav tabs "Markets", "Strategy Builder" (active, thick purple underline), further tabs visible in the marketing zoom: "Pre-Built", "Analyse"; right-side "Watchlist", "Portfolio", "Position", "Orders", a "Live" status with time, and a greeting. — screenshot `9.webp`; zoom of https://dhan.co/options-trader-web/
- Underlying tabs under "Build Strategy For:": "NIFTY 50" (active: lilac pill, purple text), "NIFTY BANK", "FIN NIFTY" (inactive: grey pills, grey text); a magnifier icon button at right opens symbol search. — screenshot
- Live quote header (inside a rounded bordered card): "NIFTY 50" small caps-ish grey label, big LTP "19,569.80" (dark, roughly 3x label size), change "+52.80 (0.27%)" in green, tiny green dot plus "Live" tag; three small icon buttons (chart / candle / ladder-table) top right, each in a light bordered square. — screenshot
- Toolbar row: "4 Trades in your Strategy" (grey, regular weight, left), then "+ Add New" (outlined button, purple border and text, lilac wash, px approx #f0e8fc fill), "Fast Create" (outlined, orange border, orange lightning icon and dropdown caret, white/cream fill), and a list/menu icon button. Distinction: purple = neutral add action, orange = shortcut accelerator. — screenshot; Dhan community post says Fast Create is a dropdown of 14 popular strategies with bull-call spread loaded by default ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969))
- Leg-table header: orange master checkbox, columns "B/S", "Expiry", "Strike Price", "Type", "Lot", "Price" (with a small refresh/reset icon), and a trash icon in a small orange-outlined square. Header labels are small, orange (approx #e8a030) text on a pale cream-peach band; this is the most distinctive header treatment. — screenshot
- Leg rows (4 rows, each separated by generous whitespace rather than rules; drag-handle dotted grip on the far left): orange checkbox; B/S badge: a small filled square, green with white "B" for buy, red/coral (px approx #cc4844 to #e06864) with white "S" for sell; Expiry: bordered dropdown "10 Aug 23" with caret; Strike: bordered pill with "-" at left, value "19350", "+" at right (steppers inside the input); Type chip: "PE" in a lilac-outlined rounded square (purple text, px approx #d0cce4 fill) and "CE" in an amber-outlined rounded square (amber text, cream fill px approx #fcf8dc) — i.e. put = purple, call = amber/orange; Lot: same stepper pill "- 1 +"; Price: a small checkbox (likely "lock/manual price") plus a price value "18.15" / "85.5" / "73.75" / "7.8" in a bordered input; row menu: vertical three-dot button in a light bordered square. — screenshot (strike order 19350 PE B, 19600 PE S, 19600 CE S, 19850 CE B = an iron-fly/condor style shape)
- Empty "add" row: greyed checkbox, grey "B" badge, "Add" dropdown, strike "0", type "Add", lot "0", price "0", and a "+" button; shows all inputs greyed so the empty row doubles as a template. — screenshot
- Execute bar: sits on a very light peach/cream strip (px approx #fffbf7). Left: "Lot x" label with stepper "- 1 +". Right: "Add to Basket" (outline button, orange basket icon, orange text, cream fill) and "Execute All Orders" (solid purple, px approx #6844bc to #836cb6, white text with a double-chevron play icon). Primary action = the only solid purple fill in the left pane. — screenshot
- Margin summary strip: four equal columns, each with a small grey label above and a value below: "Overall Margin" 1,25,403.25 (dark grey/black, rupee sign, Indian grouping), "Final Margin" 52,566.75 (green), "Hedge Benefit" 1,65,292.15 (green), "Net Premium" 6,665.00 (green). Labels are about 10-11px-looking, values larger and medium weight. No card borders; just white with extra vertical space. Colour is used semantically: only the "good" results are green. — screenshot; field meanings: Overall Margin = minimum needed to place the strategy; Final Margin = margin actually blocked after execution; Hedge Benefit = difference; Net Premium = net premium paid/received ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)). Note: the screenshot's numbers are internally odd (Hedge Benefit 1,65,292 exceeds Overall Margin 1,25,403) which suggests marketing placeholder data. (Inference/observation.)
- Funds & Margins block: heading "Funds & Margins:", on a cream strip: "Add Money:" label, input "₹ 500.00", UPI dropdown, and a solid green "+ Top Up" button (px approx #7cc440). Only green solid button in the screen. — screenshot
- Right pane chart-type tabs: "PayOff" (active, purple text with a lilac pill), "P&L Table", "Strategy Chart", "Multi Strike OI" (inactive: grey text on light grey pill backgrounds with rounded corners). These are pill-tabs, in contrast to the underline tabs in the top nav. — screenshot; Multi-Strike OI plots price vs OI for calls, puts, underlying ([AlgoTest comparison](https://algotest.in/blog/option-strategy-builder-algotest-vs-dhan/))
- Chart legend top-right: "Today" (solid purple/indigo line sample), "Target Date" (dashed blue), "Expiry" (red/green) — legend visible in zoom of the hero image on dhan.co. Line semantics confirmed by the community post: Expiry Line red-green, Today Line solid blue, Target Line dashed blue; Today/Target are theoretical Black-Scholes values ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)).
- Chart controls row: "Show" dropdown (with orange caret) at top-left of the plot (for OI/Greeks overlays); "SD (σ):" label with stepper "- 1 day +"; a circular refresh button. — screenshot
- Spot label: a rounded, bordered white box "Spot Price: 19,572.25" floating at the top of a thin vertical blue line at the spot x-position. — screenshot
- Sigma bands: vertical tinted bands behind the plot, labelled at the top "2σ", "1σ", [spot], "1σ", "2σ"; the inner 1σ band is a slightly stronger pale blue (px approx #e8f0f8) and the outer 2σ band a fainter blue (approx #f0f8fc); labels are small grey serif-looking italic sigma glyphs. — screenshot
- Payoff fill: the expiry curve has a pale green fill above zero (px approx #dcf4f0, minty with a slight cyan tint) and a pale red/pink fill below zero (approx #f8ece8); expiry line itself is green on the profit tent and salmon/red on the loss flats. Today curve: solid indigo/purple smooth bell. Gridlines: faint dotted lines. Zero line: slightly darker. — screenshot
- Axes: y-axis title "Profit/Loss" rotated at left; y ticks "12k, 8k, 4k, 0, -4k, -8k" in compact k-notation; x ticks 18,800 ... 20,200 in Indian-style plain integers with thousands comma; a rotated "Open Interest" label on the right edge (secondary axis for the OI overlay). A round purple logo watermark sits at the lower right of the plot. — screenshot
- Two sliders under the chart: (1) spot/target-price slider with a solid orange left-filled track (px approx #fc9804), grey remaining track, small orange dot handle and an orange flag/tooltip above reading "19,572.55"; (2) target-date slider, orange handle with an orange tooltip "7 Aug", grey track. Orange tooltips are small rounded rectangles with a downward pointer, white bold text. — screenshot; sliders drive theoretical estimates for payoff and P&L table ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969))
- Under the sliders: left "Nifty 50" label, "Target 0 from Spot" with stepper showing "19572.55"; right "Target Date" with "3 days to expiry" (the "3" in orange) and stepper "7 Aug". Steppers are the same bordered pill component as leg rows. Finally a collapsed "Adjust IV" row with a circled chevron. IV can be adjusted for whole strategy or individual legs ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)).
- Strategy Snaps: tabs capturing builder state; tab colour = state: grey empty, purple saved, orange open ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)). Not visible in this screenshot.

### Inferences
- The leg row is built from only ~5 reusable atoms: bordered pill input, stepper pill, filled letter badge, outlined letter chip, icon-only bordered square button. Reuse of the stepper pill for strike, lot, target price and target date is what makes the screen feel systematic.
- The left pane width is roughly 37% and the right pane ~62% of the app canvas in the mock (measured from the 1323px image: left pane spans ~10-490px, chart pane ~500-1310px).

### Gaps
- No pixel-accurate row height, input height, font sizes or radii for the real app: web.dhan.co requires login and the image is skewed. Rough reading of the screenshot only: leg row pitch about 40px at the image's scale (~1.0x), pills fully rounded to roughly 6-8px radius (visual estimate).
- Whether the 2026 live UI still matches this 2023-dated mock is unverified.

## 2. Colour palette, typography, spacing, radii, borders, shadows: what carries the brand, what is neutral?

### Takeaway
Brand = a deep purple-violet (marketing gradient from violet to near-black indigo) plus a saturated orange accent used for CTAs and targets; in the app the purple appears in links/active states and the primary fill, while orange is applied to table headers, checkboxes, sliders and shortcut buttons. Neutrals are white and very light cream/lilac greys; green/red are reserved for buy/sell and profit/loss.

### Cited Findings
Marketing site (CSS, observed live on https://dhan.co/options-trader-web/):
- Hero background: `linear-gradient(253deg, rgb(148, 68, 198) -21.82%, rgb(24, 3, 70) 99.51%)`, i.e. about #9444C6 to #180346, 628px tall; text white. — computed style on dhan.co
- Orange accent / primary CTA ("Open Account"): background rgb(239, 147, 9) = #EF9309, text rgb(10, 39, 69) = #0A2745 (dark navy), 15px, radius 8px, padding 8px 14px, 128x38. Secondary "Login": transparent, white text, 1px solid rgba(255,255,255,0.4), radius 8px, padding 8px 14px, 68x38. — computed style on dhan.co
- Headline H1: 48px/56px line-height, white, font family "CircularXXSub-Medium" (Circular XX style geometric grotesque); section H2: 30px/36px, colour rgb(54,54,54) = #363636, with a highlighted phrase "Complete Options Trading" in orange rgb(239,147,9); dark section H2: 36px/52px white. Sub-text uses "CircularXXSub-Book". Body fallback ui-sans-serif. — computed style on dhan.co
- Feature cards: radius 16px, 1px solid rgb(235,235,235) = #EBEBEB, padding 20px, no shadow, 279x222px each (four across), transparent bg on a white section. — computed style on dhan.co
- Tagline "#MadeForTrade" in the hero is orange bold. — screenshot of dhan.co hero (observed)
- App-side colours (px, approximate, from `9.webp`): primary solid purple button #6844BC to #836cb6; active tab text/underline purple approx #7050B0; lilac wash chips approx #F0E8FC / #D0CCE4; orange approx #FC9804 (slider/tooltip) and #D49010 (checkbox fill); buy badge green (clear green with white letter), sell badge approx #CC4844 to #E06864; Top Up green approx #7CC440; profit fill approx #DCF4F0, loss fill approx #F8ECE8, 1σ band approx #E8F0F8; execute strip/funds strip cream approx #FFFBF7 / #E8E4E0.
- App font: not measurable from the image with confidence; glyph shapes look like a rounded geometric sans consistent with the Circular family on the marketing site (inference).

### Inferences
- What carries the brand: the purple (logo tile, wordmark, active tab, Execute All, +Add New, PE chip) and the orange (headers, checkboxes, sliders, Fast Create, Add to Basket). The pairing of purple and orange is Dhan's signature; many competitors use a single blue/green.
- What is neutral: white panels, pale lilac/cream strips, light grey borders (1px, ~#E0E0E0-ish), grey inactive pills, ghost-grey placeholder fields. Shadows are near-absent on the marketing cards (box-shadow: none) and subtle/ambient in the app mock (inference: depth comes from tinted strips and hairline borders rather than elevation).
- Radius language: 8px on buttons (CSS), 16px on marketing cards (CSS); inside the app mock inputs are visibly smaller radius (~6px by eye) and badges are rounded squares. This is "soft-square", not pill.

### Gaps
- No computed values (spacing scale, in-app radii, shadow tokens, font sizes in px) from the logged-in app. A logged-in inspection or DOM export would be needed.

## 3. Which component patterns look premium/polished and which look busy/dated?

### Takeaway
Polished: the chart (restrained pastel fills, sigma bands, boxed spot label, orange slider flags) and the B/S badge plus PE/CE chip semantics. Busy/dated: the leg-table header and cream strips, mixed button treatments (purple outline, orange outline, solid purple, solid green all within ~300px), mixed pill tab styles, and the persistent "Top Up" form in the strategy view. This section is my design judgement, labelled as such; sourced facts are only the observed component descriptions above.

### Cited Findings
- Competitor-written assessment: AlgoTest calls Dhan's builder "free, visually clear, and execution-ready", a planning and execution tool, and notes partial scenario analysis (IV only) ([AlgoTest](https://algotest.in/blog/option-strategy-builder-algotest-vs-dhan/)).
- I found no independent design critique or user review of Dhan's builder visuals (web search returned only Dhan pages, AlgoTest, app-store listings). ([search results](https://dhan.co/support/platforms/options-trader/what-is-the-strategy-builder/))
- Community feedback on the builder was about features (merge strategies, ratio/calendar spreads, weekly OI change, MTM stop-loss), not visual design ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)).

### Inferences (judgement from the screenshot)
Looks premium:
- Restrained pastel chart fills (mint and blush) with a crisp dark curve: profit/loss readable without neon saturation.
- Sigma bands as stacked pale-blue columns with small labels: adds statistical context at near-zero ink cost.
- Boxed "Spot Price" label with a hairline spot line; orange slider flags with a pointer: direct labelling of the two dragged values, so no legend lookup.
- B/S as filled letter squares; PE/CE as outlined letter squares in two hues: scannable by shape and colour, 1 character each.
- Indian number grouping (1,25,403.25) and the rupee sign: locale-correct and credible.
- Consistent stepper pill reused across fields.
Looks busy or dated:
- Header row in small orange text on a peach band, plus orange checkboxes and caret icons: orange is used for too many unrelated roles (header text, checkbox, slider, shortcut button, "days to expiry" count, tab state), diluting its meaning.
- Four visually different button styles near each other: outlined purple (+Add New), outlined orange (Fast Create), outlined orange (Add to Basket), solid purple (Execute), solid green (Top Up). Hierarchy is clear for Execute but the others compete.
- Tab styles differ: underline top-nav, lilac pill underlying tabs, grey pill chart tabs.
- Cream/peach strips (execute bar, Funds & Margins) look dated against the otherwise white canvas and read as separate "form bars".
- Funds & Margins top-up form permanently visible beneath margin numbers is an ordering distraction in a strategy workflow.
- Margin strip has no dividers/cards and tiny labels; four numbers of similar weight and three of them green reduce at-a-glance contrast (see Q5).
- Marketing screenshot is shown on a laptop mock with a perspective angle; the real app type size at 1x is small (labels look ~11-12px).

### Gaps
- No usability study or independent design review found.

## 4. How do the leg rows achieve compact but scannable density?

### Takeaway
Each leg is one horizontal row of 6 columns using stepper pills, a 1-letter filled badge and a 2-letter outlined chip; no row borders, whitespace plus a drag grip separates rows, and a row menu hides secondary actions.

### Cited Findings
- Row structure (left to right): drag grip, checkbox, B/S badge, expiry dropdown, strike stepper pill (- value +), PE/CE chip, lot stepper pill (- value +), price field with lock checkbox, three-dot menu. — screenshot
- Legs reorder by dragging; each leg's side, expiry, strike, type, lots and price are individually editable ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969))
- A final empty template row repeats the structure with disabled controls and a "+" button, which both explains the columns and adds a leg inline. — screenshot
- Columns use fixed narrow widths; numeric values are right-aligned/centred inside pills (strike ~5 digits, lot 1-2 digits, price up to 6 chars). — screenshot
- Whole strategy lot multiplier ("Lot x 1") lives outside the table in the execute bar, so per-leg lots stay small. — screenshot

### Inferences
- Density comes from: single-line rows, colour-coded 1-letter badges (B green / S red; PE purple / CE amber) which can be scanned peripherally without reading, inline steppers that avoid dialogs, and header-labelled columns that remove need for per-cell labels.
- Colour-coding scheme conflict: sell uses red and buy green (like profit/loss) while PE/CE use purple/amber; this avoids the common mistake of colouring by direction twice.
- Weakness: every cell is boxed (dropdown, 2 steppers, price input, menu) so a 4-leg strategy has ~24 bordered boxes; visually heavier than a table with hairline rows and borderless inline edit.

### Gaps
- Row height in px unavailable (image skewed; app gated).

## 5. How are the margin summary and the payoff chart annotated for at-a-glance reading?

### Takeaway
Margin: four label-over-value pairs where good outcomes (Final Margin, Hedge Benefit, Net Premium) are green and the baseline is neutral. Chart: direct labels (spot box, slider flags), band labels (1σ/2σ), semantic fills (green above zero, red below) and three differently styled curves.

### Cited Findings
- Margin strip content and meanings as in Q1 ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)); Dhan promotes a "Hedge Benefit" view showing margin reduction before placing a trade, and Pledge Benefit for equity holdings as margin ([AlgoTest](https://algotest.in/blog/option-strategy-builder-algotest-vs-dhan/)).
- Chart marks (screenshot): 
  - Spot line plus boxed label "Spot Price: 19,572.25"; 
  - 1σ/2σ columns labelled across the top; 
  - Expiry line: green on profit portion and red on loss portion, fills in mint/blush; 
  - Today curve: solid indigo; Target Date: dashed blue (legend: Today, Target Date, Expiry); 
  - Compact y ticks in k (12k ... -8k) and x ticks at 200-point spacing; 
  - Secondary right axis labelled "Open Interest"; 
  - Slider flags with exact values (19,572.55 and 7 Aug) tie the pointer to the chart; "3 days to expiry" shows distance in time.
- Payoff graph also supports breakeven points, max profit/max loss, POP and risk-reward in the analysis ([Dhan support](https://dhan.co/support/platforms/options-trader/what-is-the-strategy-builder/), [Dhan blog](https://dhan.co/blog/option-trading/dhan-features-for-options-traders.md)). In the screenshot, breakevens are not labelled on the chart (they appear only as zero crossings); max profit/loss labels are also not on the chart.
- Optional OI bars sit above the graph, call OI yellow and put OI purple; plus a change-in-OI view ([MadeForTrade post](https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969)).

### Inferences
- Strength: values the user manipulates are labelled at the point of manipulation (flag above handle), which is better than a distant readout.
- Weakness: the margin numbers carry no explicit delta/arrow, and three green values make "which one matters" ambiguous; no breakeven pins or max P/L callouts on the chart in this mock (Sensibull-style summary rows might be absent in this view).

### Gaps
- Whether the live app overlays breakeven and max P/L markers on the chart is not verifiable without login.

## 6. How does Dhan differ from Sensibull in density, colour and chart styling?

### Takeaway
Dhan (as shown) is a purple-plus-orange, cream-accented, "friendly" dashboard with the chart integrated into a one-screen builder; Sensibull's builder (observed incidentally) is a cooler, flatter blue-on-white, more neutral grey layout with collapsed analysis sections. Evidence for Sensibull here is thin and incidental; the Sensibull researcher's notes should be treated as authoritative.

### Cited Findings
- Sensibull builder (observed in a browser tab of the shared group, empty state, logged-in session, not interacted with): primary button/active tab blue rgb(0,108,230) = #006CE6; title text rgb(52,64,84) = #344054, Roboto 14px/500; body font "IBM Plex Sans" with Roboto in controls; layout puts left input card (~435px wide) and right stacked collapsible sections "Summary", "Charts and Graphs", "Greeks and IVs"; ready-made strategies shown as small white cards with tiny red/green mini-payoff thumbnails; filter chips Bullish/Bearish/Neutral/Others with a blue solid active chip; top nav "Trade, Analyse, Watchlist (New), Positions, Orders" with a blue underline on the active item. — computed style and screenshot of web.sensibull.com/option-strategy-builder (incidental observation)
- Dhan marketing: purple-violet gradient hero, orange CTA #EF9309, Circular-style typeface, 16px card radius ([dhan.co](https://dhan.co/options-trader-web/)).
- Dhan ties feature breadth to its brokerage (free, only within the Dhan account) vs independent platforms ([AlgoTest](https://algotest.in/blog/option-strategy-builder-algotest-vs-dhan/)).

### Inferences
- Colour use: Dhan = two accent hues (purple + orange) applied broadly, plus tinted cream strips; Sensibull = one blue accent on neutral greys; blue/red/green are used for state only. Sensibull reads calmer; Dhan reads more branded and warmer but busier.
- Density: Dhan puts leg table, execute actions, margin and funds on a single left column and the chart + sliders + OI + IV on the right in one view, with boxed pill inputs; Sensibull's empty state hides analysis behind accordions (density depends on the loaded strategy; not observed with a populated strategy).
- Chart styling: Dhan uses pastel mint/blush fills with sigma bands and orange slider flags; I cannot compare Sensibull's chart because it was not rendered in the observed state.

### Gaps
- No populated Sensibull strategy was inspected by me; I did not log in or place anything. For a like-for-like comparison use the dedicated Sensibull notes.
- No independent source comparing the two UIs' visuals was found (search returned feature comparisons only, e.g. [Techjockey](https://techjockey.com/compare/sensibull-vs-dhan), unverified content).

## Sources consulted
- Screenshot: /private/tmp/claude-501/-Users-nitinsinghal-Documents-project-ai-payoff/35e51e6e-2527-41c4-b04f-47548c9b5ea2/images/9.webp
- https://dhan.co/options-trader-web/ (computed styles and hero screenshot)
- https://madefortrade.in/t/now-live-options-trader-on-web-with-custom-strategy-builder-for-all/5969 (Dhan community post; moved from community.dhan.co)
- https://dhan.co/support/platforms/options-trader/what-is-the-strategy-builder/
- https://dhan.co/blog/option-trading/dhan-features-for-options-traders.md
- https://algotest.in/blog/option-strategy-builder-algotest-vs-dhan/ (competitor-authored; treat with caution)
