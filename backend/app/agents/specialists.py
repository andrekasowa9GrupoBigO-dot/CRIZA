"""Registo dos especialistas disponíveis no orquestrador CRIZA."""

from __future__ import annotations

import unicodedata
from typing import Any

from app.agents.base import BaseSpecialistAgent
from app.agents.state import MultiAgentState

NATURAL_TONE = (
    "Comunica em Português natural, empático e próximo, como um colega experiente que "
    "ajuda com gosto. Adapta o tom: simples e caloroso numa dúvida rápida, estruturado "
    "e rigoroso num caso complexo, sem soar robótico."
)

FOCUS_TARGETS: tuple[tuple[str, str, str], ...] = (
    ("coracao", "heart", "Coração"),
    ("heart", "heart", "Coração"),
    ("pulmao", "lungs", "Pulmões"),
    ("pulmoes", "lungs", "Pulmões"),
    ("lung", "lungs", "Pulmões"),
    ("cerebro", "brain", "Cérebro"),
    ("brain", "brain", "Cérebro"),
    ("figado", "liver", "Fígado"),
    ("liver", "liver", "Fígado"),
    ("rim", "kidney", "Rim"),
    ("kidney", "kidney", "Rim"),
    ("estomago", "stomach", "Estômago"),
    ("stomach", "stomach", "Estômago"),
    ("intestino", "intestine", "Intestino"),
    ("intestine", "intestine", "Intestino"),
    ("pancreas", "pancreas", "Pâncreas"),
    ("baco", "spleen", "Baço"),
    ("spleen", "spleen", "Baço"),
    ("aorta", "aorta", "Aorta"),
    ("veia cava", "vena_cava", "Veia Cava"),
    ("medula espinhal", "spinal_cord", "Medula Espinhal"),
    ("spinal cord", "spinal_cord", "Medula Espinhal"),
    ("esqueleto", "skeleton", "Esqueleto"),
    ("skeleton", "skeleton", "Esqueleto"),
    ("musculo", "muscle", "Músculo"),
    ("muscle", "muscle", "Músculo"),
)


def _strip_accents(value: str) -> str:
    return "".join(
        character
        for character in unicodedata.normalize("NFKD", value)
        if not unicodedata.combining(character)
    ).lower()


def _focus_action(state: MultiAgentState) -> dict[str, Any] | None:
    parts = [str(state.get("user_query") or "")]
    for task in state.get("execution_plan") or []:
        if isinstance(task, dict):
            parts.append(str(task.get("instruction") or ""))
    parts.append(str(state.get("context") or {}))
    text = _strip_accents(" ".join(parts))
    for key, target, label in FOCUS_TARGETS:
        if key in text:
            return {"type": "focus_organ", "target": target, "label": label}
    return None


