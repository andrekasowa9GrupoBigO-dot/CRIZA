from __future__ import annotations

import json
import uuid
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

from app.core.config import settings
from app.core.voice_gateway import (
    voice_gateway,
    VoiceProviderNotConfigured,
    VoiceProviderError,
)

router = APIRouter(prefix="/api/voice", tags=["voice"])

VOICES_DIR = Path(__file__).resolve().parents[3] / "storage" / "voices"
VOICES_DIR.mkdir(parents=True, exist_ok=True)
PROFILES_FILE = VOICES_DIR / "profiles.json"


class SynthesizeRequest(BaseModel):
    text: str
    profile_id: str | None = None


def load_profiles() -> list[dict]:
    if not PROFILES_FILE.exists():
        return []
    try:
        data = json.loads(PROFILES_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def save_profiles(profiles: list[dict]) -> None:
    PROFILES_FILE.write_text(json.dumps(profiles, ensure_ascii=False, indent=2), encoding="utf-8")


@router.get("/status")
async def voice_status():
    provider = getattr(settings, "voice_clone_provider", "none")
    return {
        "web_speech": {"recognition": True, "speech_synthesis": True, "wake_word": True},
        "cloning": {
            "provider": provider,
            "configured": provider == "fish_audio" and bool(settings.fish_audio_api_key) or provider == "elevenlabs" and bool(settings.elevenlabs_api_key),
            "fallback": "browser_speech_synthesis",
        },
    }


@router.post("/clone-profile")
async def clone_profile(
    name: str = Form(...),
    consent_confirmed: bool = Form(...),
    audio_file: UploadFile | None = File(None),
    manual_voice_id: str | None = Form(None),
):
    if not consent_confirmed:
        raise HTTPException(status_code=400, detail="Consentimento explícito do titular da voz é obrigatório.")

    manual_voice_id = (manual_voice_id or "").strip() or None
    profile_id = str(uuid.uuid4())
    stored_name = None
    audio_bytes = None

    if manual_voice_id:
        provider = getattr(settings, "voice_clone_provider", "none")
        profile = {
            "id": profile_id,
            "name": name.strip(),
            "filename": None,
            "content_type": None,
            "bytes": 0,
            "consent_confirmed": True,
            "accent": "Angolan Portuguese",
            "provider": provider,
            "remote_voice_id": manual_voice_id,
            "status": "ready",
            "provider_message": "Voice ID manual registado diretamente.",
        }
    else:
        if audio_file is None:
            raise HTTPException(status_code=400, detail="Envie uma amostra de áudio ou forneça manual_voice_id.")

        filename = (audio_file.filename or "voice").lower()
        suffix = Path(filename).suffix
        if suffix not in {".wav", ".mp3", ".webm", ".ogg", ".m4a"}:
            raise HTTPException(status_code=400, detail="Formato inválido. Utilize WAV, MP3, WebM, OGG ou M4A.")

        audio_bytes = await audio_file.read()
        if len(audio_bytes) < 1024:
            raise HTTPException(status_code=400, detail="A amostra vocal é demasiado pequena.")

        stored_name = f"{profile_id}{suffix}"
        (VOICES_DIR / stored_name).write_bytes(audio_bytes)

        profile = {
            "id": profile_id,
            "name": name.strip(),
            "filename": stored_name,
            "content_type": audio_file.content_type,
            "bytes": len(audio_bytes),
            "consent_confirmed": True,
            "accent": "Angolan Portuguese",
            "provider": getattr(settings, "voice_clone_provider", "none"),
            "remote_voice_id": None,
            "status": "saved-local",
            "provider_message": None,
        }

        try:
            cloned = await voice_gateway.create_voice(name.strip(), audio_bytes, filename, audio_file.content_type)
            profile.update({"remote_voice_id": cloned.remote_voice_id, "provider": cloned.provider, "status": "ready", "provider_message": "Perfil criado pelo provedor externo."})
        except VoiceProviderNotConfigured:
            profile["status"] = "awaiting-provider-key"
            profile["provider_message"] = "VOICE_PROVIDER_NOT_CONFIGURED: configure a chave ElevenLabs ou Fish Audio."
        except VoiceProviderError as error:
            profile["status"] = "external-registration-error"
            profile["provider_message"] = error.provider_message
            profile["provider_status_code"] = error.status_code
        except Exception as error:
            profile["status"] = "external-registration-error"
            profile["provider_message"] = str(error)

    profiles = load_profiles()
    profiles.append(profile)
    save_profiles(profiles)

    return JSONResponse(status_code=201, content={"profile": profile, "fallback": "browser_speech_synthesis"})


@router.get("/profiles")
async def voice_profiles():
    profiles = load_profiles()
    return {"profiles": [{key: value for key, value in profile.items() if key != "filename"} for profile in profiles]}


@router.post("/transcribe")
async def transcribe_audio(audio: UploadFile = File(...)):
    data = await audio.read()
    return {"status": "accepted", "filename": audio.filename, "bytes_received": len(data), "transcript": "", "engine": "whisper", "implemented": False}


@router.post("/synthesize")
async def synthesize_voice(payload: SynthesizeRequest):
    profile = next((item for item in load_profiles() if item["id"] == payload.profile_id), None)
    if not profile:
        raise HTTPException(status_code=404, detail="Perfil de voz não encontrado.")

    remote_voice_id = profile.get("remote_voice_id")
    provider = profile.get("provider")
    if not remote_voice_id:
        raise HTTPException(status_code=503, detail={"code": "VOICE_PROVIDER_NOT_CONFIGURED", "message": "Nenhum provedor de clonagem está configurado."})

    try:
        audio_bytes = await voice_gateway.synthesize_speech(payload.text, remote_voice_id, provider)
        return Response(content=audio_bytes, media_type="audio/mpeg")
    except VoiceProviderNotConfigured:
        raise HTTPException(status_code=503, detail={"code": "VOICE_PROVIDER_NOT_CONFIGURED", "message": "Nenhum provedor de clonagem está configurado."})


@router.delete("/profiles/{profile_id}")
async def delete_profile(profile_id: str):
    profiles = load_profiles()
    profile = next((p for p in profiles if p["id"] == profile_id), None)
    if not profile:
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")

    try:
        if profile.get("remote_voice_id"):
            await voice_gateway.delete_voice(profile["remote_voice_id"], profile["provider"])
        profiles.remove(profile)
        save_profiles(profiles)
        return JSONResponse(status_code=204, content={"detail": "Perfil excluído com sucesso."})
    except VoiceProviderError as e:
        raise HTTPException(status_code=500, detail=f"Erro ao excluir o perfil no provedor de voz: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro ao excluir o perfil: {str(e)}")
