"""Application settings, loaded from environment variables (and backend/.env locally).

Every value the app needs from the outside world lives here, so there is exactly one
place to look when configuring local development, tests or production.
"""
from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # ── General ──
    ENV: Literal["development", "test", "production"] = "development"
    APP_NAME: str = "FinGuard API"
    LOG_LEVEL: str = "INFO"
    DEFAULT_TIMEZONE: str = "Asia/Kolkata"

    # ── Database ── SQLite locally, PostgreSQL in production
    DATABASE_URL: str = "sqlite:///./finguard.db"

    # ── Auth ── SECRET_KEY has NO default on purpose: the app refuses to start without it.
    SECRET_KEY: str = Field(min_length=32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 30
    REFRESH_TOKEN_DAYS: int = 7
    COOKIE_SECURE: bool = False  # must be True in production (HTTPS only)

    # ── CORS ── comma-separated list of allowed browser origins
    CORS_ORIGINS: str = "http://localhost:5173"

    # ── AI ──
    AI_PROVIDER: Literal["gemini", "openrouter", "none"] = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-flash-lite-latest"
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_MODEL: str = ""
    AI_TIMEOUT_SECONDS: float = 25.0
    AI_MAX_OUTPUT_TOKENS: int = 600

    # ── Background jobs ──
    JOBS_TOKEN: str = ""            # shared secret for POST /api/jobs/* (external cron)
    ENABLE_SCHEDULER: bool = False  # in-process APScheduler, for local development only

    @field_validator("DATABASE_URL")
    @classmethod
    def normalise_db_url(cls, v: str) -> str:
        # Render/Neon/Heroku style URLs start with postgres:// — SQLAlchemy needs the driver name.
        if v.startswith("postgres://"):
            v = "postgresql+psycopg://" + v[len("postgres://"):]
        elif v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v[len("postgresql://"):]
        return v

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENV == "production"

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
