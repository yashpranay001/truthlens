import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from .config import settings
from .database import Base, engine
from .routes.auth import router as auth_router
from .routes.analysis import router as analysis_router
from .auth import hash_password

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("truthlens")

app = FastAPI(
    title="TruthLens API",
    description="AI-powered Fake News Detection & Fact Verification API with Google Gemini and Live Grounding",
    version="2.0.0"
)

# Configure CORS
origins = [x.strip() for x in settings.cors_origins.split(",") if x.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins else ["*"],
    allow_origin_regex=(
        None
        if settings.app_env == "production"
        else r"https?://(localhost|127\.0\.0\.1)(:\d+)?"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        # Migration: ensure app_migrations table exists
        connection.execute(text(
            "CREATE TABLE IF NOT EXISTS app_migrations "
            "(migration_id VARCHAR(100) PRIMARY KEY)"
        ))

        # Migration: add details column if not present
        try:
            connection.execute(text("ALTER TABLE analyses ADD COLUMN details TEXT"))
            logger.info("Added 'details' column to analyses table.")
        except Exception:
            pass  # Already exists

        # Ensure demo account exists for easy evaluation and local testing
        existing_demo = connection.scalar(
            text("SELECT id FROM users WHERE email = :email"),
            {"email": "demo@truthlens.com"}
        )
        if not existing_demo:
            demo_hash = hash_password("Demo@123")
            connection.execute(
                text("INSERT INTO users (email, password_hash) VALUES (:email, :hash)"),
                {"email": "demo@truthlens.com", "hash": demo_hash}
            )
            logger.info("Default demo account 'demo@truthlens.com' seeded successfully.")

    logger.info("TruthLens backend started successfully.")


app.include_router(auth_router)
app.include_router(analysis_router)


@app.get("/")
def root():
    return {
        "name": "TruthLens API",
        "version": "2.0.0",
        "status": "online",
        "docs": "/docs"
    }


@app.get("/health")
def health():
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as e:
        logger.error(f"Healthcheck DB connection error: {e}")
        db_ok = False

    return {
        "status": "healthy" if db_ok else "degraded",
        "environment": settings.app_env,
        "database": "connected" if db_ok else "disconnected",
        "google_gemini_active": bool(settings.effective_gemini_key),
        "search_provider": settings.search_provider,
    }
