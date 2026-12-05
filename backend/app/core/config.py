"""Application settings, loaded from environment variables / .env.

Every value has a documented, conservative default so the app runs out of the box
in MOCK mode. Nothing secret is required for IBKR: TWS / IB Gateway handles the
broker login itself; we only need host, port and a client id.
"""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="QD_", extra="ignore")

    # --- general -----------------------------------------------------------
    app_name: str = "QuantDrift"
    environment: str = "local"
    # Optional shared token. If set, every /api request must send header X-QD-Token.
    api_token: str | None = None
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080"
    database_url: str = "sqlite:///./quantdrift.db"

    # --- data source -------------------------------------------------------
    # mock | replay | ibkr   (angelone is a planned adapter, not implemented yet)
    data_source: str = "mock"
    replay_file: str = "./data/replay_snapshot.json"
    stale_after_seconds: int = 15

    # --- IBKR / TWS --------------------------------------------------------
    ibkr_host: str = "127.0.0.1"
    ibkr_port: int = 7497  # 7497 = TWS paper, 7496 = TWS live, 4002/4001 = IB Gateway paper/live
    ibkr_client_id: int = 17
    # 1 = live, 2 = frozen, 3 = delayed, 4 = delayed-frozen
    ibkr_market_data_type: int = 1
    ibkr_index_symbol: str = "NIFTY50"
    ibkr_index_exchange: str = "NSE"
    ibkr_currency: str = "INR"
    ibkr_option_exchange: str = "NSE"
    # Leave blank to auto-pick the trading class that lists the nearest expiries.
    ibkr_trading_class: str = ""
    # Strikes requested on each side of ATM. IBKR's default market-data line limit is
    # 100 concurrent lines, so 2 * 24 * 2 + 1 = 97 lines is the safe default.
    ibkr_strikes_each_side: int = 24
    ibkr_connect_timeout: float = 8.0

    # --- instrument --------------------------------------------------------
    underlying: str = "NIFTY"
    # NSE NIFTY lot size is 65 for contracts expiring on/after 30-Dec-2025.
    lot_size: int = 65
    strike_step: float = 50.0
    risk_free_rate: float = 0.065

    # --- mock -------------------------------------------------------------
    mock_spot: float = 26000.0
    mock_seed: int = 7

    # --- safety -------------------------------------------------------------
    # Order placement is NOT implemented. This flag exists only so the UI can show it.
    execution_enabled: bool = False

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
