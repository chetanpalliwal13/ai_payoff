# 1lyoptions Strategy Builder: design tokens and component inventory

Source: one screenshot of the 1lyoptions Strategy Builder (Nifty, bullish strategy, light theme).
All values are estimates read from the image, not measured. Confirm exact hex and pixel values on the live page or in Figma before pinning them.
Compared against `frontend/src/index.css` (light theme tokens).

## 1. Color

| Role | Reference (est.) | QuantDrift token | Gap |
| --- | --- | --- | --- |
| Page background | warm light grey, about #f4f4f2 | `--page` #f4f6f9 (cool blue-grey) | Reference is warmer and a bit more visible against white panels |
| Panel | white #fff | `--surface` #fff | Same |
| Panel border | hairline, about #e6e6e6 | `--line` #e3e7ee | Same idea |
| Ink (primary text) | near black, about #111 | `--ink` #1b2433 | Reference is blacker |
| Muted text | mid grey, about #8a8a8a | `--ink-3` #7d8797 | Close |
| Profit and BUY badge | green, about #1fa971 | `--good` #14a35b | Close |
| Loss and SELL badge | red, about #e0405a | `--bad` #e5484d | Close |
| Profit fill (chart) | pale green, about 15% | `--good-soft` | Same idea |
| Loss fill (chart) | pale red, about 15% | `--bad-soft` | Same idea |
| Series: expiry line | green | `--series-3` is teal | Expiry could use `--good` |
| Series: target-date line | blue, about #2f6fe4 | `--series-1` #257de0 | Close |
| Primary action | solid black button | `--accent` blue | Deliberate difference, see section 7 |
| Selected state | black border plus check badge | accent-soft fill plus accent border | Different language |
| Active tab | green underline | accent underline | Reference ties tab color to profit green |

## 2. Typography

One clean geometric sans, weights 400, 500 and 600 only.

| Use | Reference (est.) | Notes |
| --- | --- | --- |
| Panel title ("Payoff Simulations", "Pre Built Strategies") | 14 to 15px, semibold | Sits above or inside the panel, left aligned |
| Index price ("22,250.78") | 20 to 22px, bold | Largest number on the left column |
| KPI label | 11 to 12px, grey | Small bullet before the label |
| KPI value | 13 to 14px, medium | Green for profit, red for loss, black otherwise |
| Table header | 11 to 12px, grey | Light header row |
| Table cell | 12 to 13px | Compact |
| Greeks footer | 13px with grey symbols | Symbols δ θ γ ν, then the value |
| Chart axis | 10 to 11px, light grey | Lighter than ours |

QuantDrift already sets larger KPI and Compare text (13.5 to 20px), which is more readable than the reference. Do not shrink ours to match.

## 3. Spacing and radius

| Item | Reference (est.) | QuantDrift |
| --- | --- | --- |
| Gap between panels | 12 to 16px | `.card` stack, mixed |
| Panel padding | 16 to 20px | 16px |
| Panel radius | 10 to 12px | `--r-lg` 6px (cards use 10px in places) |
| Control radius | 6 to 8px | `--r` 6px |
| Control height | 28 to 32px | `--h-control` 32px, `--h-dense` 24px |
| Primary button height | about 36px | `--h-cta` 40px |
| Table row height | 36 to 40px | Similar |
| Shadow | almost none, hairline only | `.card` has soft depth |

## 4. Component inventory (what is on the screen)

Top bar and ticker
- Logo left, centered nav with a small colored dot on the active item, live status dot with date, user chip.
- Ticker strip: name, price, red change chip, separated by slashes. Right side shows Positions and Holdings totals.

Left column
- Index tabs (Nifty, Bank Nifty, Fin Nifty, Search): active tab is a raised white tab.
- Index card: round icon tile, grey name, large bold price, red down-arrow chip with change, small chart logo at right.
- Action row: two outlined icon buttons (Option Chain, Auto Find), "Include Existing" toggle switch.
- Leg table. Columns: drag handle, checkbox, B/S badge, expiry select, strike stepper, CE or PE chip, lot select, price field, row menu.
- Add-leg row: greyed empty row with a black plus button.
- Totals: Net Premium and Charges, each with a sparkle icon.
- Order row: lot multiplier select, NRML select, outlined "Add to Virtual", solid black "Execute".
- Pre-built strategies: tabs (Bullish, Bearish, Neutral, Saved) with green underline, grid of square cards with mini payoff shape and name, selected card has a black border and a corner check badge.

Right column
- KPI strip: one panel, five columns split by thin vertical dividers (Type, Max Profit, Max Loss, Risk/Reward, Break even Point).
- Chart tabs (Payoff, P&L Table, Greeks, Trading view map) with green underline, legend at right (Expiry, Target Date).
- Chart: dashed vertical lines at -2SD, -1SD, +1SD, +2SD; "Current Price" pill on a solid vertical line; pale green and red zones; hatched background; faint right-axis label "Open Interest".
- Greeks footer: δ θ γ ν with help icons, "Standard Deviation" stepper at right.
- Sliders panel: two sliders side by side.
  - "NIFTY Target": red "Reset" link under the title, percent change (0.0%) and a numeric input with minus and plus.
  - "Target Date (7 Days to expiry)": red "Reset" link, date select.
  - Track is a thin grey line, handle is a small dark rounded square with grip marks.

## 5. Gap list against QuantDrift

