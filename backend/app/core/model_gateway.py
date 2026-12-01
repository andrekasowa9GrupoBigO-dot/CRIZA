from __future__ import annotations

import logging
from datetime import datetime, timezone
from time import monotonic

import httpx

from app.core.config import settings
from app.core.llm import (
    GeminiUnavailableError,
    describe_llm_failure,
    gemini_model_chain,
    note_model_failure,
    note_model_success,
)


logger = logging.getLogger("criza.model_gateway")
FALLBACK_DISCLAIMER = "Este resumo é educativo e não substitui avaliação clínica presencial."

GEMINI_ATTEMPT_TIMEOUT = 25.0
GEMINI_TOTAL_TIMEOUT = 60.0
# Modelos que não servem para chat de texto (imagem, áudio, embeddings, etc.).
GEMINI_CHAT_EXCLUDES = (
    "image",
    "tts",
    "audio",
    "embed",
    "lyria",
    "robotics",
    "computer-use",
    "transcribe",
    "nano-banana",
    "deep-research",
    "antigravity",
    "gemma",
)
# Famílias retiradas para novas chaves/projetos.
GEMINI_RETIRED_PREFIXES = ("gemini-1.5", "gemini-2.0", "gemini-2.5")


def _is_chat_candidate(name: str) -> bool:
    lowered = name.lower()
    if any(hint in lowered for hint in GEMINI_CHAT_EXCLUDES):
        return False
    return not any(lowered.startswith(prefix) for prefix in GEMINI_RETIRED_PREFIXES)


