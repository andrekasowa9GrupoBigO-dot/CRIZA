"""Motor RAG e de aprendizagem contínua do CRIZA AI.

Estratégia de resiliência:

1. Gera embeddings com Google Gemini (``gemini-embedding-001``, 768 dimensões)
   quando ``AI_PROVIDER`` é ``gemini`` ou ``auto`` com ``GEMINI_API_KEY``,
   ou com ``OllamaEmbeddings`` (``OLLAMA_EMBED_MODEL``, por omissão ``nomic-embed-text``)
   quando ``AI_PROVIDER=ollama``.
2. Se o provedor de embeddings estiver indisponível ou sem chave configurada, usa um
   embedding determinístico em ``numpy`` (hashing de tokens normalizado), garantindo
   que a API continua funcional.
3. Se ``DATABASE_URL`` estiver configurado e o PostgreSQL acessível, persiste
   em ``knowledge_chunks`` / ``agent_feedback`` com ``pgvector``.
4. Caso contrário, persiste em ``backend/data/rag_store.json`` e faz busca por
   similaridade de cosseno em ``numpy`` — funciona out-of-the-box.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import numpy as np

try:  # pragma: no cover - dependência opcional em runtime
    from langchain_ollama import OllamaEmbeddings
except Exception:  # pragma: no cover
    OllamaEmbeddings = None  # type: ignore[assignment]

try:  # pragma: no cover - dependência opcional em runtime
    import psycopg
    from pgvector.psycopg import register_vector
except Exception:  # pragma: no cover
    psycopg = None  # type: ignore[assignment]
    register_vector = None  # type: ignore[assignment]

from app.core.config import settings
from app.core.llm import list_ollama_models, resolve_provider

logger = logging.getLogger("criza.rag")

BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "data"
STORE_FILE = DATA_DIR / "rag_store.json"

EMBEDDING_DIM = 768
DEFAULT_EMBED_MODEL = "nomic-embed-text"
DEFAULT_GEMINI_EMBED_MODEL = "gemini-embedding-001"
DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434"
GEMINI_EMBED_URL_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:embedContent"
)
MIN_SCORE = 0.05

ACTIVE_AGENT_NAMES = (
    "tutor",
    "research",
    "anatomy",
    "clinical_skills",
    "pharmacology",
    "obstetrics",
    "pathology",
    "clinical_reasoning",
    "visualization_3d",
    "vision",
    "voice",
    "automation_memory",
    "global",
)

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
    """Normaliza a DSN para psycopg e ignora placeholders não configurados."""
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


def _cosine(left: Any, right: Any) -> float:
    """Similaridade de cosseno robusta entre dois vectores."""
    va = np.asarray(left, dtype=np.float64).ravel()
    vb = np.asarray(right, dtype=np.float64).ravel()
    if va.size == 0 or vb.size == 0:
        return 0.0
    size = min(va.size, vb.size)
    va, vb = va[:size], vb[:size]
    norm_a = float(np.linalg.norm(va))
    norm_b = float(np.linalg.norm(vb))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return float(np.dot(va, vb) / (norm_a * norm_b))


def _rounded(values: Any) -> list[float]:
    return [round(float(value), 6) for value in np.asarray(values, dtype=np.float64).ravel()]


class RAGLearningService:
    """Serviço único de conhecimento (RAG) e feedback (aprendizagem contínua)."""

    def __init__(self, store_file: Path | None = None) -> None:
        self.store_file = Path(store_file) if store_file else STORE_FILE
        self._lock = threading.RLock()
        self._embeddings = None
        self._embed_disabled = False
        self._gemini_embed_model: str | None = None
        self._gemini_embed_disabled = False
        self._pg_dsn = _normalize_dsn(
            os.getenv("DATABASE_URL") or settings.database_url
        )
        self._pg_disabled = False
        self._ensure_store()

    # ------------------------------------------------------------------
    # Armazenamento JSON local
    # ------------------------------------------------------------------
    @staticmethod
    def _empty_store() -> dict[str, Any]:
        return {"chunks": [], "feedback": [], "next_chunk_id": 1, "next_feedback_id": 1}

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
        data.setdefault("chunks", [])
        data.setdefault("feedback", [])
        data.setdefault("next_chunk_id", 1)
        data.setdefault("next_feedback_id", 1)
        return data

    def _write_store(self, data: dict[str, Any]) -> None:
        self.store_file.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.store_file.with_name(f"{self.store_file.name}.tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        temporary.replace(self.store_file)

    # ------------------------------------------------------------------
    # Embeddings (Gemini / Ollama com fallback determinístico em numpy)
    # ------------------------------------------------------------------
    def _gemini_embedding(self, text: str) -> list[float] | None:
        api_key = (os.getenv("GEMINI_API_KEY") or settings.gemini_api_key or "").strip()
        if self._gemini_embed_disabled or not api_key:
            return None

        configured = (
            os.getenv("GEMINI_EMBED_MODEL")
            or settings.gemini_embed_model
            or DEFAULT_GEMINI_EMBED_MODEL
        ).strip()
        candidates = (
            [self._gemini_embed_model]
            if self._gemini_embed_model
            else list(dict.fromkeys([configured, DEFAULT_GEMINI_EMBED_MODEL, "gemini-embedding-2"]))
        )
        snippet = (text or "")[:8000]

        try:
            with httpx.Client(timeout=20.0) as client:
                for model in candidates:
                    url = GEMINI_EMBED_URL_TEMPLATE.format(model=model)
                    payload = {
                        "model": f"models/{model}",
                        "content": {"parts": [{"text": snippet}]},
                        "outputDimensionality": EMBEDDING_DIM,
                    }
                    response = client.post(url, params={"key": api_key}, json=payload)
                    if response.status_code == 404:
                        logger.warning("Modelo de embeddings Gemini '%s' indisponível (404).", model)
                        continue
                    if response.status_code in (429, 500, 502, 503, 504):
                        logger.warning(
                            "Embeddings Gemini '%s' indisponíveis (%s); a tentar o próximo modelo.",
                            model,
                            response.status_code,
                        )
                        continue
                    if response.status_code in (401, 403):
                        logger.warning(
                            "Chave GEMINI_API_KEY rejeitada nos embeddings (%s); a usar fallback numpy.",
                            response.status_code,
                        )
                        self._gemini_embed_disabled = True
                        return None
                    response.raise_for_status()
                    values = response.json().get("embedding", {}).get("values")
                    normalized = self._normalize_vector(values)
                    if normalized is not None:
                        self._gemini_embed_model = model
                        return normalized
        except Exception as error:
            logger.warning(
                "Embeddings Gemini indisponíveis; a usar fallback numpy: %s", error
            )
            return None

        return None

    def _get_embeddings(self):
        if OllamaEmbeddings is None:
            return None
        if self._embeddings is None:
            preferred = (
                os.getenv("OLLAMA_EMBED_MODEL")
                or settings.ollama_embed_model
                or DEFAULT_EMBED_MODEL
            )
            models = list_ollama_models()
            embed_models = [name for name in models if "embed" in name.lower()]
            selected = preferred
            for name in embed_models:
                if name.split(":", 1)[0].lower() == str(preferred).split(":", 1)[0].lower():
                    selected = name
                    break
            else:
                if embed_models:
                    selected = embed_models[0]
                    logger.warning(
                        "Modelo de embeddings '%s' não encontrado; a usar '%s'.",
                        preferred,
                        selected,
                    )
            self._embeddings = OllamaEmbeddings(
                model=selected,
                base_url=(
                    os.getenv("OLLAMA_BASE_URL")
                    or settings.ollama_base_url
                    or DEFAULT_OLLAMA_BASE_URL
                ).rstrip("/"),
                client_kwargs={"timeout": 120.0},
            )
        return self._embeddings

    def _ollama_embedding(self, text: str) -> list[float] | None:
        if self._embed_disabled:
            return None
        try:
            embeddings = self._get_embeddings()
            if embeddings is None:
                self._embed_disabled = True
                return None
            values = embeddings.embed_query(text)
        except Exception as error:  # Ollama offline / modelo indisponível
            logger.warning(
                "Embeddings do Ollama indisponíveis; a usar fallback numpy: %s", error
            )
            self._embed_disabled = True
            return None
        return self._normalize_vector(values)

    @staticmethod
    def _normalize_vector(values: Any) -> list[float] | None:
        array = np.asarray(values, dtype=np.float64).ravel()
        if array.size == 0:
            return None
        if array.size > EMBEDDING_DIM:
            array = array[:EMBEDDING_DIM]
        elif array.size < EMBEDDING_DIM:
            array = np.pad(array, (0, EMBEDDING_DIM - array.size))
        norm = float(np.linalg.norm(array))
        if norm > 0:
            array = array / norm
        return _rounded(array)

    @staticmethod
    def _fallback_embedding(text: str) -> list[float]:
        """Embedding determinístico baseado em hashing de tokens (768 dims)."""
        vector = np.zeros(EMBEDDING_DIM, dtype=np.float64)
        tokens = re.findall(r"[0-9A-Za-zÀ-ÿ_]+", (text or "").lower())
        for token in tokens:
            digest = hashlib.sha256(token.encode("utf-8")).digest()
            for offset in range(0, 16, 4):
                position = int.from_bytes(digest[offset:offset + 4], "big") % EMBEDDING_DIM
                sign = 1.0 if digest[offset] % 2 == 0 else -1.0
                vector[position] += sign
        norm = float(np.linalg.norm(vector))
        if norm > 0:
            vector = vector / norm
        return _rounded(vector)

    def embed_text(self, text: str) -> list[float]:
        provider = resolve_provider()
        embedding: list[float] | None = None
        if provider == "gemini":
            embedding = self._gemini_embedding(text)
        elif provider == "ollama":
            embedding = self._ollama_embedding(text)
        if embedding is None:
            embedding = self._fallback_embedding(text)
        return embedding

    # ------------------------------------------------------------------
    # Chunking
    # ------------------------------------------------------------------
    @staticmethod
    def _chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> list[str]:
        normalized = re.sub(r"\s+", " ", text or "").strip()
        if not normalized:
            return []
        chunks: list[str] = []
        start = 0
        length = len(normalized)
        while start < length:
            end = min(start + chunk_size, length)
            chunk = normalized[start:end].strip()
            if chunk:
                chunks.append(chunk)
            if end >= length:
                break
            start = max(end - overlap, start + 1)
        return chunks

    # ------------------------------------------------------------------
    # PostgreSQL / pgvector
    # ------------------------------------------------------------------
    def _pg_connect(self):
        if self._pg_disabled or not self._pg_dsn or psycopg is None:
            return None
        try:
            connection = psycopg.connect(self._pg_dsn, connect_timeout=3)
        except Exception as error:
            logger.warning(
                "PostgreSQL indisponível; a usar armazenamento JSON local: %s", error
            )
            self._pg_disabled = True
            return None
        if register_vector is not None:
            try:
                register_vector(connection)
            except Exception as error:  # pragma: no cover
                logger.debug("register_vector falhou: %s", error)
        try:
            self._ensure_pg_schema(connection)
        except Exception as error:  # pragma: no cover
            logger.warning("Não foi possível garantir o schema RAG no Postgres: %s", error)
            try:
                connection.rollback()
            except Exception:
                pass
        return connection

    @staticmethod
    def _ensure_pg_schema(connection) -> None:
        with connection.cursor() as cursor:
            cursor.execute("CREATE EXTENSION IF NOT EXISTS vector;")
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS knowledge_chunks (
                    id SERIAL PRIMARY KEY,
                    agent_name VARCHAR(64) NOT NULL DEFAULT 'global',
                    source_title TEXT NOT NULL,
                    content TEXT NOT NULL,
                    embedding VECTOR(768) NOT NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT NOW()
                );
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS agent_feedback (
                    id SERIAL PRIMARY KEY,
                    session_id VARCHAR(128) NOT NULL,
                    agent_name VARCHAR(64) NOT NULL,
                    user_query TEXT NOT NULL,
                    agent_response TEXT NOT NULL,
                    corrected_response TEXT NULL,
                    rating INT NOT NULL,
                    query_embedding VECTOR(768) NOT NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT NOW()
                );
                """
            )
        connection.commit()

    @staticmethod
    def _agent_key(agent_name: str | None) -> str:
        return (agent_name or "global").strip().lower() or "global"

    # ------------------------------------------------------------------
    # Ingestão
    # ------------------------------------------------------------------
    def ingest_text(self, agent_name: str, source_title: str, text: str) -> int:
        """Divide o texto em chunks, gera embeddings e persiste. Devolve o nº de chunks."""
        agent = self._agent_key(agent_name)
        title = (source_title or "Sem título").strip() or "Sem título"
        chunks = self._chunk_text(text)
        if not chunks:
            return 0

        embedded = [(chunk, self.embed_text(chunk)) for chunk in chunks]
        created_at = _now_iso()

        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    for chunk, embedding in embedded:
                        cursor.execute(
                            """
                            INSERT INTO knowledge_chunks
                                (agent_name, source_title, content, embedding, created_at)
                            VALUES (%s, %s, %s, %s, %s)
                            """,
                            (
                                agent,
                                title,
                                chunk,
                                np.asarray(embedding, dtype=np.float32),
                                created_at,
                            ),
                        )
                connection.commit()
                return len(embedded)
            except Exception as error:
                logger.warning("Falha ao inserir no Postgres; fallback JSON: %s", error)
                try:
                    connection.rollback()
                except Exception:
                    pass
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            store = self._read_store()
            next_id = int(store.get("next_chunk_id", 1))
            for chunk, embedding in embedded:
                store["chunks"].append(
                    {
                        "id": next_id,
                        "agent_name": agent,
                        "source_title": title,
                        "content": chunk,
                        "embedding": embedding,
                        "created_at": created_at,
                    }
                )
                next_id += 1
            store["next_chunk_id"] = next_id
            self._write_store(store)
        return len(embedded)

    # ------------------------------------------------------------------
    # Busca semântica de conhecimento
    # ------------------------------------------------------------------
    def search_knowledge(
        self, agent_name: str, query: str, top_k: int = 3
    ) -> list[dict[str, Any]]:
        """Recupera os trechos mais relevantes do agente (e do escopo ``global``)."""
        agent = self._agent_key(agent_name)
        limit = max(1, int(top_k))
        query_embedding = self.embed_text(query or "")
        query_vector = np.asarray(query_embedding, dtype=np.float32)

        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT agent_name, source_title, content,
                               1 - (embedding <=> %s::vector) AS score
                        FROM knowledge_chunks
                        WHERE agent_name IN (%s, 'global')
                        ORDER BY embedding <=> %s::vector
                        LIMIT %s
                        """,
                        (query_vector, agent, query_vector, limit),
                    )
                    rows = cursor.fetchall()
                results = [
                    {
                        "agent_name": row[0],
                        "source_title": row[1],
                        "content": row[2],
                        "score": round(float(row[3]), 6),
                    }
                    for row in rows
                    if float(row[3]) >= MIN_SCORE
                ]
                return results
            except Exception as error:
                logger.warning("Busca no Postgres falhou; fallback JSON: %s", error)
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            chunks = list(self._read_store().get("chunks", []))

        results: list[dict[str, Any]] = []
        for chunk in chunks:
            if chunk.get("agent_name") not in (agent, "global"):
                continue
            score = _cosine(query_embedding, chunk.get("embedding"))
            if score < MIN_SCORE:
                continue
            results.append(
                {
                    "agent_name": chunk.get("agent_name"),
                    "source_title": chunk.get("source_title"),
                    "content": chunk.get("content"),
                    "score": round(float(score), 6),
                }
            )
        results.sort(key=lambda item: item["score"], reverse=True)
        return results[:limit]

    # ------------------------------------------------------------------
    # Feedback / aprendizagem contínua
    # ------------------------------------------------------------------
    def save_feedback(
        self,
        session_id: str,
        agent_name: str,
        user_query: str,
        agent_response: str,
        rating: int,
        corrected_response: str | None = None,
    ) -> int:
        """Guarda feedback e o embedding da pergunta. Devolve o id do registo."""
        agent = self._agent_key(agent_name)
        rating_value = int(rating)
        query_embedding = self.embed_text(user_query or "")
        created_at = _now_iso()
        query_vector = np.asarray(query_embedding, dtype=np.float32)

        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO agent_feedback
                            (session_id, agent_name, user_query, agent_response,
                             corrected_response, rating, query_embedding, created_at)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (
                            session_id or "default",
                            agent,
                            user_query or "",
                            agent_response or "",
                            corrected_response,
                            rating_value,
                            query_vector,
                            created_at,
                        ),
                    )
                    feedback_id = int(cursor.fetchone()[0])
                connection.commit()
                return feedback_id
            except Exception as error:
                logger.warning("Falha ao guardar feedback no Postgres; fallback JSON: %s", error)
                try:
                    connection.rollback()
                except Exception:
                    pass
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            store = self._read_store()
            feedback_id = int(store.get("next_feedback_id", 1))
            store["feedback"].append(
                {
                    "id": feedback_id,
                    "session_id": session_id or "default",
                    "agent_name": agent,
                    "user_query": user_query or "",
                    "agent_response": agent_response or "",
                    "corrected_response": corrected_response,
                    "rating": rating_value,
                    "query_embedding": query_embedding,
                    "created_at": created_at,
                }
            )
            store["next_feedback_id"] = feedback_id + 1
            self._write_store(store)
        return feedback_id

    def search_validated_examples(
        self, agent_name: str, query: str, top_k: int = 2
    ) -> list[dict[str, Any]]:
        """Recupera feedback positivo/corrigido semelhante para few-shot dinâmico."""
        agent = self._agent_key(agent_name)
        limit = max(1, int(top_k))
        query_embedding = self.embed_text(query or "")
        query_vector = np.asarray(query_embedding, dtype=np.float32)

        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT session_id, agent_name, user_query, agent_response,
                               corrected_response, rating,
                               1 - (query_embedding <=> %s::vector) AS score
                        FROM agent_feedback
                        WHERE agent_name = %s
                          AND (rating > 0 OR corrected_response IS NOT NULL)
                        ORDER BY query_embedding <=> %s::vector
                        LIMIT %s
                        """,
                        (query_vector, agent, query_vector, limit),
                    )
                    rows = cursor.fetchall()
                return [
                    {
                        "session_id": row[0],
                        "agent_name": row[1],
                        "user_query": row[2],
                        "agent_response": row[3],
                        "corrected_response": row[4],
                        "rating": int(row[5]),
                        "score": round(float(row[6]), 6),
                    }
                    for row in rows
                    if float(row[6]) >= MIN_SCORE
                ]
            except Exception as error:
                logger.warning(
                    "Busca de exemplos no Postgres falhou; fallback JSON: %s", error
                )
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            feedback = list(self._read_store().get("feedback", []))

        results: list[dict[str, Any]] = []
        for item in feedback:
            if item.get("agent_name") != agent:
                continue
            if not (int(item.get("rating", 0)) > 0 or item.get("corrected_response")):
                continue
            score = _cosine(query_embedding, item.get("query_embedding"))
            if score < MIN_SCORE:
                continue
            results.append(
                {
                    "session_id": item.get("session_id"),
                    "agent_name": item.get("agent_name"),
                    "user_query": item.get("user_query"),
                    "agent_response": item.get("agent_response"),
                    "corrected_response": item.get("corrected_response"),
                    "rating": int(item.get("rating", 0)),
                    "score": round(float(score), 6),
                }
            )
        results.sort(key=lambda item: item["score"], reverse=True)
        return results[:limit]

    # ------------------------------------------------------------------
    # Gestão de documentos indexados
    # ------------------------------------------------------------------
    def list_documents(self, agent_name: str | None = None) -> list[dict[str, Any]]:
        """Agrupa os chunks por ``source_title`` + ``agent_name``.

        Devolve, por documento: ``source_title``, ``agent_name``,
        ``chunk_count``, ``created_at``, ``preview`` e ``chunks``.
        """
        agent_filter = self._agent_key(agent_name) if agent_name else None
        documents: dict[tuple[str, str], dict[str, Any]] = {}
        max_chunks = 24

        def add_document(
            title: str, agent: str, content: str, created_at: str
        ) -> None:
            key = (title, agent)
            entry = documents.get(key)
            if entry is None:
                entry = {
                    "source_title": title,
                    "agent_name": agent,
                    "chunk_count": 0,
                    "created_at": created_at,
                    "preview": "",
                    "chunks": [],
                }
                documents[key] = entry
            entry["chunk_count"] += 1
            if len(entry["chunks"]) < max_chunks:
                entry["chunks"].append(content)
            if not entry["preview"]:
                entry["preview"] = content[:240]
            if created_at and (not entry["created_at"] or created_at > entry["created_at"]):
                entry["created_at"] = created_at

        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    if agent_filter:
                        cursor.execute(
                            """
                            SELECT source_title, agent_name, content, created_at
                            FROM knowledge_chunks
                            WHERE agent_name = %s
                            ORDER BY created_at ASC, id ASC
                            """,
                            (agent_filter,),
                        )
                    else:
                        cursor.execute(
                            """
                            SELECT source_title, agent_name, content, created_at
                            FROM knowledge_chunks
                            ORDER BY created_at ASC, id ASC
                            """
                        )
                    rows = cursor.fetchall()
                for title, agent, content, created_at in rows:
                    stamp = (
                        created_at.isoformat()
                        if hasattr(created_at, "isoformat")
                        else str(created_at or "")
                    )
                    add_document(
                        str(title or "Sem título"),
                        str(agent or "global"),
                        str(content or ""),
                        stamp,
                    )
                return sorted(
                    documents.values(),
                    key=lambda item: item["created_at"],
                    reverse=True,
                )
            except Exception as error:
                logger.warning(
                    "Listagem de documentos no Postgres falhou; fallback JSON: %s",
                    error,
                )
                self._pg_disabled = True
                documents = {}
            finally:
                connection.close()

        with self._lock:
            chunks = list(self._read_store().get("chunks", []))

        for chunk in chunks:
            agent = str(chunk.get("agent_name") or "global")
            if agent_filter and agent != agent_filter:
                continue
            add_document(
                str(chunk.get("source_title") or "Sem título"),
                agent,
                str(chunk.get("content") or ""),
                str(chunk.get("created_at") or ""),
            )
        return sorted(
            documents.values(),
            key=lambda item: item["created_at"],
            reverse=True,
        )

    def delete_document(
        self, source_title: str, agent_name: str | None = None
    ) -> int:
        """Remove todos os chunks de um documento. Devolve o nº de chunks removidos."""
        title = (source_title or "").strip()
        if not title:
            return 0
        agent_filter = self._agent_key(agent_name) if agent_name else None

        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    if agent_filter:
                        cursor.execute(
                            """
                            DELETE FROM knowledge_chunks
                            WHERE source_title = %s AND agent_name = %s
                            """,
                            (title, agent_filter),
                        )
                    else:
                        cursor.execute(
                            "DELETE FROM knowledge_chunks WHERE source_title = %s",
                            (title,),
                        )
                    removed = int(cursor.rowcount or 0)
                connection.commit()
                return removed
            except Exception as error:
                logger.warning(
                    "Remoção de documento no Postgres falhou; fallback JSON: %s",
                    error,
                )
                try:
                    connection.rollback()
                except Exception:
                    pass
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            store = self._read_store()
            chunks = list(store.get("chunks", []))
            kept = [
                chunk
                for chunk in chunks
                if not (
                    str(chunk.get("source_title") or "") == title
                    and (
                        agent_filter is None
                        or str(chunk.get("agent_name") or "global") == agent_filter
                    )
                )
            ]
            removed = len(chunks) - len(kept)
            if removed:
                store["chunks"] = kept
                self._write_store(store)
        return removed

    # ------------------------------------------------------------------
    # Estatísticas
    # ------------------------------------------------------------------
    def get_training_stats(self) -> dict[str, Any]:
        """Contagem de documentos/chunks e feedback validado por agente."""
        connection = self._pg_connect()
        if connection is not None:
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT agent_name, COUNT(*), COUNT(DISTINCT source_title)
                        FROM knowledge_chunks
                        GROUP BY agent_name
                        """
                    )
                    chunk_rows = cursor.fetchall()
                    cursor.execute(
                        """
                        SELECT agent_name, COUNT(*),
                               COUNT(*) FILTER (
                                   WHERE rating > 0 OR corrected_response IS NOT NULL
                               )
                        FROM agent_feedback
                        GROUP BY agent_name
                        """
                    )
                    feedback_rows = cursor.fetchall()

                by_agent: dict[str, dict[str, Any]] = {}

                def entry(name: str) -> dict[str, Any]:
                    return by_agent.setdefault(
                        name,
                        {
                            "documents": 0,
                            "chunks": 0,
                            "total_feedback": 0,
                            "validated_feedback": 0,
                        },
                    )

                for agent, chunk_count, document_count in chunk_rows:
                    data = entry(str(agent or "global"))
                    data["chunks"] = int(chunk_count)
                    data["documents"] = int(document_count)
                for agent, total, validated in feedback_rows:
                    data = entry(str(agent or "global"))
                    data["total_feedback"] = int(total)
                    data["validated_feedback"] = int(validated)
                return self._finalize_stats(by_agent, "postgres")
            except Exception as error:
                logger.warning("Estatísticas no Postgres falharam; fallback JSON: %s", error)
                self._pg_disabled = True
            finally:
                connection.close()

        with self._lock:
            store = self._read_store()

        by_agent: dict[str, dict[str, Any]] = {}
        documents_by_agent: dict[str, set[str]] = {}

        def entry(name: str) -> dict[str, Any]:
            return by_agent.setdefault(
                name,
                {
                    "chunks": 0,
                    "total_feedback": 0,
                    "validated_feedback": 0,
                },
            )

        for chunk in store.get("chunks", []):
            name = str(chunk.get("agent_name") or "global")
            entry(name)["chunks"] += 1
            documents_by_agent.setdefault(name, set()).add(str(chunk.get("source_title") or ""))
        for item in store.get("feedback", []):
            name = str(item.get("agent_name") or "global")
            data = entry(name)
            data["total_feedback"] += 1
            if int(item.get("rating", 0)) > 0 or item.get("corrected_response"):
                data["validated_feedback"] += 1
        for name, documents in documents_by_agent.items():
            by_agent[name]["documents"] = len(documents)
        return self._finalize_stats(by_agent, "json")

    @staticmethod
    def _empty_agent_stats() -> dict[str, int]:
        return {
            "documents": 0,
            "chunks": 0,
            "total_feedback": 0,
            "validated_feedback": 0,
        }

    @staticmethod
    def _finalize_stats(
        by_agent: dict[str, dict[str, Any]], backend: str
    ) -> dict[str, Any]:
        agents: dict[str, dict[str, int]] = {
            name: RAGLearningService._empty_agent_stats()
            for name in ACTIVE_AGENT_NAMES
        }
        total_documents = 0
        total_chunks = 0
        total_feedback = 0
        validated_feedback = 0
        for name in sorted(by_agent):
            data = agents.setdefault(name, RAGLearningService._empty_agent_stats())
            source = by_agent[name]
            document_count = int(source.get("documents", 0))
            chunk_count = int(source.get("chunks", 0))
            feedback_count = int(source.get("total_feedback", 0))
            validated_count = int(source.get("validated_feedback", 0))
            data["documents"] += document_count
            data["chunks"] += chunk_count
            data["total_feedback"] += feedback_count
            data["validated_feedback"] += validated_count
            total_documents += document_count
            total_chunks += chunk_count
            total_feedback += feedback_count
            validated_feedback += validated_count
        return {
            "storage_backend": backend,
            "total_documents": total_documents,
            "total_chunks": total_chunks,
            "total_feedback": total_feedback,
            "validated_feedback": validated_feedback,
            "by_agent": agents,
        }


rag_service = RAGLearningService()