| # | Reference has | QuantDrift today | Effort |
| --- | --- | --- | --- |
| 1 | Spot target slider and target date slider with Reset | Not present as sliders under the chart (Explorer has what-if controls elsewhere, check before building) | Medium |
| 2 | ±1SD and ±2SD dashed markers on the payoff chart | Not present | Medium |
| 3 | "Current Price" pill on the spot line | Spot marker without pill | Small |
| 4 | Greeks footer with SD stepper under the chart | Greeks strip is a separate card below the chart | Small |
| 5 | Pre-built cards with selected state and check badge | Gallery tiles without selected state | Small |
| 6 | Leg rows with drag handle, checkbox, strike stepper | Eye toggle, no drag, no strike stepper | Medium |
| 7 | Hatched background, profit and loss zones | Zones present, no hatching | Small |
| 8 | Warmer page background, more panel gap | Cool grey, tighter | Small |
| 9 | Index card with large price and change chip | IndexPicker strip, smaller | Small |
| 10 | Tab strips for every filter | Done for gallery market views and lower tools | Done |

## 6. Suggested token changes (only if we adopt the look)

```css
--page: #f4f4f2;        /* warmer page behind white panels */
--r-lg: 10px;           /* panel radius, matches the 10px cards already in use */
--panel-gap: 14px;      /* new: gap between stacked panels */
--tab-active-line: var(--good); /* optional: reference uses green underline */
```

Everything else already maps to an existing token.

## 7. What not to copy

- Solid black primary button: our blue accent is the brand color, and "Execute" implies placing orders, which this product never does. Keep decision-support wording.
- Red and green as the only signal: keep icons and text with every red or green mark (project rule).
- Gamified or urgency cues: none in the reference, keep it that way.
- Smaller type: the reference text is smaller than our current sizes, which we raised on purpose.

## 8. How the designer is thinking (design critique)

Read from the screenshot with the design-critique framework. These are inferences, not facts from the designer.

**Goal being optimized:** a trader should be able to build a position on the left and watch its consequence on the right without scrolling or changing screens. Input and output are side by side, and the numbers that matter most sit directly above the chart.

**Reading order**
1. Index card (what am I trading, at what price).
2. Leg table (what position am I building).
3. KPI strip (Type, Max Profit, Max Loss, Risk/Reward, Break even): the verdict first.
4. Payoff chart (the shape behind the verdict).
5. Greeks footer (the sensitivities).
6. Sliders (what if the market moves, what if time passes).

The page reads left to right as cause, then effect, then what-if. Verdict numbers come before the chart, so a trader gets the answer before the picture.

**Grouping and density**
- One idea per panel, each in its own white card on a grey page. Whitespace between panels does the grouping, borders stay hairline.
- The KPI strip is one panel with thin dividers, not five cards. It scans as a single row of facts.
- The left column is dense and compact (small type, 28 to 32px rows) because it is for input. The right column is airy because it is for reading.

**Emphasis**
- Color is reserved for meaning: green for profit and BUY, red for loss and SELL, blue only for the target-date line.
- Only one solid black element exists (Execute), so the main action is unmistakable.
- Selected state is a heavy black border plus a check badge, which is visible without color.

**Interaction ideas worth borrowing**
- Strike, lot and price are steppers and selects, so a leg can be edited without typing.
- Chart shows probability range (±1SD, ±2SD) and a labelled current price, so "how likely" is on the same picture as "how much".
- Target sliders sit under the chart, so dragging them is visibly tied to the curve above. Each has its own Reset.
- Pre-built strategies are shown as payoff thumbnails, so a novice picks by shape instead of by name.

**Weaknesses to avoid copying**
- Small type (11 to 12px labels, light grey) fails comfortable reading and low-contrast checks.
- Light grey chart axis text and hatching reduce legibility.
- Several icon-only controls (row menu, help icons, Reset arrows) look under 32px, below the 40px hit-area guideline.
- Green is tied to both "profit" and "active tab", which blurs two meanings.
- "Execute" invites order placement. Our product is decision support only.

## 9. Polish rules to apply (interface-polish checklist)

| Principle | Rule for our build |
| --- | --- |
| Concentric radius | Panel radius = inner control radius + panel padding when padding is small; with 16px padding treat panel and control as separate surfaces (panel 10 to 12px, control 6 to 8px) |
| Tabular numbers | Use `tabular-nums` on KPI values, leg prices, slider readouts and the Greeks footer so digits do not shift while prices update |
| Borders vs shadows | Hairline borders for panel separation and focus; one subtle layered shadow only on popovers and selected cards |
| Transition scope | Name the properties (color, background-color, border-color, transform); never `transition: all` |
| Hit areas | Icon controls keep at least 40px hit area even if the icon is 16 to 18px (we already use 36px icon buttons in Compare; raise the leg-row menu and stepper buttons) |
| Press feedback | `scale(0.98)` on buttons and strategy cards, disabled under reduced motion |
| Enter and exit | Enter with opacity plus small translate; exit shorter (about 150ms) |
| Text wrapping | `text-wrap: balance` on panel titles, `pretty` on captions |

## 10. Limits of this extraction

- Values are visual estimates from one screenshot, cropped on the right and bottom.
- No hover, focus, empty, loading or dark-theme states are visible.
- The right edge cuts off the chart legend and the Target Date slider, so their full layout is unknown.
