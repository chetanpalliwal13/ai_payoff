# QuantDrift UI/UX plan: Plan and Live pages, eye comfort, motion

Status: approved for implementation. Written 2026-12-08 from a review of the running app
(light theme, desktop 1568px) and reference research (Sensibull strategy builder, Dhan Options
Trader, Dribbble F&O dashboards, Material dark-theme guidance).

## 1. What the review found

Plan page (landing form)
- The only call to action ("Find my 5 best strategies") sits at the very bottom of a long form.
  On a 777px-tall screen you scroll ~2 screens before you can run.
- The right column ("Market now", "Try an example", "How it works") ends after ~400px and
  leaves a tall empty white strip next to the form.
- Sections 1/2/3 have small numbered dots but no sense of progress or completion.
- While the optimizer runs (it can take 30-90s) the page shows five blank grey boxes. No
  progress, no elapsed time, no way to cancel. It looks frozen.

Live page
- Option chain in-the-money shading is a saturated yellow (`#fffee5` on white reads as cream,
  and side by side with red/green OI bars it is loud). The table is the thing traders stare at
  longest; it must be the calmest surface on the screen.
- The payoff card has no at-a-glance summary row. Sensibull and Dhan both put Max profit /
  Max loss / Break-evens / Net premium / Margin in a strip directly above the chart.
- The strategy builder has no way to browse ready-made strategies once legs exist (only a
  scrolling chip row), and the leg list has no footer with the totals.
- Chart redraws instantly when legs change; nothing tells the eye what changed.

Eye comfort (both pages, both themes)
- Several captions are 11-12px grey on white. Dense numbers at 12px for hours causes strain.
- Dark theme uses pure white text (`--ink: #ffffff`) on near-black (`#0a0c10`): maximum
  contrast causes halation (glow around letters) on long sessions. Material's dark-theme
  guidance is to use off-white text and desaturated colours on dark surfaces.
- There is no density option. Traders differ: some want compact rows, some want larger text.

## 2. Reference patterns we copy (and why)

| Pattern | Seen in | Use here |
|---|---|---|
| Summary strip above payoff: Max profit, Max loss, Break-evens, Net premium, Margin | Sensibull builder, Dhan | Live payoff card header |
| Payoff / P&L table / Greeks tabs over the chart | Sensibull, Dhan | Already have Payoff + P&L table; add Greeks tab |
| Ready-made strategy grid filtered Bullish / Bearish / Neutral | Sensibull "Ready-made" tab | Live strategy builder left tabs |
| Footer bar: "You get / You pay", multiplier, actions | Sensibull, Dhan | Live strategy builder footer |
| Spot row highlighted in P&L table | Sensibull | Already have; keep |
| Soft ITM tint, strong ATM line | Sensibull chain | Live chain |
| Progress with steps during long computation | common SaaS pattern | Plan optimizer wait |
| Sticky summary + CTA beside a long form | checkout / booking flows | Plan landing |

## 3. Shared design tokens (Agent A owns these; others only consume)

Agent A adds these CSS variables in `frontend/src/index.css` (both themes). Agents B and C
must use them by name and must NOT edit `index.css`.

```
--itm-fill      light: #f7f8fb            dark: rgba(255,255,255,0.025)
--atm-line      light: var(--accent)      dark: var(--accent)
--good-soft     light: rgba(22,163,74,.08)  dark: rgba(46,204,113,.10)
--bad-soft      light: rgba(225,29,72,.07)  dark: rgba(255,90,95,.10)
--focus-ring    light: 0 0 0 3px rgba(52,84,224,.25)   dark: 0 0 0 3px rgba(124,140,255,.30)
```

Dark theme retune (Agent A, `[data-theme="dark"]` block only):
```
--page:#0f1217  --surface:#151a21  --surface-2:#1c222b
--ink:#e6e9ef   --ink-2:#a3acba    --line:#2a313c  --line-soft:#222832
--accent:#7c8cff  --accent-soft:rgba(124,140,255,.16)
--good:#3fbf7f  --good-ink:#5fd497  --bad:#f0646a  --bad-ink:#ff8a8f
```

Type floor (Agent A, `index.css`): `.t-caption` 12px -> 12.5px/17px; `.t-body` 13px -> 13.5px/19px;
`.tbl` 13px -> 13.5px. No visible text below 11px anywhere (Agents B/C: replace any
`text-[9px]`, `text-[10px]` in files they own with `text-[11px]`).

Density (Agent A): a `data-density="compact" | "comfortable"` attribute on `<html>`,
default `comfortable`, stored in `localStorage` key `qd_density`. In `index.css`:
- comfortable: no change.
- compact: `.tbl td,.tbl th{padding-top:4px;padding-bottom:4px}`, `.t-body{font-size:13px}`,
  `.card{border-radius:6px}`.
A toggle button sits in the header next to the theme button (icon `Rows3` from lucide when
comfortable, `Rows4` when compact; `aria-label="Row density"`; title shows current mode).

