from typing import Literal
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: Literal["development", "production"] = "development"
    secret_key: str = "dev-only-change-me"
    database_url: str = "sqlite:///./truthlens.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://localhost:8080"

    # --- Google AI & Verification ---
    gemini_api_key: str = ""
    google_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    enable_gemini: bool = True
    enable_google_factcheck: bool = True

    # --- online search corroboration ---
    search_provider: str = "google_news"   # google_news | serper | google_cse
    serper_api_key: str = ""
    google_cse_key: str = ""
    google_cse_cx: str = ""
    google_search_engine_id: str = ""
    search_hl: str = "en-IN"
    search_gl: str = "IN"
    match_strong: float = 0.6
    match_partial: float = 0.4

    # --- offline / fallback model ---
    model_path: str = "model/news_classifier.joblib"
    vectorizer_path: str = "model/tfidf_vectorizer.joblib"

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def effective_gemini_key(self) -> str:
        return (self.gemini_api_key or self.google_api_key).strip()

    @property
    def effective_factcheck_key(self) -> str:
        return (self.google_api_key or self.gemini_api_key).strip()

    @property
    def effective_cse_key(self) -> str:
        return (self.google_cse_key or self.google_api_key).strip()

    @property
    def effective_cse_cx(self) -> str:
        return (self.google_cse_cx or self.google_search_engine_id).strip()

    @model_validator(mode="after")
    def validate_production_secret(self):
        if self.app_env == "production" and len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters in production")
        return self


settings = Settings()
