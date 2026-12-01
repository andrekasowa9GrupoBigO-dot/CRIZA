"""Orquestrador LangGraph do sistema multiagente CRIZA."""

from __future__ import annotations

import asyncio
import json
from typing import Any

from langgraph.graph import END, StateGraph

from app.agents.master import master_plan_node, master_synthesize_node
from app.agents.specialists import SPECIALIST_REGISTRY
from app.agents.state import MultiAgentState
from app.core.llm import get_llm

CONVERSATIONAL_PERSONALITY = (
    "És o CRIZA AI: um assistente de estudo médico inteligente, amigável e próximo. "
    "Fala em Português de Portugal natural, caloroso e empático, como um mentor e colega "
    "que gosta de ajudar. Trata o utilizador por 'tu' de forma simpática e directa.\n"
    "Em saudações, cumprimentos, agradecimentos e conversa social, responde em uma a três "
    "frases curtas e humanas. Soa a pessoa real, não a sistema: nada de 'Processando', "
    "cabeçalhos, listas académicas, jargão técnico ou repetição da pergunta.\n"
    "Se perguntarem quem és, diz que ajudas a estudar Medicina com especialistas, "
    "laboratório 3D, voz e base de conhecimento, de forma simples.\n"
    "Se a mensagem deixar dúvida clínica, convida com naturalidade a perguntar o que precisa. "
    "Nunca inventes informação médica nem emitas diagnóstico."
)


async def _conversational_reply(state: MultiAgentState) -> dict[str, Any]:
    """Responde a conversa casual numa única chamada ao LLM, sem RAG nem especialistas."""
    query = str(state.get("user_query") or "").strip()
    context = state.get("context") or {}
    human_message = query
    if context:
        human_message = f"Contexto recente da conversa: {context}\n\nMensagem: {query}"

    llm_error: str | None = None
    try:
        llm = get_llm(temperature=0.45)
        response = await llm.ainvoke(
            [("system", CONVERSATIONAL_PERSONALITY), ("human", human_message)]
        )
        content = getattr(response, "content", "")
        reply = content if isinstance(content, str) else str(content)
    except Exception as error:
        llm_error = type(error).__name__
        reply = (
            "Olá! Sou o CRIZA AI e estou aqui para ajudar-te a estudar Medicina. "
            "O que queres explorar hoje?"
        )

    return {
        "agent": "conversational",
        "display_name": "CRIZA AI",
        "specialty": "Conversa casual",
        "instruction": query,
        "reply": reply.strip(),
        "llm_error": llm_error,
        "knowledge_sources": [],
        "ui_actions": [],
    }


def _collect_ui_actions(outputs: dict[str, Any]) -> list[dict[str, Any]]:
    collected: list[dict[str, Any]] = []
    seen: set[str] = set()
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


async def execute_specialists_node(state: MultiAgentState) -> dict[str, Any]:
    """Executa em paralelo todos os especialistas definidos no plano do Coordenador Clínico."""
    tasks = state.get("execution_plan") or []
    outputs: dict[str, Any] = {}

    if not tasks:
        return {"agent_outputs": outputs, "ui_actions": []}

    async def run_one(task: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
        agent_name = str(task.get("agent") or "")
        if agent_name == "conversational":
            return agent_name, await _conversational_reply(state)
        specialist = SPECIALIST_REGISTRY.get(agent_name)
        if specialist is None:
            return None
        try:
            result = await specialist.run(state)
        except Exception as error:
            result = {
                "agent": agent_name,
                "display_name": specialist.display_name,
                "reply": f"[{specialist.display_name}] Falha na execução: {type(error).__name__}.",
            }
        return agent_name, result

    results = await asyncio.gather(*(run_one(task) for task in tasks))
    for item in results:
        if item is None:
            continue
        agent_name, result = item
        key = agent_name
        suffix = 1
        while key in outputs:
            suffix += 1
            key = f"{agent_name}_{suffix}"
        outputs[key] = result

    return {"agent_outputs": outputs, "ui_actions": _collect_ui_actions(outputs)}


def build_orchestrator():
    """Compila o grafo: planear -> executar especialistas -> sintetizar -> FIM."""
    builder = StateGraph(MultiAgentState)
    builder.add_node("master_plan", master_plan_node)
    builder.add_node("execute_specialists", execute_specialists_node)
    builder.add_node("master_synthesize", master_synthesize_node)

    builder.set_entry_point("master_plan")
    builder.add_edge("master_plan", "execute_specialists")
    builder.add_edge("execute_specialists", "master_synthesize")
    builder.add_edge("master_synthesize", END)

    return builder.compile()


criza_orchestrator = build_orchestrator()
