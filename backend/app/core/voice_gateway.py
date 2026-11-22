from __future__ import annotations

import json
import logging
from dataclasses import dataclass

import httpx

logger = logging.getLogger("criza.voice_gateway")

from app.core.config import settings


class VoiceProviderNotConfigured(Exception):
    pass


@dataclass
class ClonedVoice:
    remote_voice_id: str
    provider: str


class VoiceProviderError(RuntimeError):
    def __init__(self, provider: str, status_code: int, provider_message: str):
        super().__init__(provider_message)
        self.provider = provider
        self.status_code = status_code
        self.provider_message = provider_message


class VoiceGateway:
    async def create_voice(self, name: str, audio_bytes: bytes, filename: str, content_type: str | None) -> ClonedVoice:
        provider = getattr(settings, "voice_clone_provider", "none")
        if provider == "fish_audio" and settings.fish_audio_api_key:
            return await self._create_fish(name, audio_bytes, filename, content_type)
        if provider == "elevenlabs" and settings.elevenlabs_api_key:
            return await self._create_elevenlabs(name, audio_bytes, filename, content_type)
        raise VoiceProviderNotConfigured("VOICE_PROVIDER_NOT_CONFIGURED")

    async def _create_fish(self, name: str, audio_bytes: bytes, filename: str, content_type: str | None) -> ClonedVoice:
        url = f"{settings.fish_api_url.rstrip('/')}/model"
        headers = {"Authorization": f"Bearer {settings.fish_audio_api_key}"}
        files = {"voices": (filename, audio_bytes, content_type or "audio/mpeg")}
        data = {"title": name, "description": "CRIZA authorized voice clone", "visibility": "private", "type": "tts"}
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(url, headers=headers, data=data, files=files)
            try:
                response.raise_for_status()
            except httpx.HTTPStatusError as e:
                provider_message = e.response.text.strip() or f"Fish Audio HTTP {e.response.status_code}"
                logger.error("CRIZA Fish Audio voice creation failed (%s): %s", e.response.status_code, provider_message)
                raise VoiceProviderError("fish_audio", e.response.status_code, provider_message) from e
            payload = response.json()
        remote_id = payload.get("id") or payload.get("_id") or payload.get("model_id")
        if not remote_id:
            raise RuntimeError("Fish Audio did not return a voice/model id")
        return ClonedVoice(str(remote_id), "fish_audio")

    async def _create_elevenlabs(self, name: str, audio_bytes: bytes, filename: str, content_type: str | None) -> ClonedVoice:
        base_url = settings.elevenlabs_api_url
        if "://" not in base_url:
            base_url = "https://api.elevenlabs.io/v1"
        url = f"{base_url.rstrip('/')}/voices/add"
        headers = {"xi-api-key": settings.elevenlabs_api_key}
        files = {"files": (filename, audio_bytes, content_type or "audio/mpeg")}
        data = {"name": name}
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(url, headers=headers, data=data, files=files)
            try:
                response.raise_for_status()
            except httpx.HTTPStatusError as e:
                provider_message = e.response.text.strip() or f"ElevenLabs HTTP {e.response.status_code}"
                logger.error("CRIZA ElevenLabs voice creation failed (%s): %s", e.response.status_code, provider_message)
                raise VoiceProviderError("elevenlabs", e.response.status_code, provider_message) from e
            payload = response.json()
        remote_id = payload.get("voice_id") or payload.get("id")
        if not remote_id:
            raise RuntimeError("ElevenLabs did not return a voice id")
        return ClonedVoice(str(remote_id), "elevenlabs")

    async def synthesize_speech(self, text: str, remote_voice_id: str, provider: str) -> bytes:
        if provider == "fish_audio" and settings.fish_audio_api_key:
            return await self._fish_synthesize(text, remote_voice_id)
        if provider == "elevenlabs" and settings.elevenlabs_api_key:
            return await self._elevenlabs_synthesize(text, remote_voice_id)
        raise VoiceProviderNotConfigured("VOICE_PROVIDER_NOT_CONFIGURED")

    async def _fish_synthesize(self, text: str, voice_id: str) -> bytes:
        url = f"{settings.fish_api_url.rstrip('/')}/tts"
        headers = {"Authorization": f"Bearer {settings.fish_audio_api_key}", "Content-Type": "application/json"}
        payload = {"text": text, "reference_id": voice_id, "format": "mp3", "language": "pt"}
        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.post(url, headers=headers, content=json.dumps(payload))
            response.raise_for_status()
            return response.content

    async def _elevenlabs_synthesize(self, text: str, voice_id: str) -> bytes:
        base_url = settings.elevenlabs_api_url
        if "://" not in base_url:
            base_url = "https://api.elevenlabs.io/v1"
        url = f"{base_url.rstrip('/')}/text-to-speech/{voice_id}"
        headers = {"xi-api-key": settings.elevenlabs_api_key, "Accept": "audio/mpeg", "Content-Type": "application/json"}
        payload = {"text": text, "model_id": "eleven_multilingual_v2", "voice_settings": {"stability": 0.55, "similarity_boost": 0.75}}
        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.post(url, headers=headers, content=json.dumps(payload))
            if not response.is_success:
                message = response.text.strip() or f"ElevenLabs HTTP {response.status_code}"
                logger.error("CRIZA ElevenLabs synthesis failed (%s): %s", response.status_code, message)
                raise VoiceProviderError("elevenlabs", response.status_code, message)
            return response.content

    async def delete_voice(self, remote_voice_id: str, provider: str) -> None:
        if provider == "elevenlabs" and settings.elevenlabs_api_key:
            base_url = settings.elevenlabs_api_url
            if "://" not in base_url:
                base_url = "https://api.elevenlabs.io/v1"
            url = f"{base_url.rstrip('/')}/voices/{remote_voice_id}"
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.delete(url, headers={"xi-api-key": settings.elevenlabs_api_key})
                if not response.is_success:
                    message = response.text.strip() or f"ElevenLabs HTTP {response.status_code}"
                    logger.error("CRIZA ElevenLabs voice deletion failed (%s): %s", response.status_code, message)
                    raise VoiceProviderError("elevenlabs", response.status_code, message)
            return

        if provider == "fish_audio" and settings.fish_audio_api_key:
            base_url = settings.fish_api_url.rstrip('/')
            url = f"{base_url}/model/{remote_voice_id}"
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.delete(url, headers={"Authorization": f"Bearer {settings.fish_audio_api_key}"})
                if not response.is_success:
                    message = response.text.strip() or f"Fish Audio HTTP {response.status_code}"
                    logger.error("CRIZA Fish Audio voice deletion failed (%s): %s", response.status_code, message)
                    raise VoiceProviderError("fish_audio", response.status_code, message)


voice_gateway = VoiceGateway()
