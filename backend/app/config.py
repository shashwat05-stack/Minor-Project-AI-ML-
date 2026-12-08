"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_ROOT.parent


class Settings(BaseSettings):
    """Runtime settings read from environment or .env files."""

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(BACKEND_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Kisan Sangwari ML API"
    app_version: str = "0.1.0"
    environment: str = Field(default="development", alias="ENVIRONMENT")
    model_dir: Path = Field(default=BACKEND_ROOT / "models", alias="MODEL_DIR")
    allowed_origins_raw: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:8000,https://kisan-sangwari.vercel.app",
        alias="ALLOWED_ORIGINS",
    )
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")

    @property
    def allowed_origins(self) -> List[str]:
        """Parse comma-separated CORS origins."""
        origins = [item.strip() for item in self.allowed_origins_raw.split(",") if item.strip()]
        return origins or ["http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
