"""Interactive Brokers adapter (TWS / IB Gateway via the TWS API, using ib_async).

Runs on YOUR machine next to TWS. Read-only:
  * connects with readonly=True, so the API session cannot transmit orders;
  * no order code exists anywhere in QuantDrift.

Contracts (defaults, all configurable in .env):
  * Index:   Index(symbol="NIFTY50", exchange="NSE", currency="INR")
  * Options: discovered with reqSecDefOptParams on the index conId, filtered to exchange NSE.
             Each expiry remembers its tradingClass and multiplier from IBKR's answer, so the
             weekly and monthly series are handled without hard-coding symbols.

Market data needs an IBKR India (NSE) market-data subscription for real-time index and option
quotes. Without it, TWS returns error 354/10089/10167 and/or delayed data; QuantDrift then shows
DELAYED / UNAVAILABLE and never treats those prices as executable.
"""
from __future__ import annotations

import asyncio
import logging
import math
from dataclasses import dataclass
from datetime import date, datetime

from app.adapters.base import AdapterStatus, HistoryBar, MarketDataAdapter
from app.core.config import Settings
from app.core.models import DataStatus, FutureQuote, OptionChain, OptionQuote
from app.engine.payoff import IST

log = logging.getLogger("quantdrift.ibkr")

MDT = {1: DataStatus.LIVE, 2: DataStatus.FROZEN, 3: DataStatus.DELAYED, 4: DataStatus.FROZEN}
MDT_NAME = {1: "live", 2: "frozen", 3: "delayed", 4: "delayed-frozen"}

# TWS error codes worth surfacing to the user
KNOWN_ERRORS = {
    502: "Could not connect to TWS. Is TWS running and API enabled on this port?",
    504: "Not connected to TWS.",
    1100: "TWS lost connectivity to IBKR servers.",
    1102: "TWS connectivity restored.",
    200: "No security definition found (check symbol/expiry/strike).",
    101: "Max number of market-data lines exceeded. Lower QD_IBKR_STRIKES_EACH_SIDE.",
    354: "No market-data subscription for this instrument (NSE subscription required).",
    10089: "Requested market data requires additional subscription; delayed data may be shown.",
    10167: "Displaying delayed market data (no real-time subscription).",
    10168: "Market data not subscribed and delayed data not enabled.",
    2104: None, 2106: None, 2158: None, 2119: None, 2107: None, 2108: None,  # informational farm messages
}


def _num(x) -> float | None:
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    if math.isnan(x) or x <= 0:
        return None
    return x


@dataclass(frozen=True)
class IBKRIndexMapping:
    """How an index is addressed at IBKR. Values are HINTS from IBKR's contract naming and are UNVERIFIED
    against a live TWS session except NIFTY (which the QD_IBKR_* settings override). Confirm each with
    Contract Description in TWS (or reqContractDetails) before enabling it in IBKR_ENABLED_INDICES."""
    symbol: str              # Index symbol at IBKR
    exchange: str            # index exchange
    currency: str
    option_exchange: str     # exchange the options trade on
    trading_class_hint: str  # expected option tradingClass ("" = take whatever reqSecDefOptParams returns)


IBKR_INDEX_MAP: dict[str, IBKRIndexMapping] = {
    "NIFTY": IBKRIndexMapping("NIFTY50", "NSE", "INR", "NSE", "NIFTY"),
    "BANKNIFTY": IBKRIndexMapping("BANKNIFTY", "NSE", "INR", "NSE", "BANKNIFTY"),       # unverified
    "FINNIFTY": IBKRIndexMapping("FINNIFTY", "NSE", "INR", "NSE", "FINNIFTY"),          # unverified
    "MIDCPNIFTY": IBKRIndexMapping("MIDCPNIFTY", "NSE", "INR", "NSE", "MIDCPNIFTY"),    # unverified
    "NIFTYNXT50": IBKRIndexMapping("NIFTYNXT50", "NSE", "INR", "NSE", "NIFTYNXT50"),    # unverified
    # BSE indexes (SENSEX, BANKEX) are not available through IBKR India market data as far as known: omitted.
}

# Indexes the IBKR adapter will serve. Only NIFTY is wired through connect()/chain code (single index
# contract held in self.index). To enable another index: add its code here AFTER verifying its IBKR_INDEX_MAP
# entry in TWS and extending connect()/_load_chain_params to qualify per-index contracts.
IBKR_ENABLED_INDICES: frozenset[str] = frozenset({"NIFTY"})


