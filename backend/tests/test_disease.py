"""Unit and API tests for Crop Disease Detection validation, uncertainty gating, and ONNX inference."""

import io
from pathlib import Path
import re
from types import SimpleNamespace

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image

from app.main import create_app
from app.services.model_registry import LoadedModel, ModelRegistry


def _make_png_bytes(color=(60, 140, 60), size=(256, 256)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color=color).save(buf, format="PNG")
    return buf.getvalue()


class _FakeInputMeta:
    def __init__(self, name="leaf_image", shape=(1, 224, 224, 3)):
        self.name = name
        self.shape = list(shape)


class _FakeOnnxSession:
    def __init__(self, logits_or_probs):
        self._probs = np.array([logits_or_probs], dtype=np.float32)

    def get_inputs(self):
        return [_FakeInputMeta()]

    def run(self, _outputs, _feeds):
        return [self._probs]


def _inject_fake_disease_model(client: TestClient, probs, labels=None):
    labels = labels or [
        "Tomato___Early_blight",
        "Tomato___Late_blight",
        "Potato___healthy",
    ]
    entry = LoadedModel(
        name="disease_detection",
        trained=True,
        artifact=_FakeOnnxSession(probs),
        metrics={"model_version": "test-1.0"},
        metadata={"labels": labels},
    )
    client.app.state.registry._models["disease_detection"] = entry


def test_disease_untrained_returns_503(tmp_path: Path) -> None:
    with TestClient(create_app()) as client:
        reg = ModelRegistry(tmp_path)
        reg.load_all()
        client.app.state.registry = reg

        res = client.post(
            "/api/disease/predict",
            files={"image": ("leaf.png", _make_png_bytes(), "image/png")},
        )
        assert res.status_code == 503
        assert res.json()["status"] == "NOT_TRAINED"


def test_disease_rejects_invalid_mime_type() -> None:
    with TestClient(create_app()) as client:
        _inject_fake_disease_model(client, [0.85, 0.10, 0.05])
        res = client.post(
            "/api/disease/predict",
            files={"image": ("notes.txt", b"not an image", "text/plain")},
        )
        assert res.status_code == 400
        assert "Unsupported image type" in res.json()["detail"]


def test_disease_rejects_corrupted_image_bytes() -> None:
    with TestClient(create_app()) as client:
        _inject_fake_disease_model(client, [0.85, 0.10, 0.05])
        res = client.post(
            "/api/disease/predict",
            files={"image": ("bad.jpg", b"not-a-valid-jpeg", "image/jpeg")},
        )
        assert res.status_code == 400


def test_disease_rejects_oversized_image() -> None:
    with TestClient(create_app()) as client:
        _inject_fake_disease_model(client, [0.85, 0.10, 0.05])
        oversized = b"x" * (5 * 1024 * 1024 + 10)
        res = client.post(
            "/api/disease/predict",
            files={"image": ("huge.jpg", oversized, "image/jpeg")},
        )
        assert res.status_code == 413


def test_disease_low_confidence_gating_advises_kvk() -> None:
    with TestClient(create_app()) as client:
        _inject_fake_disease_model(client, [0.38, 0.34, 0.28])
        res = client.post(
            "/api/disease/predict",
            files={"image": ("ambiguous.png", _make_png_bytes(), "image/png")},
            data={"crop_hint": "Tomato"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["diagnosis_status"] == "LOW_CONFIDENCE"
        assert "Not confident, please consult an expert/KVK" in body["predicted_class"]
        assert "Not confident, please consult an expert/KVK" in body["uncertainty_message"]
        assert len(body["top_candidates"]) == 3


def test_disease_trained_onnx_inference_returns_guidance_without_doses() -> None:
    models_dir = Path(__file__).resolve().parent.parent / "models"
    onnx_file = models_dir / "disease" / "model.onnx"
    if not onnx_file.is_file():
        return

    with TestClient(create_app()) as client:
        # Use a sample image from local PlantVillage dataset if present, else synthetic green image
        sample_dir = Path(__file__).resolve().parent.parent / "datasets" / "plant_disease"
        sample_imgs = list(sample_dir.rglob("*.jpg")) + list(sample_dir.rglob("*.JPG"))
        if sample_imgs:
            img_bytes = sample_imgs[0].read_bytes()
            mime = "image/jpeg"
        else:
            img_bytes = _make_png_bytes()
            mime = "image/png"

        res = client.post(
            "/api/disease/predict",
            files={"image": ("leaf.jpg", img_bytes, mime)},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "OK"
        assert body["diagnosis_status"] in ("CONFIDENT", "LOW_CONFIDENCE")
        assert len(body["top_candidates"]) == 3
        confs = [c["confidence"] for c in body["top_candidates"]]
        assert confs == sorted(confs, reverse=True)
        assert body["symptoms"]
        assert body["prevention_guidance"]
        assert body["safety_advice"]

        # Never recommend specific chemical pesticide doses
        combined_text = " ".join(
            body["symptoms"] + body["prevention_guidance"] + [body["safety_advice"], body["disclaimer"]]
        ).lower()
        assert not re.search(r"\b\d+(\.\d+)?\s*(ml/l|g/l|kg/ha|ml per|grams per|ppm)\b", combined_text)
