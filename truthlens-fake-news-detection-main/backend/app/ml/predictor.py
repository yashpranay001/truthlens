from pathlib import Path
import joblib
import re

BASE = Path(__file__).resolve().parents[2]
MODEL = BASE / "model" / "news_classifier.joblib"
VECTORIZER = BASE / "model" / "tfidf_vectorizer.joblib"

def ensure_model():
    if not MODEL.exists() or not VECTORIZER.exists():
        from .train import train
        train()

def predict(title: str, article_text: str):
    ensure_model()
    model = joblib.load(MODEL)
    vectorizer = joblib.load(VECTORIZER)
    content = f"{title} {article_text}".strip()
    X = vectorizer.transform([content])
    probabilities = model.predict_proba(X)[0]
    classes = list(model.classes_)
    idx = probabilities.argmax()
    label = int(classes[idx])
    confidence = float(probabilities[idx])
    return ("Likely Genuine" if label == 1 else "Likely Fake"), confidence

def explanation(title: str, text: str):
    combined = f"{title} {text}".lower()
    reasons = []
    sensational = ["shocking", "miracle", "secret", "guaranteed", "urgent", "you won't believe", "share this"]
    found = [w for w in sensational if w in combined]
    if found:
        reasons.append("Contains sensational or emotionally loaded wording.")
    if combined.count("!") >= 3:
        reasons.append("Uses unusually frequent exclamation marks.")
    if len(re.findall(r"https?://", combined)) > 3:
        reasons.append("Contains many external links.")
    if len(text.split()) < 80:
        reasons.append("Short article length gives the classifier less context.")
    if not reasons:
        reasons.append("Prediction is primarily based on learned TF-IDF language patterns.")
    reasons.append("A machine-learning prediction is not independent fact verification.")
    return reasons
