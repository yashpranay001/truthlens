from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Analysis, User
from ..schemas import AnalyzeRequest, AnalyzeResponse
from ..auth import get_current_user
from ..ml.predictor import predict, explanation
from ..services.verifier import verify

router = APIRouter(prefix="/api", tags=["News Analysis"])

@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(
    payload: AnalyzeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    model_prediction, confidence = predict(payload.title, payload.article_text)
    wc = len((payload.article_text or payload.title).split())
    verification = verify(payload.title, payload.article_text) if payload.verify_online else None
    if verification:
        prediction = {
            "verified": "Likely Genuine",
            "partial": "Likely Fake",
            "not_found": "Likely Fake",
            "unavailable": "Unverified",
        }[verification["status"]]
    else:
        prediction = model_prediction
    item = Analysis(
        user_id=user.id,
        title=payload.title,
        article_text=payload.article_text,
        prediction=prediction,
        confidence=confidence,
        word_count=wc
    )
    db.add(item)
    db.commit()
    return {
        "prediction": prediction,
        "model_prediction": model_prediction,
        "confidence": round(confidence * 100, 2),
        "word_count": wc,
        "explanation": explanation(payload.title, payload.article_text),
        "verification": verification,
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
        "confidence": round(r.confidence * 100, 2),
        "word_count": r.word_count,
        "created_at": r.created_at.isoformat() if r.created_at else None
    } for r in rows]

@router.get("/stats")
def stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(Analysis).filter(Analysis.user_id == user.id).all()
    total = len(rows)
    fake = sum(r.prediction == "Likely Fake" for r in rows)
    genuine = sum(r.prediction == "Likely Genuine" for r in rows)
    unverified = sum(r.prediction == "Unverified" for r in rows)
    return {"total": total, "fake": fake, "genuine": genuine, "unverified": unverified}
