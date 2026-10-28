from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from .config import settings
from .database import Base, engine, SessionLocal
from .models import User
from .auth import hash_password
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
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()
    try:
        if settings.create_demo_user and not db.query(User).filter(User.email == "demo@truthlens.com").first():
            db.add(User(
                email="demo@truthlens.com",
                password_hash=hash_password("Demo@123")
            ))
            db.commit()
    finally:
        db.close()

app.include_router(auth_router)
app.include_router(analysis_router)

@app.get("/")
def root():
    return {"name": "TruthLens API", "status": "online"}

@app.get("/health")
def health():
    return {"status": "healthy"}
