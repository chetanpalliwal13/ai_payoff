# QuantDrift UI redesign v2 — implementation spec

The approved visual reference is `frontend/public/mockup.html`, which is served at http://127.0.0.1:5173/mockup.html. Open it and copy its look. Wherever this spec and the mockup disagree, this spec wins.

## Rules for every agent

- Only edit the files assigned to you. Other agents are editing the rest at the same time.
- Do not commit, push, restart servers or install packages.
- Keep all existing behaviour, props, state, API calls and keyboard handling. This is a visual and layout change, not a logic rewrite.
- Use the CSS variables (`var(--ink)` and so on). Never hard-code hex colours in TSX, so dark mode keeps working.
- Run `npx tsc --noEmit -p .` from `frontend/` before you finish and fix every error in your files.
- Type scale. Don't use all-caps or tracked-out labels (remove any `uppercase tracking-wide` you touch).

  | Use | Size | Weight |
  |---|---|---|
  | Smallest text | 12px | any |
  | Labels | 12.5–13px | 500, `--ink-3` |
  | Body | 14px | regular |
  | Card titles | 16px | 600 |
  | Key numbers | 18–20px | 600 |

## Shared tokens (Agent A adds these; others may use them)

New variables in `index.css`, in both `:root` and `[data-theme="dark"]`:

| Variable | Light value | Dark value | Notes |
|---|---|---|---|
| `--rail` | `#f7f8fa` | `#12161c` | |
| `--sunken` | `#f5f6f8` | `#181d25` | |
| `--hover` | `#f1f3f6` | `#1f252e` | |
| `--ink-3` | `#667085` | `#8b95a5` | tertiary text |
| `--r-sm` | `8px` | same | |
| `--r` | `12px` | same | |
| `--r-lg` | `16px` | same | |

Changes to existing variables and classes:

- `--radius` becomes `0.5rem`. `--radius-md` becomes 8px, and `--radius-lg`, `--radius-xl` and `--radius-2xl` become 12px.
- `.card`:
  - `border-radius: 16px; background: var(--surface); border: 1px solid var(--line); box-shadow: none;`
  - In compact density, the radius is 12px.
- `.card-hover:hover`: border colour becomes `color-mix(in srgb, var(--accent) 35%, var(--line))` and it gets `box-shadow: 0 8px 24px -12px rgba(16,24,40,.18)`.

---

## Agent A — app shell and shared UI

Files: `src/App.tsx`, `src/index.css`, `src/components/ui.tsx`, `src/components/Ticker.tsx` (styling only).

### 1. Sidebar (App.tsx)

On md and up, the sidebar is a fixed left panel `w-[240px]`, with `bg-[var(--rail)] border-r border-[var(--line)]`, full height and `flex-col`, padding 16px/12px. The main column's `md:pl-[76px]` becomes `md:pl-[240px]`.

**Collapse.** A collapse button (lucide `PanelLeftClose`/`PanelLeftOpen`) shrinks the panel to `w-[72px]`, showing icons only with the label as `title`. Store the state in localStorage key `qd_rail` (`"collapsed"`/`"expanded"`) and animate the width with a CSS transition. Collapsed mode makes the main column `md:pl-[72px]`.

**Brand block.** `/favicon.svg` at size-8, rounded-[9px]. Next to it, "QuantDrift" in 15px semibold, with "NIFTY options lab" below in 12px `--ink-3`.

**Groups.** Each group has a 12px `--ink-3` medium heading with padding `pt-3.5 pb-1.5 px-2.5`:

- Build: Plan, Live builder, Static builder
- Library: Saved, History
- Settings: Connect, labelled "Data & costs"

Keep `Page` ids and the number-key shortcuts unchanged, and keep the `PAGES` order (the 1–6 shortcuts follow it). Add a `group` field to `PAGES`.

**Nav item.**

- Base: `flex items-center gap-2.5 h-9 px-2.5 rounded-[8px] text-[14px] font-medium text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]`, with an 18px icon.
- Active: `bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-[0_0_0_1px_var(--line),0_1px_2px_rgba(16,24,40,.05)]` and the icon in `text-[var(--accent)]`. Remove the old accent left bar and the accent-soft fill.
- Right side: a small `<Kbd>` with the page number, shown in `--ink-3` only on hover or when active.

**Sidebar footer** (`mt-auto`):

