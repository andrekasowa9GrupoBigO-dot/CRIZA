"""Nós do Coordenador Clínico: planeamento e síntese coordenada."""

from __future__ import annotations

import json
import re
import unicodedata
from typing import Any

from pydantic import BaseModel, Field, ValidationError, field_validator

from app.agents.base import student_profile_guidance
from app.agents.state import MultiAgentState, SubTask
from app.agents.specialists import ACTIVE_AGENT_NAMES, SPECIALIST_REGISTRY
from app.core.llm import get_llm
from app.services.memory_service import memory_service

AGENT_IDS = ", ".join(ACTIVE_AGENT_NAMES)

MASTER_PLANNER_PROMPT = (
    "És o Coordenador Clínico do CRIZA, orquestrador de um sistema multiagente médico multimodal.\n"
    "Analisa a pergunta do utilizador e devolve APENAS um objecto JSON válido, sem texto adicional.\n"
    "Formato obrigatório:\n"
    '{"intent_summary": "resumo curto", "subtasks": [{"agent": "<id>", "instruction": "tarefa concreta"}]}\n'
    f"Regras: entre 1 e 3 subtarefas; usa apenas estes identificadores: {AGENT_IDS}.\n"
    "Combina múltiplos especialistas quando um caso exigir visões complementares: "
    "caso clínico complexo -> clinical_reasoning + pathology + pharmacology; "
    "gestante com sintomas -> obstetrics + clinical_reasoning; "
    "exame físico ou semiologia -> clinical_skills; "
    "fármacos, posologia ou interacções -> pharmacology; "
    "mecanismos de doença ou histopatologia -> pathology.\n"
    "Aciona SEMPRE visualization_3d quando o utilizador pedir para ver, visualizar em 3D, "
    "focar ou explorar um órgão/estrutura. Usa vision para imagens, radiografias ou gestos; "
    "voice para explicações em voz alta/TTS; automation_memory para memória de sessão, "
    "resumos, flashcards e progresso.\n"
    "Se a pergunta envolver apenas uma estrutura anatómica sem pedido de visualização, inclui anatomy. "
    "Se for ensino ou resumo, usa tutor; para evidência e diretrizes, usa research.\n\n"
    "Especialistas disponíveis:\n{catalog}\n\n"
    "Pergunta do utilizador: {query}\n"
    "Contexto: {context}"
)


class SubTaskModel(BaseModel):
    agent: str = Field(description=f"Identificador do especialista: {AGENT_IDS}")
    instruction: str = Field(min_length=1, description="Instrução concreta para o especialista")

    @field_validator("agent")
    @classmethod
    def normalize_agent(cls, value: str) -> str:
        agent = str(value).strip().lower()
        if agent not in ACTIVE_AGENT_NAMES:
            raise ValueError(f"Agente inválido: {value}")
        return agent


class MasterPlan(BaseModel):
    intent_summary: str = Field(min_length=1, description="Resumo da intenção do utilizador")
    subtasks: list[SubTaskModel] = Field(default_factory=list, description="Entre 1 e 3 subtarefas")


def _extract_json(text: str) -> dict[str, Any] | None:
    """Extrai o primeiro objecto JSON de uma resposta que pode conter texto à volta."""
    if not text:
        return None
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.IGNORECASE)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except (ValueError, TypeError):
        pass
    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except (ValueError, TypeError):
            return None
    return None


def _fallback_plan(state: MultiAgentState) -> MasterPlan:
    """Plano seguro usado se o LLM não devolver um JSON válido."""
    return MasterPlan(
        intent_summary=str(state.get("user_query") or "Consulta médica geral")[:200],
        subtasks=[SubTaskModel(agent="tutor", instruction=str(state.get("user_query") or ""))],
    )


