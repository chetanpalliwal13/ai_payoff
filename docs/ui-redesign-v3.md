# QuantDrift UI v3 — Sensibull / Dhan Options Trader style

This spec replaces the v2 look (240px sidebar, 16px cards) with the style Sensibull and Dhan Options Trader use. It is based on their published screenshots.

**What their style is:**

- A slim **top navigation bar** with text links and an underline on the current page. There is no left sidebar.
- A light grey page behind white panels, with 1px borders, 6px corners and no shadows.
- Dense 12–13px text. Labels are small and grey, values are dark and semibold, and numbers use tabular figures.
- Blue primary buttons (solid), blue outlined secondary buttons, and grey text links such as "Reset" or "Clear".
- Two tab styles: **pill tabs** (the active tab is solid blue with white text), used for Payoff / P&L table / Greeks, and **underline tabs** (the active tab has blue text and a 2px blue underline), used for lower panels such as Option chain / Ready-made / Saved.
- Filter chips are rounded-full; the selected chip is solid blue with white text, like Sensibull's "Bullish".
- Legs are shown as a compact table. Each row has a small square **B** / **S** letter badge, then expiry, strike, type, lots and price, with a trash icon.
- The strategy builder is a **two-column workspace**: legs and actions on the left, and on the right a stats grid (Max profit, Max loss, Breakeven, Risk/reward, POP…) above the payoff tabs and the target sliders.

## Rules for every agent

- Only edit your assigned files. Do not commit, push, install packages or restart servers.
- Keep all existing logic, state, API calls, props, exports and keyboard shortcuts. This is a visual and layout change. Don't invent features that need new data or logic (for example, leg checkboxes that don't do anything).
- Use CSS variables only. Don't put hex values in TSX. Light and dark themes must both work.
- Don't use uppercase or tracked-out labels.
- Run `npx tsc --noEmit -p .` in `frontend/` and fix any errors in your files.

## Tokens (Agent A applies them in index.css)

**Light theme (`:root`):**

| Token | Value | Notes |
|---|---|---|
| `--page` | `#f4f6f9` | light grey page |
| `--surface` | `#ffffff` | |
| `--surface-2` | `#f7f8fa` | |
| `--sunken` | `#f4f6f9` | |
| `--hover` | `#f2f5fb` | |
| `--line` | `#e3e7ee` | |
| `--line-soft` | `#edf0f4` | |
| `--ink` | `#1b2433` | |
| `--ink-2` | `#5b6678` | |
| `--ink-3` | `#7d8797` | |
| `--accent` | `#2f6fed` | |
| `--accent-ink` | `#ffffff` | text on accent |
| `--accent-soft` | `#ebf2ff` | |
| `--good` | `#14a35b` | |
| `--good-ink` | `#0f8a4c` | |
| `--good-soft` | `#e7f6ee` | |
| `--bad` | `#e5484d` | |
| `--bad-ink` | `#d0353a` | |
| `--bad-soft` | `#fdeced` | |
| `--rail` | `#ffffff` | |

**Dark theme:**

| Token | Value |
|---|---|
| `--page` | `#0e1116` |
| `--surface` | `#161a21` |
| `--surface-2` | `#1b2029` |
| `--sunken` | `#12161c` |
| `--hover` | `#1e2430` |
| `--line` | `#2a303b` |
| `--line-soft` | `#222832` |
| `--ink` | `#e6e9ef` |
| `--ink-2` | `#a2abb9` |
| `--ink-3` | `#7f8898` |
| `--accent` | `#5b8cff` |
| `--accent-ink` | `#ffffff` |
| `--accent-soft` | `#1c2a48` |

For dark, keep the existing good/bad values; if the soft variants are missing, add them as dark tints.

**Other token changes:**

