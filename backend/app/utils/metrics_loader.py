"""Helpers to read and validate per-model evaluation metrics JSON files."""

import json
from pathlib import Path
from typing import Any, Dict, Optional


MODEL_SPECS: Dict[str, Dict[str, Any]] = {
    "crop_recommendation": {
        "display_name": "Crop Recommendation Classifier",
        "task_type": "classification",
        "folder_name": "crop",
        "artifact_filename": "model.joblib",
        "endpoint": "/api/crop/recommend",
        "expected_dataset": "Crop Recommendation Dataset (N, P, K, temperature, humidity, pH, rainfall)",
    },
    "disease_detection": {
        "display_name": "Crop Disease Leaf Classifier",
        "task_type": "classification",
        "folder_name": "disease",
        "artifact_filename": "model.onnx",
        "endpoint": "/api/disease/predict",
        "expected_dataset": "PlantVillage / Rice Leaf Disease Dataset",
    },
    "yield_prediction": {
        "display_name": "Crop Yield Estimator",
        "task_type": "regression",
        "folder_name": "yield_prediction",
        "artifact_filename": "model.joblib",
        "endpoint": "/api/yield/predict",
        "expected_dataset": "India Agriculture Crop Production / Yield Dataset",
    },
    "equipment_recommendation": {
        "display_name": "Smart Farm Equipment Recommender",
        "task_type": "rule_based_scoring",
        "folder_name": "equipment_recommendation",
        "artifact_filename": "equipment_rules.json",
        "endpoint": "/api/equipment/recommend",
        "expected_dataset": "Live Kisan Sangwari Machine Catalog (src/lib/machineSeed.js) + Curated Editable JSON Rules (rule-based scoring, not a trained model)",
    },
}

EXTRA_MODEL_SPECS: Dict[str, Dict[str, Any]] = {
    "mandi_price_forecast": {
        "display_name": "Mandi Price Forecast (Time Series)",
        "folder_name": "price_forecast",
        "endpoint": "/api/price/forecast",
    },
    "installment_trust_score": {
        "display_name": "Installment Risk / Trust Score (Synthetic Support)",
        "folder_name": "trust_score",
        "endpoint": "/api/trust/score",
    },
    "seasonal_machine_demand": {
        "display_name": "Seasonal Machine Demand Outlook",
        "folder_name": "machine_demand",
        "endpoint": "/api/demand/outlook",
    },
    "voice_intent_classifier": {
        "display_name": "Hindi + Chhattisgarhi Voice Intent NLP",
        "folder_name": "voice_intent",
        "endpoint": "/api/voice/intent",
    },
    "listing_anomaly_detector": {
        "display_name": "Listing Anomaly & Duplicate RC Detector (Admin)",
        "folder_name": "listing_anomaly",
        "endpoint": "/api/admin/anomalies",
    },
    "machine_rent_price_suggestion": {
        "display_name": "Machine Rent Price Suggestion (Synthetic-Augmented)",
        "folder_name": "rent_price_suggestion",
        "endpoint": "/api/equipment/suggest-price",
    },
    "seasonal_rainfall": {
        "display_name": "Seasonal Rainfall Outlook (Chhattisgarh 1990–2025)",
        "folder_name": "seasonal_rainfall",
        "endpoint": "/api/weather/forecast",
    },
}


def resolve_model_folder(model_dir: Path, model_name: str) -> Path:
    """Resolve folder under model_dir for a given model spec."""
    spec = MODEL_SPECS.get(model_name) or EXTRA_MODEL_SPECS.get(model_name, {})
    folder_name = spec.get("folder_name", model_name)
    primary = model_dir / folder_name
    if primary.exists():
        return primary
    fallback = model_dir / model_name
    return fallback if fallback.exists() else primary


def load_model_metrics(model_dir: Path, model_name: str) -> Optional[Dict[str, Any]]:
    """Load metrics.json for a model if present and valid JSON; return None otherwise."""
    folder = resolve_model_folder(model_dir, model_name)
    metrics_path = folder / "metrics.json"
    if not metrics_path.is_file():
        return None
    try:
        with metrics_path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else None
    except (OSError, json.JSONDecodeError):
        return None
