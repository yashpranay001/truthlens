import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..models import Analysis, User
from ..schemas import AnalyzeRequest, AnalyzeResponse, GeminiAnalysis, FactCheckItem
from ..auth import get_current_user
from ..ml.predictor import predict, explanation as ml_explanation
from ..services.verifier import verify
from ..services.google_service import (
    call_gemini_api,
    search_google_fact_check,
    fallback_linguistic_analysis
)

router = APIRouter(prefix="/api", tags=["News Analysis"])


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(
    payload: AnalyzeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    wc = len((payload.article_text or payload.title).split())

    # 1. Secondary/Offline stylistic model prediction (for comparison)
    model_prediction, model_confidence = predict(payload.title, payload.article_text)

    # 2. Google News & web corroboration
    verification = verify(payload.title, payload.article_text) if payload.verify_online else None

    # 3. Official Google Fact Check Tools API
    fact_checks = []
    if settings.enable_google_factcheck and settings.effective_factcheck_key:
        query_claim = payload.title.strip() or payload.article_text.strip()[:140]
        raw_fact_checks = search_google_fact_check(query_claim, settings.effective_factcheck_key)
        fact_checks = [FactCheckItem(**item) for item in raw_fact_checks]

    # 4. Google Gemini Generative AI Fact-Checking
    gemini_data = None
    engine_used = "google_gemini"

    if settings.enable_gemini and settings.effective_gemini_key:
        gemini_data = call_gemini_api(
            payload.title,
            payload.article_text,
            settings.effective_gemini_key,
            settings.gemini_model
        )

    if not gemini_data:
        # Fallback to intelligent heuristic analysis
        gemini_data = fallback_linguistic_analysis(payload.title, payload.article_text)
        engine_used = "local_heuristic" if not settings.effective_gemini_key else "google_news_fallback"

    gemini_obj = GeminiAnalysis(**gemini_data)

    # 5. Determine definitive unified prediction
    # Priority:
    # A. Direct IFCN Fact-Check debunk if available
    # B. Google Gemini AI Analysis
    # C. Google News Live Search corroboration
    # D. Style Model fallback

    has_debunk = any(
        any(w in fc.rating.lower() for w in ["false", "fake", "manipulated", "incorrect", "pants on fire"])
        for fc in fact_checks
    )
    has_confirmed = any(
        any(w in fc.rating.lower() for w in ["true", "correct", "accurate"])
        for fc in fact_checks
    )

    if has_debunk:
        prediction = "Likely Fake"
        confidence = 96.0
    elif has_confirmed:
        prediction = "Likely Genuine"
        confidence = 94.0
    elif engine_used == "google_gemini":
        prediction = gemini_obj.verdict
        confidence = gemini_obj.confidence
    elif verification and verification["status"] == "verified":
        prediction = "Likely Genuine"
        confidence = 85.0
    elif verification and verification["status"] in ("not_found", "partial"):
        prediction = "Likely Fake"
        confidence = 75.0
    else:
        prediction = gemini_obj.verdict or model_prediction
        confidence = gemini_obj.confidence or (model_confidence * 100)

    # Combined explanations
    explanation = gemini_obj.reasons or ml_explanation(payload.title, payload.article_text)

    # Save to database
    details_json = json.dumps({
        "engine_used": engine_used,
        "credibility_score": gemini_obj.credibility_score,
        "sensationalism_score": gemini_obj.sensationalism_score,
        "manipulation_tactics": gemini_obj.manipulation_tactics,
        "logical_fallacies": gemini_obj.logical_fallacies,
        "summary": gemini_obj.summary,
        "fact_checks_count": len(fact_checks),
    })

    item = Analysis(
        user_id=user.id,
        title=payload.title,
        article_text=payload.article_text,
        prediction=prediction,
        confidence=confidence,
        word_count=wc,
        details=details_json
    )
    db.add(item)
    db.commit()

    return {
        "prediction": prediction,
        "model_prediction": model_prediction,
        "confidence": round(confidence, 2),
        "word_count": wc,
        "explanation": explanation,
        "verification": verification,
        "gemini_analysis": gemini_obj,
        "fact_checks": fact_checks,
        "engine_used": engine_used,
    }


@router.get("/history")
def history(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = (
        db.query(Analysis)
        .filter(Analysis.user_id == user.id)
        .order_by(Analysis.id.desc())
        .limit(50)
        .all()
    )
    return [{
        "id": r.id,
        "title": r.title,
        "prediction": r.prediction,
        "confidence": round(r.confidence, 2),
        "word_count": r.word_count,
        "created_at": r.created_at.isoformat() if r.created_at else None
    } for r in rows]


@router.get("/stats")
def stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(Analysis).filter(Analysis.user_id == user.id).all()
    total = len(rows)
    fake = sum(r.prediction in ("Likely Fake", "Misleading") for r in rows)
    genuine = sum(r.prediction == "Likely Genuine" for r in rows)
    unverified = sum(r.prediction == "Unverified" for r in rows)
    return {"total": total, "fake": fake, "genuine": genuine, "unverified": unverified}