- Radius: `--radius` = 0.375rem. Set `--r-sm` = 4px, `--r` = 6px and `--r-lg` = 6px. `--radius-md`, `--radius-lg`, `--radius-xl` and `--radius-2xl` all become 6px.
- `.card`: `background: var(--surface); border: 1px solid var(--line); border-radius: 6px; box-shadow: none`.
- Base body font size: 13.5px.
- `.tbl`: header cells are 12px, weight 500, `--ink-3`, with a white background and a bottom border. Body cells are `py-2` at 13px.

---

## Agent A — top navigation, tokens, shared UI

Files: `src/App.tsx`, `src/index.css`, `src/components/ui.tsx`, `src/components/Ticker.tsx`, `src/components/shadcn/tabs.tsx`.

### 1. Remove the left sidebar on desktop

Delete the desktop `<aside>` or rail entirely, along with its collapse state and the `qd_rail` usage. The main column no longer has a left padding offset. Keep the mobile bottom tab bar (below md) as it is.

### 2. Top navigation bar

The bar is sticky at the top: `z-30 h-14 bg-[var(--surface)] border-b border-[var(--line)] px-4 flex items-center gap-6`.

- **Left:** the `/favicon.svg` logo at size-7 and "QuantDrift" in 15px bold. Then a 1px vertical divider (`h-5 w-px bg-[var(--line)]`) and the current page label in 14px semibold `--ink-2`, so it reads like Sensibull's "SENSIBULL / Strategy Builder".
- **Middle (md and up):** the nav links as a flex row with `gap-1`. Each link is `relative h-14 px-3 text-[13.5px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]`. Use these short labels:

  | Page id | Label |
  |---|---|
  | plan | Plan |
  | build | Live builder |
  | static | Static builder |
  | history | History |
  | saved | Saved |
  | connect | Data & costs |

  The active link is `text-[var(--accent)] font-semibold` with a 2px `--accent` bar along the bottom (`absolute inset-x-3 bottom-0 h-[2px] rounded-full`), animated between links with a framer-motion `layoutId`. Keep `aria-current`.
- **Right (`ml-auto`):**
  - a search button (`h-9 w-56 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)]`, magnifier icon, "Search or jump to…", Kbd "Ctrl K"; only the icon below lg);
  - the DataBadge status pill with the time since the last update, which opens Connect on click;
  - the theme toggle and density toggle as 36px ghost icon buttons.

### 3. Ticker strip

The ticker is a second row under the nav bar: `h-9 bg-[var(--surface)] border-b border-[var(--line)] px-4`, one line that scrolls horizontally with no visible scrollbar. Each item reads `NAME value +x.xx%` in 12.5px, with the name semibold and the change coloured. Keep the existing click behaviour.

### 4. Status strip

The MOCK/DELAYED strip becomes a thin 12px line under the ticker (`bg-[var(--sunken)] text-[var(--ink-3)] py-1 text-center`).

### 5. Main area

`main` is `px-4 py-4 2xl:px-6`, full width, with no max-width cap. The footer disclaimer is 12px `--ink-3`.

### 6. ui.tsx

Keep every export and prop. New props must be optional.

- **`Card`**
  - Header: `flex items-center gap-3 px-4 pt-3 pb-2`, with no header border. The title is 14px semibold, the subtitle 12.5px `--ink-3`, and the right slot gets `ml-auto`.
  - Body: `p-4`, or `px-4 pb-4` when there is a header. Keep the `bodyClassName` override and the `p-0` behaviour.
- **`Button`.** Add `kind="outline"`, meaning `border border-[var(--accent)] text-[var(--accent)] bg-[var(--surface)] hover:bg-[var(--accent-soft)]`.
  - primary: solid `--accent` with white text, hover a slightly darker shade via `color-mix`;
  - default: `border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]`;
  - ghost: `text-[var(--ink-2)] hover:bg-[var(--hover)]`.

  Every kind is `rounded-[6px]`. Sizes: sm `h-8 px-3 text-[13px]`, md `h-9 px-4 text-[13.5px]`, lg `h-10 px-5 text-[14px]`. If `btn-primary` in index.css adds gradients or glows, make it a plain solid accent.
