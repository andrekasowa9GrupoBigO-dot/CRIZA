from __future__ import annotations

from typing import TypedDict

from app.agents.nodes.medical_tutor import run_medical_tutor
from app.agents.nodes.medical_research import run_medical_research
from app.agents.nodes.anatomy_physiology import run_anatomy_physiology
from app.services.rag_engine import search_knowledge


class MasterGraphState(TypedDict):
    conversation_id: str
    message: str
    history: list[dict]
    intent: str
    task_plan: list[str]
    agent_id: str
    agent_name: str
    reply: str
    sources: list[str]
    disclaimer: str
    provider: str
    knowledge: list[dict]
    force_anatomy: bool


class MasterAgentGraph:
    """Python 3.15-safe fallback with the same node sequence."""

    async def interpretar_intencao(self, state: MasterGraphState) -> MasterGraphState:
        if state.get("force_anatomy"):
            state["intent"] = "anatomy_physiology"
            return state
        text = state["message"].lower()
        if any(word in text for word in ("artigo", "estudo", "literatura", "evidência", "evidencia", "pesquisa", "pubmed", "ensaio")):
            state["intent"] = "medical_research"
        elif any(word in text for word in ("anatomia", "anatómico", "fisiologia", "coração", "cerebro", "cérebro", "pulmão", "fígado", "cardíaco")):
            state["intent"] = "anatomy_physiology"
        else:
            state["intent"] = "medical_tutor"
        return state

    async def planeador_tarefas(self, state: MasterGraphState) -> MasterGraphState:
        state["task_plan"] = ["interpretar_intencao", "consultar_conhecimento", "selecionar_agente", "gerar_resposta", "validar_limites_medicos"]
        state["knowledge"] = await search_knowledge(state["message"], top_k=4)
        return state

    async def executar_agente_especializado(self, state: MasterGraphState) -> MasterGraphState:
        history = state.get("history", [])
        knowledge_context = "\n".join(
            f"[{item['citation']}]: {item['text']}" for item in state.get("knowledge", [])
        )
        message = state["message"]
        if knowledge_context:
            message = f"Contexto científico recuperado da Biblioteca CRIZA:\n{knowledge_context}\n\nPergunta do utilizador: {message}"

        if state["intent"] == "medical_research":
            agent = await run_medical_research(message, history)
            state.update(agent_id="medical-research", agent_name="Investigação Científica", provider="auto")
        elif state["intent"] == "anatomy_physiology":
            agent = await run_anatomy_physiology(message, history)
            state.update(agent_id="anatomy-physiology", agent_name="Anatomia e Fisiologia", provider="auto")
        else:
            agent = await run_medical_tutor(message, history)
            state.update(agent_id="medical-tutor", agent_name="Tutor Médico", provider="auto")

        state["reply"] = agent["reply"]
        citations = [item["citation"] for item in state.get("knowledge", [])]
        state["sources"] = list(dict.fromkeys(agent.get("sources", []) + citations))
        return state

    async def validar_e_compor_resposta(self, state: MasterGraphState) -> MasterGraphState:
        state["disclaimer"] = "Se estiveres a lidar com um caso real ou sintomas, procura um profissional de saúde."
        return state

    async def ainvoke(self, state: dict) -> MasterGraphState:
        current = MasterGraphState(**{
            "conversation_id": state.get("conversation_id", "default"),
            "message": state.get("message", ""),
            "history": state.get("history", [])[-10:],
            "intent": "",
            "task_plan": [],
            "agent_id": "",
            "agent_name": "",
            "reply": "",
            "sources": [],
            "disclaimer": "",
            "provider": "auto",
            "knowledge": [],
            "force_anatomy": bool(state.get("force_anatomy", False)),
        })
        current = await self.interpretar_intencao(current)
        current = await self.planeador_tarefas(current)
        current = await self.executar_agente_especializado(current)
        current = await self.validar_e_compor_resposta(current)
        return current


master_graph = MasterAgentGraph()
