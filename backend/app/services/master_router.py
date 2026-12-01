from app.core.model_gateway import model_gateway


MEDICAL_TERMS = {
    "anatomia", "anatomia", "coração", "cerebro", "cérebro", "respiração",
    "farmacologia", "investigação", "diagnóstico", "clínica", "pulmão", "fígado",
}


class MasterRouter:
    async def route_message(self, message: str) -> tuple[str, str]:
        normalized = message.lower()
        if any(term in normalized for term in MEDICAL_TERMS):
            agent = "Tutor Médico"
        else:
            agent = "Coordenador Clínico"

        response = await model_gateway.generate(message)
        return agent, response


master_router = MasterRouter()