- **`Segmented` (pill tabs).**
  - The container has no background: `inline-flex gap-1`.
  - Each option is `h-8 px-3.5 rounded-full text-[13px] font-medium`.
  - Active: solid `--accent` with white text, using the `layoutId` pill.
  - Inactive: `text-[var(--ink-2)] hover:bg-[var(--hover)]`.
  - The `cols` grid mode keeps working.
- **`Chip`.** Base `h-7 px-3 rounded-full text-[12.5px] font-medium`. Off is `border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)]`; on is solid `--accent` with white text and no border.
- **`Pill`.** Soft tones, `rounded-[4px] px-1.5 py-0.5 text-[11.5px] font-semibold`.
- **New `SideBadge({ buy }: { buy: boolean })`.** A 20×20 square, `rounded-[4px]`, 11px bold, showing the letter "B" or "S". B uses `--accent-soft`/`--accent` and S uses `--bad-soft`/`--bad-ink`.
- **New `StatGrid({ items, cols = 3 }: { items: { label: ReactNode; value: ReactNode; tone?: "good" | "bad"; hint?: string }[]; cols?: number })`.**
  - A grid of `cols` columns with `gap-x-8 gap-y-2.5`, where each item is a row: `flex items-baseline justify-between gap-3 text-[13px]`.
  - The label is `--ink-2`; when `hint` is set, add `title=hint` and a small ⓘ in `--ink-3`.
  - The value is `num font-semibold`, tone-coloured.
- **`KpiStrip` and `KpiTile`.** Keep the exports, restyled flat: a 6px radius and 13px label/value sizes.
- **`PageHeader`.** Title 18px semibold, hint 13px `--ink-3`, `mb-4`.
- **`Field`.** Label 12px `--ink-2` medium.
- **`NumberInput`.** `h-9 rounded-[6px] border-[var(--line)] bg-[var(--surface)]`. The prefix and suffix are plain `--ink-3` text inside the input, with no addon blocks.

### 7. shadcn/tabs.tsx

The `line` variant is the underline style:

- the list is `border-b border-[var(--line)] gap-5`;
- each trigger is `h-10 px-0 text-[13.5px] font-medium text-[var(--ink-2)]`;
- the active trigger is `text-[var(--accent)] font-semibold` with a 2px `--accent` underline sitting on the list border.

The default variant becomes the pill style, matching `Segmented`.

---

## Agent B — Live builder workspace

Files: `src/pages/Builder.tsx`, `src/components/Live.tsx`, `src/components/VersionHistory.tsx`.

Agent A adds `SideBadge`, `StatGrid` and `Button kind="outline"`, and Agent C restyles `Explorer` and `StrategyGallery`. Those may not be finished when you start. For `SideBadge` and `StatGrid`, write local equivalents inside Builder.tsx using the same markup. For outlined buttons, use a plain `<button>` with the outlined classes from the spec.

### 1. Index bar (`IndexBar` in Builder.tsx)

- **Line 1:** index **underline text tabs** (NIFTY, BANKNIFTY, FINNIFTY …). The active tab has `--accent` text and a 2px underline; the others are `--ink-2`. Keep the radiogroup role and arrow-key behaviour.
- **Line 2:**
  - the active index name, with the spot in 20px semibold `num` and the change coloured;
  - then, separated by thin dividers, the info items (Lot size, ATM IV, Implied move, PCR, Call OI wall, Put OI wall), each as a 12px `--ink-3` label over a 13.5px semibold value.
- The whole bar is one white panel (`card`, `px-4 pt-1 pb-3`).

### 2. Workspace

Below the index bar, a grid: `grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start`.

**Left panel** (one `card` with no padding; on xl it is `sticky top-[calc(var(--header-h)+12px)]`):

