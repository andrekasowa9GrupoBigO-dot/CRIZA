"""Persistência do treino personalizado dos agentes do CRIZA.

Cada agente pode receber instruções próprias, tópicos prioritários e
exemplos preferidos. O treino é guardado em JSON e injectado no prompt de
sistema sempre que o agente é activado.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock


STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"
TRAINING_FILE = STORAGE_DIR / "agents_training.json"
_LOCK = Lock()


def _read_all() -> dict[str, dict]:
    if not TRAINING_FILE.exists():
        return {}
    try:
        data = json.loads(TRAINING_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}
    return data if isinstance(data, dict) else {}


def _write_all(data: dict[str, dict]) -> None:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    temporary = TRAINING_FILE.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(TRAINING_FILE)


def get_training(agent_id: str) -> dict:
    """Devolve o treino guardado para um agente (ou um dicionário vazio)."""
    if not agent_id:
        return {}
    training = _read_all().get(agent_id.strip().lower())
    return training if isinstance(training, dict) else {}


def is_trained(agent_id: str) -> bool:
    training = get_training(agent_id)
    return any(
        str(training.get(key, "")).strip()
        for key in ("custom_instructions", "focus_topics", "preferred_examples")
    )


def save_training(
    agent_id: str,
    custom_instructions: str = "",
    focus_topics: str = "",
    preferred_examples: str = "",
) -> dict:
    """Guarda (ou limpa, se tudo estiver vazio) o treino de um agente."""
    normalized_id = agent_id.strip().lower()
    payload = {
        "custom_instructions": str(custom_instructions or "").strip(),
        "focus_topics": str(focus_topics or "").strip(),
        "preferred_examples": str(preferred_examples or "").strip(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    trained = any(payload[key] for key in ("custom_instructions", "focus_topics", "preferred_examples"))

    with _LOCK:
        data = _read_all()
        if trained:
            data[normalized_id] = payload
        else:
            data.pop(normalized_id, None)
        _write_all(data)

    return {
        "agent_id": normalized_id,
        "trained": trained,
        "training": payload if trained else {},
    }