Motion rules (everyone):
- Durations 150-250ms for UI state, 400-600ms only for a one-time reveal.
- Use `spring`/`ease` from `src/lib/motion.tsx`. Respect `useReducedMotion()`: when true,
  skip transforms and path drawing, keep opacity only.
- Never animate a number that a trader is reading mid-change faster than 300ms.
- Price flash (`.flash-up/.flash-down`) stays; no new flashing elements.

## 4. Work packages

Each package lists exact files. A package may only edit its own files. Nobody commits.

### Agent A: theme, comfort, global motion (files: `frontend/src/index.css`, `frontend/src/App.tsx`, `frontend/src/lib/motion.tsx`)

A1. Add the tokens in section 3 to both theme blocks.
A2. Retune the dark theme exactly as in section 3.
A3. Raise the type floor exactly as in section 3.
A4. Density attribute + CSS + header toggle as in section 3. Apply the stored value on load
    before first paint (in the same place the theme attribute is applied in `App.tsx`).
A5. Global focus style: `:focus-visible{outline:none;box-shadow:var(--focus-ring);border-radius:6px}`
    for `button, a, [role=tab], [role=radio], input, select` (keep existing outline rules if
    they already produce a visible ring; do not produce double rings).
A6. In `lib/motion.tsx` export:
    - `export function DrawPath(props: SVGProps<SVGPathElement> & { d: string })`: a
      `motion.path` that animates `pathLength` 0 -> 1 over 0.6s (`ease`) whenever `d` changes
      (key the path by `d`); with reduced motion render a plain `<path>`.
    - `export const fadeSwap = { initial:{opacity:0,y:4}, animate:{opacity:1,y:0}, exit:{opacity:0,y:-4}, transition:{duration:0.18} }`.
A7. Page transition in `App.tsx` already exists; shorten `y` from 12 to 6 and duration to 0.18.

Acceptance: `npx tsc --noEmit -p .` passes; dark theme text is off-white; toggle switches
density and persists across reload.

### Agent B: Plan page (files: `frontend/src/pages/Plan.tsx`, `frontend/src/components/plan/*` except `IndexPicker.tsx`, `ExpiryPicker.tsx`; new file `frontend/src/components/plan/OptimizeProgress.tsx`)

B1. Sticky run panel. Replace the landing right column (`PlanSidePanel`) layout so that at
    `lg` and up it is `lg:sticky lg:top-[84px]` and contains, top to bottom:
    1. "Market now" card (keep content).
    2. NEW "Your search" card: a definition list summarising the current request:
       Index, Expiries (count + first date), Range (`-1.50% … +1.50%` and the low/high levels),
       Min profit, Capital, Max lots/strike, Max legs, Defined-risk yes/no. Values update live.
    3. A full-width primary button "Find my 5 best strategies" (same handler as the form's
       button; disabled with the same rule; shows `Spinner` while busy). Keep the original
       bottom button in the form too (mobile needs it).
    4. "Try an example" and "How it works" below the button.
    `PlanSidePanel` gets new props: `req`, `expiriesChosen: string[]`, `onRun`, `busy`, `canRun`.
B2. Step progress rail in `PlanForm.tsx` `Section`: draw a 1px vertical line (`--line`)
    connecting the numbered dots on `@2xl` layouts; a dot turns filled accent with a check
    (lucide `Check`, size 12) when its section is "complete":
    section 1 complete when an index is chosen and at least one expiry is selected;
    section 2 when down < 0 < up; section 3 when target and capital are set.
    Animate the dot fill with `motion.span` scale 0.6 -> 1 (`spring`).
B3. Optimizer progress. New `OptimizeProgress.tsx`, shown in `Plan.tsx` instead of the five
    skeletons while `busy` is true:
    - A card with title "Searching strategies for {INDEX}" and elapsed seconds (updates every
      second, `num` class).
    - Four steps in order, each with a status icon (pending = hollow circle, active = spinner,
      done = check): "Loading option chain", "Building candidate strategies",
      "Pricing with live bid/ask", "Ranking by risk". Advance active step on a timer
      (0s, 2s, 6s, 14s); the last step stays active until the request returns. Label under the
      list in `t-caption`: "Step timing is approximate; the search runs on the server."
    - A thin indeterminate progress bar (accent, 2px, animated `translateX` loop; static when
      reduced motion).
    - A "Cancel" button: aborts the request. Implement by creating an `AbortController` in
      `run()` in `Plan.tsx`; pass `signal` through `api.optimize` ONLY IF `api.optimize`
      already accepts init options; if it does not, implement Cancel as "ignore the result":
      keep a run id ref, and when cancelled set busy false and drop the late response.
B4. Results reveal: wrap each `StrategyCard` and each `CompareTable` row group in the existing
    `Reveal` with stagger `i` (already partially done; make sure table view also staggers rows
    with `motion.tr` opacity 0 -> 1, 40ms stagger, max 5 rows).
B5. Type floor: replace any `text-[9px]` / `text-[10px]` in owned files with `text-[11px]`.

