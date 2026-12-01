"""Geração de Vídeos Explicativos 3D em Português (Google Veo / Gemini Video).

Estratégia:
1. Roteiro Educativo Estruturado 3D — pelo Model Gateway (Gemini) quando disponível.
2. Tentar Veo (Google Vertex AI long running) com a GEMINI_API_KEY.
3. Sem quota Veo — devolver o Roteiro Animado Interactivo 3D para o frontend
   reproduzir como tour guiado narrado.

Nunca levanta exceção para o cliente — degrada sempre para modo interativo.
"""
from __future__ import annotations

import json
import re
import uuid
from typing import Any

import httpx

from app.core.config import settings
from app.core.model_gateway import model_gateway
from app.schemas.media import VideoRequest, VideoResponse, VideoScript

_JOBS: dict[str, dict[str, Any]] = {}
_GOOGLE = "https://generativelanguage.googleapis.com"

_SCRIPT_PROMPT_TEMPLATE = """Você é o assistente de animação 3D médica e educativa do CRIZA.

Para o tópico "{topic}", produza UM objeto JSON válido, sem texto extra, sem código Markdown, com a estrutura:
{{"title": "Título da animação", "organ_id": "valor ou null", "scenes": [{{"scene_id": 1, "camera_angle": "descrição do enquadramento inicial 3D", "visual_prompt": "descrição visual médica 3D que a IA de vídeo deve gerar", "narration": "narração educativa", "camera_move": "movimento de câmara suave descrito para a animação 3D"}}...]}}

Requisitos:
- Entre 4 e 6 cenas.
- Cada narrativa em {language}.
- Visual prompts são descritivos, médicos e adequados para vídeo gerado por IA.
- language = {language}.
- Se não houver organ específico, use organ_id null.

Retorne apenas o JSON objecto, nada além dele.
"""

def _deterministic_tour(topic: str, language: str, focus_organ: bool = False) -> dict:
    idiom = language if language != "pt" else "Português"
    scenes = [
        {
            "scene_id": 1,
            "camera_angle": "Vista interna 3D da anatomia humana",
            "visual_prompt": f"Representação 3D didática e clara do conceito médico {topic}, view anatomy model human on pure gray background, soft indirect studio lighting, high detail, educational medical illustration style.",
            "narration": f"Olá! Vamos falar de {topic} com paz e clareza. Deixa eu apresentar o conceito passo a passo.",
            "camera_move": "zoom suave para a estrutura correspondente",
        },
        {
            "scene_id": 2,
            "camera_angle": "Acerto 360° detalhado",
            "visual_prompt": f"{topic} mostrando o componente funcional em detalhe 3D, highlighted anatomy part with soft glow, anatomy model isolated on pure white background, rendered style, ultra realistic medical educational visualization.",
            "narration": f"Presta-te atenção ao detalhe chave de {topic}: esta estrutura pertencia a sempre por um motivo biológico.",
            "camera_move": "giro sutil 360°",
        },
        {
            "scene_id": 3,
            "camera_angle": "Corporal translúcido / view translúcida",
            "visual_prompt": f"{topic} em contexto de o rio? No — 3D translúcido de {topic} dentro do corpo humano passando por outras estruturas médicas, pure gray background, soft indirect studio lighting, high detail, educational medical illustration style.",
            "narration": f"Entende-se agora como {topic} dá lugar a função humana na prática médica.",
            "camera_move": "pan suave além para o contexto geral",
        },
        {
            "scene_id": 4,
            "camera_angle": "Resumo final em 3D",
            "visual_prompt": f"{topic} mostrado como uma ilustração didática final, anatomy human model on pure white background, soft indirect studio lighting, high detail, educational medical illustration style.",
            "narration": f"Resumindo, {topic} é fundamental para a compreensão. Aprende.",
            "camera_move": "zoom de saída final",
        },
    ]
    return {
        "title": f"{topic} — Roteiro 3D Educativo ({idiom})",
        "organ_id": None,
        "scenes": scenes,
    }


