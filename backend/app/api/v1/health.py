from fastapi import APIRouter

from app.core.config import settings
from app.core.model_gateway import model_gateway

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
async def health():
    model = await model_gateway.health_check()
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
        "model": model,
    }
