from app.core.model_gateway import model_gateway


async def run_anatomy_physiology(message: str, history: list[dict] | None = None) -> dict:
    reply = await model_gateway.generate(
        message,
        history=history,
        agent_name="Anatomia e Fisiologia",
        raise_on_failure=True,
    )
    return {
        "reply": reply,
        "sources": ["CRIZA — Anatomical and Physiological Reference", "Atlas anatómico científico — integração bibliográfica pendente"],
    }
