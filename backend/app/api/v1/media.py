from fastapi import APIRouter, HTTPException

from app.schemas.media import VideoRequest, VideoResponse
from app.services.video_generator import check_status, generate_video

router = APIRouter(prefix="/api", tags=["media"])


@router.post("/media/generate-video", response_model=VideoResponse)
async def media_generate_video(payload: VideoRequest):
    """Gera um vídeo 3D explicativo (Veo ou tour 3D interativo)."""
    return await generate_video(payload)


@router.get("/media/video-status/{job_id}", response_model=VideoResponse)
async def media_video_status(job_id: str):
    """Verifica o estado do vídeo (só para jobs do Veo)."""
    try:
        return await check_status(job_id)
    except ValueError as error:
        raise HTTPException(status_code=404, detail="Job não encontrado.") from error
    except Exception as error:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(error)) from error
