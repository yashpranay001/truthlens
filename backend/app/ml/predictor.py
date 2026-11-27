import csv
import json
import logging
import re
from collections import Counter
from pathlib import Path

logger = logging.getLogger("truthlens.predictor")

BASE = Path(__file__).resolve().parents[2]
MODEL_DIR = BASE / "model"
DATA = BASE / "data" / "news.csv"
MODEL = MODEL_DIR / "news_classifier.joblib"
VECTORIZER = MODEL_DIR / "tfidf_vectorizer.joblib"
KEYWORD_MODEL = MODEL_DIR / "keyword_model.json"

STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any",
    "are", "as", "at", "be", "because", "been", "before", "being", "below", "between",
    "both", "but", "by", "can", "could", "did", "do", "does", "doing", "down", "during",
    "each", "few", "for", "from", "further", "had", "has", "have", "having", "he", "her",
    "here", "hers", "him", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself",
    "just", "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off",
    "on", "once", "only", "or", "other", "our", "ours", "out", "over", "own", "same", "she",
    "should", "so", "some", "such", "than", "that", "the", "their", "theirs", "them",
    "themselves", "then", "there", "these", "they", "this", "those", "through", "to", "too",
    "under", "until", "up", "very", "was", "we", "were", "what", "when", "where", "which",
    "while", "who", "whom", "why", "will", "with", "you", "your", "yours", "says", "said",
    "report", "reports", "reported", "reportedly", "news", "story", "stories"
}


def ensure_model():
    if not MODEL.exists() or not VECTORIZER.exists():
        try:
            from .train import train
            train()
        except Exception as e:
            logger.warning(f"Could not auto-train offline model: {e}")


def _tokenize(text: str):
    tokens = re.findall(r"[a-zA-Z][a-zA-Z0-9-]{2,}", (text or "").lower())
    return [token for token in tokens if token not in STOPWORDS and len(token) > 2]


def train_keyword_model(force: bool = False):
    if not force and KEYWORD_MODEL.exists():
        try:
            return json.loads(KEYWORD_MODEL.read_text(encoding="utf-8"))
        except Exception:
            pass

    if not DATA.exists():
        return {"genuine_keywords": [], "weights": {}}

    genuine = Counter()
    fake = Counter()
    genuine_docs = 0
    fake_docs = 0

    with DATA.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            label = str(row.get("label", "")).strip().lower()
            content = f"{row.get('title', '')} {row.get('text', '')}"
            tokens = _tokenize(content)
            if not tokens:
                continue
            if label in {"genuine", "real", "true", "1"}:
                genuine_docs += 1
                genuine.update(tokens)
            elif label in {"fake", "false", "0"}:
                fake_docs += 1
                fake.update(tokens)

    weights = {}
    all_tokens = set(genuine) | set(fake)
    for token in all_tokens:
        genuine_count = genuine.get(token, 0)
        fake_count = fake.get(token, 0)
        if genuine_count == 0 and fake_count == 0:
            continue
        score = ((genuine_count + 1) / max(genuine_docs, 1)) / ((fake_count + 1) / max(fake_docs, 1))
        if genuine_count >= 2 and score > 1.2:
            weights[token] = round(score, 4)

    model = {
        "genuine_keywords": [token for token, _ in sorted(weights.items(), key=lambda item: item[1], reverse=True)[:20]],
        "weights": weights,
        "genuine_docs": genuine_docs,
        "fake_docs": fake_docs,
    }

    MODEL_DIR.mkdir(exist_ok=True)
    KEYWORD_MODEL.write_text(json.dumps(model, indent=2), encoding="utf-8")
    return model


def extract_true_news_keywords(title: str, article_text: str):
    model = train_keyword_model()
    tokens = _tokenize(f"{title} {article_text}")
    if not tokens:
        return []
    weighted_tokens = []
    for token in set(tokens):
        weight = model.get("weights", {}).get(token, 0.0)
        if weight > 0:
            weighted_tokens.append((token, weight))
    weighted_tokens.sort(key=lambda item: item[1], reverse=True)
    return [token for token, _ in weighted_tokens[:5]]


def predict(title: str, article_text: str):
    """
    Returns a keyword-aware prediction using genuine-news cues.
    The keyword score is a support signal only; it does not override live Google evidence.
    """
    try:
        model = train_keyword_model()
        keywords = extract_true_news_keywords(title, article_text)
        if not keywords:
            return "Likely Fake", 0.60

        score = sum(model.get("weights", {}).get(keyword, 0.0) for keyword in keywords)
        normalized = max(0.0, min(1.0, score / max(len(keywords) * 2.0, 1.0)))
        if normalized >= 0.55:
            return "Likely Genuine", round(60 + normalized * 35, 2)
        return "Likely Fake", round(60 + (1 - normalized) * 28, 2)
    except Exception as e:
        logger.warning(f"Keyword model prediction failed: {e}")
        return "Likely Fake", 0.60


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
    keywords = extract_true_news_keywords(title, text)
    if keywords:
        reasons.append(f"Genuine-news keyword cues detected: {', '.join(keywords)}.")
    if not reasons:
        reasons.append("Prediction is primarily based on learned keyword patterns from genuine news articles.")
    reasons.append("A keyword-based model is not a substitute for direct fact checking.")
    return reasons