Acceptance: CTA visible without scrolling on a 1568x777 viewport at the top of the page;
running shows the progress card; Cancel returns to the form state with no error toast;
`npx tsc --noEmit -p .` passes.

### Agent C: Live page (files: `frontend/src/pages/Builder.tsx`, `frontend/src/components/Explorer.tsx`, `frontend/src/components/PayoffChart.tsx`, `frontend/src/components/StrategyGallery.tsx`, `frontend/src/components/Live.tsx`)

C1. Calm option chain (`Builder.tsx` chain rows):
    - ITM cell background: replace `bg-[#fffee5] dark:bg-[...]` with `bg-[var(--itm-fill)]`.
    - ATM row: keep the existing marker, and add a 2px top border `border-[var(--atm-line)]`
      on the first ATM row cell group (keep the floating spot pill).
    - Row hover: whole row `hover:bg-[var(--surface-2)]` (keep), plus the hovered strike cell
      gets `font-semibold`.
    - Column header row: `bg-[var(--surface)]` with bottom hairline; "CALLS"/"PUTS" band uses
      `--bad-soft` / `--good-soft` instead of stronger fills.
C2. Payoff summary strip (`Explorer.tsx`, only when `compact` prop is true, i.e. Live page):
    a single row above the chart tabs with five stats separated by hairlines:
    Max profit, Max loss ("Unlimited" in `--bad-ink` when unlimited), Break-even(s)
    (comma list, `lvl`), Net credit/debit, Margin. Explorer does not have these values today:
    add optional prop `summary?: { maxProfit: number | null; maxLoss: number | null; lossUnlimited: boolean; breakevens: number[]; net: number; margin: number | null }`
    and pass it from `Builder.tsx` using `analysis` (`max_profit` if the Analysis type has it,
    else `max_profit_in_range`; `max_loss`, `max_loss_unlimited`, `breakevens.map(b=>b.level)`,
    `net_premium`, `margin.estimate`). Values use `NumberFlow` like `Live.tsx` `Change`, or
    plain text if that is simpler; must be `num` class.
C3. Greeks tab: add a third tab "Greeks" next to "Payoff" and "P&L table" in `Explorer.tsx`.
    It renders four tiles (Delta, Theta/day, Vega/1% IV, Gamma) from a new optional prop
    `greeks?: Analysis["greeks"]` passed from `Builder.tsx`. Same wording and colouring as
    `PositionPanel` in `Builder.tsx` (move the tile renderer into `Explorer.tsx` or a small
    shared function in `Live.tsx` and reuse it in both places).
C4. Curve draw-in: in `PayoffChart.tsx`, render the primary series (the expiry line) with
    `DrawPath` from `lib/motion.tsx` (Agent A adds it). If Agent A's export is not present yet
    when you build, write it locally in `PayoffChart.tsx` with the same behaviour and leave a
    `// TODO use DrawPath from lib/motion` comment. Other series stay plain paths.
C5. Strategy builder left panel tabs (`Builder.tsx`, inside the Strategy builder card, left
    column): a `role="tablist"` with "Legs (n)" and "Ready-made". "Legs" shows the current leg
    cards (as today). "Ready-made" shows `StrategyGallery` (non-compact) with its existing
    Bullish/Bearish/Sideways/Big move filter; picking one calls `template(name)` and switches
    back to "Legs". Remove the "Swap to" chip row (the tab replaces it). Default tab: "Ready-made"
    when there are no legs, else "Legs". Tab switch uses `AnimatePresence` + `fadeSwap`.
C6. Leg list motion: wrap leg cards in `AnimatePresence` and make each a `motion.div` with
    `layout`, enter `{opacity:0,y:6}`, exit `{opacity:0,x:-12}`, `transition={spring}`.
C7. Builder footer bar (bottom of the left column, below legs/manual/assumptions):
    a `rounded-lg bg-[var(--surface-2)] px-4 py-3` row: left "You get ₹X" (green) or
    "You pay ₹X" (red) from `analysis.net_premium`, then "Margin ₹Y"; right: the existing
    Save / Recalculate / Clear buttons moved here from the card header (keep them in the
    header too on screens < xl? No: move them; header keeps only the busy spinner).
C8. Type floor: replace any `text-[9px]` / `text-[10px]` in owned files with `text-[11px]`.

Acceptance: chain ITM shading is a soft grey tint; summary strip shows five stats; Greeks tab
works; curve draws on leg change; Ready-made tab adds a template; leg add/remove animates;
`npx tsc --noEmit -p .` passes.

## 5. Order and coordination

- A, B and C run in parallel. B and C may reference the tokens and `DrawPath`/`fadeSwap`
  before A lands; if a symbol is missing at type-check time, define a local fallback (C4) or
  inline `{ initial:{opacity:0,y:4}, animate:{opacity:1,y:0}, exit:{opacity:0,y:-4} }`.
- Nobody edits a file owned by another agent. Nobody runs `git commit`, `git stash`, or
  `git checkout` of files. Nobody restarts servers.
- After all three finish: run `npx tsc --noEmit -p .` in `frontend`, open Plan and Live in
  light and dark, then commit.