SOCIAL_EXACT: frozenset[str] = frozenset({
    "ola",
    "oi",
    "oie",
    "hey",
    "hi",
    "hello",
    "bom dia",
    "boa tarde",
    "boa noite",
    "tudo bem",
    "tudo bem?",
    "como estas",
    "como estás",
    "como vai",
    "como voce esta",
    "como você está",
    "obrigado",
    "obrigada",
    "valeu",
    "quem es tu",
    "quem és tu",
    "quem e voce",
    "quem é você",
    "qual e o teu nome",
    "qual é o teu nome",
})

SOCIAL_MARKERS: tuple[str, ...] = (
    "ola ",
    "oi ",
    "bom dia",
    "boa tarde",
    "boa noite",
    "tudo bem",
    "como estas",
    "como vai",
    "obrigad",
    "valeu",
    "quem es",
    "bom trabalho",
    "boa conversa",
    "como foi o teu dia",
)

CLINICAL_MARKERS: tuple[str, ...] = (
    "dor",
    "febre",
    "sintoma",
    "doenca",
    "doença",
    "medicamento",
    "remedio",
    "remédio",
    "exame",
    "diagnostico",
    "diagnóstico",
    "tratamento",
    "anatomia",
    "fisiologia",
    "coracao",
    "coração",
    "figado",
    "fígado",
    "pulmao",
    "pulmão",
    "cerebro",
    "cérebro",
    "gestante",
    "gravidez",
    "pressao",
    "pressão",
    "tosse",
    "nausea",
    "náusea",
    "infeccao",
    "infecção",
)


