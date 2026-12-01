"""Endpoint de consulta ao sistema multiagente CRIZA (Coordenador Clínico + especialistas)."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.agents.graph import criza_orchestrator
from app.agents.specialists import SPECIALIST_REGISTRY
from app.agents.state import MultiAgentState
from app.services.memory_service import memory_service

logger = logging.getLogger("criza.multiagent")

router = APIRouter(prefix="/api/agents", tags=["multiagent"])

# Abaixo do timeout de 120s do frontend, para devolver um erro claro em vez de
# deixar o pedido pendurado.
AGENT_REQUEST_TIMEOUT = 95.0
TIMEOUT_DETAIL = (
    "O sistema multiagente excedeu o tempo limite. O modelo Gemini pode estar "
    "sobrecarregado ou a cadeia de contingência esgotada; tente novamente em instantes."
)


class MultiAgentRequest(BaseModel):
    query: str = Field(min_length=1, max_length=10000, description="Pergunta do utilizador")
    session_id: str | None = Field(default=None, description="Identificador de sessão opcional")
    target_agent: str | None = Field(
        default=None,
        description=(
            "Especialista alvo (tutor, research, anatomy, clinical_skills, pharmacology, "
            "obstetrics, pathology, clinical_reasoning, visualization_3d, vision, voice ou "
            "automation_memory). Se omitido, usa o Coordenador Clínico."
        ),
    )
    context: dict[str, Any] = Field(default_factory=dict, description="Contexto clínico/anatómico adicional")


class MultiAgentResponse(BaseModel):
    session_id: str
    response: str
    mode: str
    agent: str | None = None
    intent_summary: str | None = None
    execution_plan: list[dict[str, Any]] = Field(default_factory=list)
    agent_outputs: dict[str, Any] = Field(default_factory=dict)
    validation_notes: list[str] = Field(default_factory=list)
    ui_actions: list[dict[str, Any]] = Field(default_factory=list)
    knowledge_sources: list[str] = Field(default_factory=list)


def _collect_knowledge_sources(outputs: dict[str, Any]) -> list[str]:
    collected: list[str] = []
    seen: set[str] = set()
    for output in outputs.values():
        if not isinstance(output, dict):
            continue
        for source in output.get("knowledge_sources") or []:
            title = str(source).strip()
            if title and title not in seen:
                seen.add(title)
                collected.append(title)
    return collected


def _collect_ui_actions(
    outputs: dict[str, Any], fallback: list[dict[str, Any]] | None = None
) -> list[dict[str, Any]]:
    collected: list[dict[str, Any]] = []
    seen: set[str] = set()
    for source in list(fallback or []):
        if isinstance(source, dict):
            key = json.dumps(source, sort_keys=True, ensure_ascii=False)
            if key not in seen:
                seen.add(key)
                collected.append(source)
    for output in outputs.values():
        if not isinstance(output, dict):
            continue
        for action in output.get("ui_actions") or []:
            if not isinstance(action, dict):
                continue
            key = json.dumps(action, sort_keys=True, ensure_ascii=False)
            if key not in seen:
                seen.add(key)
                collected.append(action)
    return collected


def _provider_failure(outputs: dict[str, Any]) -> str | None:
    """Devolve o erro do provedor se *todos* os agentes falharam por indisponibilidade."""
    items = [item for item in outputs.values() if isinstance(item, dict)]
    if not items:
        return None
    errors = [str(item.get("llm_error") or "").strip() for item in items]
    if not all(errors):
        return None
    return errors[0]


def _initial_state(payload: MultiAgentRequest, session_id: str) -> MultiAgentState:
    summary = memory_service.get_recent_context_summary(session_id)
    context = dict(payload.context or {})
    if summary:
        context["conversation_history"] = summary
    return {
        "user_query": payload.query,
        "session_id": session_id,
        "context": context,
        "intent_summary": "",
        "execution_plan": [],
        "agent_outputs": {},
        "validation_notes": [],
        "final_response": "",
        "ui_actions": [],
    }


def _persist_exchange(
    session_id: str, query: str, response: str, metadata: dict[str, Any] | None = None
) -> None:
    try:
        memory_service.add_message(session_id, "user", query, {"source": "api"})
        memory_service.add_message(session_id, "assistant", response, metadata or {})
    except Exception as error:
        logger.warning("Falha ao guardar memória da conversa: %s", error)


@router.post("/ask", response_model=MultiAgentResponse)
async def ask_multiagent(payload: MultiAgentRequest) -> MultiAgentResponse:
    """Consulta o orquestrador coordenado ou um especialista directamente."""
    session_id = payload.session_id or str(uuid.uuid4())
    state = _initial_state(payload, session_id)

    if payload.target_agent:
        specialist = SPECIALIST_REGISTRY.get(payload.target_agent.strip().lower())
        if specialist is None:
            available = ", ".join(sorted(SPECIALIST_REGISTRY))
            response = MultiAgentResponse(
                session_id=session_id,
                response=f"Especialista desconhecido. Disponíveis: {available}.",
                mode="error",
                validation_notes=[f"target_agent inválido: {payload.target_agent}"],
            )
            _persist_exchange(
                session_id,
                payload.query,
                response.response,
                {"mode": "error", "agent": None},
            )
            return response
        direct_state: MultiAgentState = dict(state)
        direct_state["execution_plan"] = [
            {"agent": specialist.name, "instruction": payload.query}
        ]
        try:
            output = await asyncio.wait_for(
                specialist.run(direct_state), timeout=AGENT_REQUEST_TIMEOUT
            )
        except asyncio.TimeoutError as error:
            raise HTTPException(status_code=503, detail=TIMEOUT_DETAIL) from error
        failure = _provider_failure({specialist.name: output})
        if failure:
            raise HTTPException(status_code=503, detail=failure)
        response = MultiAgentResponse(
            session_id=session_id,
            response=str(output.get("reply") or ""),
            mode="direct",
            agent=specialist.name,
            intent_summary=f"Consulta directa ao {specialist.display_name}.",
            execution_plan=direct_state["execution_plan"],
            agent_outputs={specialist.name: output},
            validation_notes=[f"Especialista directo: {specialist.display_name}."],
            ui_actions=_collect_ui_actions({specialist.name: output}),
            knowledge_sources=_collect_knowledge_sources({specialist.name: output}),
        )
        _persist_exchange(
            session_id,
            payload.query,
            response.response,
            {"mode": "direct", "agent": specialist.name},
        )
        return response

    try:
        result = await asyncio.wait_for(
            criza_orchestrator.ainvoke(state), timeout=AGENT_REQUEST_TIMEOUT
        )
    except asyncio.TimeoutError as error:
        logger.error("Consulta multiagente excedeu %.0fs.", AGENT_REQUEST_TIMEOUT)
        raise HTTPException(status_code=503, detail=TIMEOUT_DETAIL) from error
    failure = _provider_failure(result.get("agent_outputs") or {})
    if failure:
        logger.error("Consulta multiagente sem resposta do provedor: %s", failure)
        raise HTTPException(status_code=503, detail=failure)
    response = MultiAgentResponse(
        session_id=session_id,
        response=str(result.get("final_response") or ""),
        mode="coordinated",
        agent="master-agent",
        intent_summary=result.get("intent_summary"),
        execution_plan=result.get("execution_plan") or [],
        agent_outputs=result.get("agent_outputs") or {},
        validation_notes=result.get("validation_notes") or [],
        ui_actions=_collect_ui_actions(
            result.get("agent_outputs") or {},
            result.get("ui_actions") or [],
        ),
        knowledge_sources=_collect_knowledge_sources(result.get("agent_outputs") or {}),
    )
    _persist_exchange(
        session_id,
        payload.query,
        response.response,
        {
            "mode": "coordinated",
            "agent": "master-agent",
            "execution_plan": response.execution_plan,
            "knowledge_sources": response.knowledge_sources,
        },
    )
    return response


@router.get("/history/{session_id}")
async def get_history(session_id: str, limit: int = 20) -> dict[str, Any]:
    return {
        "session_id": session_id,
        "messages": memory_service.get_history(session_id, limit=limit),
    }


@router.delete("/history/{session_id}")
async def delete_history(session_id: str) -> dict[str, Any]:
    return {
        "session_id": session_id,
        "status": "cleared",
        "removed": memory_service.clear_history(session_id),
    }
