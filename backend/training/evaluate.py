"""Shared evaluation metric helpers for Kisan Sangwari ML models.

Writes standardized metrics.json files consumed by /api/models/metrics.
"""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    mean_absolute_error,
    precision_recall_fscore_support,
    r2_score,
    root_mean_squared_error,
)


def compute_classification_metrics(
    y_true: List[Any],
    y_pred: List[Any],
    labels: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Compute accuracy, macro/weighted precision/recall/F1, per-class metrics, and confusion matrix."""
    label_list = [str(x) for x in (labels if labels is not None else sorted(set(y_true) | set(y_pred)))]
    y_true_str = [str(x) for x in y_true]
    y_pred_str = [str(x) for x in y_pred]

    acc = float(accuracy_score(y_true_str, y_pred_str))
    p_macro, r_macro, f1_macro, _ = precision_recall_fscore_support(
        y_true_str, y_pred_str, average="macro", zero_division=0
    )
    p_weighted, r_weighted, f1_weighted, _ = precision_recall_fscore_support(
        y_true_str, y_pred_str, average="weighted", zero_division=0
    )
    p_cls, r_cls, f1_cls, sup_cls = precision_recall_fscore_support(
        y_true_str, y_pred_str, labels=label_list, average=None, zero_division=0
    )
    cm = confusion_matrix(y_true_str, y_pred_str, labels=label_list)

    per_class = {
        lbl: {
            "precision": round(float(p_cls[idx]), 4),
            "recall": round(float(r_cls[idx]), 4),
            "f1": round(float(f1_cls[idx]), 4),
            "support": int(sup_cls[idx]),
        }
        for idx, lbl in enumerate(label_list)
    }

    return {
        "metrics": {
            "accuracy": round(acc, 4),
            "precision_macro": round(float(p_macro), 4),
            "recall_macro": round(float(r_macro), 4),
            "f1_macro": round(float(f1_macro), 4),
            "precision_weighted": round(float(p_weighted), 4),
            "recall_weighted": round(float(r_weighted), 4),
            "f1_weighted": round(float(f1_weighted), 4),
            "per_class": per_class,
        },
        "confusion_matrix": {
            "labels": label_list,
            "matrix": np.asarray(cm, dtype=int).tolist(),
        },
    }


def compute_regression_metrics(y_true: Any, y_pred: Any) -> Dict[str, Any]:
    """Compute MAE, RMSE, and R^2 on held-out test targets."""
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(root_mean_squared_error(y_true, y_pred))
    r2 = float(r2_score(y_true, y_pred))
    return {
        "metrics": {
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "r2": round(r2, 4),
        },
        "confusion_matrix": None,
    }


def write_metrics_file(
    output_dir: Path,
    *,
    model_name: str,
    task_type: str,
    algorithm: str,
    dataset: Dict[str, Any],
    sample_counts: Dict[str, int],
    metrics: Dict[str, Any],
    confusion_matrix_data: Optional[Dict[str, Any]],
    model_version: str,
    random_seed: int,
    limitations: List[str],
) -> Path:
    """Persist standardized metrics.json under models/<model_name>/metrics.json."""
    output_dir.mkdir(parents=True, exist_ok=True)
    payload = {
        "model_name": model_name,
        "task_type": task_type,
        "status": "TRAINED",
        "algorithm": algorithm,
        "dataset": dataset,
        "sample_counts": sample_counts,
        "metrics": metrics,
        "confusion_matrix": confusion_matrix_data,
        "model_version": model_version,
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": random_seed,
        "limitations": limitations,
    }
    metrics_path = output_dir / "metrics.json"
    metrics_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return metrics_path