- A data-feed card: `rounded-[12px] border border-[var(--line)] bg-[var(--surface)] p-3`. It holds a status dot and label (use `DataBadge`), the time since the last update (`ago(status?.spot_updated_at)`), and one line of the MOCK/DELAYED explanation text in 12.5px `--ink-3`. Clicking it goes to `connect`.
- Below the card, a row with the theme toggle, the density toggle and the collapse button as 32px ghost icon buttons.

**Mobile (below md).** Keep the current bottom tab bar (icons plus short labels), restyled with `bg-[var(--surface)]`. The active item uses `text-[var(--accent)]`.

### 2. Top header (App.tsx)

- One row, `h-14`, `px-6`, `bg-[var(--page)]/85 backdrop-blur border-b border-[var(--line)]`.
- Left: the current page label in 15px semibold. Then the Ticker (flex-1, overflow hidden). Right: the search button. The search button is always visible from lg up: `w-60`, bordered, the text "Search or jump to…" and a Kbd showing "Ctrl K".
- Remove the theme, density and status buttons from the header; they now live in the sidebar.
- The MOCK/delayed full-width banner under the header becomes a slim strip: `text-[12.5px] text-[var(--ink-3)] bg-[var(--sunken)]`, centred, `py-1`. The sidebar card now carries the explanation, so shorten the MOCK text to "Mock data: synthetic prices for testing."

### 3. Main area

- `main`: `px-6 py-6 2xl:px-8`, max width `max-w-[1520px]` with `mx-auto` inside a wrapper.
- Footer disclaimer: 12px `--ink-3`, `py-3`.

### 4. ui.tsx components (keep every export name and prop; add optional ones only)

- **`Card`.** Add an optional `subtitle?: ReactNode` prop.
  - When there is a title or right slot, render the header as `flex items-center gap-3 px-5 py-4 border-b border-[var(--line-soft)]`, with the title as `h2` at 16px semibold and the subtitle in 13px `--ink-3`. The right slot gets `ml-auto`.
  - Body padding becomes `p-5`. Keep `bodyClassName` overriding the body classes; if it contains `p-0`, the padding must go.
  - Keep the entry animation.
- **`Button`.**
  - Sizes: sm is `h-8 px-3 text-[13px] rounded-[8px]`, md is `h-9 px-3.5 text-[13.5px] rounded-[8px]`, lg is `h-11 px-5 text-[15px] rounded-[10px]`.
  - Default kind: `bg-[var(--surface)] border border-[var(--line)] hover:bg-[var(--hover)]`, no shadow.
  - Ghost kind: `text-[var(--ink-2)] hover:bg-[var(--hover)]`.
- **`Segmented`.**
  - Container: `bg-[var(--sunken)] rounded-[10px] p-[3px]`.
  - Active pill: `bg-[var(--surface)] shadow-[0_1px_2px_rgba(16,24,40,.08),0_0_0_1px_var(--line)] rounded-[8px]`, with text `text-[var(--ink)] font-semibold`. Keep the `layoutId` animation.
  - Inactive: `text-[var(--ink-2)]`.
  - Sizes: md is `h-8 px-3.5 text-[13px]`, sm is `h-7 px-3 text-[12.5px]`.
- **`Chip`.**
  - Base: `h-8 rounded-[8px] text-[13px]`.
  - Off: `border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--hover)]`.
  - On: `bg-[var(--accent-soft)] text-[var(--accent)] border border-[color-mix(in_srgb,var(--accent)_40%,transparent)]`.
- **`Pill`.** Soft filled tones without borders: good uses `--good-soft` and `--good-ink`, bad uses `--bad-soft` and `--bad-ink`, warn uses `--warn-ink` on `color-mix(in srgb,var(--warn) 14%,transparent)`, accent uses `--accent-soft` and `--accent`. Shape: `rounded-full px-2 py-0.5 text-[12px] font-semibold`.
- **`Stat`.** Label at 12.5px `--ink-3` with no uppercase; value at 18px semibold.
- **`KpiTile`.** Remove the background and use padding `px-5 py-4`; label 12.5px `--ink-3`, value 20px semibold.
- **New `KpiStrip`.** `({ items: {label, value, sub?, tone?}[] })`. It renders a single bordered `rounded-[16px] border border-[var(--line)]` grid, `grid-cols-2 md:grid-cols-{n}`, with cells separated by `border-r border-[var(--line-soft)]`. Each cell is a KpiTile.
- **`PageHeader`.** Remove the icon box. Title `h1` at 22px semibold with `tracking-tight`, hint in 14px `--ink-3`, actions `ml-auto`, `mb-5`, items aligned to the end.
- **`Field`.** Label at 13px medium `--ink`, hint at 12px `--ink-3`.
- **`NumberInput`.** `h-9 rounded-[8px]`. The prefix and suffix render as an addon block (`bg-[var(--sunken)] px-2.5 self-stretch grid place-items-center text-[13px] text-[var(--ink-3)]`), with `overflow-hidden` on the wrapper.