class ModelGateway:
    def __init__(self) -> None:
        self.provider = settings.ai_provider.lower()
        self._gemini_model_cache: str | None = None
        self._gemini_discovery: list[str] | None = None
        self.last_error: dict | None = None
        self.last_success_model: str | None = None

    def _resolve_provider(self) -> str:
        configured = (settings.ai_provider or self.provider or "auto").strip().lower()
        if configured != "auto":
            return configured
        if settings.gemini_api_key:
            return "gemini"
        if settings.groq_api_key:
            return "groq"
        if settings.openai_api_key:
            return "openai"
        return "fallback"

    async def _discover_gemini_models(self, client: httpx.AsyncClient) -> list[str]:
        """Lista modelos de chat válidos, excluindo famílias retiradas e não-textuais."""
        if self._gemini_discovery is not None:
            return list(self._gemini_discovery)

        url = "https://generativelanguage.googleapis.com/v1beta/models"
        discovered: list[str] = []
        try:
            response = await client.get(
                url, params={"key": settings.gemini_api_key, "pageSize": 1000}
            )
            response.raise_for_status()
            for model in response.json().get("models", []):
                name = str(model.get("name", "")).removeprefix("models/")
                methods = model.get("supportedGenerationMethods", [])
                if "generateContent" in methods and _is_chat_candidate(name):
                    discovered.append(name)
        except Exception as error:
            logger.error("CRIZA Gemini model discovery failed: %s", error)

        # Prefere o alias "latest" e depois os modelos flash mais recentes.
        discovered.sort(
            key=lambda name: (
                0 if name == "gemini-flash-latest" else 1,
                0 if "flash" in name else 1,
            )
        )
        self._gemini_discovery = discovered[:8]
        if self._gemini_discovery:
            logger.info("CRIZA discovered Gemini models: %s", self._gemini_discovery)
        return list(self._gemini_discovery)

    def _record_failure(self, failures: list[str]) -> None:
        self.last_error = {
            "failures": failures,
            "at": datetime.now(timezone.utc).isoformat(),
        }

    async def generate(
        self,
        message: str,
        history: list[dict] | None = None,
        agent_name: str = "Tutor Médico",
        raise_on_failure: bool = False,
    ) -> str:
        provider = self._resolve_provider()
        system_prompt = (
            "És o CRIZA, mentor inteligente de Medicina em Português. Conversa de forma natural, calorosa e clara. "
            "Distingue factos conhecidos de incertezas, evita listas excessivas e faz uma pergunta breve de acompanhamento quando útil. "
            "Inclui uma nota clínica breve apenas quando relevante. "
            f"A tua especialidade nesta resposta é {agent_name}."
        )

        if provider == "gemini" and settings.gemini_api_key:
            return await self._generate_gemini(
                system_prompt, message, history, agent_name, raise_on_failure
            )
        if provider in {"openai", "groq"}:
            api_key = settings.groq_api_key if provider == "groq" else settings.openai_api_key
            if api_key:
                try:
                    return await self._generate_openai_compatible(provider, system_prompt, message, history)
                except Exception as error:
                    logger.error("CRIZA provider %s failed: %s", provider, error)
                    return "Não consegui contactar o modelo configurado neste momento."
        if provider == "ollama":
            try:
                return await self._generate_ollama(system_prompt, message, history)
            except Exception as error:
                logger.error("CRIZA Ollama failed: %s", error)
                return "Não consegui contactar o Ollama local. Verifique se está em execução e configurado."

        return self._generate_dynamic_fallback(message, agent_name)

    async def _generate_gemini(
        self,
        system_prompt: str,
        message: str,
        history: list[dict] | None,
        agent_name: str = "Tutor Médico",
        raise_on_failure: bool = False,
    ) -> str:
        contents = []
        for item in history or []:
            role = "model" if item.get("role") == "assistant" else "user"
            contents.append({"role": role, "parts": [{"text": str(item.get("content", ""))}]})
        contents.append({"role": "user", "parts": [{"text": message}]})

        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.72,
                "topP": 0.92,
                "maxOutputTokens": settings.gemini_max_output_tokens,
                "thinkingConfig": {"thinkingBudget": settings.gemini_thinking_budget},
            },
        }

        chain = gemini_model_chain(settings.gemini_model)
        candidates = list(dict.fromkeys(
            ([self._gemini_model_cache] if self._gemini_model_cache else []) + chain
        ))
        failures: list[str] = []
        discovered = False
        deadline = monotonic() + float(
            settings.gemini_total_timeout or GEMINI_TOTAL_TIMEOUT
        )

        async with httpx.AsyncClient(timeout=GEMINI_ATTEMPT_TIMEOUT) as client:
            index = 0
            while index < len(candidates):
                model = candidates[index]
                index += 1
                if monotonic() >= deadline:
                    failures.append("orçamento de tempo esgotado")
                    break
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                try:
                    response = await client.post(
                        url, params={"key": settings.gemini_api_key}, json=payload
                    )
                    if response.status_code == 404:
                        failures.append(f"{model}: modelo indisponível (404)")
                        note_model_failure(model, 404)
                        logger.warning("CRIZA Gemini model %s unavailable (404)", model)
                        if not discovered:
                            discovered = True
                            for extra in await self._discover_gemini_models(client):
                                if extra not in candidates:
                                    candidates.append(extra)
                        continue
                    if response.status_code == 429:
                        failures.append(f"{model}: quota/limite (429)")
                        note_model_failure(model, 429)
                        logger.warning("CRIZA Gemini quota exhausted for %s (429)", model)
                        continue
                    if response.status_code >= 400:
                        failures.append(f"{model}: HTTP {response.status_code}")
                        note_model_failure(model)
                        logger.error(
                            "CRIZA Gemini HTTP %s: %s", response.status_code, response.text[:300]
                        )
                        continue
                    data = response.json()
                    for candidate in data.get("candidates") or []:
                        for part in candidate.get("content", {}).get("parts", []):
                            text = str(part.get("text", "")).strip()
                            if text:
                                self._gemini_model_cache = model
                                self.last_success_model = model
                                self.last_error = None
                                note_model_success(model)
                                return text
                    failures.append(f"{model}: resposta vazia")
                    logger.warning(
                        "CRIZA Gemini model %s returned no text (finishReason=%s)",
                        model,
                        (data.get("candidates") or [{}])[0].get("finishReason"),
                    )
                except httpx.HTTPError as error:
                    failures.append(f"{model}: {type(error).__name__}")
                    logger.error("CRIZA Gemini network error: %s", error)

        self._record_failure(failures)
        detail = describe_llm_failure(GeminiUnavailableError("; ".join(failures[-6:])))
        logger.error("CRIZA Gemini indisponível. Tentados: %s | %s", candidates, failures)
        if raise_on_failure:
            raise GeminiUnavailableError(detail)
        return self._generate_dynamic_fallback(message, agent_name)

    async def generate_with_image(self, prompt: str, image_base64: str, mime_type: str, system_instruction: str) -> str:
        payload = {
            "systemInstruction": {"parts": [{"text": system_instruction}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}, {"inlineData": {"mimeType": mime_type, "data": image_base64}}]}],
            "generationConfig": {"temperature": 0.55, "topP": 0.9, "maxOutputTokens": 1200},
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            candidates = gemini_model_chain(settings.gemini_model)
            for model in list(candidates):
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                try:
                    response = await client.post(url, params={"key": settings.gemini_api_key}, json=payload)
                    if response.status_code in {404, 429, 500, 502, 503, 504}:
                        logger.warning("CRIZA vision model %s unavailable (%s)", model, response.status_code)
                        continue
                    if response.status_code >= 400:
                        logger.error("CRIZA Gemini vision HTTP %s: %s", response.status_code, response.text)
                        return "Não consegui analisar a imagem neste momento. Tente novamente mais tarde."
                    data = response.json()
                    response_candidates = data.get("candidates") or []
                    if response_candidates:
                        parts = response_candidates[0].get("content", {}).get("parts", [])
                        if parts:
                            text = str(parts[0].get("text", "")).strip()
                            if text:
                                return text
                    logger.error("CRIZA Gemini vision returned no text: %s", data)
                    return "Não consegui interpretar a imagem neste momento. Tente anexar outra imagem ou reformular a questão."
                except httpx.HTTPError as error:
                    logger.error("CRIZA Gemini vision network error: %s", error)
                except Exception as error:
                    logger.error("CRIZA Gemini vision failure: %s", error)

        return "Não consegui analisar a imagem neste momento. Tente novamente mais tarde."

    async def _generate_openai_compatible(self, provider: str, system_prompt: str, message: str, history: list[dict] | None) -> str:
        if provider == "groq":
            url = f"{settings.groq_api_url.rstrip('/')}/chat/completions"
            api_key = settings.groq_api_key
            model = settings.groq_model
        else:
            url = f"{settings.openai_api_url.rstrip('/')}/chat/completions"
            api_key = settings.openai_api_key
            model = settings.openai_model

        messages = [{"role": "system", "content": system_prompt}]
        messages.extend({"role": item["role"], "content": item["content"]} for item in (history or [])[-10:] if item.get("role") in {"user", "assistant"})
        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=45.0) as client:
            response = await client.post(url, headers={"Authorization": f"Bearer {api_key}"}, json={"model": model, "messages": messages, "temperature": 0.72})
            response.raise_for_status()
            return response.json()["choices"][0]["message"]["content"].strip()

    async def _generate_ollama(self, system_prompt: str, message: str, history: list[dict] | None) -> str:
        messages = [{"role": "system", "content": system_prompt}]
        messages.extend({"role": item["role"], "content": item["content"]} for item in (history or [])[-10:] if item.get("role") in {"user", "assistant"})
        messages.append({"role": "user", "content": message})
        payload = {"model": settings.ollama_model, "messages": messages, "stream": False}
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(f"{settings.ollama_base_url.rstrip('/')}/api/chat", json=payload)
            response.raise_for_status()
            return response.json()["message"]["content"].strip()

    def _generate_dynamic_fallback(self, message: str, agent_name: str) -> str:
        cleaned = " ".join(message.strip().split())
        if "?" in cleaned:
            intro = f"Sobre “{cleaned[:180]}”, podemos separar o conceito essencial da aplicação prática."
        else:
            intro = f"Vamos olhar juntos para “{cleaned[:180]}” com calma e foco no que importa compreender."
        follow_up = "O que gostaria de aprofundar primeiro: o mecanismo, a aplicação clínica ou um exemplo?"
        return f"{intro} Posso explicar em linguagem clara e também ligar o tema à prática médica. {follow_up}"

    async def health_check(self) -> dict:
        provider = self._resolve_provider()
        if provider == "gemini":
            status = "configured" if settings.gemini_api_key else "fallback"
            if settings.gemini_api_key and self.last_error:
                status = "degraded"
            return {
                "provider": "gemini",
                "status": status,
                "model": settings.gemini_model,
                "model_chain": gemini_model_chain(settings.gemini_model),
                "last_success_model": self.last_success_model,
                "last_error": self.last_error,
                "configure": "GEMINI_API_KEY" if not settings.gemini_api_key else None,
            }
        if provider == "groq":
            return {"provider": "groq", "status": "configured" if settings.groq_api_key else "fallback", "model": settings.groq_model,
                    "configure": "GROQ_API_KEY" if not settings.groq_api_key else None}
        if provider == "openai":
            return {"provider": "openai", "status": "configured" if settings.openai_api_key else "fallback", "model": settings.openai_model,
                    "configure": "OPENAI_API_KEY" if not settings.openai_api_key else None}
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                response = await client.get(f"{settings.ollama_base_url.rstrip('/')}/api/tags")
                return {"provider": "ollama", "status": "available" if response.is_success else "fallback", "model": settings.ollama_model,
                        "configure": None if response.is_success else "OLLAMA_BASE_URL ou GEMINI_API_KEY"}
        except httpx.HTTPError:
            return {"provider": "fallback", "status": "available", "model": "conversational-offline", "configure": "GEMINI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY ou Ollama"}


model_gateway = ModelGateway()
