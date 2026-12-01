"""Configuração centralizada do LLM (Gemini e Ollama) para o sistema multiagente CRIZA."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import urllib.request
from time import monotonic
from typing import Any

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatResult
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_google_genai.chat_models import (
    GoogleAPIError,
    GoogleAuthenticationError,
    GoogleInvalidRequestError,
    GoogleModelNotFoundError,
    GooglePermissionDeniedError,
    GoogleRateLimitError,
)
from langchain_ollama import ChatOllama

from app.core.config import settings

DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_OLLAMA_MODEL = "llama3.1"
DEFAULT_GEMINI_MODEL = "gemini-flash-latest"
REQUEST_TIMEOUT = 120.0
GEMINI_ATTEMPT_TIMEOUT = 25.0
GEMINI_TOTAL_TIMEOUT = 60.0
# Cooldowns locais: evitam repetir, em cada chamada, modelos que já falharam.
COOLDOWN_RETIRED = 3600.0
# Quotas do free tier são diárias por modelo; 10 min evita bater na mesma
# parede em cada chamada sem bloquear para sempre um limite por minuto.
COOLDOWN_QUOTA = 600.0
COOLDOWN_TRANSIENT = 20.0
DISCOVERY_TIMEOUT = 2.0
KEEP_ALIVE = "30m"
MAX_PREDICT_TOKENS = 700

EMBEDDING_HINTS = (
    "embed",
    "nomic",
    "mxbai",
    "all-minilm",
    "bge",
    "gte",
    "snowflake",
)

logger = logging.getLogger("criza.llm")

_model_cache: dict[str, list[str]] = {}
_model_cooldowns: dict[str, float] = {}
_last_good_model: str | None = None


def note_model_success(model: str) -> None:
    """Regista um modelo como funcional (remove cooldown e passa a ser preferido)."""
    global _last_good_model
    _model_cooldowns.pop(model, None)
    _last_good_model = model


def note_model_failure(model: str, status_code: int | None = None) -> None:
    """Marca um modelo como indisponível por um período, conforme o motivo."""
    if status_code == 404:
        cooldown = COOLDOWN_RETIRED
    elif status_code == 429:
        cooldown = COOLDOWN_QUOTA
    else:
        cooldown = COOLDOWN_TRANSIENT
    _model_cooldowns[model] = monotonic() + cooldown


def _model_is_cooling(model: str) -> bool:
    return _model_cooldowns.get(model, 0.0) > monotonic()


def _ollama_base_url() -> str:
    return (
        os.getenv("OLLAMA_BASE_URL")
        or settings.ollama_base_url
        or DEFAULT_OLLAMA_BASE_URL
    ).rstrip("/")


def resolve_provider() -> str:
    """Resolve o provedor de IA ativo para LangChain e embeddings ('gemini' ou 'ollama')."""
    configured = (os.getenv("AI_PROVIDER") or settings.ai_provider or "auto").strip().lower()
    api_key = (os.getenv("GEMINI_API_KEY") or settings.gemini_api_key or "").strip()
    if configured == "gemini":
        return "gemini"
    if configured == "ollama":
        return "ollama"
    return "gemini" if api_key else "ollama"


def extract_text_content(response: Any) -> str:
    """Extrai texto limpo de uma resposta LangChain (string ou blocos)."""
    content = getattr(response, "content", response)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict):
                if block.get("type") == "thinking":
                    continue
                text = block.get("text")
                if isinstance(text, str):
                    parts.append(text)
        return "\n".join(part for part in parts if part).strip()
    return str(content or "")


class GeminiUnavailableError(RuntimeError):
    """Erro acionável quando nenhum modelo Gemini conseguiu responder."""


def _split_model_list(raw: str | None) -> list[str]:
    """Converte uma lista de modelos separada por vírgulas em nomes limpos."""
    models: list[str] = []
    for item in str(raw or "").split(","):
        name = item.strip()
        if name and name not in models:
            models.append(name)
    return models


def gemini_model_chain(primary: str | None = None) -> list[str]:
    """Devolve a cadeia de modelos Gemini: principal seguido dos contingentes."""
    selected = (
        primary
        or os.getenv("GEMINI_MODEL")
        or settings.gemini_model
        or os.getenv("AI_MODEL")
        or settings.ai_model
        or DEFAULT_GEMINI_MODEL
    ).strip()
    configured_fallbacks = _split_model_list(
        os.getenv("GEMINI_MODEL_FALLBACKS") or settings.gemini_model_fallbacks
    )
    chain = [selected] if selected else []
    if _last_good_model and _last_good_model not in chain:
        chain.append(_last_good_model)
    for name in configured_fallbacks:
        if name not in chain:
            chain.append(name)

    # Modelos saudáveis primeiro, sem pôr de fora os que estão em cooldown
    # (podem ser a única opção se todos falharem).
    healthy = [name for name in chain if not _model_is_cooling(name)]
    cooling = sorted(
        (name for name in chain if _model_is_cooling(name)),
        key=lambda name: _model_cooldowns.get(name, 0.0),
    )
    return healthy + cooling


def describe_llm_failure(error: Any, limit: int = 320) -> str:
    """Traduz um erro do provedor numa mensagem curta e acionável para a UI."""
    message = " ".join(str(error or "").split())
    detail = message[:limit]
    lowered = message.lower()
    if "429" in message or "quota" in lowered or "rate limit" in lowered or "rate_limit" in lowered:
        return (
            "O modelo Gemini atingiu o limite de utilização (quota). "
            "Aguarda alguns minutos, ativa billing no Google AI Studio ou configura "
            f"outro provedor. Detalhe: {detail}"
        )
    if "404" in message or "not found" in lowered or "no longer available" in lowered:
        return (
            "O modelo Gemini configurado já não está disponível. Atualiza GEMINI_MODEL "
            f"e GEMINI_MODEL_FALLBACKS. Detalhe: {detail}"
        )
    if "401" in message or "api key" in lowered or "authentication" in lowered or "unauthenticated" in lowered:
        return (
            "A chave GEMINI_API_KEY foi rejeitada. Gera uma nova chave no Google AI Studio. "
            f"Detalhe: {detail}"
        )
    if "503" in message or "unavailable" in lowered or "high demand" in lowered:
        return (
            "O serviço Gemini está temporariamente sobrecarregado. "
            f"Tenta novamente dentro de instantes. Detalhe: {detail}"
        )
    return f"Falha ao contactar o modelo Gemini: {detail}"


class ResilientGeminiChat(ChatGoogleGenerativeAI):
    """Modelo Gemini com contingência: se o principal for retirado ou ficar sem
    quota, tenta automaticamente os modelos seguintes da cadeia, dentro de um
    orçamento total de tempo, em vez de deixar o pedido pendurado.
    """

    fallback_models: list[str] = []
    attempt_timeout: float = GEMINI_ATTEMPT_TIMEOUT
    total_timeout: float = GEMINI_TOTAL_TIMEOUT

    def _fallback_clone(self, model: str, timeout: float) -> ChatGoogleGenerativeAI:
        """Cria um cliente simples para um modelo de contingência (sem recursão)."""
        api_key = self.google_api_key
        if hasattr(api_key, "get_secret_value"):
            api_key = api_key.get_secret_value()
        return ChatGoogleGenerativeAI(
            model=model,
            google_api_key=api_key,
            temperature=self.temperature,
            max_output_tokens=self.max_output_tokens,
            thinking_budget=self.thinking_budget,
            response_mime_type=self.response_mime_type,
            timeout=timeout,
            max_retries=0,
        )

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        ordered: list[str] = []
        for name in [self.model, *self.fallback_models]:
            name = str(name or "").strip()
            if name and name not in ordered:
                ordered.append(name)

        deadline = monotonic() + max(10.0, float(self.total_timeout or GEMINI_TOTAL_TIMEOUT))
        failures: list[str] = []

        for model in ordered:
            remaining = deadline - monotonic()
            if remaining <= 1.0:
                failures.append("orçamento de tempo esgotado")
                break
            timeout = max(5.0, min(float(self.attempt_timeout), remaining))

            for attempt in range(2):
                try:
                    if model == self.model:
                        result = await super()._agenerate(
                            messages, stop=stop, run_manager=run_manager, **kwargs
                        )
                    else:
                        clone = self._fallback_clone(model, timeout)
                        result = await clone._agenerate(
                            messages, stop=stop, run_manager=run_manager, **kwargs
                        )
                    note_model_success(model)
                    return result
                except (GoogleAuthenticationError, GooglePermissionDeniedError) as error:
                    raise GeminiUnavailableError(
                        "A chave GEMINI_API_KEY não tem permissão para usar o modelo "
                        f"'{model}'. Detalhe: {str(error)[:300]}"
                    ) from error
                except GoogleRateLimitError:
                    failures.append(f"{model}: quota/limite (429)")
                    note_model_failure(model, 429)
                    break
                except GoogleModelNotFoundError:
                    failures.append(f"{model}: modelo indisponível (404)")
                    note_model_failure(model, 404)
                    break
                except GoogleInvalidRequestError:
                    failures.append(f"{model}: pedido inválido (400)")
                    break
                except GoogleAPIError as error:
                    failures.append(f"{model}: serviço indisponível ({type(error).__name__})")
                    note_model_failure(model)
                    if attempt == 1:
                        break
                    await asyncio.sleep(1.0)
                except Exception as error:  # rede, timeout do cliente, etc.
                    failures.append(f"{model}: {type(error).__name__}")
                    note_model_failure(model)
                    if attempt == 1:
                        break
                    await asyncio.sleep(1.0)

        logger.error("Gemini sem resposta. Tentados: %s | Falhas: %s", ordered, failures)
        raise GeminiUnavailableError(
            "Nenhum modelo Gemini conseguiu responder. Tentados: "
            + ", ".join(ordered)
            + ". Detalhes: "
            + "; ".join(failures[-6:])
        )


def list_ollama_models() -> list[str]:
    """Lista modelos instalados no Ollama, com cache em memória e fallback vazio."""
    base_url = _ollama_base_url()
    if base_url in _model_cache:
        return list(_model_cache[base_url])
    try:
        with urllib.request.urlopen(
            f"{base_url}/api/tags", timeout=DISCOVERY_TIMEOUT
        ) as response:
            payload = json.loads(response.read().decode("utf-8"))
        models = [
            str(item.get("name") or item.get("model") or "")
            for item in payload.get("models", [])
            if isinstance(item, dict)
        ]
        models = [name for name in models if name]
    except Exception as error:
        logger.warning("Não foi possível consultar /api/tags do Ollama: %s", error)
        models = []
    _model_cache[base_url] = models
    return list(models)


def _is_chat_model(name: str) -> bool:
    lowered = name.lower()
    return not any(hint in lowered for hint in EMBEDDING_HINTS)


def resolve_available_model(preferred_model: str) -> str:
    """Resolve um modelo de chat realmente instalado no Ollama.

    Se o modelo preferido não existir, usa o primeiro modelo de chat instalado.
    Se o Ollama estiver offline, devolve ``llama3.2:3b`` ou ``llama3.1``.
    """
    preferred = str(preferred_model or DEFAULT_OLLAMA_MODEL).strip() or DEFAULT_OLLAMA_MODEL
    models = list_ollama_models()
    chat_models = [name for name in models if _is_chat_model(name)]

    preferred_base = preferred.split(":", 1)[0].lower()
    for name in chat_models:
        if name.lower() == preferred.lower():
            return name
    for name in chat_models:
        if name.split(":", 1)[0].lower() == preferred_base:
            return name
    if chat_models:
        selected = chat_models[0]
        logger.warning(
            "Modelo '%s' não encontrado no Ollama; a usar '%s'.", preferred, selected
        )
        return selected

    logger.warning(
        "Nenhum modelo de chat detected no Ollama; a usar fallback 'llama3.2:3b'."
    )
    return "llama3.2:3b"


def _env_int(name: str, fallback: int) -> int:
    raw = (os.getenv(name) or "").strip()
    return int(raw) if raw else int(fallback)


def _env_float(name: str, fallback: float) -> float:
    raw = (os.getenv(name) or "").strip()
    try:
        return float(raw) if raw else float(fallback)
    except ValueError:
        return float(fallback)


def _build_gemini_llm(
    model: str | None,
    temperature: float,
    json_mode: bool,
) -> ChatGoogleGenerativeAI:
    api_key = (os.getenv("GEMINI_API_KEY") or settings.gemini_api_key or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY não configurada para o provedor 'gemini'.")

    chain = gemini_model_chain(model)
    if not chain:
        raise RuntimeError("Nenhum modelo Gemini configurado (GEMINI_MODEL vazio).")

    max_output_tokens = _env_int(
        "GEMINI_MAX_OUTPUT_TOKENS", settings.gemini_max_output_tokens or 2048
    )
    thinking_budget = _env_int(
        "GEMINI_THINKING_BUDGET", settings.gemini_thinking_budget
    )
    total_timeout = _env_float(
        "GEMINI_TOTAL_TIMEOUT", settings.gemini_total_timeout or GEMINI_TOTAL_TIMEOUT
    )
    attempt_timeout = _env_float(
        "GEMINI_ATTEMPT_TIMEOUT",
        min(GEMINI_ATTEMPT_TIMEOUT, total_timeout),
    )

    kwargs: dict[str, Any] = {
        "model": chain[0],
        "fallback_models": chain[1:],
        "google_api_key": api_key,
        "temperature": temperature,
        "max_output_tokens": max_output_tokens,
        "thinking_budget": thinking_budget,
        "timeout": attempt_timeout,
        # O cliente Google faz backoff exponencial muito longo em 429; aqui o
        # failover entre modelos é feito por nós, com fail-fast.
        "max_retries": 0,
        "attempt_timeout": attempt_timeout,
        "total_timeout": total_timeout,
    }
    if json_mode:
        kwargs["response_mime_type"] = "application/json"

    return ResilientGeminiChat(**kwargs)


def _build_ollama_llm(
    model: str | None,
    temperature: float,
    json_mode: bool,
) -> ChatOllama:
    base_url = _ollama_base_url()
    preferred = (
        model
        or os.getenv("OLLAMA_MODEL")
        or settings.ollama_model
        or DEFAULT_OLLAMA_MODEL
    )
    selected_model = resolve_available_model(preferred)

    kwargs: dict[str, Any] = {
        "model": selected_model,
        "base_url": base_url,
        "temperature": temperature,
        "keep_alive": KEEP_ALIVE,
        "num_predict": MAX_PREDICT_TOKENS,
        "client_kwargs": {"timeout": REQUEST_TIMEOUT},
    }
    if json_mode:
        kwargs["format"] = "json"

    return ChatOllama(**kwargs)


def get_llm(
    model: str | None = None,
    temperature: float = 0.2,
    json_mode: bool = False,
) -> BaseChatModel:
    """Cria uma instância LangChain (Gemini ou Ollama) conforme ``AI_PROVIDER``."""
    provider = resolve_provider()
    if provider == "gemini":
        return _build_gemini_llm(model=model, temperature=temperature, json_mode=json_mode)
    return _build_ollama_llm(model=model, temperature=temperature, json_mode=json_mode)
