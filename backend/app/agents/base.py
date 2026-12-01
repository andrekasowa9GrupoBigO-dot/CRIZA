"""Classe base abstrata para os especialistas do sistema multiagente CRIZA."""

from __future__ import annotations

import asyncio
from abc import ABC, abstractmethod
from typing import Any

from app.agents.state import MultiAgentState
from app.core.llm import get_llm
from app.services.rag_service import rag_service

HUMAN_TONE_GUIDANCE = (
    "Tom de comunicação: em Português natural, fluido, empático e acolhedor. "
    "Adapta o nível de detalhe à pergunta: uma dúvida simples merece uma resposta breve, "
    "direta e simpática; um caso clínico complexo merece estrutura e profundidade. "
    "Soa a um mentor atencioso, não a um relatório: evita jargão desnecessário, "
    "listas académicas automáticas e repetição da pergunta. Usa 'tu' quando natural."
)


def _format_profile_value(value: Any) -> str:
    """Formata um valor do Perfil Inteligente sem inventar informação."""
    if isinstance(value, list):
        return ", ".join(str(item) for item in value if item)
    if isinstance(value, dict):
        return "; ".join(
            f"{key}: {_format_profile_value(item)}"
            for key, item in value.items()
            if item
        )
    return str(value or "")


def student_profile_guidance(context: dict[str, Any]) -> str:
    """Devolve instruções de personalização baseadas apenas no perfil fornecido."""
    profile = context.get("student_profile") if isinstance(context, dict) else None
    if not isinstance(profile, dict) or not profile:
        return ""
    labels = ("Contexto Académico", "Contexto de Aprendizagem", "Contexto de Interacção")
    sections = []
    for label in labels:
        section = profile.get(label)
        if isinstance(section, dict) and section:
            sections.append(f"{label}: {_format_profile_value(section)}")
    if not sections:
        sections.append(_format_profile_value(profile))
    return (
        "Perfil Inteligente do estudante — personaliza a resposta estritamente com estes dados "
        "(não inventes preferências que aqui não estejam):\n" + "\n".join(sections)
    )


class BaseSpecialistAgent(ABC):
    """Contrato comum a todos os agentes especialistas.

    Cada especialista recebe o estado partilhado, extrai a instrução que o
    Coordenador Clínico lhe delegou e produz um parecer em Português natural, empático
    e com rigor científico.
    """

    name: str = "specialist"
    display_name: str = "Especialista"
    specialty: str = "Medicina"
    system_prompt: str = (
        "És um especialista médico do CRIZA. Responde em Português natural, "
        "próximo e com rigor científico."
    )

    async def run(self, state: MultiAgentState) -> dict[str, Any]:
        """Executa o agente sobre o estado partilhado e devolve o seu parecer."""
        query = state.get("user_query", "")
        context = state.get("context") or {}
        instruction = self._delegated_instruction(state)
        knowledge, examples = await self._retrieve_training_context(query, instruction)
        prompt = self._build_prompt(query, instruction, context, knowledge, examples)

        llm = get_llm(temperature=0.3)
        llm_error: str | None = None
        system_prompt = f"{self.system_prompt}\n\n{HUMAN_TONE_GUIDANCE}"
        profile_guidance = student_profile_guidance(context)
        if profile_guidance:
            system_prompt += f"\n\n{profile_guidance}"
        try:
            response = await llm.ainvoke(
                [
                    ("system", system_prompt),
                    ("human", prompt),
                ]
            )
            content = getattr(response, "content", "")
            reply = content if isinstance(content, str) else str(content)
        except Exception as error:
            llm_error = type(error).__name__
            reply = (
                f"[{self.display_name}] O modelo local não está disponível neste momento. "
                "O CRIZA continua operacional em modo de fallback; tente novamente em instantes."
            )

        return {
            "agent": self.name,
            "display_name": self.display_name,
            "specialty": self.specialty,
            "instruction": instruction,
            "reply": reply.strip(),
            "llm_error": llm_error,
            "knowledge_sources": [
                item.get("source_title")
                for item in knowledge
                if item.get("source_title")
            ],
        }

    async def _retrieve_training_context(
        self, query: str, instruction: str
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        """Recupera conhecimento e exemplos validados com fallback silencioso."""
        search_query = instruction or query
        knowledge: list[dict[str, Any]] = []
        examples: list[dict[str, Any]] = []
        try:
            knowledge = await asyncio.to_thread(
                rag_service.search_knowledge, self.name, search_query, 3
            )
        except Exception:
            knowledge = []
        try:
            examples = await asyncio.to_thread(
                rag_service.search_validated_examples, self.name, query, 2
            )
        except Exception:
            examples = []
        return knowledge, examples

    def _delegated_instruction(self, state: MultiAgentState) -> str:
        """Extrai a instrução destinada a este agente do plano do Coordenador Clínico."""
        for task in state.get("execution_plan") or []:
            if isinstance(task, dict) and task.get("agent") == self.name:
                return str(task.get("instruction") or "")
        return str(state.get("user_query") or "")

    def _build_prompt(
        self,
        query: str,
        instruction: str,
        context: dict[str, Any],
        knowledge: list[dict[str, Any]] | None = None,
        examples: list[dict[str, Any]] | None = None,
    ) -> str:
        """Monta o prompt com instrução, contexto, conhecimento RAG e exemplos."""
        parts = [f"Pergunta original do utilizador: {query}"]
        if instruction and instruction != query:
            parts.append(f"Tarefa delegada pelo Coordenador Clínico: {instruction}")
        if context:
            parts.append(f"Contexto clínico/anatómico: {context}")
        if knowledge:
            excerpts = "\n\n".join(
                f"[{index}] {item.get('source_title', 'Fonte')} "
                f"(relevância {float(item.get('score', 0)):.2f}):\n{item.get('content', '')}"
                for index, item in enumerate(knowledge, start=1)
            )
            parts.append(
                "Conhecimento validado da base de treino do CRIZA "
                "(prioriza este conteúdo e cita a fonte quando relevante):\n"
                f"{excerpts}"
            )
        if examples:
            demonstrations = "\n\n".join(
                f"Exemplo {index}:\nPergunta: {item.get('user_query', '')}\n"
                f"Resposta validada: "
                f"{item.get('corrected_response') or item.get('agent_response', '')}"
                for index, item in enumerate(examples, start=1)
            )
            parts.append(
                "Exemplos de respostas anteriormente validadas por especialistas "
                "(segue o estilo e o rigor, sem copiar literalmente):\n"
                f"{demonstrations}"
            )
        parts.append(
            "Responde em Português de Portugal, com rigor científico, clareza e naturalidade. "
            "Sê breve e caloroso numa pergunta simples; estrutura e aprofunda num caso complexo. "
            "Distingue factos estabelecidos de incertezas e não emitas diagnóstico para casos reais."
        )
        return "\n\n".join(parts)

    @abstractmethod
    def specialty_summary(self) -> str:
        """Descrição curta da especialidade, usada pelo Coordenador Clínico ao planear."""
        raise NotImplementedError
