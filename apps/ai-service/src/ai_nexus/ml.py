"""Reusable, reproducible supervised classification evaluation helpers."""
from dataclasses import dataclass
from pathlib import Path
import joblib
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

@dataclass(frozen=True)
class Evaluation:
    metrics: dict[str, float]
    artifact: str
    seed: int
    limitation: str

def train_binary_baseline(features, labels, artifact_path: str, seed: int = 42) -> Evaluation:
    """Train a baseline from caller-supplied labeled data; no accuracy is assumed."""
    x_train, x_test, y_train, y_test = train_test_split(features, labels, test_size=.25, random_state=seed, stratify=labels)
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, random_state=seed, class_weight="balanced"))
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    probabilities = model.predict_proba(x_test)[:, 1]
    path = Path(artifact_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, path)
    return Evaluation({"accuracy": float(accuracy_score(y_test,predictions)), "precision": float(precision_score(y_test,predictions,zero_division=0)), "recall": float(recall_score(y_test,predictions,zero_division=0)), "f1": float(f1_score(y_test,predictions,zero_division=0)), "rocAuc": float(roc_auc_score(y_test,probabilities))}, str(path), seed, "Metrics apply only to this supplied labeled dataset and held-out split; they are not production business performance claims.")