### 5. index.css

Add the tokens above and update `.card` and `.card-hover`. Make `.tbl` header cells 12.5px `--ink-3` weight 500 on `bg-[var(--sunken)]`, and give body rows `py-3` with a `border-b var(--line-soft)` and hover `var(--hover)`. Check this against the existing `.tbl` rules and edit them, without duplicating.

---

## Agent B — Live builder and version history

Files: `src/pages/Builder.tsx`, `src/components/VersionHistory.tsx`, `src/components/Live.tsx`.

### 1. Builder summary row

Above the chain/payoff grid (after the IndexBar), show a `KpiStrip`-style row: Max profit, Max loss, Break-evens, Net credit/debit, Margin (est.). Use the data the payoff/summary already computes. Agent A is adding `KpiStrip` to `ui.tsx`; if it doesn't exist yet when you build, write the same markup inline: one bordered `rounded-[16px]` grid with divided cells, 12.5px `--ink-3` labels and 20px semibold `num` values, tone-coloured with `--good-ink`/`--bad-ink`. Show it only when there are legs.

### 2. Strategy builder card

Card title "Strategy builder", with a subtitle such as "NIFTY · 4 legs · expiry 11 Dec". The right slot holds the existing Legs/Ready-made tabs, styled as a Segmented.

The body is a grid: `xl:grid-cols-[minmax(0,1fr)_340px]`. The left column has `border-r border-[var(--line-soft)]` and the body has no padding.

**Left: replace the leg cards with a real table** (keep the `AnimatePresence`/`layout` motion on rows with `motion.tr`):

- Header row: `bg-[var(--sunken)]` cells at 12.5px `--ink-3`: Side | Contract | Lots | Price | Value | (remove).
- **Side:** a 44×26 badge, `rounded-[6px]` bold 12px. SELL uses `--bad-soft`/`--bad-ink`; BUY uses `--good-soft`/`--good-ink`.
- **Contract:** the strike at 15px semibold `num`, then a CE/PE pill (CE in the bad tone, PE in the good tone). The second line is 12.5px `--ink-3`: `11 Dec · 3 days left · IV 13.2%`, using the IV if the leg or chain has it and omitting it otherwise. Keep the manual-price amber dot.
- **Lots:** a bordered stepper, `rounded-[8px] h-8`, with − / count / + buttons at 28px.
- **Price:** an input `w-24 text-right rounded-[8px] border h-8`. Keep the auto price as the placeholder, shown in `--ink-3`.
- **Value:** right-aligned, 14.5px semibold, tone-coloured (+ for receive, − for pay), with a second line "you receive" or "you pay" in 12px `--ink-3`.
- **Remove:** a ghost ✕ button that turns `--bad-soft` on hover.
- Rows use `py-3.5`, the first cell has `pl-5`, and row hover is `var(--hover)`.

**Under the table:** a row (`px-5 py-3.5 border-b`) with "+ Add leg" (a small default Button) and "Assumptions · IV x% · lot y" (a ghost Button). Both toggle the existing panels, which open below that row.

**Footer:** `bg-[var(--sunken)] px-5 py-4 flex items-center gap-6`. It shows "You receive"/"You pay" at 18px semibold, and "Margin needed" at 18px. Then, with `ml-auto`, the buttons Clear (ghost), Reset prices (default), Recalculate (default) and Save strategy (primary).

On narrow screens the table must scroll horizontally (wrap it in `overflow-x-auto`) and must not squash.

**Right: `<aside className="p-5 flex flex-col gap-5">`, the `PositionPanel`.**

- Sections have 13px `--ink-3` headings: "Position greeks", "Risk" and "Margin use".
- Greeks: a 2×2 grid of bordered `rounded-[12px] p-3` tiles. Each has a label (12.5px `--ink-3`), a value (17px semibold, tone-coloured where the sign matters) and a unit line (12px `--ink-3`, for example "per day" or "per 1% IV").
- Risk: rows with label on the left and value on the right, separated by a dashed `--line` bottom border, holding Best in range, Worst in range and the break-evens.
- Margin use: text like "₹1.12L of ₹5L capital" (capital from `useApp().capital`) above a 6px meter bar filled with `--accent`.
- Update `GreekTiles` in `Live.tsx` to match, and keep its export.

