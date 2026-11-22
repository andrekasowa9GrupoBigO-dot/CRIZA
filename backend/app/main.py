from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.__init__ import routers
from app.core.config import settings


app = FastAPI(
    title="CRIZA API",
    description="Ecossistema inteligente multimodal para Medicina e Ciências da Saúde.",
    version=settings.app_version,
)

print(
    "[CRIZA CONFIG] "
    f"AI_PROVIDER={settings.ai_provider} | "
    f"GEMINI_API_KEY={'loaded' if settings.gemini_api_key else 'missing'} | "
    f"VOICE_CLONE_PROVIDER={settings.voice_clone_provider}"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in routers:
    app.include_router(router)


@app.get("/", tags=["root"])
async def root():
    return {"name": settings.app_name, "status": "operational", "docs": "/docs"}
