"""Unit and API tests for Crop Yield Prediction validation, unit conversion, and inference."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app
from app.services.model_registry import ModelRegistry


def test_yield_untrained_returns_503(tmp_path: Path) -> None:
    with TestClient(create_app()) as client:
        reg = ModelRegistry(tmp_path)
        reg.load_all()
        client.app.state.registry = reg

        res = client.post(
            "/api/yield/predict",
            json={
                "district": "Raipur",
                "season": "Kharif",
                "crop": "Rice",
                "area": 2.0,
                "area_unit": "hectares",
                "rainfall": 1150.0,
                "temperature": 28.0,
            },
        )
        assert res.status_code == 503
        assert res.json()["status"] == "NOT_TRAINED"


def test_yield_validation_rejects_invalid_numeric_inputs() -> None:
    with TestClient(create_app()) as client:
        res = client.post(
            "/api/yield/predict",
            json={
                "district": "Raipur",
                "season": "Kharif",
                "crop": "Rice",
                "area": -1.5,
                "area_unit": "acres",
                "rainfall": 1100.0,
                "temperature": 65.0,
            },
        )
        assert res.status_code == 422


def test_yield_rejects_unknown_crop_and_district() -> None:
    models_dir = Path(__file__).resolve().parent.parent / "models"
    if not (models_dir / "yield_prediction" / "model.joblib").is_file():
        return

    with TestClient(create_app()) as client:
        r_crop = client.post(
            "/api/yield/predict",
            json={
                "district": "Raipur",
                "season": "Kharif",
                "crop": "MartianDragonFruit",
                "area": 2.0,
                "area_unit": "hectares",
                "rainfall": 1100.0,
                "temperature": 27.5,
            },
        )
        assert r_crop.status_code == 422
        assert "Unknown crop" in r_crop.json()["detail"]

        r_dist = client.post(
            "/api/yield/predict",
            json={
                "district": "Mumbai",
                "season": "Kharif",
                "crop": "Rice",
                "area": 2.0,
                "area_unit": "hectares",
                "rainfall": 1100.0,
                "temperature": 27.5,
            },
        )
        assert r_dist.status_code == 422
        assert "Unknown or missing district" in r_dist.json()["detail"]


def test_yield_trained_inference_acres_conversion_and_historical_benchmark() -> None:
    models_dir = Path(__file__).resolve().parent.parent / "models"
    if not (models_dir / "yield_prediction" / "model.joblib").is_file():
        return

    with TestClient(create_app()) as client:
        opts = client.get("/api/yield/options")
        assert opts.status_code == 200
        assert "Rice" in opts.json()["crops"]
        assert "Durg" in opts.json()["districts"]

        r_ha = client.post(
            "/api/yield/predict",
            json={
                "district": "durg",
                "season": "Kharif",
                "crop": "paddy",
                "area": 2.0,
                "area_unit": "hectares",
                "rainfall": 1120.0,
                "temperature": 27.8,
            },
        )
        assert r_ha.status_code == 200
        b_ha = r_ha.json()
        assert b_ha["crop"] == "Rice"
        assert b_ha["district"] == "Durg"
        assert b_ha["area_hectares"] == 2.0
        low, high = b_ha["typical_yield_range_tonnes_per_hectare"]
        assert low <= b_ha["predicted_yield_tonnes_per_hectare"] <= high
        assert b_ha["historical_comparison"]["mean_yield_tonnes_per_hectare"] is not None
        assert "not a guaranteed" in b_ha["disclaimer"].lower()

        r_acres = client.post(
            "/api/yield/predict",
            json={
                "district": "Durg",
                "season": "Kharif",
                "crop": "Rice",
                "area": 5.0,
                "area_unit": "acres",
                "rainfall": 1120.0,
                "temperature": 27.8,
            },
        )
        assert r_acres.status_code == 200
        b_ac = r_acres.json()
        assert abs(b_ac["area_hectares"] - 5.0 * 0.40468564224) < 1e-3
        assert abs(
            b_ac["estimated_total_production_tonnes"]
            - b_ac["predicted_yield_tonnes_per_hectare"] * b_ac["area_hectares"]
        ) < 0.05
