import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from .vault import read_backend_secrets

ENV_PATH = Path(__file__).resolve().parents[1]


class Config(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_PATH / ".env")

    DB_URL: str
    JWT_SECRET: str = Field(min_length=32)
    JWT_EXPIRE_MINUTES: int
    IA_LINK_CACHE_TTL_DAYS: int = 30
    GOOGLE_CLIENT_ID: str
    GOOGLE_CLIENT_SECRET: str
    GOOGLE_REDIRECT_URI: str
    TOTP_ENCRYPTION_KEY: str = Field(min_length=44, max_length=44)


@lru_cache
def get_config() -> Config:
    if os.environ.get("VAULT_ADDR"):
        return Config(**read_backend_secrets())  # type: ignore
    return Config()  # type: ignore