### 3. Version history (VersionHistory.tsx; Builder.tsx and StaticBuilder.tsx use it)

**Remove the duplicate header.** Builder.tsx currently wraps VersionHistory in its own collapsible card with another "Version history (N saved)" title. Delete that wrapper. VersionHistory becomes the only card, collapsed by default (`useState(false)`). When collapsed it shows just the header row, with a "Show and restore" default Button on the right. Do not edit StaticBuilder.tsx; it already renders `<VersionHistory>` directly.

**Card header.** `px-5 py-4 border-b`, with title "Version history" (16px semibold) and subtitle "N saved steps · newest first" (13px `--ink-3`). When open, the right side holds:

- a Segmented filter: All / Hit target / Missed, filtering on `summary.meets`;
- "Clear" as a ghost button;
- "Hide" as a ghost button.

**Best banner.** `mx-5 mt-4 rounded-[12px] border` with a light green gradient: `bg-[linear-gradient(90deg,var(--good-soft),var(--surface))] border-[color-mix(in_srgb,var(--good)_30%,var(--line))]`. Contents:

- a 34px icon tile (star, Phosphor `Star` duotone, or lucide `Star`);
- the text "Best step so far: {time}" in bold, with the reason on the next line in 13px `--ink-2`;
- a primary "Restore best" button with `ml-auto` (only when best ≠ current).

**Timeline.** An `<ol>` with `px-5 pb-5`. Group items under day headings ("Today", "Yesterday" or the date) in 12.5px semibold `--ink-3` with `pl-9 pt-3.5 pb-1.5`.

Each item is `grid grid-cols-[36px_1fr] gap-x-3 relative`, with a vertical 2px `--line-soft` line at `left-[11px]` running the full height. The 24px pin is a circle with a 2px border:

| Item | Pin |
|---|---|
| Current | filled `--accent` with a white dot |
| Best | `--good` border with a star |
| Original | `--ink-3` with an "O" |
| Others | `--line` border, showing the step number |

Each item's card is `rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-4 py-3`. On hover the border moves toward the accent and a soft shadow appears. The current item gets an `--accent` border plus `ring-[3px] ring-[var(--accent-soft)]`.

- **Line 1, the change chips.** Parse `v.label`, which is joined with "; " and looks like "Added SELL 1 lot 64100 CE", "Removed BUY 1 lot 64100 PE" or "+2 more changes". Each piece becomes a chip `rounded-[8px] border px-2 py-1 text-[13px] font-medium`:
  - "Added …" chips get a green bold "+" and the text "SELL 64100 CE" (drop "1 lot"; keep "2 lots" if the count is above 1);
  - "Removed …" chips get a red "−" and struck-through `--ink-3` text;
  - anything else is a plain chip with the full text;
  - "+N more changes" becomes a neutral Pill.

  Next to the chips go the time (12.5px `--ink-3`) and badges (Current/Best/Original as Pills).
- **Line 2, the stats.** Three stat blocks with `gap-6`: "Min profit", "Max loss" and "Target". Each has a 12px `--ink-3` label and a 14px semibold value. Max loss shows "Unlimited" in the bad tone, or the amount plus a "capped" good Pill. Target is a Pill: "Hit" (good), "Missed" (bad) or "—".
- **Right side** (spanning both lines): the Restore button (sm default), or a "You are here" accent Pill when current. Clicking the card body expands the existing detail section ("What changed", "Position at this step" and the params) with the existing height animation; keep that content but style it with 13px text and leg badges matching the builder's side badges.
- **Long lists.** Show the newest 6 items, then a full-width default "Show N older steps" button that reveals the rest. Remove the fixed `max-h` scroll.
- Keep the "Scoring N steps…" note, as 12.5px `--ink-3` under the banner.

---

## Agent C — Saved, Connect, History and Static pages

Files: `src/pages/Saved.tsx`, `src/pages/Connect.tsx`, `src/pages/History.tsx`, `src/pages/StaticBuilder.tsx`, `src/components/StrategyGallery.tsx`.

### 1. Saved.tsx

**Page header.** "Saved strategies" (22px semibold) with the hint "Tick up to 3 to compare side by side." On the right, a Segmented filter (All N / Defined risk / Open risk) and a primary "Compare (k)" button, disabled under 2.

**Cards.** Replace the table with a responsive grid (`grid gap-4 sm:grid-cols-2 xl:grid-cols-3`). Each card is `rounded-[16px] border bg-[var(--surface)] p-4 flex flex-col gap-3`, with a hover border and shadow. It contains:

