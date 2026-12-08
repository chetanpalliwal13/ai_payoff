# Indian regulatory and exchange-licensing constraints for a multi-user option-chain / strategy-analytics SaaS using broker data

Research date: 2026-12-08. Not legal advice. Many NSE/SEBI primary PDFs timed out on fetch; several findings rest on search-result snippets and are flagged. Verify against primary sources before relying on them.

## 1. NSE/BSE market data redistribution (real-time vs delayed, vendor licence, display/non-display, user's-own-broker-session question)

### Takeaway
Exchange data is licensed by NSE Data & Analytics / BSE; showing it to third parties generally needs vendor status or written exchange consent. Delayed (15 min+) data is a cheaper path but passing it as feeds still needs NSE written consent. Zerodha states its Kite Connect data cannot be displayed on other platforms and points developers to exchange-registered vendors. Whether a user's own broker session fed through a central SaaS counts as redistribution is not answered by any official source found; the broker-side position suggests it is treated as redistribution/display by a third party.

### Cited Findings
- NSE 15-minute delayed tariff (snippet): real-time market data vendors may provide 15-minute (or longer) delayed data on their proprietary terminal/software without additional display fees; if delayed data is provided as data feeds to the vendor's clients for any type of usage, written consent from NSE Data & Analytics is needed. Commercials are the same even if the delay is more than 15 minutes. — [NSE 15-min delayed data tariff](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Download_15mins_delayeddata_tariff.pdf) (seen via search snippet only; fetch timed out)
- Previous-day EOD data: vendors can display without extra display fee, but providing it to clients for any usage needs written NSE consent (snippet). — [NSE EOD tariff](https://nsearchives.nseindia.com/content/press/EOD_data.pdf) and [EOD tariff 2026](https://nsearchives.nseindia.com//web/mediaattachment/2026-04/Download_End_of_the_Day_Data_Tariff_20260424120810.pdf)
- NSE Non-Display Policy covers use of data in automated calculations/algorithms; fee depends on subscription type; redistributing derived data externally requires separate arrangement (snippet, text truncated). — [NSE Non Display Policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Non_Display_Policy.pdf); [Non-Display Tariff 01-04-2025](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Non-Display_Tariff_01042025_.pdf)
- NSE 2026 domestic pricing file lists non-display fixed fees by segment, enterprise single-site and global multi-site tiers; additional 50% of product fixed fee per additional delivery channel (snippet). Exact rupee amounts were NOT retrieved. — [NSE Pricing file, domestic, Mar 2026](https://nsearchives.nseindia.com//web/mediaattachment/2026-03/NSE_Pricing_file_-_Domestic_clients_20260309171343.pdf)
- NSE publishes authorised data vendors; customers can take data via a vendor instead of directly. — [NSE data and analytics](https://www.nseindia.com/nsedataandanalytics); [NSE data policy](https://www.nseindia.com/market-data/nse-data-policy); [NSE Data Sharing & Usage Policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/NSE_Data_Sharing%26Usage_Policy.pdf) (not read)
- Zerodha support: data from Kite Connect APIs cannot be displayed on other platforms, as this violates the exchange's data vending policies; Kite Connect is an execution suite, not a data vending service. — [Zerodha support](https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/can-i-use-historical-and-live-data-taken-from-kite-connect-api-on-other-platforms)
- Kite Connect terms: live market data obtained via the API cannot be displayed to the public at large; no reverse engineering of underlying data. — [Kite Connect terms](https://kite.trade/terms) (via search snippet)
- Forum reply attributed to Zerodha: a third-party app can't show Kite's data; use an exchange-registered data vendor. — [Kite forum, licensing restriction thread](https://kite.trade/forum/discussion/9569/is-their-licensing-restriction-with-the-market-quote-and-historical-data-returned-by-the-api) (community forum, not formal policy)
- A developer asked on the Kite forum exactly this question (central, non-BYOK app showing derived analytics from users' Kite data); the thread had no authoritative answer. — [Kite forum thread 16326](https://kite.trade/forum/discussion/16326/can-a-third-party-app-show-derived-insights-from-a-user-s-kite-data-without-its-own-nse-data-licence)

### Inferences
- A per-user broker session used inside a central server-side SaaS and shown to the user is likely treated by brokers as third-party display, so a licence or vendor arrangement (or a brokers' explicit partnership, as Sensibull has) is probably needed. Unverified.
- Delayed (15 min+) data via a vendor is the lowest-friction legal route, but a central feed to clients still needs NSE consent.
- Derived analytics (greeks, payoff) vs raw LTP: NSE's non-display policy implies derived data that cannot recreate the raw feed is treated differently, but the exact test was not read.

### Gaps
- Exact NSE/BSE rupee fees (real-time display per user, non-display, vendor licence) not retrieved; PDFs timed out.
- Whether NSE requires empanelment as a "data vendor" to run a central feed: implied yes (vendor list, written consent), but vendor eligibility criteria not read.
- BSE data policy and fees not researched.
- Whether bring-your-own-broker-session is redistribution: no official statement found.
- Upstox, Angel One, Dhan API data terms not found.

## 2. SEBI retail algo trading framework

### Takeaway
SEBI circular of 4 Feb 2025 (extended 30 Sep 2025 to full implementation 1 Apr 2026) requires brokers to control API access (registered static IP, algo registration above a frequency threshold), and algo providers that send orders via broker API must be empanelled with exchanges via brokers. Treatment of pure analytics (no order placement) platforms was not confirmed from primary text.

### Cited Findings
- Circular "Safer participation of retail investors in Algorithmic trading", 4 Feb 2025, SEBI/HO/MIRSD/MIRSD-PoD/P/CIR/2025/0000013. — [SEBI circular](https://www.sebi.gov.in/legal/circulars/feb-2025/safer-participation-of-retail-investors-in-algorithmic-trading_91614.html)
- Extension circular 30 Sep 2025, SEBI/HO/MIRSD/MIRSD-PoD/P/CIR/2025/132: phased glide path with milestones Oct 2025 to Jan 2026, full implementation from 1 Apr 2026; brokers missing milestones barred from onboarding new retail API algo clients from 5 Jan 2026 (per secondary reports). — [SEBI circular page](https://www.sebi.gov.in/legal/circulars/sep-2025/extension-of-timeline-for-implementation-of-sebi-circular-dated-february-04-2025-on-safer-participation-of-retail-investors-in-algorithmic-trading-_96979.html); [Business Standard](https://www.business-standard.com/markets/news/sebi-extends-retail-algo-trading-framework-rollout-to-2026-125093000956_1.html); [Taxscan](https://www.taxscan.in/top-stories/sebi-extends-timeline-for-retail-algo-trading-framework-full-implementation-from-apr-1-2026-1433982) (SEBI PDF was unreadable binary)
- Algo providers are not regulated by SEBI, but any provider offering algo orders through API to brokers must be empanelled with exchanges; strategies above a prescribed order-frequency threshold must be registered with exchanges (secondary summary). — [Taxmann analysis](https://www.taxmann.com/post/blog/taxmanns-analysis-making-algo-trading-safer-accessible-for-retail-investors/); [K&S](https://ksandk.com/corporate/sebis-new-regulatory-framework-for-retail-algorithmic-trading/)
- NSE FAQ (May 2025 guidance, FAQ dated 3 Nov 2025): static IP registered with broker and mapped to API keys for retail API users; where an empanelled vendor's algo runs on broker infrastructure, the trading member's static IP applies. — [NSE FAQ](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/FAQ_Retail_Algo_03112025_NSE.pdf) (via search summary; fetch timed out)
- NSE empanelment of algo providers: page updated 03/11/2026 refers to NSE/INVG/73992 dated 30 Apr 2026; provisional then final empanelment seen in circulars (e.g., NSE/INVG/71587, 2 Dec 2025). — [NSE empanelled algo providers](https://www.nseindia.com/static/trade/empanelled-algo-providers-exchange); [NSE decision support tools page](https://www.nseindia.com/static/trade/platform-services-non-neat-decision-support-tools-algorithm-trading); [INVG71587](https://nsearchives.nseindia.com/content/circulars/INVG71587.pdf)
- UNVERIFIED: an Angel One news item states an NSE circular dated 20 Nov 2026 bars static IP access for non-"tech-savvy" retail clients and penalises empanelled providers. Single source. — [Angel One](https://www.angelone.in/news/market-updates/nse-limits-static-ip-access-in-retail-algo-trading-sets-penalties-for-brokers)
- BSE/NSE reminders Nov 2025 on adherence to milestones. — [BSE](https://rhnvrm.github.io/stock-market-circulars/circulars/bse/2025/bse-2025-11-24-e6eac9e12bd239db-adherence-to-milestones-and-the-rules-related-to-retail-algo); [NSE](https://rhnvrm.github.io/stock-market-circulars/circulars/nse/2025/nse-2025-11-25-504577b6a92dc68b-reminder-adherence-with-the-glide-path-provided-by-sebi-for-safer-participation-) (third-party mirror of circulars)

### Inferences
- A read-only analytics app that places no orders and does not call order APIs appears outside the empanelment obligation (which attaches to order placement via API), but this is not confirmed in primary text. If the SaaS adds one-click basket orders via broker API, the static-IP and algo-provider rules become relevant (Zerodha's Kite order APIs are subject to the static IP rule for the user's account, which is awkward for a multi-user central server).

### Gaps
- Primary SEBI circular text (exact definitions of "Algo Provider", "fintech/platform", analytics exemption, order-per-second threshold) not read; fetch failed.
- No confirmed extension beyond 1 Apr 2026; no post-April 2026 SEBI update found.
- 20 Nov 2026 NSE circular unverified.

## 3. SEBI research analyst / investment adviser rules for strategy suggestions and "best strategy" rankings

### Takeaway
Giving buy/sell-style recommendations requires SEBI registration as a Research Analyst (or Investment Adviser for personalised advice). Whether generic algorithmic rankings of strategies count is not settled in sources found; Sensibull operates under an RA registration.

### Cited Findings
- No one may act as or present as a research analyst without SEBI registration unless exempt; RA Regulations effective 1 Dec 2014. — [SEBI press release](https://www.sebi.gov.in/media/press-releases/nov-2014/commencement-of-sebi-research-analysts-regulations-2014_28475.html)
- "Research report" is broad (written/electronic communication with buy/sell/hold recommendations); RA or RIA registration needed for stock recommendations or investment advice. — [IJLMH paper](https://ijlmh.com/article/view/finfluencers-and-sebi-looking-for-the-right-regulatory-model/807) (academic commentary)
- SEBI actively issues orders against unregistered advisory including option-focused services; one order cites buy/sell, stop loss, target recommendations. — [SEBI order Sep 2026](https://www.sebi.gov.in/sebi_data/attachdocs/sep-2026/ORDER_1789032622.pdf) (not read in detail)
- Sensibull's affiliate Riskilla Software Technologies Pvt Ltd is listed as SEBI Research Analyst INH200006895; the page says no paid research services yet and the Option Trading Platform is separate. — [Sensibull research page](https://research.sensibull.com/)

### Inferences
- Showing a user their own payoff and neutral analytics is lower risk than ranking "best strategy" with directional views; ranking by a view/target could be viewed as a recommendation. Conservative path: RA registration (or disclaimer plus neutral, user-parameter-driven rankings after legal review).

### Gaps
- No source on how RA/IA rules treat algorithmic strategy ranking; no mandated disclaimer wording found; RA Regulations amendments through 2026 not reviewed.

## 4. Data protection (DPDP), broker token storage, broker ToS, payments

### Takeaway
DPDP Rules 2025 were notified 13 Nov 2025 with phased commencement; core fiduciary obligations apply from about May 2027, i.e., not yet fully in force as of Dec 2026 but imminent. Broker-token-specific ToS and RBI payment findings were not researched in depth.

### Cited Findings
- DPDP Rules notified 13 Nov 2025: Phase I immediate (Rules 1, 2, 17-21, Board setup); Phase II after one year (Rule 4, consent managers, ~13 Nov 2026); Phase III after 18 months (Rules 3, 5-16, 22, 23, ~May 2027), covering notice, consent, security safeguards, erasure, breach reporting. — [Legal500](https://www.legal500.com/intelligence/india/privacy/dpdp-act-compliance-mandate); [YourStory](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months); [Taxmann](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/); [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/). Sources differ on exact May 2027 date.
- Kite Connect terms restrict displaying/redistributing data (see section 1). — [Kite terms](https://kite.trade/terms)

### Inferences
- A SaaS storing access tokens is a Data Fiduciary once Phase III applies and needs reasonable security safeguards (encryption, access control, logs). Tokens from Kite are short-lived (daily expiry; from general knowledge, unverified here).

### Gaps
- Broker ToS on storing credentials/tokens (Zerodha, Upstox, Angel, Dhan) not retrieved.
- RBI payment rules (payment aggregator authorisation, recurring e-mandate/AFA rules for subscriptions) not researched; GST on SaaS subscriptions not researched.
- Penalty amounts under DPDP Act (up to INR 250 crore) not cited here.

## 5. SEBI/exchange statements on platforms like Sensibull

### Takeaway
Sensibull presents itself as a broker-partnered platform using an official, legally binding agreement with brokers plus a separate RA registration entity. No SEBI or exchange statement specifically on Sensibull was found.

### Cited Findings
- Sensibull says it reaches users through an official partnership with a legally binding agreement between Sensibull and the broker. — [Sensibull help](https://sensibull.freshdesk.com/support/solutions/articles/43000586705-why-should-i-trust-sensibull-how-safe-is-sensibull-)
- RA registration held by Riskilla Software Technologies (see section 3). — [Sensibull research](https://research.sensibull.com/)

### Inferences
- The incumbent model is broker partnership for data and execution plus RA registration for research; a new entrant would likely need similar broker agreements.

### Gaps
- No evidence on Sensibull's data vendor status, exchange licences, algo empanelment or any SEBI order about it; Zerodha ownership relationship not verified.
