from fastapi import APIRouter

from app.schemas.agent import Agent

router = APIRouter(prefix="/api", tags=["agents"])

AGENTS = [
    ("master-agent", "Coordenador Clínico", "Orquestração", "Encaminha intenções para os agentes especializados.", "active", True),
    ("medical-tutor", "Tutor Médico", "Ensino médico", "Apoia estudo clínico e explicação de conceitos.", "active", True),
    ("medical-research", "Investigação Científica", "Investigação científica", "Pesquisa e síntese de literatura médica.", "active", True),
    ("anatomy-physiology", "Anatomia e Fisiologia", "Anatomia e fisiologia", "Modelos anatómicos e fisiológicos 3D.", "active", True),
    ("clinical-diagnosis", "Diagnóstico Clínico", "Diagnóstico clínico", "Organização de raciocínio clínico educativo.", "planned", False),
    ("radiology", "Assistente de Radiologia", "Radiologia", "Análise educativa de modalidades de imagem.", "planned", False),
    ("pharmacology", "Especialista em Farmacologia", "Farmacologia", "Mecanismos, interações e princípios farmacológicos.", "planned", False),
    ("nursing", "Mentor de Enfermagem", "Enfermagem", "Apoio educativo a práticas de enfermagem.", "planned", False),
    ("genetics", "Especialista em Genética", "Genética médica", "Conceitos hereditários e variantes genéticas.", "planned", False),
    ("emergency", "Medicina de Emergência", "Medicina de emergência", "Priorização clínica educativa em situações agudas.", "planned", False),
    ("surgery", "Assistente de Cirurgia", "Cirurgia", "Apoio a anatomia e preparação cirúrgica.", "planned", False),
    ("public-health", "Analista de Saúde Pública", "Saúde pública", "Epidemiologia, vigilância e políticas de saúde.", "planned", False),
]


@router.get("/agents", response_model=list[Agent])
async def get_agents():
    return [Agent(id=item[0], name=item[1], specialty=item[2], description=item[3], status=item[4], mvp=item[5]) for item in AGENTS]
