from pathlib import Path
import pandas as pd
import joblib

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
except ImportError as exc:  # pragma: no cover - optional training dependency in minimal environments.
    raise RuntimeError(
        "The optional scikit-learn training dependency is required to train or reload the offline model. "
        "Install it in a compatible Python environment before running the training pipeline."
    ) from exc

BASE = Path(__file__).resolve().parents[2]
DATA = BASE / "data" / "news.csv"
MODEL_DIR = BASE / "model"
MODEL_DIR.mkdir(exist_ok=True)

def normalize_label(value):
    s = str(value).strip().lower()
    if s in {"fake", "false", "0"}:
        return 0
    if s in {"real", "genuine", "true", "1"}:
        return 1
    raise ValueError(f"Unknown label: {value}")

def train():
    df = pd.read_csv(DATA)
    title = df.get("title", pd.Series([""] * len(df))).fillna("")
    text = df.get("text", pd.Series([""] * len(df))).fillna("")
    df["content"] = (title + " " + text).str.strip()
    y = df["label"].map(normalize_label)
    X = df["content"]

    vectorizer = TfidfVectorizer(
        stop_words="english",
        ngram_range=(1, 2),
        min_df=1,
        max_df=0.98,
        sublinear_tf=True
    )
    Xv = vectorizer.fit_transform(X)

    # stratify only when every class has enough examples
    stratify = y if y.value_counts().min() >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(
        Xv, y, test_size=0.25, random_state=42, stratify=stratify
    )

    model = LogisticRegression(max_iter=1000)
    model.fit(X_train, y_train)

    pred = model.predict(X_test)
    metrics = {
        "accuracy": float(accuracy_score(y_test, pred)),
        "precision": float(precision_score(y_test, pred, zero_division=0)),
        "recall": float(recall_score(y_test, pred, zero_division=0)),
        "f1": float(f1_score(y_test, pred, zero_division=0)),
    }

    joblib.dump(model, MODEL_DIR / "news_classifier.joblib")
    joblib.dump(vectorizer, MODEL_DIR / "tfidf_vectorizer.joblib")
    joblib.dump(metrics, MODEL_DIR / "metrics.joblib")
    print("Model trained:", metrics)
    return metrics

if __name__ == "__main__":
    train()