class IBKRAdapter(MarketDataAdapter):
    name = "ibkr"
    supported_indices = IBKR_ENABLED_INDICES

    def __init__(self, settings: Settings):
        self.s = settings
        self.ib = None
        self.index = None
        self.index_ticker = None
        self.expiry_map: dict[date, dict] = {}
        self.subs: dict[tuple, object] = {}
        self.sub_expiry: date | None = None
        self.errors: list[dict] = []
        self.connected_once = False
        self.lot_size = settings.lot_size
        self._lock = asyncio.Lock()
        self.fut_subs: dict[date, object] = {}   # futures expiry -> ticker (UNVERIFIED contract lookup)
        self.fut_error: str | None = None

    # ------------------------------------------------------------------ connection
    def _on_error(self, reqId, errorCode, errorString, contract=None, *args):
        msg = KNOWN_ERRORS.get(errorCode, errorString)
        if msg is None:
            return
        self.errors = (self.errors + [{"at": datetime.now(IST).isoformat(), "code": errorCode, "message": msg,
                                       "raw": errorString}])[-30:]
        log.warning("TWS %s: %s", errorCode, errorString)

    async def connect(self) -> AdapterStatus:
        from ib_async import IB, Index, StartupFetchNONE

        async with self._lock:
            if self.ib and self.ib.isConnected():
                return await self.status()
            self.ib = IB()
            self.ib.errorEvent += self._on_error
            try:
                await self.ib.connectAsync(self.s.ibkr_host, self.s.ibkr_port, clientId=self.s.ibkr_client_id,
                                           timeout=self.s.ibkr_connect_timeout, readonly=True,
                                           fetchFields=StartupFetchNONE)
            except Exception as e:  # noqa: BLE001
                self._on_error(-1, 502, f"{type(e).__name__}: {e}")
                return AdapterStatus(adapter=self.name, connected=False, status=DataStatus.UNAVAILABLE,
                                     message=f"Could not connect to TWS at {self.s.ibkr_host}:{self.s.ibkr_port} "
                                             f"(client id {self.s.ibkr_client_id}). {e}")
            self.connected_once = True
            self.ib.reqMarketDataType(self.s.ibkr_market_data_type)
            idx = Index(self.s.ibkr_index_symbol, self.s.ibkr_index_exchange, self.s.ibkr_currency)
            q = await self.ib.qualifyContractsAsync(idx)
            if not q or q[0] is None:
                return AdapterStatus(adapter=self.name, connected=True, status=DataStatus.UNAVAILABLE,
                                     message=f"Connected, but index {self.s.ibkr_index_symbol}@{self.s.ibkr_index_exchange} "
                                             "could not be qualified. Check QD_IBKR_INDEX_SYMBOL.")
            self.index = q[0]
            self.index_ticker = self.ib.reqMktData(self.index, "", False, False)
            await self._load_chain_params()
            await asyncio.sleep(1.0)
            return await self.status()

    async def _load_chain_params(self):
        params = await self.ib.reqSecDefOptParamsAsync(self.index.symbol, "", self.index.secType, self.index.conId)
        emap: dict[date, dict] = {}
        for p in params:
            if self.s.ibkr_option_exchange and p.exchange != self.s.ibkr_option_exchange:
                continue
            if self.s.ibkr_trading_class and p.tradingClass != self.s.ibkr_trading_class:
                continue
            for e in p.expirations:
                d = datetime.strptime(e, "%Y%m%d").date()
                entry = emap.setdefault(d, {"tradingClass": p.tradingClass, "multiplier": p.multiplier,
                                            "strikes": set()})
                entry["strikes"] |= set(float(k) for k in p.strikes)
        self.expiry_map = emap
        if not emap:
            self._on_error(-1, 200, "reqSecDefOptParams returned no NSE option chains for the index.")

    async def disconnect(self) -> None:
        if self.ib:
            try:
                for t in list(self.subs.values()) + list(self.fut_subs.values()):
                    self.ib.cancelMktData(t.contract)
                self.subs.clear()
                self.fut_subs.clear()
                self.ib.disconnect()
            except Exception:  # noqa: BLE001
                pass
        self.ib = None

    def _is_connected(self) -> bool:
        return bool(self.ib and self.ib.isConnected())

    async def ensure_connected(self):
        if not self._is_connected() and self.connected_once:
            await self.connect()

    # ------------------------------------------------------------------ data
    def _ticker_status(self, t) -> tuple[DataStatus, datetime | None]:
        if t is None:
            return DataStatus.UNAVAILABLE, None
        st = MDT.get(t.marketDataType or 0, DataStatus.UNAVAILABLE)
        ts = t.time
        if ts is not None and ts.tzinfo is None:
            ts = ts.replace(tzinfo=IST)
        if st == DataStatus.LIVE and ts is not None:
            if (datetime.now(IST) - ts).total_seconds() > self.s.stale_after_seconds:
                st = DataStatus.STALE
        return st, ts

    async def status(self) -> AdapterStatus:
        if not self._is_connected():
            return AdapterStatus(adapter=self.name, connected=False, status=DataStatus.UNAVAILABLE,
                                 message="Not connected to TWS.", details={"errors": self.errors[-5:]})
        spot, st, ts = await self.get_spot()
        mdt = self.index_ticker.marketDataType if self.index_ticker else None
        return AdapterStatus(
            adapter=self.name, connected=True, status=st, spot=spot, spot_updated_at=ts,
            market_data_type=MDT_NAME.get(mdt or 0, "unknown"),
            message=f"TWS {self.s.ibkr_host}:{self.s.ibkr_port} client {self.s.ibkr_client_id} (read-only)",
            details={"expiries": len(self.expiry_map), "subscribed_lines": len(self.subs) + 1,
                     "errors": self.errors[-5:]},
        )

    async def get_spot(self, underlying: str = "NIFTY"):
        self.require_supported(underlying)
        t = self.index_ticker
        if t is None:
            return None, DataStatus.UNAVAILABLE, None
        st, ts = self._ticker_status(t)
        px = _num(t.last) or _num(t.marketPrice())
        if px is None and _num(t.close):
            px = _num(t.close)
            st = DataStatus.FROZEN  # previous close (market closed / no live data)
        return px, (st if px else DataStatus.UNAVAILABLE), ts

    async def get_expiries(self, underlying: str = "NIFTY") -> list[date]:
        self.require_supported(underlying)
        today = datetime.now(IST).date()
        return sorted(d for d in self.expiry_map if d >= today)

    async def _subscribe(self, expiry: date, spot: float):
        from ib_async import Option

        info = self.expiry_map.get(expiry)
        if not info:
            raise ValueError(f"Expiry {expiry} not offered by IBKR for this index.")
        strikes = sorted(info["strikes"])
        atm_i = min(range(len(strikes)), key=lambda i: abs(strikes[i] - spot))
        n = self.s.ibkr_strikes_each_side
        chosen = strikes[max(atm_i - n, 0): atm_i + n + 1]
        # free market-data lines from the previous expiry first
        for t in list(self.subs.values()):
            self.ib.cancelMktData(t.contract)
        self.subs.clear()
        contracts = [Option(self.index.symbol, expiry.strftime("%Y%m%d"), k, r, self.s.ibkr_option_exchange,
                            currency=self.s.ibkr_currency, tradingClass=info["tradingClass"])
                     for k in chosen for r in ("C", "P")]
        qualified = []
        for i in range(0, len(contracts), 50):
            res = await self.ib.qualifyContractsAsync(*contracts[i:i + 50])
            qualified += [c for c in res if c is not None and not isinstance(c, list)]
        for c in qualified:
            try:
                mult = int(float(c.multiplier)) if c.multiplier else 0
                if mult > 1:
                    self.lot_size = mult if mult < 10000 else self.lot_size
            except ValueError:
                pass
            # 100 = option volume, 101 = open interest, 106 = implied vol
            t = self.ib.reqMktData(c, "100,101,106", False, False)
            self.subs[(expiry, float(c.strike), c.right)] = t
        self.sub_expiry = expiry
        await asyncio.sleep(2.0)  # let the first ticks arrive

    async def get_chain(self, expiry: date, underlying: str = "NIFTY") -> OptionChain:
        self.require_supported(underlying)
        await self.ensure_connected()
        if not self._is_connected():
            raise ConnectionError("Not connected to TWS.")
        spot, sst, sts = await self.get_spot()
        async with self._lock:
            if self.sub_expiry != expiry or not self.subs:
                if spot is None:
                    raise ValueError("No NIFTY spot price available from TWS yet; cannot centre the chain.")
                await self._subscribe(expiry, spot)
        quotes: list[OptionQuote] = []
        statuses = set()
        for (e, k, r), t in sorted(self.subs.items()):
            st, ts = self._ticker_status(t)
            statuses.add(st)
            g = t.modelGreeks
            oi = t.callOpenInterest if r == "C" else t.putOpenInterest
            quotes.append(OptionQuote(
                expiry=e, strike=k, right=r, bid=_num(t.bid), ask=_num(t.ask), ltp=_num(t.last) or _num(t.close),
                bid_size=_num(t.bidSize), ask_size=_num(t.askSize), volume=_num(t.volume), open_interest=_num(oi),
                iv=_num(g.impliedVol) if g else _num(t.impliedVolatility), delta=g.delta if g else None,
                updated_at=ts, status=st,
            ))
        overall = DataStatus.LIVE if statuses == {DataStatus.LIVE} else (
            DataStatus.DELAYED if DataStatus.DELAYED in statuses else
            DataStatus.STALE if DataStatus.STALE in statuses else
            DataStatus.FROZEN if DataStatus.FROZEN in statuses else DataStatus.UNAVAILABLE)
        notes = [f"IBKR tradingClass {self.expiry_map.get(expiry, {}).get('tradingClass')}, "
                 f"{len(self.subs)} contracts streaming (+/-{self.s.ibkr_strikes_each_side} strikes around ATM)."]
        if overall != DataStatus.LIVE:
            notes.append("Not all quotes are real-time. Delayed/frozen quotes are shown but strategies built on "
                         "them are labelled INDICATIVE.")
        return OptionChain(underlying="NIFTY", spot=spot, spot_status=sst, spot_updated_at=sts, expiry=expiry,
                           lot_size=self.lot_size, quotes=quotes, source="ibkr", status=overall,
                           as_of=datetime.now(IST), notes=notes)

    async def _subscribe_futures(self, n: int):
        """Find the index futures with reqContractDetails(Future(symbol, exchange)) and stream the nearest `n`.
        UNVERIFIED against a live TWS: IBKR's NSE index-future symbol is assumed to equal the index symbol
        (NIFTY50). If TWS finds nothing, the caller falls back to labelled fair-value MODEL quotes."""
        from ib_async import Future

        details = await self.ib.reqContractDetailsAsync(
            Future(symbol=self.index.symbol, exchange=self.s.ibkr_option_exchange or "NSE", currency=self.s.ibkr_currency))
        today = datetime.now(IST).date()
        cons = []
        for d in details or []:
            c = d.contract
            try:
                e = datetime.strptime(c.lastTradeDateOrContractMonth[:8], "%Y%m%d").date()
            except (TypeError, ValueError):
                continue
            if e >= today:
                cons.append((e, c))
        cons.sort(key=lambda x: x[0])
        for e, c in cons[:n]:
            if e not in self.fut_subs:
                self.fut_subs[e] = self.ib.reqMktData(c, "", False, False)
        if not cons:
            self.fut_error = "TWS returned no index futures for this symbol; showing fair-value MODEL prices."
        else:
            await asyncio.sleep(1.0)

    async def get_futures(self, underlying: str = "NIFTY", n: int = 3) -> list[FutureQuote]:
        self.require_supported(underlying)
        await self.ensure_connected()
        if self._is_connected() and not self.fut_subs and self.fut_error is None:
            try:
                async with self._lock:
                    await self._subscribe_futures(n)
            except Exception as e:  # noqa: BLE001
                self.fut_error = f"Futures lookup failed ({e}); showing fair-value MODEL prices."
        out: list[FutureQuote] = []
        for e, t in sorted(self.fut_subs.items())[:n]:
            st, ts = self._ticker_status(t)
            out.append(FutureQuote(underlying="NIFTY", expiry=e, bid=_num(t.bid), ask=_num(t.ask),
                                   ltp=_num(t.last) or _num(t.close), status=st, updated_at=ts, source="ibkr",
                                   contract=f"NIFTY {e:%b %Y} FUT".upper(),
                                   note=None if st == DataStatus.LIVE else "Not real-time: INDICATIVE only."))
        if out:
            return out
        fallback = await super().get_futures(underlying, n)
        for f in fallback:
            f.note = (self.fut_error or "No futures quotes from TWS yet.") + " " + (f.note or "")
        return fallback

    async def get_history(self, years: int = 10):
        await self.ensure_connected()
        if not self._is_connected() or self.index is None:
            return [], "IBKR not connected"
        bars = await self.ib.reqHistoricalDataAsync(self.index, "", f"{years} Y", "1 day", "TRADES", True, 1,
                                                    timeout=120)
        out = []
        for b in bars or []:
            d = b.date if isinstance(b.date, date) else datetime.strptime(str(b.date)[:10], "%Y-%m-%d").date()
            out.append(HistoryBar(date=d, open=b.open, high=b.high, low=b.low, close=b.close))
        return out, ("Interactive Brokers historical daily bars (NSE NIFTY 50 index). For personal use under your "
                     "IBKR market-data agreement; do not redistribute.")
