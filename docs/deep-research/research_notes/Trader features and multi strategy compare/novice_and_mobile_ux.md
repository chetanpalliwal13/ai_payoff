# Novice-safe and mobile UX for an options strategy builder (India, as of Dec 2026)

Research limits: web search plus a few page fetches. Several primary pages were blocked (Zerodha dark-patterns post, Bloomberg Quint audit were not fetchable), so those are cited from search snippets only. Little primary material on Robinhood-vs-Indian onboarding, Varsity, tastytrade, Webull, Baymard or mobile payoff-chart interaction was found; those are listed under Gaps. Inferences are marked.

## Why retail options traders lose money, and which design patterns reduce harm

### Takeaway
SEBI's studies show roughly 9 in 10 individual F&O traders lose money, year after year, with losses worsening with experience; the stated drivers are leverage, time decay, speculation and weak risk management. Regulation has cut participation but not profitability, so a builder should lead with max loss, capital checks and expiry-day warnings.

### Cited Findings
- SEBI (Sept 2024): 93% of individual F&O traders lost money FY22-FY24, aggregate losses above Rs 1.8 lakh crore over three years — [Value Research / search summary](https://www.valueresearchonline.com/stories/225398/average-trader-lost-rs-1-1-lakh-fo-fy25/) (via search result text; see also [Moneylife](https://moneylife.in/article/91-percentage-of-retail-traders-lost-money-in-derivatives-losses-in-fo-surged-41-percentage-to-rs105-lakh-crore-in-fy25-sebi-study/77613.html))
- SEBI FY25 study: over 91% lost money; net losses Rs 1,05,603 crore vs Rs 74,812 crore in FY24 (after costs); top 13 brokers, about 96 lakh unique traders — [Business Standard](https://www.business-standard.com/markets/news/net-losses-of-traders-in-fo-widens-in-fy25-sebi-study-125070701221_1.html); [Moneylife](https://moneylife.in/article/91-percentage-of-retail-traders-lost-money-in-derivatives-losses-in-fo-surged-41-percentage-to-rs105-lakh-crore-in-fy25-sebi-study/77613.html)
- SEBI FY26 study: 87.7% of individual traders lost money, aggregate Rs 91,685 crore; active individual traders fell from 98.1 lakh (FY25) to 78.6 lakh (FY26), about 20%; proprietary desks earned about Rs 44,000 crore — [Business Today](https://www.businesstoday.in/personal-finance/story/87-7-of-fo-traders-lost-money-in-fy26-despite-sebi-curbs-why-retail-investors-keep-losing-567419-2026-11-14). Note: some of these figures are attributed in the article to an analyst (Octanom/Hedged.in) citing SEBI, not directly to SEBI text. Another outlet reports average loss of about Rs 1.17 lakh per trader per [Moneylife](https://www.moneylife.in/article/retail-fo-traders-lose-91685-crore-in-fy2526-despite-sebi-curbs-average-loss-hits-117-lakh-govt/81318.html) (headline only).
- Persistence: loss-makers rise from about 91% of first-year traders to over 95% of those with 4+ years; 65.6% lost money every year FY22-FY26 and only 0.5% were profitable in all five; 90-92% of two-year losers lost again; 86-89% of those who quit had losses in their last quarter — [Business Today](https://www.businesstoday.in/personal-finance/story/87-7-of-fo-traders-lost-money-in-fy26-despite-sebi-curbs-why-retail-investors-keep-losing-567419-2026-11-14)
- Behavioural reasons cited by an analyst: speculation, excess leverage, time decay, weak risk management, second-income motive, and the false sense of limited risk from buying cheap options near expiry — same Business Today article (opinion, not SEBI finding).
- SEBI Oct 2024 measures: one weekly expiry per index per exchange from 20 Nov 2024, upfront option premium collection from 1 Feb 2025, higher contract size, removal of calendar-spread benefit on expiry day, intraday position monitoring — [Business Standard](https://www.business-standard.com/amp/markets/news/sebi-announces-six-key-changes-to-curb-speculation-in-derivatives-trading-124100101316_1.html); [Zerodha summary](https://zerodha.com/z-connect/kite/a-short-brief-on-the-new-sebi-measures-for-the-fo-space). Sources disagree on dates of intraday-limit phases (April, Oct, Nov 2025); verify with SEBI circulars.
- Existing risk-disclosure mandate: pop-up on every login for individual F&O clients, must be acknowledged to proceed (since 2023) — [Business Standard](https://www.business-standard.com/markets/news/market-regulator-sebi-mandates-risk-disclosures-for-equity-f-o-trades-123051900929_1.html); [Geojit support](https://support.geojit.com/support/solutions/articles/89000016427-why-am-i-receiving-a-pop-up-regarding-risk-disclosures-on-derivatives-when-i-log-in-)
- SEBI circular of 1 Oct 2026: from 1 Nov 2026 brokers must show investor-awareness (Project Jagrook) and risk-disclosure messages on alternate days on app landing pages — [SEBI](https://www.sebi.gov.in/sebi_data/attachdocs/oct-2026/1790852162769.pdf); [NSE circular](https://nsearchives.nseindia.com/content/circulars/COMP76720.pdf)
- SEBI chair said (Mar 2026 report) a pop-up will appear whenever someone wants to trade options; SEBI reportedly discussing refined F&O warnings after FY26 losses; not confirmed as finalised — [Asianet](https://newsable.asianetnews.com/amp/business/sebi-targets-fo-risks-plans-calibrated-steps-for-retail-investors-articleshow-ngbqa1r); [NewsBytes](https://www.newsbytesapp.com/news/business/sebi-seeks-to-refine-fo-warnings-after-fy26-rs91685cr-losses/tldr)
- No confirmed mandatory suitability/knowledge test for F&O found; only a 2018 proposal — [Business Standard 2018](https://www.business-standard.com/article/markets/from-test-to-income-clause-how-sebi-can-save-small-investors-from-f-o-risk-118031200224_1.html)
- Broker safeguards (Dec 2024): Groww "F&O Safeguard" (prompts repeat losers, may pause F&O pending suitability info), "F&O Pause", "Safe Exit" (auto-close at preset loss limit); Samco "Options B.R.O." builds strategies by view and filters by risk type, probability of profit and max loss — [Outlook Business](https://www.outlookbusiness.com/markets/brokerages-launch-innovative-features-to-promote-responsible-derivatives-trading)
- Sensibull builder shows payoff diagram, max profit/loss, premium, margin, Greeks; 2023 added a payoff table at target levels on target date and expiry — [Sensibull blog](https://blog.sensibull.com/2023/07/06/payoff-table-on-strategy-builder-analyse-widgets/); [guide](https://blog.sensibull.com/2025/07/16/comprehensive-options-trading-strategies-guide/)

### Inferences
- (Inference) Plain-language outcome text ("You make up to Rs X if Nifty closes between A and B; you lose up to Rs Y if it falls below C") plus max loss shown at the same visual weight as max profit directly targets the "limited risk" illusion of cheap OTM buying.
- (Inference) Because persistence of loss rises with tenure, nudges should be tied to repeated-loss behaviour, not only first-time onboarding.
- (Inference) For a builder (not a broker) the realistic levers are: required-margin/capital estimate vs user-entered capital, max loss as % of capital, a probability-of-profit caveat labelled as model-based, expiry-day banners (theta/gamma, no calendar benefit on expiry day), lot-size/contract value shown in rupees, and a non-dismissable disclosure that it is not investment advice (SEBI-registered-adviser rules apply; not researched here).

### Gaps
- No primary SEBI PDF text read (FY26 study, Oct 2026 circular); figures come from press and analyst secondary reports.
- No empirical evidence found that specific warning designs reduce losses in India.
- Current status of the "pop-up on every options order" and any suitability test unconfirmed.

## Onboarding and education patterns

### Takeaway
Indian incumbents already combine view-based strategy pickers, payoff tables, paper trading and learning content; evidence that these reduce losses is not available, so treat them as sound UX practice rather than proven harm reduction.

### Cited Findings
- Samco lets traders pick bullish/bearish/neutral and filter strategies by risk type, probability of profit and max loss — [Outlook Business](https://www.outlookbusiness.com/markets/brokerages-launch-innovative-features-to-promote-responsible-derivatives-trading)
- Sensibull lists a strategy-creator wizard, payoff diagrams, scenario analysis, paper trading, probability of profit and free education per a partner deck (unverified in-app) — [Motilal Oswal/Sensibull deck](https://mostguide.motilaloswal.com/pdf/client-sensibull/Sensibull_PPT_for_Users.pdf); [Sensibull](https://sensibull.com/)
- Sensibull guidance lists payoff chart, max profit/loss and premium as things to check before trading — [Sensibull](https://blog.sensibull.com/2025/07/16/comprehensive-options-trading-strategies-guide/)
- TradingView offers an options strategy builder with documented help pages — [TradingView](https://in.tradingview.com/support/solutions/43000707214-options-strategy-builder-overview)
- Zerodha publicly criticises gamification (challenges, badges, streaks, leaderboards) in trading apps — [Zerodha Z-Connect](https://zerodha.com/z-connect/?p=416635) (snippet only)

### Inferences
- (Inference) Progressive disclosure: default view = view picker, one-sentence outcome, payoff chart, max loss/profit, margin; Greeks, IV, manual legs behind an "Advanced" toggle.
- (Inference) "Explain this payoff" should be generated from the same numbers as the chart (breakevens, max P/L, zones) so text and chart cannot disagree; give a worked rupee example per lot.
- (Inference) Glossary tooltips should be tap-to-open (no hover on mobile) and link to a one-screen explainer.
- (Inference) Paper trading/sample portfolios are low-risk engagement; the stress/scenario slider already in this project fits the same role.

### Gaps
- Could not read Zerodha Varsity, tastytrade Learn, Webull or Groww learning products; no findings on their effectiveness.
- No A/B or academic evidence on interactive tutorials for options novices.

## Behavioural design, gamification, dark patterns and regulator expectations

### Takeaway
Regulators in the US and India are moving against gamified and manipulative engagement in trading apps; a beginner tool should use informational, loss-aware nudges and avoid streaks, confetti, rewards and false urgency.

### Cited Findings
- Robinhood removed its confetti animation in March 2021 amid gamification criticism, and in Jan 2024 paid $7.5M to settle Massachusetts claims, agreeing to stop celebratory imagery for Massachusetts customers — [CNBC](https://www.cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html); [Insurance Journal](https://www.insurancejournal.com/news/east/2024/01/19/756246.htm); [Vinson & Elkins](https://velaw.com/insights/game-over-robinhood-pays-7-5-million-to-resolve-gamification-securities-violations)
- Bloomberg Quint audit of five Indian apps (Kite, Groww, Angel One, Upstox, Paytm Money) found nearly all used attention-grabbing nudges — [BloombergQuint](https://www.bloombergquint.com/markets/is-your-broking-app-making-you-trade-more-than-youd-set-out-to) (snippet only; undated here)
- SEBI draft Common Advertisement Code (23 Jun 2026) would ban account-opening/referral-style incentives and false urgency, covering apps and onboarding journeys — [Business Today](https://www.businesstoday.in/personal-finance/investment/story/investment-apps-may-have-to-abandon-rewards-based-customer-acquisition-under-sebis-proposed-ad-code-539240-2026-06-26). One source says SEBI inserted a Chapter IIID into the Intermediaries Regulations on 8 Oct 2026 prohibiting CCPA-defined dark patterns, while others still call it a proposal — [Corporate Professionals](https://www.corporateprofessionals.com/?p=11784); status unconfirmed.
- CCPA dark-pattern guidelines (India) exist; overview — [Mondaq](https://www.mondaq.com/article/1844140/ccpas-guidelines-on-dark-patterns-an-overview)
- Groww's loss-triggered pause and preset-loss auto-exit are examples of "friction on harm" — [Outlook Business](https://www.outlookbusiness.com/markets/brokerages-launch-innovative-features-to-promote-responsible-derivatives-trading)

### Inferences
- (Inference) Safe engagement: progress on learning modules (not trading activity), neutral numeric feedback, no celebratory animation on opening a position, no countdown timers or "X people are trading this" social proof.
- (Inference) Add friction at high-risk moments: undefined-risk (naked short) structures, expiry-day entries, position size above a user-set % of capital.
- (Inference) Avoid rewards or referral mechanics given the draft ad code.

### Gaps
- Zerodha dark-pattern article and Bloomberg Quint audit text were unreadable (proxy block); only snippets used.
- Robinhood options-approval-level design, tastytrade and Webull education not researched.

## Mobile design for payoff charts and option chains

### Takeaway
Use compact, thumb-reachable controls with a scrubbable payoff chart and non-modal bottom sheets for details; keep the app light for low-end Android and low bandwidth, with PWA a credible first-use channel.

### Cited Findings
- NN/g bottom sheets: use modal when user must act, nonmodal when they keep working with background; support Back and a visible close button (not just grab handle); avoid stacking; use for short interactions not long or complex content; "reachability" is a weak justification — [NN/g](https://www.nngroup.com/articles/bottom-sheet/)
- Touch targets: Android guidance 48x48dp with 8dp spacing — [Google Accessibility help](https://support.google.com/accessibility/android/answer/7101858); [web.dev](https://web.dev/articles/accessible-tap-targets). NN/g's own size figure was not verified — [NN/g](https://www.nngroup.com/articles/touch-target-size/)
- Ola PWA: about 200KB to install vs 60MB native app; 30% higher conversion in Tier 3 cities; 20% of PWA bookers had uninstalled the native app; Ola kept both — [web.dev Ola](https://web.dev/case-studies/ola?hl=en)
- Flipkart PWA: 70% higher conversion via Add to Homescreen (vendor-reported) — [web.dev Flipkart](https://web.dev/case-studies/flipkart)
- Counterpoint (consultancy, weaker source): lightweight native may be more reliable on 5+ year-old Android; iOS PWA push needs home-screen install — [CodingClave](https://codingclave.com/blog/pwa-vs-native-app-india-2026)
- Competitor mobile payoff patterns discussed — [Lemonn](https://lemonn.co.in/blog/fno/payoff-graph-options-apps/) (not read)

### Inferences
- (Inference) Chart: long-press-and-drag scrubber showing spot, P&L in Rs and % of capital; haptic tick at breakevens; tap to pin; readout above the finger so it is not occluded; chart height about 40-50% of screen; keep sticky max-loss/max-profit strip.
- (Inference) Chain: show only strikes near ATM by default with "load more"; two-column Call/Put with LTP and one selectable metric (IV/OI/Delta) instead of full columns; tap row opens nonmodal bottom sheet (Buy/Sell, lots, qty in rupees) per NN/g; no sheet stacking.
- (Inference) One-handed: primary actions in lower third; but do not justify layout purely by reach (NN/g).
- (Inference) Performance: compute payoff client-side, render with canvas/SVG decimated points, cache last chain for offline view labelled with timestamp; show stale-data warning.
- (Inference) PWA for acquisition/preview and sharing; native wrapper only if push/biometrics/regulated broker flows needed.

### Gaps
- No evidence found on Indian users' real device/network distribution for F&O traders; no mobile payoff-chart usability studies; Baymard not covered.

## Accessibility and localisation

### Takeaway
Never encode profit/loss by red/green alone; add signs, arrows or labels and ensure 3:1 contrast for chart elements; support Hindi and regional languages and Indian digit grouping.

### Cited Findings
- WCAG 1.4.11 requires 3:1 contrast for graphical elements against adjacent colours; 1.4.1 forbids colour as the only means of conveying information — [W3C 1.4.1](https://www.w3.org/WAI/WCAG21/Understanding/Use-of-Color.html); [W3C 1.4.3 context](https://www.w3.org/WAI/WCAG21/understanding/contrast-minimum)
- W3C notes light green vs dark red can pass if they differ in lightness and meet 3:1 — [W3C](https://www.w3.org/WAI/WCAG21/Understanding/Use-of-Color.html)
- Red/green deficiencies (protanopia, deuteranopia) are the most common — [EU Publications Office web guide](https://op.europa.eu/en/web/webguide/color1)
- Zerodha Kite launched in ten Indian languages (Hindi, Marathi, Gujarati, Punjabi, Kannada, Tamil, Telugu, Bengali, Malayalam, Odia) in 2016; current state not verified — [Chittorgarh review](https://chittorgarh.com/article/zerodha-kite-review-trading-platform-detail/292); [Business Standard (Odia)](https://www.business-standard.com/article/companies/zerodha-rolls-out-trading-portal-in-odia-language-116022600882_1.html)

### Inferences
- (Inference) Use a blue/orange or teal/magenta-type pair or lightness-differentiated green/red, plus "+/-", up/down glyphs and pattern fills on the payoff chart; offer a user toggle because Indian convention is green=profit/red=loss.
- (Inference) Use Intl.NumberFormat with the en-IN locale (lakh/crore grouping, 1,00,000) and offer "Rs 1.2 lakh" abbreviations; keep numerals consistent (Latin digits are standard in Indian trading apps; Devanagari numerals optional); keep option-trading terms (strike, premium, expiry) transliterated with a Hindi gloss rather than translated; design for text expansion in Indic scripts and ensure font coverage.
- (Inference) Plain-language outcome text should be generated per locale from templates, and reviewed by a native speaker with finance knowledge.

### Gaps
- No search coverage of Intl/CLDR en-IN documentation or of Sensibull/Groww current language support.
- No evidence on actual colour-blind prevalence or numeral preference among Indian traders.
