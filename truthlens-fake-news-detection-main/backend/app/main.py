from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from .config import settings
from .database import Base, engine
from .routes.auth import router as auth_router
from .routes.analysis import router as analysis_router

app = FastAPI(
    title="TruthLens API",
    description="AI-powered fake news classification API",
    version="1.0.0"
)

origins = [x.strip() for x in settings.cors_origins.split(",") if x.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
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
        connection.execute(text(
            "CREATE TABLE IF NOT EXISTS app_migrations "
            "(migration_id VARCHAR(100) PRIMARY KEY)"
        ))
        migration_id = "remove_default_demo_account"
        if connection.scalar(
            text("SELECT 1 FROM app_migrations WHERE migration_id = :migration_id"),
            {"migration_id": migration_id},
        ) is None:
            connection.execute(
                text(
                    "UPDATE analyses SET user_id = NULL "
                    "WHERE user_id IN (SELECT id FROM users WHERE email = :email)"
                ),
                {"email": "demo@truthlens.com"},
            )
            connection.execute(
                text("DELETE FROM users WHERE email = :email"),
                {"email": "demo@truthlens.com"},
            )
            connection.execute(
                text("INSERT INTO app_migrations (migration_id) VALUES (:migration_id)"),
                {"migration_id": migration_id},
            )

app.include_router(auth_router)
app.include_router(analysis_router)

@app.get("/")
def root():
    return {"name": "TruthLens API", "status": "online"}

@app.get("/health")
def health():
    return {"status": "healthy"}