- **Header:** the name at 15px semibold, with "expiry · N legs · saved time" in 12.5px `--ink-3` beneath it. A compare checkbox sits on the right, using `accent-[var(--accent)]` at size-4.
- **Mini payoff:** a 72px-tall rounded-[12px] `bg-[var(--sunken)]` box holding an inline SVG polyline of the payoff. Use whatever payoff points the saved item has; if it has none, compute a simple expiry payoff from the legs over spot ±5% in 40 steps (intrinsic value minus premium, times quantity). Stroke it in `--good` if the max is ≥ |min|, otherwise `--bad`, and draw a dashed zero line in `--line`.
- **Stats:** a 3-column row of Max profit, Max loss and Risk (Pill: Defined in good, Open in bad).
- **Footer:** `border-t pt-3 flex gap-2`, with an "Open in builder" button (flex-1, default) and a ghost "Delete" button (danger on hover).

The last cell is a dashed "Build a new strategy" tile (`border-[1.5px] border-dashed rounded-[16px] min-h-[240px]`) that navigates to plan via `useApp().go("plan")`. When nothing is saved, show only that tile, plus a sentence explaining that saving from the Live builder adds strategies here.

Keep the existing compare view behaviour, but style it: a Card containing a `.tbl` or the chart.

### 2. Connect.tsx ("Data & costs")

**Page header.** "Data & costs", with the hint "Where prices come from, and the charges used in every payoff."

**Settings card.** One Card with no title. Its body is sections separated by `border-b border-[var(--line-soft)]`, each `grid md:grid-cols-[260px_1fr] gap-8 py-6`. The left column has an h3 (15px semibold) and a description (13px `--ink-3`); the right column has the inputs. The sections are:

1. **Market data source.** The source options become 4 selectable cards in a `grid-cols-2 lg:grid-cols-4` grid: name in 14px semibold, a status line in 12px `--ink-3`. The selected card gets an `--accent` border and `ring-[3px] ring-[var(--accent-soft)]`; disabled cards (Angel One) are shown at opacity-55. Below them: the Reconnect (primary) and Disconnect buttons, plus the connected status box restyled as a sunken rounded-[12px] box. The read-only, honest-labels and stays-local tiles become three small rows with icons, not boxes.
2. **Brokerage & slippage.** Open per order, close per order, slippage, and the expiry square-off Segmented. Use a `grid sm:grid-cols-3 gap-4`, Field plus NumberInput with ₹ prefix addons.
3. **Taxes & exchange fees.** The six % inputs in a 3-column grid. The left description includes the "rates effective … verified …" text.
4. **Save.** An empty left column and the primary "Save cost settings" button on the right.

**Activity log.** A second Card titled "Activity log", subtitled "Every request QuantDrift made". It holds a `.tbl` with the columns When | Action | Summary | › :

- **When:** a readable date: "Today 9:31 am", "Yesterday …" or "7 Dec 1:17 pm".
- **Action:** a Pill. optimize uses the accent tone, strategy.save the good tone, and anything else the neutral tone; the label is title-cased and the dot replaced by a space.
- **Summary:** human text built from the JSON when the known fields are present. Use the underlying symbol, down_pct/up_pct as "−1.5% to +1.5%", target_profit as "target ₹10,000", a name, symbol or bars, and so on. Otherwise use the first 80 characters.
- **Expand:** clicking a row expands it to show the raw JSON in a `<pre>` (12px mono, `bg-[var(--sunken)] rounded-[8px] p-3 overflow-x-auto`).
- **Paging:** show 10 rows, then a "Show more" button.

### 3. History.tsx

Restyle it to match: a PageHeader; inputs in a Card using the new Field/NumberInput; key numbers through `KpiStrip` (from ui.tsx, or inline markup if it's missing); the histogram in a Card with a subtitle. Don't change any calculations.

### 4. StaticBuilder.tsx and StrategyGallery.tsx

- The top inputs card becomes a Card titled "Setup", with a responsive `grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4` of Field plus NumberInput, and the Recalculate button in the card's right slot.
- The gallery tiles become `rounded-[12px] border p-3 hover:border-accent-ish`. The title is 14px semibold and the description 12.5px `--ink-3`; the mini chart keeps its colours. Filter chips use `Chip`.
- The legs table and its footer controls use the same look as Agent B's leg table where practical: `.tbl`, side badges, 14px text.
