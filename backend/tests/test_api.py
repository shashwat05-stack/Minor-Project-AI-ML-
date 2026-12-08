"""Tests for FastAPI health, model status/metrics, and 503 NOT_TRAINED guarantees."""

import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app
from app.services.model_registry import ModelRegistry


def _client_with_empty_models(tmp_path: Path) -> TestClient:
    app = create_app()
    client = TestClient(app)
    # Point registry to empty temp dir so test never depends on local trained artifacts
    empty_registry = ModelRegistry(tmp_path)
    empty_registry.load_all()
    app.state.registry = empty_registry
    return client


def test_health_endpoint(tmp_path: Path) -> None:
    with _client_with_empty_models(tmp_path) as client:
        # Ensure empty registry after lifespan
        empty_registry = ModelRegistry(tmp_path)
        empty_registry.load_all()
        client.app.state.registry = empty_registry

        res = client.get("/api/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"
        assert data["models_loaded"]["crop_recommendation"] == "NOT_TRAINED"
        assert data["models_loaded"]["disease_detection"] == "NOT_TRAINED"
        assert data["models_loaded"]["yield_prediction"] == "NOT_TRAINED"
        assert data["models_loaded"]["equipment_recommendation"] == "RULE_BASED"


def test_models_metrics_and_info_when_untrained(tmp_path: Path) -> None:
    with TestClient(create_app()) as client:
        empty_registry = ModelRegistry(tmp_path)
        empty_registry.load_all()
        client.app.state.registry = empty_registry

        metrics_res = client.get("/api/models/metrics")
        assert metrics_res.status_code == 200
        models = metrics_res.json()["models"]
        for name in ("crop_recommendation", "disease_detection", "yield_prediction"):
            assert models[name]["status"] == "NOT_TRAINED"
            assert models[name]["metrics"] is None
        assert models["equipment_recommendation"]["status"] == "RULE_BASED"
        assert models["equipment_recommendation"]["metrics"] is None

        info_res = client.get("/api/models/info")
        assert info_res.status_code == 200
        assert len(info_res.json()["models"]) == 4


def test_untrained_prediction_endpoints_return_503_not_trained(tmp_path: Path) -> None:
    with TestClient(create_app()) as client:
        empty_registry = ModelRegistry(tmp_path)
        empty_registry.load_all()
        client.app.state.registry = empty_registry

        r1 = client.post(
            "/api/crop/recommend",
            json={
                "nitrogen": 90,
                "phosphorus": 42,
                "potassium": 43,
                "temperature": 24.5,
                "humidity": 82.0,
                "ph": 6.5,
                "rainfall": 202.0,
            },
        )
        assert r1.status_code == 503
        assert r1.json()["status"] == "NOT_TRAINED"

        r2 = client.post(
            "/api/yield/predict",
            json={
                "state": "Chhattisgarh",
                "season": "Kharif",
                "crop": "Rice",
                "area_hectares": 2.0,
                "annual_rainfall": 1200.0,
                "fertilizer_kg": 180.0,
                "pesticide_kg": 4.0,
            },
        )
        assert r2.status_code == 503
        assert r2.json()["status"] == "NOT_TRAINED"

        buf = io.BytesIO()
        Image.new("RGB", (32, 32), color=(40, 140, 60)).save(buf, format="PNG")
        buf.seek(0)
        r4 = client.post(
            "/api/disease/predict",
            files={"image": ("leaf.png", buf, "image/png")},
        )
        assert r4.status_code == 503
        assert r4.json()["status"] == "NOT_TRAINED"
