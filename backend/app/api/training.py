"""Endpoints de treino, ingestão de conhecimento e feedback contínuo do CRIZA."""

from __future__ import annotations

import asyncio
import io
import logging
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator
from pypdf import PdfReader

from app.services.rag_service import ACTIVE_AGENT_NAMES, rag_service

logger = logging.getLogger("criza.training")

router = APIRouter(prefix="/api/training", tags=["training"])

VALID_AGENTS = set(ACTIVE_AGENT_NAMES)


def _validate_agent(agent_name: str) -> str:
    agent = (agent_name or "global").strip().lower()
    if agent not in VALID_AGENTS:
        raise HTTPException(
            status_code=400,
            detail=f"Agente inválido. Use um de: {', '.join(sorted(VALID_AGENTS))}.",
        )
    return agent


class IngestTextRequest(BaseModel):
    agent_name: str = Field(default="global")
    source_title: str = Field(min_length=1, max_length=500)
    content: str = Field(min_length=1)


class FeedbackRequest(BaseModel):
    session_id: str = Field(default="default", max_length=128)
    agent_name: str = Field(min_length=1)
    user_query: str = Field(min_length=1)
    agent_response: str = Field(min_length=1)
    rating: int = Field(ge=-1, le=1)
    corrected_response: str | None = None

    @field_validator("rating")
    @classmethod
    def validate_rating(cls, value: int) -> int:
        if value not in (-1, 1):
            raise ValueError("rating deve ser 1 (positivo) ou -1 (negativo)")
        return value


@router.post("/ingest-text")
async def ingest_text(payload: IngestTextRequest) -> dict[str, Any]:
    """Treina um agente com texto livre (divide em chunks e indexa)."""
    agent = _validate_agent(payload.agent_name)
    try:
        chunks = await asyncio.to_thread(
            rag_service.ingest_text, agent, payload.source_title, payload.content
        )
    except Exception as error:
        logger.exception("Falha na ingestão de texto")
        raise HTTPException(status_code=500, detail=f"Falha na ingestão: {error}") from error
    return {
        "status": "ingested",
        "agent_name": agent,
        "source_title": payload.source_title,
        "chunks": chunks,
    }


def _extract_pdf_text(content: bytes) -> str:
    reader = PdfReader(io.BytesIO(content))
    pages: list[str] = []
    for page in reader.pages:
        text = page.extract_text() or ""
        if text.strip():
            pages.append(text)
    return "\n\n".join(pages).strip()


@router.post("/ingest-pdf")
async def ingest_pdf(
    file: UploadFile = File(...),
    agent_name: str = Form("global"),
    source_title: str | None = Form(None),
) -> dict[str, Any]:
    """Treina um agente com o texto extraído de um PDF."""
    agent = _validate_agent(agent_name)
    filename = file.filename or "documento.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Envie um ficheiro PDF.")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="O ficheiro PDF está vazio.")

    try:
        text = await asyncio.to_thread(_extract_pdf_text, content)
    except Exception as error:
        raise HTTPException(
            status_code=400, detail=f"Não foi possível ler o PDF: {error}"
        ) from error
    if not text:
        raise HTTPException(status_code=400, detail="O PDF não contém texto extraível.")

    title = (source_title or filename).strip() or filename
    try:
        chunks = await asyncio.to_thread(rag_service.ingest_text, agent, title, text)
    except Exception as error:
        logger.exception("Falha na ingestão de PDF")
        raise HTTPException(
            status_code=500, detail=f"Falha na ingestão do PDF: {error}"
        ) from error
    return {
        "status": "ingested",
        "agent_name": agent,
        "source_title": title,
        "chunks": chunks,
        "filename": filename,
    }


@router.post("/feedback")
async def save_feedback(payload: FeedbackRequest) -> dict[str, Any]:
    """Guarda feedback (positivo/negativo) para aprendizagem contínua."""
    agent = _validate_agent(payload.agent_name)
    try:
        feedback_id = await asyncio.to_thread(
            rag_service.save_feedback,
            payload.session_id,
            agent,
            payload.user_query,
            payload.agent_response,
            payload.rating,
            payload.corrected_response,
        )
    except Exception as error:
        logger.exception("Falha ao guardar feedback")
        raise HTTPException(
            status_code=500, detail=f"Falha ao guardar feedback: {error}"
        ) from error
    return {"status": "saved", "feedback_id": feedback_id, "agent_name": agent}


@router.get("/stats")
async def training_stats() -> dict[str, Any]:
    """Estatísticas de treino: documentos/chunks e feedback validado por agente."""
    try:
        return await asyncio.to_thread(rag_service.get_training_stats)
    except Exception as error:
        logger.exception("Falha ao obter estatísticas")
        raise HTTPException(
            status_code=500, detail=f"Falha ao obter estatísticas: {error}"
        ) from error


@router.get("/documents")
async def list_documents(agent_name: str | None = None) -> dict[str, Any]:
    """Lista os documentos indexados, agrupados por fonte e agente."""
    agent = _validate_agent(agent_name) if agent_name else None
    try:
        documents = await asyncio.to_thread(rag_service.list_documents, agent)
    except Exception as error:
        logger.exception("Falha ao listar documentos")
        raise HTTPException(
            status_code=500, detail=f"Falha ao listar documentos: {error}"
        ) from error
    return {"documents": documents, "total": len(documents)}


@router.delete("/documents")
async def delete_document(
    source_title: str, agent_name: str | None = None
) -> dict[str, Any]:
    """Remove todos os chunks de um documento da base RAG."""
    title = (source_title or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Indique o título do documento.")
    agent = _validate_agent(agent_name) if agent_name else None
    try:
        removed = await asyncio.to_thread(rag_service.delete_document, title, agent)
    except Exception as error:
        logger.exception("Falha ao remover documento")
        raise HTTPException(
            status_code=500, detail=f"Falha ao remover documento: {error}"
        ) from error
    return {
        "status": "deleted",
        "source_title": title,
        "agent_name": agent or "all",
        "removed_chunks": removed,
    }
