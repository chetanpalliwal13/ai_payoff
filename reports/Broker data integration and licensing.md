# Broker data integration and licensing

Date: 2026-12-08. Method: four web searches (standard mode) on broker API terms, NSE data policy and Arthveda. Official PDFs were not read in full: search snippets only. Treat every claim marked **unverified** as a lead to check, not a fact.

## Question

Brokers' data cannot be used "for company purposes", yet apps such as Arthveda connect to brokers without paying NSE/BSE for a direct feed. How, and what does that mean for QuantDrift?

## Short answer

There are two different kinds of broker data with different rules.

| Kind | Examples | Rule |
|---|---|---|
| The user's own account data | Trades, orders, positions, P&L | The user authorises the app to read their own account. No exchange data licence is involved. Broker API terms apply. |
| Live exchange market data | Quotes, option chain, tick stream | Owned by NSE/BSE. Showing it to others, or redistributing it, needs an exchange licence or a licensed vendor. |

Trade journals such as Arthveda most plausibly sit in the first row: they import the user's own trades.

## Findings

### Zerodha Kite Connect
- Terms say live market data obtained through Kite Connect cannot be displayed to the public, and redistribution can end API access. Source: [kite.trade/terms](https://kite.trade/terms).
- Zerodha support says showing or redistributing Kite data on external platforms breaches exchange data-vending policy, and that Kite Connect is an order platform, not a data service. Source: [Zerodha support FAQ](https://support.zerodha.com/category/trading-and-markets/kite-api/articles/can-i-use-historical-and-live-data-taken-from-kite-connect-api-on-other-platforms).
- Forum posts quote a clause limiting permanent copies of data (Section 4(b)). **Unverified**: the terms page was cut off in the search result. Source: [forum thread on local storage](https://kite.trade/forum/discussion/16417/permission-to-store-kite-connect-historical-data-locally-for-personal-backtesting).
- The free Personal plan has no live or historical data. Live streaming is a paid plan (about ₹500/month per key, from forum and support text).

### Dhan (DhanHQ)
- Market data sits behind a paid Data API subscription (about ₹499/month plus tax, per Dhan FAQs). Source: [Dhan data API FAQ](https://dhan.co/support/platforms/dhanhq-api/how-does-the-dhanhq-data-api-subscription-work/).
- The terms define "Services" to include live market data feeds. Parts II and IV (the exchange annexure) were not retrieved, so the redistribution clause is **unconfirmed**. Source: [DhanHQ terms PDF](https://dhan.co/download-centre-pdf/DhanHQ_terms_and_conditions.pdf).

### NSE data policy
- NSE Data & Analytics prices data per display medium. A website and a mobile app are separate mediums. Source: [NSE pricing file, domestic clients](https://nsearchives.nseindia.com//web/mediaattachment/2026-03/NSE_Pricing_file_-_Domestic_clients_20260309171343.pdf).
- Feeds to a vendor's clients, including delayed data, need written consent from NSE Data & Analytics. Source: [NSE 15-minute delayed data tariff](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Download15mindelayeddatatariff.pdf).
- Subscribers may not redistribute market data except as agreed in their agreement. Source: [NSE Data Sharing & Usage Policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/NSE_Data_Sharing%26Usage_Policy.pdf).
- Applications that only display or redistribute market data are subject to NSE's fees and terms. Source: [NSE Non Display Policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Non_Display_Policy.pdf).

### Arthveda
- Almost nothing on Arthveda's own pages surfaced. A competitor's comparison page says Arthveda syncs Zerodha and Dhan with a daily login. **Unverified and secondhand.** Source: [OneTradeJournal comparison](https://onetradejournal.com/compare/onetradejournal-vs-arthveda).
- That pattern (user logs in daily, app pulls the user's own trades) matches the "own account data" row above. It does not show how Arthveda treats market data, if it shows any.
- Other journals (TradesViz, JournalPlus) use the same model: broker API sync of the user's trades. Source: [TradesViz Zerodha sync](https://www.tradesviz.com/brokers/Zerodha).

## What this means for QuantDrift

- **Personal use (today):** fine. Each user's own broker or IBKR session supplies their own data. This matches [docs/COMPLIANCE.md](../docs/COMPLIANCE.md).
- **Multi-user product:** keep a per-user broker login so each person's data comes under their own broker agreement. Do not pipe one account's live feed to many users.
- **One shared feed for all users:** needs an NSE Data & Analytics vendor/display licence, or a licensed data vendor. Budget and a legal read are required first.
- **Safe fallbacks that need no licence:** the user's own trades and positions; user-uploaded CSVs; clearly labelled MOCK or SYNTHETIC data (already in place); data from sources whose terms allow the use (for example niftyindices.com downloads for personal analysis).
- **SEBI algo rules** apply if order execution is ever added (see COMPLIANCE.md).

## Open items (not verified)

1. Full text of Kite Connect Section 4 (storage, derived data, commercial use).
2. DhanHQ terms Parts II and IV (redistribution, partner use).
3. Angel One SmartAPI terms: not researched here.
4. Arthveda's own documentation on how it syncs and what data it shows.
5. Whether any broker offers a formal partner or vendor route for display to third-party app users.

This is not legal advice. Before launching to other users, get written confirmation from the broker's compliance team and, for a shared feed, from NSE Data & Analytics.
