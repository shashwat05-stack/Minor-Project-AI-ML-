"""Tests for academic Model Performance endpoints, plot serving, and user-isolated History DB."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app
from app.services.history_db import HistoryDatabase


def test_models_metrics_includes_cards_and_plots() -> None:
    with TestClient(create_app()) as client:
        res = client.get("/api/models/metrics")
        assert res.status_code == 200
        models = res.json()["models"]

        assert models["crop_recommendation"]["model_card"]["intended_use"]
        assert "confusion_matrix.png" in (models["crop_recommendation"]["available_plots"] or [])

        assert models["disease_detection"]["model_card"]["ethical_notes"]
        assert "gradcam_samples.png" in (models["disease_detection"]["available_plots"] or [])

        assert models["yield_prediction"]["per_crop_errors"]
        assert "actual_vs_predicted.png" in (models["yield_prediction"]["available_plots"] or [])

        assert models["equipment_recommendation"]["status"] == "RULE_BASED"
        assert models["equipment_recommendation"]["metrics"] is None


def test_model_plot_serving_and_traversal_protection() -> None:
    with TestClient(create_app()) as client:
        ok = client.get("/api/models/disease_detection/plots/gradcam_samples.png")
        assert ok.status_code == 200
        assert ok.headers["content-type"] == "image/png"

        bad = client.get("/api/models/disease_detection/plots/../../secret.txt")
        assert bad.status_code == 404


def test_prediction_history_persistence_and_user_isolation(tmp_path: Path) -> None:
    with TestClient(create_app()) as client:
        client.app.state.history_db = HistoryDatabase(db_path=tmp_path / "hist.db")

        c1 = client.post(
            "/api/history",
            json={
                "user_id": "alice@cg.in",
                "tool_type": "disease",
                "title": "Tomato — Early Blight (91%)",
                "inputs": {"fileName": "leaf.jpg"},
                "outputs": {"disease_name": "Early Blight"},
                "image_sha256": "a" * 64,
                "model_version": "1.0.0",
            },
        )
        assert c1.status_code == 200
        item_id = c1.json()["id"]

        # Alice can list her row; Bob sees 0 rows and cannot delete Alice's row
        alice_rows = client.get("/api/history?user_id=alice@cg.in").json()
        assert alice_rows["count"] == 1
        assert alice_rows["items"][0]["image_sha256"] == "a" * 64

        bob_rows = client.get("/api/history?user_id=bob@cg.in").json()
        assert bob_rows["count"] == 0

        bob_del = client.delete(f"/api/history/{item_id}?user_id=bob@cg.in")
        assert bob_del.status_code == 404

        alice_del = client.delete(f"/api/history/{item_id}?user_id=alice@cg.in")
        assert alice_del.status_code == 200
        assert client.get("/api/history?user_id=alice@cg.in").json()["count"] == 0
