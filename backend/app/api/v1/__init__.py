from app.api.v1.auth import router as auth_router
from app.api.v1.health import router as health_router
from app.api.v1.agents import router as agents_router
from app.api.v1.chat import router as chat_router
from app.api.v1.ws import router as ws_router
from app.api.v1.voice import router as voice_router
from app.api.v1.knowledge import router as knowledge_router

routers = (
    auth_router,
    health_router,
    agents_router,
    chat_router,
    ws_router,
    voice_router,
    knowledge_router,
)