1. **Header row** (`px-4 pt-3 pb-2 flex items-center`): "New strategy" in 14px semibold, then "{n} legs" in 12.5px `--ink-3`. On the right are text links in 12.5px `--accent`: "Reset prices" (the existing reset) and "Clear" (the existing clear).
2. **Legs table** (`.tbl` compact, `text-[13px]`) with the columns:

   | Column | Contents |
   |---|---|
   | B/S | `SideBadge` |
   | Expiry | `fmtDate` short, 12.5px |
   | Strike | `num` semibold; keep any existing strike controls |
   | Type | CE/PE as plain text in `--ink-2` |
   | Lots | the existing stepper, compact: `h-7`, bordered, `rounded-[4px]` |
   | Price | the existing override input, `h-7 w-20 text-right rounded-[4px]`, with the auto price as placeholder |
   | (trash) | a lucide `Trash2` icon button in `--ink-3`, `--bad` on hover |

   Keep the row motion. Keep the manual-price indicator as a small amber dot after the price. The value column moves out of the table into the totals line below.
3. **Totals line** (`px-4 py-2.5 border-t border-[var(--line-soft)] text-[13px] flex flex-wrap gap-x-6`): "Multiplier {lots control}" (the existing AllLegsLots), "Price **Get ₹x** / **Pay ₹x**" (net premium per unit, tone-coloured) and "Premium **Get ₹x**" (net premium × quantity).
4. **Actions row** (`px-4 pb-3 flex gap-2`):
   - "+ Add leg" (outline) toggles the existing manual leg form;
   - "Assumptions" (outline) toggles the existing assumptions panel;
   - "Save" (outline) opens the existing save form;
   - "Recalculate" (primary, `flex-1`);
   - the panels open below this row.
5. **Lower tabs** (underline style, `px-4`, with a `border-t` above): **Option chain** | **Ready-made** | **Saved steps ({n})**.
   - Option chain holds the existing chain: expiry chips (as `Chip`), the calls/puts table and the clicking behaviour. Its height is limited (`max-h-[560px] overflow-auto`) with a sticky header.
   - Ready-made holds the existing StrategyGallery picker.
   - Saved steps holds `<VersionHistory … embedded />` (see §4).
   - Default to "Option chain" when there are no legs or after an index switch, otherwise remember the last tab. Replace the old Legs/Ready-made `leftTab` switch with this.
   - Remove the separate full-width chain card and the separate strategy-builder card. Everything now lives in these two panels.

**Right panel** (stacked cards, `flex flex-col gap-4`):

1. **Stats card** (`card p-4`), a `StatGrid` with 3 columns and these rows:

   | Column 1 | Column 2 | Column 3 |
   |---|---|---|
   | Max profit | Max loss | Breakeven(s) |
   | Risk / reward | Net credit/debit | Margin (est.) |
   | Best in range | Worst in range | Theta/day |

   Use only values that already exist in `analysis` or `PositionPanel`. Risk / reward is |max profit / max loss| when both are finite, otherwise "—". Remove the earlier full-width KPI row.
2. **Payoff card:** the `Explorer` (compact), as now, with its empty state kept.
3. **Greeks card:** the existing `PositionPanel` content laid out as a 4-column row of greek tiles (Delta, Theta, Vega, Gamma: 12px `--ink-3` label, 15px semibold value, 11.5px unit), followed by the margin-use meter. Update `GreekTiles` in Live.tsx to the flat style: 6px radius, `bg-[var(--surface-2)]`, no border.

Keep `StrategyDetail hideChart` below the workspace at full width.

### 3. Mobile

Below xl, the two panels stack: left first, then right. The legs table scrolls horizontally inside its panel.

### 4. VersionHistory.tsx

Add an optional prop `embedded?: boolean`. When it is set:

- no outer `card` and no collapsed state; it is always open;
- the header shrinks to a single line: the filter (as `Chip`s: All / Hit target / Missed), plus "Clear" as a text link;
- the best-step banner becomes compact, 6px radius;
- the timeline keeps its structure, but each item card becomes compact: `px-3 py-2`, 6px radius, 12.5–13px text;
- Restore becomes a small outline button.

Without `embedded`, StaticBuilder uses it: keep the current behaviour and restyle the radii to 6px.

