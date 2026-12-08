"""Plant leaf disease inference service using ONNX Runtime / TFLite."""

from functools import lru_cache
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.schemas.disease import DiseaseCandidate, DiseasePredictResponse
from app.services.model_registry import ModelRegistry
from app.utils.image_utils import preprocess_leaf_image


CONFIDENCE_THRESHOLD = 0.55
GUIDANCE_PATH = Path(__file__).resolve().parent.parent / "data" / "disease_guidance.json"


@lru_cache
def load_guidance_map() -> Dict[str, Dict[str, Any]]:
    """Load curated symptoms & prevention guidance JSON (never recommends chemical dosages)."""
    if not GUIDANCE_PATH.is_file():
        return {"_default": {"crop_name": "Crop", "disease_name": "Unknown", "symptoms": [], "prevention_guidance": [], "safety_advice": "Consult a KVK expert."}}
    return json.loads(GUIDANCE_PATH.read_text(encoding="utf-8"))


def _parse_crop_and_disease(raw_label: str) -> Tuple[str, str]:
    guidance_map = load_guidance_map()
    if raw_label in guidance_map:
        entry = guidance_map[raw_label]
        return entry.get("crop_name", raw_label), entry.get("disease_name", raw_label)
    if "___" in raw_label:
        crop_part, dis_part = raw_label.split("___", 1)
        return crop_part.replace("_", " ").strip(), dis_part.replace("_", " ").strip()
    return "Crop Leaf", raw_label.replace("_", " ").strip()


def _to_probabilities(raw_output: np.ndarray) -> np.ndarray:
    arr = np.asarray(raw_output, dtype=np.float32).reshape(-1)
    # If output already looks like probabilities (all >= 0 and sum ~= 1), return normalized
    if np.all(arr >= 0.0) and abs(float(np.sum(arr)) - 1.0) < 1e-2:
        return arr / max(float(np.sum(arr)), 1e-8)
    shifted = arr - np.max(arr)
    exp = np.exp(shifted)
    return exp / np.sum(exp)


def predict_disease(
    registry: ModelRegistry,
    image_bytes: bytes,
    crop_hint: Optional[str] = None,
) -> DiseasePredictResponse:
    """Run ONNX image classification on an uploaded leaf photo with threshold uncertainty gating."""
    entry = registry.require("disease_detection")
    session = entry.artifact
    labels: List[str] = (
        entry.metadata.get("labels")
        or (entry.metrics or {}).get("dataset", {}).get("classes")
        or (entry.metrics or {}).get("confusion_matrix", {}).get("labels")
        or []
    )

    input_meta = session.get_inputs()[0]
    input_shape = input_meta.shape
    # Detect NCHW (batch, 3, 224, 224) vs NHWC (batch, 224, 224, 3)
    layout = "NCHW" if (len(input_shape) == 4 and input_shape[1] == 3) else "NHWC"
    tensor = preprocess_leaf_image(image_bytes, target_size=(224, 224), layout=layout)

    outputs = session.run(None, {input_meta.name: tensor})
    probs = _to_probabilities(outputs[0])

    ranked_idx = np.argsort(probs)[::-1][:3]
    top_candidates: List[DiseaseCandidate] = []
    for idx in ranked_idx:
        raw_lbl = str(labels[idx]) if idx < len(labels) else f"class_{idx}"
        crop_n, dis_n = _parse_crop_and_disease(raw_lbl)
        top_candidates.append(
            DiseaseCandidate(
                label=raw_lbl,
                crop_name=crop_n,
                disease_name=dis_n,
                confidence=round(float(probs[idx]), 4),
            )
        )

    best = top_candidates[0]
    guidance_map = load_guidance_map()
    guidance = guidance_map.get(best.label) or guidance_map.get("_default", {})
    confident = best.confidence >= CONFIDENCE_THRESHOLD
    version = str((entry.metrics or {}).get("model_version", "unknown"))

    if not confident:
        return DiseasePredictResponse(
            diagnosis_status="LOW_CONFIDENCE",
            predicted_class="Not confident, please consult an expert/KVK",
            crop_name=crop_hint or best.crop_name,
            disease_name="Not confident, please consult an expert/KVK",
            confidence=best.confidence,
            confidence_threshold=CONFIDENCE_THRESHOLD,
            top_candidates=top_candidates,
            symptoms=[
                "Model confidence is below the safety threshold for a firm visual diagnosis."
            ],
            prevention_guidance=[
                "Retake the photo in bright natural daylight focusing on a single affected leaf",
                "Bring a physical leaf sample or clearer photo to your nearest Krishi Vigyan Kendra (KVK)",
            ],
            safety_advice=guidance.get(
                "safety_advice",
                "Do not apply any chemical spray without consulting a KVK or agriculture officer.",
            ),
            uncertainty_message=(
                f"Not confident, please consult an expert/KVK (top score {best.confidence * 100:.1f}% "
                f"is below the {CONFIDENCE_THRESHOLD * 100:.0f}% confidence threshold)."
            ),
            crop_hint=crop_hint,
            model_version=version,
            disclaimer=(
                "AI visual check is advisory only. Never apply specific pesticide dosages without "
                "confirmation from a local agriculture officer or KVK."
            ),
        )

    return DiseasePredictResponse(
        diagnosis_status="CONFIDENT",
        predicted_class=best.label,
        crop_name=best.crop_name,
        disease_name=best.disease_name,
        confidence=best.confidence,
        confidence_threshold=CONFIDENCE_THRESHOLD,
        top_candidates=top_candidates,
        symptoms=list(guidance.get("symptoms", [])),
        prevention_guidance=list(guidance.get("prevention_guidance", [])),
        safety_advice=str(
            guidance.get(
                "safety_advice",
                "Confirm with your local KVK or agriculture officer before applying any product.",
            )
        ),
        uncertainty_message=(
            "Trained on controlled/public leaf datasets; field lighting, shadows, or mixed symptoms "
            "can affect predictions. Confirm with a KVK expert before treatment."
        ),
        crop_hint=crop_hint,
        model_version=version,
        disclaimer=(
            "General prevention guidance only — specific pesticide dosages are intentionally omitted. "
            "Confirm diagnosis and approved treatment with an agriculture officer."
        ),
    )
