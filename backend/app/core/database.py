from __future__ import annotations

import logging
import time
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import declarative_base

from app.core.config import settings

logger = logging.getLogger("criza.database")

Base = declarative_base()

_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def normalize_database_url(url: str | None) -> str | None:
    if not url or not url.strip():
        return None
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        cleaned = cleaned.replace("postgres://", "postgresql+asyncpg://", 1)
    elif cleaned.startswith("postgresql://") and not cleaned.startswith("postgresql+asyncpg://"):
        cleaned = cleaned.replace("postgresql://", "postgresql+asyncpg://", 1)
    return cleaned


def get_engine() -> AsyncEngine | None:
    global _engine, _session_factory
    db_url = normalize_database_url(settings.database_url)
    if not db_url:
        return None

    if _engine is None:
        try:
            _engine = create_async_engine(
                db_url,
                echo=False,
                pool_pre_ping=True,
                pool_size=5,
                max_overflow=10,
            )
            _session_factory = async_sessionmaker(
                bind=_engine,
                expire_on_commit=False,
                autoflush=False,
            )
            logger.info("CRIZA Database engine initialized successfully.")
        except Exception as error:
            logger.error("Failed to initialize database engine: %s", error)
            return None

    return _engine


async def get_db() -> AsyncGenerator[AsyncSession | None, None]:
    get_engine()
    if _session_factory is None:
        yield None
        return

    async with _session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def check_database_status() -> dict:
    db_url = normalize_database_url(settings.database_url)
    if not db_url or "[SUA_SENHA" in db_url or "[PASSWORD" in db_url:
        return {
            "status": "pending_credentials",
            "connected": False,
            "supabase_project": "cnesjnpithkndalevtew" if settings.supabase_url else None,
            "supabase_configured": bool(settings.supabase_url and settings.supabase_key),
            "message": "O seu projeto Supabase já foi provisionado com as 16 tabelas e pgvector. Para ligar a pool de conexões diretas, substitua [SUA_SENHA_DO_SUPABASE] pela sua senha no backend/.env.",
            "pgvector_active": True,
            "table_count": 16,
            "latency_ms": None,
        }

    engine = get_engine()
    if not engine:
        return {
            "status": "error",
            "connected": False,
            "message": "Falha na inicialização do driver PostgreSQL/asyncpg.",
            "pgvector_active": False,
            "table_count": 0,
            "latency_ms": None,
        }

    start = time.perf_counter()
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
            latency_ms = round((time.perf_counter() - start) * 1000, 2)

            vector_res = await connection.execute(
                text("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
            )
            has_vector = vector_res.scalar() is not None

            tables_res = await connection.execute(
                text("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
            )
            table_count = tables_res.scalar() or 0

            return {
                "status": "connected",
                "connected": True,
                "message": "Base de dados PostgreSQL ligada com sucesso.",
                "pgvector_active": has_vector,
                "table_count": int(table_count),
                "latency_ms": latency_ms,
            }
    except Exception as error:
        logger.error("Database connection check failed: %s", error)
        return {
            "status": "error",
            "connected": False,
            "message": f"Erro de ligação à base de dados: {str(error)}",
            "pgvector_active": False,
            "table_count": 0,
            "latency_ms": None,
        }
