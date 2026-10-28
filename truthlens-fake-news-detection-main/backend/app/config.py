from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    secret_key: str = "dev-only-change-me"
    create_demo_user: bool = True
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

settings = Settings()
