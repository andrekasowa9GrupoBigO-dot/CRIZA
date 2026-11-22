from fastapi import APIRouter

from app.schemas.agent import Agent

router = APIRouter(prefix="/api", tags=["agents"])

AGENTS = [
    ("master-agent", "Master Agent", "Orquestração", "Encaminha intenções para os agentes especializados.", "active", True),
    ("medical-tutor", "Medical Tutor", "Ensino médico", "Apoia estudo clínico e explicação de conceitos.", "active", True),
    ("medical-research", "Medical Research", "Investigação científica", "Pesquisa e síntese de literatura médica.", "active", True),
    ("anatomy-physiology", "Anatomy & Physiology", "Anatomia e fisiologia", "Modelos anatómicos e fisiológicos 3D.", "active", True),
    ("clinical-diagnosis", "Clinical Diagnosis", "Diagnóstico clínico", "Organização de raciocínio clínico educativo.", "planned", False),
    ("radiology", "Radiology Assistant", "Radiologia", "Análise educativa de modalidades de imagem.", "planned", False),
    ("pharmacology", "Pharmacology Expert", "Farmacologia", "Mecanismos, interações e princípios farmacológicos.", "planned", False),
    ("nursing", "Nursing Mentor", "Enfermagem", "Apoio educativo a práticas de enfermagem.", "planned", False),
    ("genetics", "Genetics Specialist", "Genética médica", "Conceitos hereditários e variantes genéticas.", "planned", False),
    ("emergency", "Emergency Medicine", "Medicina de emergência", "Priorização clínica educativa em situações agudas.", "planned", False),
    ("surgery", "Surgery Assistant", "Cirurgia", "Apoio a anatomia e preparação cirúrgica.", "planned", False),
    ("public-health", "Public Health Analyst", "Saúde pública", "Epidemiologia, vigilância e políticas de saúde.", "planned", False),
]


@router.get("/agents", response_model=list[Agent])
async def get_agents():
    return [Agent(id=item[0], name=item[1], specialty=item[2], description=item[3], status=item[4], mvp=item[5]) for item in AGENTS]
