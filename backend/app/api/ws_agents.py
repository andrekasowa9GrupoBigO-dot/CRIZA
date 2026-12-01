"""Canal WebSocket em tempo real para o sistema multiagente CRIZA."""

from __future__ import annotations

import json
import logging
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.agents.graph import execute_specialists_node
from app.agents.master import master_plan_node, master_synthesize_node
from app.agents.specialists import SPECIALIST_REGISTRY
from app.api.multiagent import (
    MultiAgentRequest,
    MultiAgentResponse,
    _collect_knowledge_sources,
    _collect_ui_actions,
    _initial_state,
    _persist_exchange,
)

logger = logging.getLogger("criza.ws_agents")

router = APIRouter(tags=["multiagent-websocket"])


@router.websocket("/ws/agents/{session_id}")
async def agents_websocket(websocket: WebSocket, session_id: str) -> None:
    await websocket.accept()
    try:
        raw = await websocket.receive_text()
        try:
            payload = json.loads(raw)
        except (ValueError, TypeError):
            await websocket.send_json({"type": "error", "message": "JSON inválido."})
            return

        query = str(payload.get("query") or "").strip()
        if not query:
            await websocket.send_json({"type": "error", "message": "A consulta não pode estar vazia."})
            return

        target_agent = payload.get("target_agent")
        target = str(target_agent).strip().lower() if target_agent else None
        request = MultiAgentRequest(
            query=query,
            session_id=session_id,
            target_agent=target,
            context=payload.get("context") or {},
        )
        state: dict[str, Any] = _initial_state(request, session_id)

        await websocket.send_json({
            "type": "status",
            "stage": "planning",
            "message": "Coordenador Clínico a analisar a solicitação...",
        })

        if target and target in SPECIALIST_REGISTRY:
            intent = f"Consulta directa ao {SPECIALIST_REGISTRY[target].display_name}."
            state["execution_plan"] = [{"agent": target, "instruction": query}]
            await websocket.send_json({
                "type": "plan",
                "intent": intent,
                "agents": [target],
            })
        else:
            plan_update = await master_plan_node(state)
            state.update(plan_update)
            await websocket.send_json({
                "type": "plan",
                "intent": state.get("intent_summary") or "",
                "agents": [task.get("agent") for task in state.get("execution_plan") or []],
            })

        await websocket.send_json({
            "type": "status",
            "stage": "executing",
            "message": "Especialistas a colaborar em paralelo...",
        })
        state.update(await execute_specialists_node(state))

        await websocket.send_json({
            "type": "status",
            "stage": "synthesizing",
            "message": "Coordenador Clínico a validar e consolidar a resposta...",
        })
        state.update(await master_synthesize_node(state))

        response = MultiAgentResponse(
            session_id=session_id,
            response=str(state.get("final_response") or ""),
            mode="direct" if target and target in SPECIALIST_REGISTRY else "coordinated",
            agent=target if target and target in SPECIALIST_REGISTRY else "master-agent",
            intent_summary=state.get("intent_summary"),
            execution_plan=state.get("execution_plan") or [],
            agent_outputs=state.get("agent_outputs") or {},
            validation_notes=state.get("validation_notes") or [],
            ui_actions=_collect_ui_actions(
                state.get("agent_outputs") or {},
                state.get("ui_actions") or [],
            ),
            knowledge_sources=_collect_knowledge_sources(state.get("agent_outputs") or {}),
        )
        _persist_exchange(
            session_id,
            query,
            response.response,
            {"mode": response.mode, "agent": response.agent, "source": "websocket"},
        )
        await websocket.send_json({"type": "result", "data": response.model_dump()})
    except WebSocketDisconnect:
        return
    except Exception as error:
        logger.exception("Falha no canal WebSocket multiagente")
        try:
            await websocket.send_json({"type": "error", "message": str(error)})
        except Exception:
            pass