---

## Agent C — payoff explorer, gallery, Plan

Files: `src/components/Explorer.tsx`, `src/components/PayoffChart.tsx`, `src/components/StrategyGallery.tsx`, `src/components/plan/PlanForm.tsx`, `src/components/plan/PlanSidePanel.tsx`, `src/components/plan/StrategyCard.tsx`, `src/components/plan/RangeInput.tsx`, `src/components/plan/IndexPicker.tsx`.

### 1. Explorer.tsx

- **View tabs** (payoff | table | greeks): use Sensibull pill tabs labelled **Payoff graph**, **P&L table** and **Greeks**. Active is solid `--accent` with white text and `rounded-full`, at `h-8 px-3.5 text-[13px]`; inactive is `--ink-2`.
- **Header line:** the tabs on the left. On the right, the spot→target pill becomes plain 12.5px text: "Spot 25,986 → Target 26,100".
- **Target sliders** (Sensibull style):
  - Two rows, each with a label on the left ("NIFTY target", "Target date") and a small "Reset" text link (12px `--accent`) underneath it.
  - On the right, the value control: for the level, a − [value] + stepper plus a % change; for the date, ‹ date ›.
  - A full-width thin slider beneath, with a 4px track in `--line`, the filled part in `--accent` and a 14px white thumb with an accent border.
  - Keep all existing slider logic.
- **"More controls":** keep it, styled as a text link.
- **Chart range chips** (±15%, ±10% …): use `Chip`. The value-today / each-leg toggles become small outline/pill buttons.

### 2. PayoffChart.tsx (visual only)

- The profit area is filled with `--good` at 12% opacity and the loss area with `--bad` at 12%.
- The payoff line is 2px: `--accent` for the target date and `--good`/`--bad` for expiry, keeping the current logic for which is which.
- Gridlines are dashed in `--line-soft`, and axis labels are 11.5px `--ink-3`.
- The spot marker is a dashed vertical line in `--ink-3` with a small label chip.
- The hover tooltip is a white card (6px radius, `--line` border, 12.5px) showing "When price is at X: P&L on target date / on expiry".

Do not change the data or maths.

### 3. StrategyGallery.tsx

- The filters are `Chip`s: All, Bullish, Bearish, Neutral (or Sideways), Big move.
- The tiles form a grid with `grid-cols-3 sm:grid-cols-4 gap-2`. Each tile is `rounded-[6px] border border-[var(--line)] bg-[var(--surface)] p-2 text-center hover:border-[var(--accent)]`, with a small payoff line icon (about 56×28, keeping the existing mini chart) above the name in 12px medium.
- The long description moves into `title`. The risk tag stays a tiny Pill.
- If the component has a "compact" or "full" mode, keep both. In Live it sits inside the left panel tab.

### 4. Plan components

Apply the same language; don't change any logic.

- **IndexPicker:** underline text tabs, like Agent B's index bar. Line 1 holds the index names; the active index shows its spot and change below in 12.5px.
- **PlanForm:**
  - Sections become flat white panels (`card`) with 14px semibold titles.
  - Risk-profile and "where do you expect it to go" options become **Sensibull-style chips with icons**: `rounded-full h-8 px-3.5`, solid `--accent` when selected, with the icon inline at 16px.
  - Keep the range track and expiry strip, restyled to 6px radii and accent colours.
- **PlanSidePanel:**
  - Market now / Your search become `StatGrid`-like rows: label `--ink-2` on the left, value semibold on the right, 13px, `py-1.5`. Use local markup if `StatGrid` isn't exported yet.
  - The "Find my 5 best strategies" button is a full-width primary at `h-10`.
- **StrategyCard:** a flat card with 6px radius. A header row holds the name (14px semibold) and Pills. Under it, a stats row in Sensibull style (label over value, 12px/14px): Max profit, Max loss, Breakeven, POP or Coverage, Margin. Actions use the outline and primary buttons.
- **RangeInput:** CardSeg options become chip style.
