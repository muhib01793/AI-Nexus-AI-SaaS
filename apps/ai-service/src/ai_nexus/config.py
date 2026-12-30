from pydantic import Field, model_validator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    node_env: str = "development"
    ai_provider: str = "gemini"
    ai_dev_mock: bool = False
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_fallback_model: str = "gemini-3.8-flash"
    gemini_live_model: str = "gemini-live-1"
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_timeout_seconds: float = Field(default=45.0, ge=5.0, le=120.0)
    rag_max_distance: float = Field(default=0.72, ge=0.0, le=2.0)
    redis_url: str = "redis://localhost:6379"
    assistant_cache_ttl_seconds: int = Field(default=30, ge=0, le=300)
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"
    local_embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    database_url: str = "postgresql://nexus:nexus_dev_only@localhost:5432/ai_nexus"
    ai_service_token: str = "local-development-token-change-before-deploy"
    upload_max_bytes: int = 10 * 1024 * 1024

    @model_validator(mode="after")
    def normalize_database_url(self):
        parts = urlsplit(self.database_url)
        query = urlencode([(key, value) for key, value in parse_qsl(parts.query, keep_blank_values=True) if key.lower() != "schema"])
        self.database_url = urlunsplit((parts.scheme, parts.netloc, parts.path, query, parts.fragment))
        return self

    @model_validator(mode="after")
    def validate_production_secrets(self):
        if self.node_env == "production" and (
            len(self.ai_service_token) < 32
            or self.ai_service_token == "local-development-token-change-before-deploy"
        ):
            raise ValueError("AI_SERVICE_TOKEN must be a unique secret of at least 32 characters in production")
        return self

settings = Settings()
