from typing import Literal
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_env: Literal["development", "production"] = "development"
    secret_key: str = "dev-only-change-me"
    database_url: str = "sqlite:///./truthlens.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # --- online verification (Google) ---
    search_provider: str = "google_news"   # google_news | serper | google_cse
    serper_api_key: str = ""
    google_cse_key: str = ""
    google_cse_cx: str = ""
    search_hl: str = "en-IN"
    search_gl: str = "IN"
    match_strong: float = 0.6
    match_partial: float = 0.4
    model_path: str = "model/news_classifier.joblib"
    vectorizer_path: str = "model/tfidf_vectorizer.joblib"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="after")
    def validate_production_secret(self):
        if self.app_env == "production" and len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters in production")
        return self

settings = Settings()
