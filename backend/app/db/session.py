from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.models import Base

_settings = get_settings()
_kw = {"connect_args": {"check_same_thread": False}} if _settings.database_url.startswith("sqlite") else {"pool_pre_ping": True}
engine = create_engine(_settings.database_url, **_kw)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def init_db() -> None:
    """SQLite (no-Docker path) is created directly. PostgreSQL is migrated with Alembic
    (`alembic upgrade head`, run automatically by the Docker entrypoint); create_all is a
    no-op for tables that already exist."""
    Base.metadata.create_all(engine)