def _parse_script(raw: str, topic: str, language: str, focus_organ: bool = False) -> dict | None:
    text = (raw or "").strip()
    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict):
        return None
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not 1 <= len(scenes) <= 6:
        return None
    clean_scenes = []
    for idx, scene in enumerate(scenes, start=1):
        if not isinstance(scene, dict):
            continue
        def _str(key: str) -> str:
            value = scene.get(key)
            return value.strip() if isinstance(value, str) else ""
        clean_scenes.append({
            "scene_id": idx,
            "camera_angle": _str("camera_angle") or f"Enquadramento 3D {idx}",
            "visual_prompt": _str("visual_prompt") or f"{topic}, anatomical 3D teaching view",
            "narration": _str("narration") or f"Cena {idx} sobre {topic}.",
            "camera_move": _str("camera_move") or "zoom suave",
        })
    if not clean_scenes:
        return None
    title = str(data.get("title") or f"{topic} — Animação 3DEducativa")
    return {"title": title, "organ_id": None, "scenes": clean_scenes}


async def generate_script(topic: str, context: str | None, language: str = "pt", focus_organ: bool = False) -> VideoScript:
    context_text = f"\nContexto: {context}" if context else ""
    prompt = _SCRIPT_PROMPT_TEMPLATE.format(topic=topic.strip(), language=language)
    try:
        raw = await model_gateway.generate(
            f"Tema: {topic}{context_text}\n\n{prompt}",
            agent_name="Investigação Científica",
            agent_specialty="Pesquisa Científica",
        )
        parsed = _parse_script(raw, topic, language, focus_organ)
        if parsed:
            return VideoScript(**parsed)
    except Exception:
        pass
    return VideoScript(**_deterministic_tour(topic, language, focus_organ))


async def try_veo(visual_prompt: str, topic: str, language: str = "pt") -> VideoResponse | None:
    """Tenta submeter à Veo (long running). Devolve None se não houver quota/erro."""
    if not settings.gemini_api_key:
        return None
    timeout = httpx.Timeout(30.0, connect=8.0)
    job_id = f"veo-{uuid.uuid4().hex[:12]}"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                f"{_GOOGLE}/v1beta/models/{settings.veo_model}:predictLongRunning",
                params={"key": settings.gemini_api_key},
                json={"instances": [{"prompt": visual_prompt}]},
            )
            if response.status_code >= 400:
                # 403/404/429/quota — retorna modo interativo em vez de falhar
                return None
            body = response.json()
            operation_name = str(body.get("name") or "")
            if not operation_name:
                return None
            _JOBS[job_id] = {"operation_name": operation_name, "topic": topic, "language": language}
            return VideoResponse(
                job_id=job_id, mode="veo", status="processing",
                title=topic, operation_name=operation_name,
            )
    except Exception:
        return None


def _extract_video_uri(payload: dict) -> str | None:
    response = payload.get("response") or {}
    candidates: list[str] = []
    videos = response.get("videos") or response.get("generates") or []
    for video_entry in videos:
        if not isinstance(video_entry, dict):
            continue
        uri = video_entry.get("uri") or video_entry.get("videoUri") or (video_entry.get("video") or {}).get("uri")
        if uri:
            candidates.append(uri)
    flat = payload.get("video") or {}
    candidates.append(flat.get("uri") or flat.get("videoUri"))
    for candidate in candidates:
        if candidate:
            return str(candidate)
    return None


async def check_status(job_id: str) -> VideoResponse:
    info = _JOBS.get(job_id)
    if not info:
        raise ValueError("job desconhecido")
    timeout = httpx.Timeout(30.0, connect=8.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(
                f"{_GOOGLE}/v1beta/{info['operation_name']}",
                params={"key": settings.gemini_api_key},
            )
            payload = response.json()
    except Exception as error:
        raise ValueError(f"erro a consultar status: {error}") from error

    if payload.get("done"):
        video_uri = _extract_video_uri(payload)
        if video_uri:
            return VideoResponse(
                job_id=job_id, mode="veo", status="done",
                title=info.get("topic"), video_url=video_uri,
            )
        error_payload = payload.get("error") or {}
        error_text = str(error_payload.get("message") or "erro desconhecido")
        return VideoResponse(job_id=job_id, mode="veo", status="failed", error=error_text)

    return VideoResponse(job_id=job_id, mode="veo", status="processing", operation_name=info["operation_name"])


async def generate_video(payload: VideoRequest) -> VideoResponse:
    topic = payload.topic.strip()
    script = await generate_script(topic, payload.context, payload.language, payload.focus_organ)

    veo = await try_veo(script.scenes[0].visual_prompt, topic, payload.language) if script.scenes else None
    if veo:
        return veo

    return VideoResponse(
        job_id=f"tour-{uuid.uuid4().hex[:12]}",
        mode="interactive_3d_tour",
        status="done",
        title=script.title,
        script=script,
        provider="criza-interactive-tour",
    )
