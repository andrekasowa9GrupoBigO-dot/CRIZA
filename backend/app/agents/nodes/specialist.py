"""Registo dos 12 agentes especializados do CRIZA e executor genérico.

Cada agente define a sua identidade, especialidade e palavras-chave de
encaminhamento. O executor usa o ModelGateway com um prompt de especialista,
mantendo a personalidade natural e didáctica do CRIZA.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from app.core.model_gateway import model_gateway


@dataclass(frozen=True)
class AgentProfile:
    id: str
    name: str
    specialty: str
    keywords: tuple[str, ...] = field(default_factory=tuple)
    default: bool = False


AGENT_PROFILES: tuple[AgentProfile, ...] = (
    AgentProfile(
        "master-agent",
        "Coordenador Clínico",
        "Orquestração clínica e encaminhamento inteligente",
        ("encaminhar", "orquestrar", "qual agente", "quem me pode ajudar", "organizar"),
    ),
    AgentProfile(
        "medical-tutor",
        "Tutor Médico",
        "Ensino médico, tutoria e explicação de conceitos",
        ("explica", "explicar", "conceito", "estudar", "tutor", "aprender", "como funciona", "o que é"),
        default=True,
    ),
    AgentProfile(
        "medical-research",
        "Investigação Científica",
        "Investigação científica, literatura e evidência",
        ("artigo", "estudo", "literatura", "evidência", "evidencia", "pesquisa", "pubmed", "ensaio", "revisão", "revisao", "meta-análise"),
    ),
    AgentProfile(
        "anatomy-physiology",
        "Anatomia e Fisiologia",
        "Anatomia, fisiologia e relações estruturais",
        ("anatomia", "anatómico", "anatomico", "fisiologia", "coração", "coracao", "cérebro", "cerebro", "pulmão", "pulmao", "fígado", "figado", "músculo", "musculo", "ósseo", "osseo"),
    ),
    AgentProfile(
        "pharmacology",
        "Farmacologia",
        "Farmacologia, mecanismos e interações medicamentosas",
        ("fármaco", "farmaco", "medicamento", "dose", "posologia", "interação", "interacao", "antibiótico", "antibiotico", "efeito adverso", "mecanismo de ação"),
    ),
    AgentProfile(
        "pathology",
        "Patologia",
        "Patologia, mecanismos de doença e histologia",
        ("patologia", "doença", "doenca", "lesão", "lesao", "inflamação", "inflamacao", "histologia", "neoplasia", "tumor", "degeneração"),
    ),
    AgentProfile(
        "clinical-reasoning",
        "Raciocínio Clínico",
        "Raciocínio clínico, diagnóstico diferencial educativo",
        ("diagnóstico", "diagnostico", "sintoma", "sintomas", "caso clínico", "caso clinico", "hipótese", "hipotese", "raciocínio", "raciocinio", "exame físico"),
    ),
    AgentProfile(
        "obstetrics-gynecology",
        "Obstetrícia",
        "Obstetrícia, ginecologia e saúde da mulher",
        ("gravidez", "gestação", "gestacao", "obstetrícia", "obstetricia", "ginecologia", "menstruação", "menstruacao", "parto", "pré-natal", "prenatal"),
    ),
    AgentProfile(
        "pediatrics",
        "Pediatria",
        "Pediatria, desenvolvimento e saúde infantil",
        ("pediatria", "criança", "crianca", "bebé", "bebe", "recém-nascido", "recem-nascido", "infantil", "vacinação infantil", "crescimento"),
    ),
    AgentProfile(
        "public-health",
        "Saúde Pública",
        "Saúde pública, epidemiologia e políticas de saúde",
        ("saúde pública", "saude publica", "epidemiologia", "vacinação", "vacinacao", "prevenção", "prevencao", "população", "populacao", "surto", "rastreio"),
    ),
    AgentProfile(
        "medical-ethics",
        "Ética Médica",
        "Ética médica, deontologia e consentimento",
        ("ética", "etica", "deontologia", "consentimento", "confidencialidade", "bioética", "bioetica", "autonomia", "beneficência"),
    ),
    AgentProfile(
        "scientific-writing",
        "Escrita Científica",
        "Escrita científica, metodologia e publicação",
        ("escrever artigo", "escrita científica", "escrita cientifica", "metodologia", "abstract", "resumo científico", "referências", "referencias", "publicar", "tese", "monografia"),
    ),
)

AGENT_BY_ID: dict[str, AgentProfile] = {profile.id: profile for profile in AGENT_PROFILES}
DEFAULT_AGENT = next(profile for profile in AGENT_PROFILES if profile.default)


def resolve_agent(agent_id: str | None, message: str) -> AgentProfile:
    """Resolve o agente a usar, respeitando a escolha explícita do utilizador."""
    if agent_id:
        profile = AGENT_BY_ID.get(agent_id.strip().lower())
        if profile:
            return profile

    normalized = message.lower()
    best: AgentProfile | None = None
    best_score = 0
    for profile in AGENT_PROFILES:
        if profile.id in {"master-agent", "medical-tutor"}:
            continue
        score = sum(1 for keyword in profile.keywords if keyword in normalized)
        if score > best_score:
            best = profile
            best_score = score
    return best or DEFAULT_AGENT


async def run_specialist(
    profile: AgentProfile,
    message: str,
    history: list[dict] | None = None,
    training: dict | None = None,
) -> dict:
    reply = await model_gateway.generate(
        message,
        history=history,
        agent_name=profile.name,
        agent_specialty=profile.specialty,
        training=training,
    )
    return {
        "reply": reply,
        "sources": [f"CRIZA — {profile.name}", profile.specialty],
    }
