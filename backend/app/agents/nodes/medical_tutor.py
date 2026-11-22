from app.core.model_gateway import model_gateway


async def run_medical_tutor(message: str, history: list[dict] | None = None) -> dict:
    reply = await model_gateway.generate(message, history=history, agent_name="Medical Tutor")
    return {
        "reply": reply,
        "sources": ["CRIZA — Medical Tutor", "Fontes científicas devem ser verificadas pelo agente em integrações futuras"],
    }
