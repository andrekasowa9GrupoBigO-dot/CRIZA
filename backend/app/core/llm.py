"""Configuração centralizada do LLM local (Ollama) para o sistema multiagente CRIZA."""

from __future__ import annotations

import json
import logging
import os
import urllib.request

from langchain_ollama import ChatOllama

DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_OLLAMA_MODEL = "llama3.1"
REQUEST_TIMEOUT = 120.0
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


def _ollama_base_url() -> str:
    return os.getenv("OLLAMA_BASE_URL", DEFAULT_OLLAMA_BASE_URL).rstrip("/")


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


def get_llm(
    model: str | None = None,
    temperature: float = 0.2,
    json_mode: bool = False,
) -> ChatOllama:
    """Cria uma instância de ChatOllama com modelo detectado e timeout longo.

    ``keep_alive`` mantém o modelo residente no Ollama entre pedidos e
    ``num_predict`` limita o tamanho das respostas em CPU.
    """
    base_url = _ollama_base_url()
    preferred = model or os.getenv("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL)
    selected_model = resolve_available_model(preferred)

    kwargs: dict = {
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
