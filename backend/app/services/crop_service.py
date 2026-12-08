"""Crop recommendation inference service."""

from typing import Dict, List

import numpy as np

from app.schemas.crop import (
    CropCandidate,
    CropRecommendRequest,
    CropRecommendResponse,
    FeatureContribution,
)
from app.services.model_registry import ModelRegistry


FEATURE_NAMES: List[str] = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
FEATURE_LABELS: Dict[str, str] = {
    "N": "Nitrogen (N)",
    "P": "Phosphorus (P)",
    "K": "Potassium (K)",
    "temperature": "Temperature",
    "humidity": "Humidity",
    "ph": "Soil pH",
    "rainfall": "Rainfall",
}


def _extract_model_and_metadata(artifact: object):
    """Support either a raw sklearn Pipeline/estimator or a dict bundle with metadata."""
    if isinstance(artifact, dict) and "pipeline" in artifact:
        return artifact["pipeline"], artifact.get("feature_importances") or {}
    return artifact, {}


def recommend_crop(registry: ModelRegistry, payload: CropRecommendRequest) -> CropRecommendResponse:
    """Predict top 3 crops using model.predict_proba and generate a feature-grounded explanation."""
    entry = registry.require("crop_recommendation")
    pipeline, stored_importances = _extract_model_and_metadata(entry.artifact)
    metrics_importances = (entry.metrics or {}).get("feature_importances") or {}
    importances_map: Dict[str, float] = stored_importances or metrics_importances

    values = [
        float(payload.nitrogen),
        float(payload.phosphorus),
        float(payload.potassium),
        float(payload.temperature),
        float(payload.humidity),
        float(payload.ph),
        float(payload.rainfall),
    ]
    features = np.array([values], dtype=np.float64)

    if hasattr(pipeline, "predict_proba"):
        probs = pipeline.predict_proba(features)[0]
        # Handle string or integer-encoded classes cleanly
        raw_classes = list(pipeline.classes_)
        label_decoder = (entry.artifact.get("label_encoder") if isinstance(entry.artifact, dict) else None)
        if label_decoder is not None:
            classes = [str(label_decoder.inverse_transform([c])[0]) for c in raw_classes]
        else:
            classes = [str(c) for c in raw_classes]

        ranked_idx = np.argsort(probs)[::-1][:3]
        top_candidates = [
            CropCandidate(crop=classes[i], probability=round(float(probs[i]), 4))
            for i in ranked_idx
        ]
    else:
        pred = str(pipeline.predict(features)[0])
        top_candidates = [CropCandidate(crop=pred, probability=1.0)]

    best = top_candidates[0]
    input_summary = dict(zip(FEATURE_NAMES, [round(v, 2) for v in values]))

    # Build top contributing features list using trained model feature importances
    ranked_features = sorted(
        FEATURE_NAMES,
        key=lambda f: float(importances_map.get(f, 0.0)),
        reverse=True,
    )
    top_features = [
        FeatureContribution(
            feature=f,
            value=input_summary[f],
            importance=round(float(importances_map.get(f, 0.0)), 4),
        )
        for f in ranked_features[:3]
    ]

    top_desc = ", ".join(
        f"{FEATURE_LABELS[f.feature]}={f.value} (weight {f.importance:.2f})"
        for f in top_features
    )
    explanation = (
        f"'{best.crop}' scored highest ({best.probability * 100:.1f}% model confidence) "
        f"driven mainly by {top_desc}."
    )

    version = str((entry.metrics or {}).get("model_version", "unknown"))
    return CropRecommendResponse(
        recommended_crop=best.crop,
        confidence=best.probability,
        top_candidates=top_candidates,
        input_summary=input_summary,
        explanation=explanation,
        top_features=top_features,
        model_version=version,
        disclaimer=(
            "Model probabilities reflect classifier confidence on training data patterns, "
            "not a guarantee of agricultural success. Verify seed choice and soil health with your local KVK."
        ),
    )
