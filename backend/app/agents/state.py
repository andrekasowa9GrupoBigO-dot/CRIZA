"""Estado partilhado do grafo multiagente CRIZA (LangGraph)."""

from __future__ import annotations

from typing import Annotated, Any, TypedDict


class SubTask(TypedDict):
    """Uma subtarefa delegada pelo Coordenador Clínico a um especialista."""

    agent: str
    instruction: str


def merge_dicts(left: dict[str, Any], right: dict[str, Any]) -> dict[str, Any]:
    """Reducer que funde dicionários de saídas de agentes sem perder contribuições."""
    merged = dict(left or {})
    merged.update(right or {})
    return merged


class MultiAgentState(TypedDict):
    """Estado integral partilhado por todos os nós do orquestrador."""

    user_query: str
    session_id: str
    context: dict[str, Any]
    intent_summary: str
    execution_plan: list[SubTask]
    agent_outputs: Annotated[dict[str, Any], merge_dicts]
    validation_notes: list[str]
    final_response: str
    ui_actions: list[dict[str, Any]]
