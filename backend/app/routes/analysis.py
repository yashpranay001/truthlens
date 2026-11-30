import hashlib
import json
import re
from fastapi import APIRouter, Depends
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..models import Analysis, User
from ..schemas import AnalyzeRequest, AnalyzeResponse, GeminiAnalysis, FactCheckItem
from ..auth import get_current_user
from ..ml.predictor import predict, explanation as ml_explanation, extract_true_news_keywords
from ..services.verifier import verify, prediction_for_status, align_model_prediction
from ..services.google_service import (
    call_gemini_api,
    search_google_fact_check,
    fallback_linguistic_analysis
)

router = APIRouter(prefix="/api", tags=["News Analysis"])


def _request_hash(title: str, article_text: str) -> str:
    normalized = [
        re.sub(r"\s+", " ", value or "").strip().casefold()
        for value in (title, article_text)
    ]
    return hashlib.sha256(json.dumps(normalized, ensure_ascii=False).encode("utf-8")).hexdigest()


def _saved_result(item: Analysis) -> dict:
    if item.result_json:
        result = json.loads(item.result_json)
    else:
        result = {
            "prediction": item.prediction,
            "model_prediction": item.prediction,
            "model_confidence": round(item.confidence, 2),
            "model_explanation": [],
            "confidence": round(item.confidence, 2),
            "word_count": item.word_count,
            "explanation": [
                "Showing the saved verdict. The detailed report was not stored for this earlier check."
            ],
            "verification": None,
            "gemini_analysis": None,
            "fact_checks": [],
            "engine_used": "saved_analysis",
        }
    result["cached"] = True
    return result


def _find_saved_analysis(db: Session, user_id: int, request_hash: str) -> Analysis | None:
    item = (
        db.query(Analysis)
        .filter(Analysis.user_id == user_id, Analysis.request_hash == request_hash)
        .order_by(Analysis.id.desc())
        .first()
    )
    if item:
        return item

    # Older saved checks predate request hashes and full response caching.
    legacy_items = (
        db.query(Analysis)
        .filter(Analysis.user_id == user_id, Analysis.request_hash.is_(None))
        .all()
    )
    match = None
    for legacy_item in legacy_items:
        legacy_hash = _request_hash(legacy_item.title or "", legacy_item.article_text or "")
        legacy_item.request_hash = legacy_hash
        if legacy_hash == request_hash and match is None:
            match = legacy_item
    if legacy_items:
        db.commit()
    return match


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(
    payload: AnalyzeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    request_hash = _request_hash(payload.title, payload.article_text)
    saved_item = _find_saved_analysis(db, user.id, request_hash)
    if saved_item:
        return _saved_result(saved_item)

    wc = len((payload.article_text or payload.title).split())

    # 1. Google News & web corroboration (primary decision signal)
    verification = verify(payload.title, payload.article_text) if payload.verify_online else None

    # 2. Secondary/Offline stylistic model prediction (for comparison)
    model_prediction, model_confidence = predict(payload.title, payload.article_text)
    model_keywords = extract_true_news_keywords(payload.title, payload.article_text)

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

    # 5. Google coverage determines the online verdict; other models are fallbacks.

    has_debunk = any(
        any(w in fc.rating.lower() for w in ["false", "fake", "manipulated", "incorrect", "pants on fire"])
        for fc in fact_checks
    )
    has_confirmed = any(
        any(w in fc.rating.lower() for w in ["true", "correct", "accurate"])
        for fc in fact_checks
    )

    google_prediction = prediction_for_status(verification["status"]) if verification else None
    model_prediction = align_model_prediction(
        model_prediction,
        verification["status"] if verification else None,
    )
    if google_prediction:
        prediction = google_prediction
        confidence = (
            0.0 if google_prediction == "Unverified"
            else max(85.0, gemini_obj.confidence or 85.0)
        )
    elif has_debunk:
        prediction = "Likely Fake"
        confidence = 96.0
    elif has_confirmed:
        prediction = "Likely Genuine"
        confidence = 94.0
    elif engine_used == "google_gemini":
        prediction = gemini_obj.verdict
        confidence = gemini_obj.confidence
    else:
        prediction = gemini_obj.verdict or model_prediction
        confidence = gemini_obj.confidence or (model_confidence * 100)

    # Combined explanations
    model_explanation = ml_explanation(payload.title, payload.article_text)
    explanation = list(gemini_obj.reasons or model_explanation)
    if model_keywords:
        explanation.insert(0, f"True-news keyword cues: {', '.join(model_keywords)}.")

    # Save to database
    details_json = json.dumps({
        "engine_used": engine_used,
        "credibility_score": gemini_obj.credibility_score,
        "sensationalism_score": gemini_obj.sensationalism_score,
        "manipulation_tactics": gemini_obj.manipulation_tactics,
        "logical_fallacies": gemini_obj.logical_fallacies,
        "summary": gemini_obj.summary,
        "fact_checks_count": len(fact_checks),
        "true_news_keywords": model_keywords,
    })

    result = {
        "prediction": prediction,
        "model_prediction": model_prediction,
        "model_confidence": round(model_confidence * 100 if model_confidence <= 1 else model_confidence, 2),
        "model_explanation": model_explanation,
        "confidence": round(confidence, 2),
        "word_count": wc,
        "explanation": explanation,
        "verification": verification,
        "gemini_analysis": gemini_obj,
        "fact_checks": fact_checks,
        "engine_used": engine_used,
        "cached": False,
    }

    item = Analysis(
        user_id=user.id,
        title=payload.title,
        article_text=payload.article_text,
        prediction=prediction,
        confidence=confidence,
        word_count=wc,
        details=details_json,
        request_hash=request_hash,
        result_json=json.dumps(jsonable_encoder(result)),
    )
    db.add(item)
    db.commit()

    return result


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
