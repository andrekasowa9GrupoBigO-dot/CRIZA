from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"

# Modelos de contingência usados quando o modelo principal está retirado (404)
# ou sem quota (429). Lista separada por vírgulas; pode ser sobreposta com
# GEMINI_MODEL_FALLBACKS no .env.
DEFAULT_GEMINI_FALLBACKS = (
    "gemini-3.1-flash-lite-preview,gemini-3.1-flash-lite,"
    "gemini-3.8-flash,gemini-3.5-flash"
)


class Settings(BaseSettings):
    app_name: str = "CRIZA"
    app_version: str = "0.1.0"
    environment: str = "development"

    ai_provider: str = "auto"
    ai_model: str = "gemini-flash-latest"
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-flash-latest"
    gemini_model_fallbacks: str = DEFAULT_GEMINI_FALLBACKS
    gemini_total_timeout: float = 60.0
    gemini_embed_model: str = "gemini-embedding-001"
    gemini_max_output_tokens: int = 2048
    gemini_thinking_budget: int = 512
    openai_api_key: str | None = None
    groq_api_key: str | None = None
    openai_api_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"
    groq_api_url: str = "https://api.groq.com/openai/v1"
    groq_model: str = "llama-3.3-70b-versatile"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    ollama_embed_model: str = "nomic-embed-text"
    voice_clone_provider: str = "elevenlabs"

    database_url: str | None = None
    supabase_url: str | None = None
    supabase_key: str | None = None

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ]

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
