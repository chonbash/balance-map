from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

_WEAK_SECRETS = {
    "change-me-in-production-use-long-secret",
    "change-me-docker-compose",
    "secret",
    "",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Balancing Maps API"
    api_v1_prefix: str = "/api/v1"
    debug: bool = False

    database_url: str = "sqlite+aiosqlite:///./data/app.db"
    jwt_secret: str = "change-me-in-production-use-long-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Dev-only: POST /auth/dev-login enabled when true
    dev_auth_enabled: bool = False

    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    # Limits
    max_json_body_mb: int = 6
    rate_limit_per_minute: int = 120

    # Регекс номера тикета на apply. Должен совпадать с фронтовым VITE_WORK_TICKET_PATTERN.
    work_ticket_pattern: str = r"^TICKET-\d{10}$"

    def check_production_secrets(self) -> None:
        """Вызывать при старте: предотвращает запуск с дефолтными секретами."""
        if not self.debug and self.jwt_secret in _WEAK_SECRETS:
            raise RuntimeError(
                "JWT_SECRET не задан или использует дефолтное значение. "
                "Установите переменную окружения JWT_SECRET перед запуском."
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