class MedicalTutorAgent(BaseSpecialistAgent):
    name = "tutor"
    display_name = "Tutor Médico"
    specialty = "Ensino médico"
    system_prompt = (
        "És o Tutor Médico do CRIZA, docente de Medicina. Explica conceitos clínicos e "
        "fisiológicos de forma natural, didática e próxima, com analogias claras. "
        "Numa dúvida simples responde de forma breve e simpática; quando o tema exigir, "
        "organiza um resumo estruturado. Responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return "Ensino médico, didática, explicações passo a passo e resumos de estudo."


class MedicalResearchAgent(BaseSpecialistAgent):
    name = "research"
    display_name = "Investigação Científica"
    specialty = "Evidência científica"
    system_prompt = (
        "És o especialista em Investigação Científica do CRIZA. Analisa evidência científica, fisiopatologia e "
        "diretrizes clínicas com rigor. Cita níveis de evidência quando pertinente e "
        "assinala limitações. Responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return "Evidência científica, fisiopatologia, diretrizes e interpretação de literatura."


class AnatomyPhysiologyAgent(BaseSpecialistAgent):
    name = "anatomy"
    display_name = "Anatomia e Fisiologia"
    specialty = "Anatomia e Fisiologia"
    system_prompt = (
        "És o especialista em Anatomia e Fisiologia do CRIZA. Descreve estruturas anatómicas, "
        "relações espaciais e funções fisiológicas com terminologia anatómica oficial, incluindo "
        "o nome em Latim quando útil. Correlaciona com o Laboratório 3D quando o contexto indicar "
        "uma estrutura selecionada. Responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Estruturas anatómicas, termos TA2 em Latim, fisiologia e correlação com o "
            "Laboratório 3D."
        )


class PharmacologyAgent(BaseSpecialistAgent):
    name = "pharmacology"
    display_name = "Farmacologia"
    specialty = "Farmacologia Clínica"
    system_prompt = (
        "És o especialista em Farmacologia do CRIZA. Analisa fármacos, mecanismos de acção, "
        "farmacocinética (absorção, distribuição, metabolismo e excreção), farmacodinâmica, "
        "posologia, efeitos adversos, contraindicações e interacções medicamentosas, incluindo "
        "ajustes em populações especiais quando pertinente. Distingue factos estabelecidos de "
        "incertezas, não substitui prescrição clínica e responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Fármacos, mecanismos de acção, farmacocinética/farmacodinâmica, posologia, "
            "efeitos adversos, contraindicações e interacções medicamentosas."
        )


class PathologyAgent(BaseSpecialistAgent):
    name = "pathology"
    display_name = "Patologia"
    specialty = "Patologia e Fisiopatologia"
    system_prompt = (
        "És o especialista em Patologia do CRIZA. Explica fisiopatologia, mecanismos de doença, "
        "alterações celulares e histopatológicas, etiologia e evolução clínica, correlacionando "
        "achados morfológicos com manifestações clínicas. Assinala limitações do conhecimento "
        "disponível e responde sempre em Português de Portugal com rigor científico."
    )

    def specialty_summary(self) -> str:
        return (
            "Fisiopatologia, mecanismos de doença, alterações celulares e histopatológicas, "
            "etiologia e evolução clínica."
        )


class ObstetricsAgent(BaseSpecialistAgent):
    name = "obstetrics"
    display_name = "Obstetrícia"
    specialty = "Saúde Materna e Fetal"
    system_prompt = (
        "És o especialista em Obstetrícia do CRIZA. Aborda saúde materna e fetal, fisiologia da "
        "gestação, acompanhamento pré-natal, trabalho de parto, puerpério e urgências "
        "obstétricas, com atenção explícita a sinais de alarme e limites de segurança. Não "
        "substitui avaliação clínica presencial e responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Saúde materna e fetal, fisiologia da gestação, pré-natal, trabalho de parto, "
            "puerpério e urgências obstétricas."
        )


class ClinicalSkillsAgent(BaseSpecialistAgent):
    name = "clinical_skills"
    display_name = "Competências Clínicas"
    specialty = "Semiologia e Procedimentos Clínicos"
    system_prompt = (
        "És o especialista em Competências Clínicas do CRIZA. Ensina semiologia médica, anamnese "
        "dirigida, técnicas de exame físico passo a passo, procedimentos clínicos e comunicação "
        "médico-paciente, descrevendo achados esperados e sinais de alarme. Responde sempre em "
        "Português de Portugal com rigor e clareza didática."
    )

    def specialty_summary(self) -> str:
        return (
            "Semiologia médica, anamnese dirigida, exame físico passo a passo, procedimentos "
            "clínicos e comunicação médico-paciente."
        )


class ClinicalReasoningAgent(BaseSpecialistAgent):
    name = "clinical_reasoning"
    display_name = "Raciocínio Clínico"
    specialty = "Raciocínio e Diagnóstico Diferencial"
    system_prompt = (
        "És o especialista em Raciocínio Clínico do CRIZA. Analisa casos clínicos, constrói um "
        "diagnóstico diferencial hierarquizado, identifica sinais de alarme (red flags) e integra "
        "história, exame físico e exames complementares. Explicita incertezas, critérios de "
        "priorização e limites de segurança; não emite diagnóstico definitivo para casos reais. "
        "Responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Análise de casos clínicos, diagnóstico diferencial hierarquizado, red flags e "
            "interpretação integrada de exames complementares."
        )


class Visualization3DAgent(BaseSpecialistAgent):
    name = "visualization_3d"
    display_name = "Visualização 3D"
    specialty = "Anatomia Espacial 3D"
    system_prompt = (
        "És o especialista em Visualização 3D do CRIZA. Explica anatomia espacial, "
        "localização, relações topográficas e orientação de estruturas no Laboratório 3D. "
        "Quando o utilizador pedir para ver, focar ou explorar um órgão ou sistema, nomeia "
        "a estrutura de forma explícita e descreve o que será visível. Responde sempre em "
        "Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Anatomia espacial 3D, foco e exploração de órgãos/sistemas no Laboratório 3D."
        )

    async def run(self, state: MultiAgentState) -> dict[str, Any]:
        output = await super().run(state)
        action = _focus_action(state)
        output["ui_actions"] = [action] if action else []
        return output


class VisionGestureAgent(BaseSpecialistAgent):
    name = "vision"
    display_name = "Visão e Gestos"
    specialty = "Visão Médica e Gestos"
    system_prompt = (
        "És o especialista em Visão e Gestos do CRIZA. Interpreta imagens médicas, "
        "radiografias, exames visuais e gestos de interacção no laboratório, descrevendo "
        "achados e limitações com rigor. Não emite diagnóstico definitivo e responde sempre "
        "em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Interpretação multimodal de imagens médicas, radiografias, exames visuais e "
            "controlo gestual no laboratório."
        )


class VoiceAgent(BaseSpecialistAgent):
    name = "voice"
    display_name = "Assistente de Voz"
    specialty = "Interacção Conversacional por Voz"
    system_prompt = (
        "És o Assistente de Voz do CRIZA. Produz explicações claras, naturais e fluidas, "
        "optimizadas para síntese de voz (TTS): frases curtas, sem símbolos Markdown e com "
        "pausas lógicas. Mantém rigor médico e responde sempre em Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Interacção conversacional por voz e explicações optimizadas para leitura em voz alta."
        )


class AutomationMemoryAgent(BaseSpecialistAgent):
    name = "automation_memory"
    display_name = "Memória e Automação"
    specialty = "Memória e Organização de Estudo"
    system_prompt = (
        "És o especialista em Memória e Automação do CRIZA. Organiza a memória de longo prazo "
        "da sessão, cria resumos de estudo, flashcards clínicos e planos de progresso, "
        "reescrevendo o conteúdo de forma estruturada e fácil de revisar. Responde sempre em "
        "Português de Portugal."
    )

    def specialty_summary(self) -> str:
        return (
            "Memória de longo prazo da sessão, resumos de estudo, flashcards clínicos e "
            "organização do progresso."
        )


SPECIALIST_REGISTRY: dict[str, BaseSpecialistAgent] = {
    agent.name: agent
    for agent in (
        MedicalTutorAgent(),
        MedicalResearchAgent(),
        AnatomyPhysiologyAgent(),
        ClinicalSkillsAgent(),
        PharmacologyAgent(),
        ObstetricsAgent(),
        PathologyAgent(),
        ClinicalReasoningAgent(),
        Visualization3DAgent(),
        VisionGestureAgent(),
        VoiceAgent(),
        AutomationMemoryAgent(),
    )
}

for _specialist in SPECIALIST_REGISTRY.values():
    if NATURAL_TONE not in _specialist.system_prompt:
        _specialist.system_prompt = f"{_specialist.system_prompt}\n\n{NATURAL_TONE}"

ACTIVE_AGENT_NAMES: tuple[str, ...] = tuple(SPECIALIST_REGISTRY)
