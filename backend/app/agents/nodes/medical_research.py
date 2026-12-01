from app.core.model_gateway import model_gateway


async def run_medical_research(message: str, history: list[dict] | None = None) -> dict:
    reply = await model_gateway.generate(
        message,
        history=history,
        agent_name="Investigação Científica",
        raise_on_failure=True,
    )
    return {
        "reply": reply,
        "sources": ["PubMed / Evidence review", "CRIZA — Research Query Framework"],
    }
