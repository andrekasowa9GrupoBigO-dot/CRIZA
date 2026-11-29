"""Memória persistente de conversa com PostgreSQL e fallback JSON local."""

from __future__ import annotations

import json
import logging
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:  # pragma: no cover - dependência opcional em runtime
    import psycopg
    from psycopg.types.json import Jsonb
except Exception:  # pragma: no cover
    psycopg = None  # type: ignore[assignment]
    Jsonb = None  # type: ignore[assignment]

from app.core.config import settings

logger = logging.getLogger("criza.memory")

BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "data"
STORE_FILE = DATA_DIR / "sessions.json"

_PLACEHOLDERS = (
    "[SUA_SENHA",
    "[PASSWORD",
    "<password>",
    "<sua_senha>",
    "your-password",
    "changeme",
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_dsn(url: str | None) -> str | None:
    if not url or not url.strip():
        return None
    cleaned = url.strip()
    lowered = cleaned.lower()
    if any(marker.lower() in lowered for marker in _PLACEHOLDERS):
        return None
    for prefix in (
        "postgresql+asyncpg://",
        "postgresql+psycopg://",
        "postgresql+psycopg2://",
    ):
        if cleaned.startswith(prefix):
            cleaned = "postgresql://" + cleaned[len(prefix):]
            break
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://"):]
    return cleaned


class ConversationMemoryService:
    def __init__(self, store_file: Path | None = None) -> None:
        self.store_file = Path(store_file) if store_file else STORE_FILE
        self._lock = threading.RLock()
        self._pg_dsn = _normalize_dsn(os.getenv("DATABASE_URL") or settings.database_url)
        self._pg_disabled = False
        self._ensure_store()

    @staticmethod
    def _empty_store() -> dict[str, Any]:
        return {"sessions": {}, "next_id": 1}

    def _ensure_store(self) -> None:
        self.store_file.parent.mkdir(parents=True, exist_ok=True)
        if not self.store_file.exists():
            self._write_store(self._empty_store())

    def _read_store(self) -> dict[str, Any]:
        try:
            data = json.loads(self.store_file.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError, OSError):
            data = self._empty_store()
        if not isinstance(data, dict):
            data = self._empty_store()
        data.setdefault("sessions", {})
        data.setdefault("next_id", 1)
        return data

    def _write_store(self, data: dict[str, Any]) -> None:
        self.store_file.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.store_file.with_name(f"{self.store_file.name}.tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        temporary.replace(self.store_file)

    def _connect(self):
        if self._pg_disabled or not self._pg_dsn or psycopg is None:
            return None
        try:
            connection = psycopg.connect(self._pg_dsn, connect_timeout=3)
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    CREATE TABLE IF NOT EXISTS conversation_messages (
                        id SERIAL PRIMARY KEY,
                        session_id VARCHAR(128) NOT NULL,
                        role VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
                        content TEXT NOT NULL,
                        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
                        created_at TIMESTAMP NOT NULL DEFAULT NOW()
                    );
                    """
                )
                cursor.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_conversation_messages_session
                        ON conversation_messages (session_id, id);
                    """
                )
            connection.commit()
            return connection
        except Exception as error:
            logger.warning("PostgreSQL indisponível; memória usa JSON local: %s", error)
            self._pg_disabled = True
            try:
                connection.close()
            except Exception:
                pass
            return None

    def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        metadata: dict[str, Any] | None = None,
    ) -> int:
        clean_role = str(role).strip().lower()
        if clean_role not in {"user", "assistant"}:
            raise ValueError("role deve ser 'user' ou 'assistant'")
        clean_session = str(session_id or "default").strip() or "default"
        clean_content = str(content or "").strip()
        if not clean_content:
            raise ValueError("content não pode estar vazio")
        payload = metadata or {}
        created_at = _now_iso()

        connection = self._connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO conversation_messages
                            (session_id, role, content, metadata, created_at)
                        VALUES (%s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (
                            clean_session,
                            clean_role,
                            clean_content,
                            Jsonb(payload) if Jsonb is not None else json.dumps(payload, ensure_ascii=False),
                            created_at,
                        ),
                    )
                    message_id = int(cursor.fetchone()[0])
                connection.commit()
                return message_id
            except Exception as error:
                logger.warning("Falha ao guardar mensagem no Postgres; fallback JSON: %s", error)
                try:
                    connection.rollback()
                except Exception:
                    pass
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            store = self._read_store()
            sessions = store.setdefault("sessions", {})
            messages = sessions.setdefault(clean_session, [])
            message_id = int(store.get("next_id", 1))
            messages.append(
                {
                    "id": message_id,
                    "session_id": clean_session,
                    "role": clean_role,
                    "content": clean_content,
                    "metadata": payload,
                    "created_at": created_at,
                }
            )
            store["next_id"] = message_id + 1
            self._write_store(store)
        return message_id

    def get_history(self, session_id: str, limit: int = 20) -> list[dict[str, Any]]:
        clean_session = str(session_id or "default").strip() or "default"
        size = max(1, min(int(limit), 100))

        connection = self._connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT id, session_id, role, content, metadata, created_at
                        FROM (
                            SELECT * FROM conversation_messages
                            WHERE session_id = %s
                            ORDER BY id DESC
                            LIMIT %s
                        ) recent
                        ORDER BY id ASC
                        """,
                        (clean_session, size),
                    )
                    rows = cursor.fetchall()
                return [
                    {
                        "id": int(row[0]),
                        "session_id": row[1],
                        "role": row[2],
                        "content": row[3],
                        "metadata": row[4] if isinstance(row[4], dict) else {},
                        "created_at": row[5].isoformat() if hasattr(row[5], "isoformat") else str(row[5]),
                    }
                    for row in rows
                ]
            except Exception as error:
                logger.warning("Falha ao ler histórico no Postgres; fallback JSON: %s", error)
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            messages = list(self._read_store().get("sessions", {}).get(clean_session, []))
        messages.sort(key=lambda item: int(item.get("id", 0)))
        result = []
        for item in messages[-size:]:
            metadata = item.get("metadata")
            if not isinstance(metadata, dict):
                metadata = {}
            result.append(
                {
                    "id": int(item.get("id", 0)),
                    "session_id": clean_session,
                    "role": item.get("role"),
                    "content": item.get("content"),
                    "metadata": metadata,
                    "created_at": item.get("created_at", ""),
                }
            )
        return result

    def get_recent_context_summary(self, session_id: str, limit: int = 6) -> str:
        messages = self.get_history(session_id, limit=limit)
        if not messages:
            return ""
        lines = []
        for item in messages:
            role = "Utilizador" if item.get("role") == "user" else "CRIZA"
            content = str(item.get("content") or "").replace("\n", " ").strip()
            if len(content) > 400:
                content = content[:397] + "..."
            lines.append(f"{role}: {content}")
        return "Histórico recente da conversa:\n" + "\n".join(lines)

    def clear_history(self, session_id: str) -> int:
        clean_session = str(session_id or "default").strip() or "default"

        connection = self._connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "DELETE FROM conversation_messages WHERE session_id = %s",
                        (clean_session,),
                    )
                    removed = int(cursor.rowcount or 0)
                connection.commit()
                return removed
            except Exception as error:
                logger.warning("Falha ao limpar histórico no Postgres; fallback JSON: %s", error)
                try:
                    connection.rollback()
                except Exception:
                    pass
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            store = self._read_store()
            removed = len(store.get("sessions", {}).get(clean_session, []))
            store.get("sessions", {}).pop(clean_session, None)
            self._write_store(store)
        return removed


memory_service = ConversationMemoryService()
