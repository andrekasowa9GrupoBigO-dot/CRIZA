"""
Fase 7 — Histórico de Conversas & Progresso Académico
Endpoints: conversas por utilizador, mensagens, progresso
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from uuid import uuid4

import httpx
from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel

from app.core.config import settings

logger = logging.getLogger("criza.conversations")
router = APIRouter(prefix="/api", tags=["conversations"])

SUPA_REST = f"{settings.supabase_url}/rest/v1"
SUPA_AUTH = f"{settings.supabase_url}/auth/v1"


def _headers(token: str) -> dict:
    return {
        "apikey": settings.supabase_key,
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


async def _get_user_id(token: str) -> str:
    """Valida token e devolve o user_id."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(f"{SUPA_AUTH}/user", headers=_headers(token))
    if r.status_code >= 400:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado.")
    return r.json()["id"]


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class ConversationOut(BaseModel):
    id: str
    title: str | None = None
    agent_id: str | None = None
    created_at: str | None = None
    updated_at: str | None = None
    message_count: int = 0


class MessageOut(BaseModel):
    id: str
    role: str
    content: str
    created_at: str | None = None
    agent_name: str | None = None
    sources: list[str] = []


class ProgressOut(BaseModel):
    subject: str
    topic: str | None = None
    score: float | None = None
    sessions: int = 0
    last_activity: str | None = None


class SaveMessageRequest(BaseModel):
    conversation_id: str
    role: str
    content: str
    agent_name: str | None = None
    sources: list[str] = []


# ---------------------------------------------------------------------------
# Endpoints — Conversas
# ---------------------------------------------------------------------------

@router.get("/conversations", response_model=list[ConversationOut])
async def list_conversations(
    authorization: str = Header(...),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    """Lista as conversas do utilizador autenticado."""
    token = authorization.removeprefix("Bearer ").strip()
    user_id = await _get_user_id(token)

    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{SUPA_REST}/conversations",
            headers=_headers(token),
            params={
                "user_id": f"eq.{user_id}",
                "order": "updated_at.desc",
                "limit": limit,
                "offset": offset,
                "select": "id,title,agent_id,created_at,updated_at",
            },
        )
    if r.status_code >= 400:
        logger.error("Erro ao buscar conversas: %s", r.text)
        return []

    convs = r.json() if isinstance(r.json(), list) else []
    return [ConversationOut(**c) for c in convs]


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageOut])
async def get_messages(
    conversation_id: str,
    authorization: str = Header(...),
    limit: int = Query(50, ge=1, le=200),
):
    """Devolve as mensagens de uma conversa."""
    token = authorization.removeprefix("Bearer ").strip()
    await _get_user_id(token)  # valida token

    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{SUPA_REST}/messages",
            headers=_headers(token),
            params={
                "conversation_id": f"eq.{conversation_id}",
                "order": "created_at.asc",
                "limit": limit,
                "select": "id,role,content,created_at,agent_name,sources",
            },
        )
    if r.status_code >= 400:
        return []
    msgs = r.json() if isinstance(r.json(), list) else []
    return [MessageOut(**m) for m in msgs]


@router.post("/conversations/message", status_code=201)
async def save_message(payload: SaveMessageRequest, authorization: str = Header(...)):
    """Persiste uma mensagem de conversa no Supabase."""
    token = authorization.removeprefix("Bearer ").strip()
    user_id = await _get_user_id(token)
    now = datetime.now(timezone.utc).isoformat()

    async with httpx.AsyncClient(timeout=15.0) as client:
        # Garante que a conversa existe
        await client.post(
            f"{SUPA_REST}/conversations",
            headers={**_headers(token), "Prefer": "resolution=ignore-duplicates"},
            json={
                "id": payload.conversation_id,
                "user_id": user_id,
                "title": f"Conversa {payload.conversation_id[:8]}",
                "created_at": now,
                "updated_at": now,
            },
        )
        # Insere a mensagem
        r = await client.post(
            f"{SUPA_REST}/messages",
            headers=_headers(token),
            json={
                "id": str(uuid4()),
                "conversation_id": payload.conversation_id,
                "role": payload.role,
                "content": payload.content,
                "agent_name": payload.agent_name,
                "sources": payload.sources,
                "created_at": now,
            },
        )
    if r.status_code >= 400:
        raise HTTPException(status_code=500, detail="Erro ao guardar mensagem.")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Endpoints — Progresso
# ---------------------------------------------------------------------------

@router.get("/progress", response_model=list[ProgressOut])
async def get_progress(authorization: str = Header(...)):
    """Devolve o progresso académico do utilizador."""
    token = authorization.removeprefix("Bearer ").strip()
    user_id = await _get_user_id(token)

    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{SUPA_REST}/learning_progress",
            headers=_headers(token),
            params={
                "user_id": f"eq.{user_id}",
                "order": "last_activity.desc",
                "select": "subject,topic,score,sessions,last_activity",
            },
        )
    if r.status_code >= 400:
        return []
    rows = r.json() if isinstance(r.json(), list) else []
    return [ProgressOut(**row) for row in rows]
