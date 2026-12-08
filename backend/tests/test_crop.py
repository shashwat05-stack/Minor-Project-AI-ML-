"""Unit and API tests for Crop Recommendation validation, inference, and weather helper."""

import asyncio
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.crop import WeatherConvenienceResponse
from app.services.model_registry import ModelRegistry


def test_crop_input_validation_rejects_out_of_range() -> None:
    with TestClient(create_app()) as client:
        # Negative nitrogen & out-of-range pH (> 10.0)
        res = client.post(
            "/api/crop/recommend",
            json={
                "nitrogen": -5,
                "phosphorus": 40,
                "potassium": 40,
                "temperature": 25,
                "humidity": 80,
                "ph": 12.5,
                "rainfall": 200,
            },
        )
        assert res.status_code == 422


def test_crop_recommend_untrained_returns_503(tmp_path: Path) -> None:
    with TestClient(create_app()) as client:
        reg = ModelRegistry(tmp_path)
        reg.load_all()
        client.app.state.registry = reg

        res = client.post(
            "/api/crop/recommend",
            json={
                "nitrogen": 90,
                "phosphorus": 42,
                "potassium": 43,
                "temperature": 21.0,
                "humidity": 82.0,
                "ph": 6.5,
                "rainfall": 203.0,
            },
        )
        assert res.status_code == 503
        assert res.json()["status"] == "NOT_TRAINED"


def test_crop_recommend_trained_model_returns_top_3_and_explanation() -> None:
    models_dir = Path(__file__).resolve().parent.parent / "models"
    crop_model = models_dir / "crop" / "model.joblib"
    if not crop_model.is_file():
        return  # Skip trained-inference assertions only if model not yet trained

    with TestClient(create_app()) as client:
        res = client.post(
            "/api/crop/recommend",
            json={
                "N": 90,
                "P": 42,
                "K": 43,
                "temperature": 20.9,
                "humidity": 82.0,
                "ph": 6.5,
                "rainfall": 203.0,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "OK"
        assert len(body["top_candidates"]) == 3
        probs = [c["probability"] for c in body["top_candidates"]]
        assert probs == sorted(probs, reverse=True)
        assert 0.0 <= body["confidence"] <= 1.0
        assert body["input_summary"]["N"] == 90.0
        assert len(body["top_features"]) == 3
        assert "not a guarantee" in body["disclaimer"].lower()


def test_weather_defaults_helper_mocked() -> None:
    mock_resp = WeatherConvenienceResponse(
        district="Durg",
        latitude=21.1904,
        longitude=81.2849,
        temperature_c=29.5,
        humidity_pct=65.0,
        rainfall_mm_recent_7d=14.2,
        convenience_only=True,
        note="Optional live weather convenience from Open-Meteo.",
    )
    with patch(
        "app.routes.crop_recommendation.fetch_district_weather_defaults",
        new=AsyncMock(return_value=mock_resp),
    ):
        with TestClient(create_app()) as client:
            res = client.get("/api/crop/weather-defaults?district=durg")
            assert res.status_code == 200
            data = res.json()
            assert data["district"] == "Durg"
            assert data["convenience_only"] is True
            assert data["temperature_c"] == 29.5