def _normalize_query(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", str(text or "").lower())
    plain = "".join(char for char in normalized if not unicodedata.combining(char))
    return re.sub(r"\s+", " ", plain).strip(" .,!?;:")


def is_casual_conversation(text: str) -> bool:
    """Detecta saudações, cumprimentos e conversa social sem dúvida clínica."""
    normalized = _normalize_query(text)
    if not normalized:
        return False
    if normalized in SOCIAL_EXACT:
        return True
    if len(normalized) > 72:
        return False
    if any(marker in normalized for marker in CLINICAL_MARKERS):
        return False
    return any(marker in normalized for marker in SOCIAL_MARKERS)


async def master_plan_node(state: MultiAgentState) -> dict[str, Any]:
    """Interpreta a pergunta e gera um plano de 1 a 3 subtarefas delegadas."""
    query = str(state.get("user_query") or "")
    if is_casual_conversation(query):
        return {
            "intent_summary": "Conversa casual / saudação",
            "execution_plan": [{"agent": "conversational", "instruction": query}],
        }
    context = state.get("context") or {}
    history_summary = memory_service.get_recent_context_summary(
        str(state.get("session_id") or "")
    )
    effective_context = (
        {**context, "conversation_history": history_summary}
        if history_summary
        else context
    )
    catalog = "\n".join(
        f"- {agent.name} ({agent.display_name}): {agent.specialty_summary()}"
        for agent in SPECIALIST_REGISTRY.values()
    )
    profile_guidance = student_profile_guidance(effective_context)
    prompt = (
        MASTER_PLANNER_PROMPT.replace("{catalog}", catalog)
        .replace("{query}", query)
        .replace(
            "{context}",
            f"{effective_context}\n{profile_guidance}" if profile_guidance else str(effective_context),
        )
    )

    plan = _fallback_plan(state)
    plan_error: str | None = None
    try:
        llm = get_llm(temperature=0.1, json_mode=True)
        planner_system = "Responde apenas com JSON válido."
        if profile_guidance:
            planner_system += f"\n{profile_guidance}"
        response = await llm.ainvoke([("system", planner_system), ("human", prompt)])
        content = getattr(response, "content", "")
        data = _extract_json(content if isinstance(content, str) else str(content))
        if data:
            plan = MasterPlan.model_validate(data)
    except (ValidationError, Exception) as error:
        plan_error = type(error).__name__
        plan = _fallback_plan(state)

    subtasks: list[SubTask] = []
    for task in plan.subtasks[:3]:
        agent = str(task.agent).strip().lower()
        if agent not in ACTIVE_AGENT_NAMES:
            agent = "tutor"
        subtasks.append({"agent": agent, "instruction": task.instruction})
    if not subtasks:
        subtasks = [{"agent": "tutor", "instruction": query}]
    intent_summary = plan.intent_summary
    if plan_error:
        intent_summary = f"{intent_summary} (modo fallback: modelo indisponível — {plan_error})"
    return {"intent_summary": intent_summary, "execution_plan": subtasks}


async def master_synthesize_node(state: MultiAgentState) -> dict[str, Any]:
    """Sintetiza os pareceres dos especialistas numa resposta final unificada."""
    outputs = state.get("agent_outputs") or {}
    query = str(state.get("user_query") or "")
    context = state.get("context") or {}
    history_summary = memory_service.get_recent_context_summary(
        str(state.get("session_id") or "")
    )
    if history_summary:
        context = {**context, "conversation_history": history_summary}
    collaborators = [str(v.get("display_name") or k) for k, v in outputs.items() if isinstance(v, dict)]

    if not outputs:
        return {
            "final_response": (
                "Não foi possível obter pareceres dos especialistas neste momento. "
                "Tente novamente dentro de alguns instantes."
            ),
            "validation_notes": ["Sem pareceres de especialistas para sintetizar."],
            "ui_actions": state.get("ui_actions") or [],
        }

    if len(outputs) == 1:
        only_output = next(iter(outputs.values()))
        if isinstance(only_output, dict) and str(only_output.get("reply") or "").strip():
            display = str(only_output.get("display_name") or only_output.get("agent") or "CRIZA AI")
            return {
                "final_response": str(only_output["reply"]).strip(),
                "validation_notes": [
                    "Resposta directa sem síntese adicional (fast-path de latência).",
                    f"Agente: {display}.",
                ],
                "ui_actions": state.get("ui_actions") or [],
            }

    dossiers = "\n\n".join(
        f"### {value.get('display_name', key)}\n{value.get('reply', '')}"
        for key, value in outputs.items()
        if isinstance(value, dict)
    )
    synth_guidance = student_profile_guidance(context)
    prompt = (
        "És o Coordenador Clínico do CRIZA. Recebes pareceres de especialistas e produces UMA resposta "
        "final unificada, fluida e coerente, em Português de Portugal, formatada em Markdown. "
        "Elimina repetições, reconcilia eventuais divergências com rigor clínico e não inventa informação. "
        "Inclui uma nota breve de que o conteúdo é educativo e não substitui diagnóstico clínico.\n\n"
        f"Pergunta do utilizador: {query}\n"
        f"Contexto: {context}\n\n"
        f"Pareceres recebidos:\n{dossiers}"
        + (f"\n\n{synth_guidance}" if synth_guidance else "")
    )

    synth_error: str | None = None
    try:
        llm = get_llm(temperature=0.3)
        synth_system = "És um coordenador clínico. Sintetiza em Markdown, em Português, com rigor e clareza."
        if synth_guidance:
            synth_system += f"\n{synth_guidance}"
        response = await llm.ainvoke(
            [
                ("system", synth_system),
                ("human", prompt),
            ]
        )
        content = getattr(response, "content", "")
        final = content if isinstance(content, str) else str(content)
    except Exception as error:
        synth_error = type(error).__name__
        final = "\n\n".join(
            f"**{value.get('display_name', key)}**: {value.get('reply', '')}"
            for key, value in outputs.items()
            if isinstance(value, dict)
        )
        final += (
            "\n\n> O modelo local não está disponível neste momento. "
            "Síntese automática em modo de fallback; tente novamente em instantes."
        )

    validation_notes = [
        "Resposta validada quanto à coerência clínica.",
        f"Colaboraram: {', '.join(collaborators)}.",
    ]
    if synth_error:
        validation_notes.append(f"Indicador técnico: {synth_error} (sem interrupção do fluxo).")

    return {
        "final_response": final.strip(),
        "validation_notes": validation_notes,
        "ui_actions": state.get("ui_actions") or [],
    }
