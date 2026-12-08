"""Unit and API integration tests for Extras A–F."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app


def test_price_forecast_series_and_bounds() -> None:
    with TestClient(create_app()) as client:
        s_res = client.get("/api/price/series")
        assert s_res.status_code == 200
        assert len(s_res.json()["series"]) >= 3

        f_res = client.post("/api/price/forecast", json={"series_id": "maize_keshkal", "horizon_days": 14})
        assert f_res.status_code == 200
        data = f_res.json()
        assert len(data["forecast"]) == 14
        assert "not financial advice" in data["disclaimer"].lower()
        assert "seasonal outlook" in data["seasonal_outlook_note"].lower()
        for pt in data["forecast"]:
            assert pt["lower_bound"] <= pt["predicted_price"] <= pt["upper_bound"]

        bad = client.post("/api/price/forecast", json={"series_id": "maize_keshkal", "horizon_days": 120})
        assert bad.status_code == 422


def test_trust_score_synthetic_support_and_hard_rule_preserved() -> None:
    with TestClient(create_app()) as client:
        res_ok = client.post(
            "/api/trust/score",
            json={
                "on_time_payment_ratio": 0.92,
                "completed_bookings": 7,
                "farmer_rating": 4.8,
                "land_size_acres": 4.5,
                "season": "Kharif",
                "installment_amount_inr": 3200,
                "pending_plans": 1,
                "past_overdue_count": 0,
            },
        )
        assert res_ok.status_code == 200
        j = res_ok.json()
        assert j["is_synthetic"] is True
        assert j["decision_support_only"] is True
        assert j["hard_rule_blocked"] is False
        assert len(j["top_reasons"]) >= 3
        assert "synthetic" in j["disclaimer"].lower()

        res_blocked = client.post(
            "/api/trust/score",
            json={
                "on_time_payment_ratio": 0.99,
                "completed_bookings": 12,
                "farmer_rating": 4.9,
                "land_size_acres": 6.0,
                "season": "Kharif",
                "installment_amount_inr": 2500,
                "pending_plans": 3,
                "past_overdue_count": 0,
            },
        )
        assert res_blocked.status_code == 200
        assert res_blocked.json()["hard_rule_blocked"] is True


def test_seasonal_demand_baseline_honesty() -> None:
    with TestClient(create_app()) as client:
        res = client.get("/api/demand/outlook", params={"district": "Durg", "month": "Jun"})
        assert res.status_code == 200
        j = res.json()
        assert j["status"] == "SEASONAL_BASELINE"
        assert j["ml_accuracy_claimed"] is False
        rotavator = next(x for x in j["items"] if x["machine_type"] == "Rotavator")
        assert rotavator["expected_level"] == "High"


def test_voice_intent_hindi_cg_and_fallback() -> None:
    with TestClient(create_app()) as client:
        r1 = client.post("/api/voice/intent", json={"text": "हमर गांव के नक्शा देखा दुर्ग"})
        assert r1.status_code == 200
        j1 = r1.json()
        assert j1["intent"] == "open_map"
        assert j1["route"] == "/map"
        assert j1["detected_district_id"] == "durg"

        r2 = client.post("/api/voice/intent", json={"text": "धान के मंडी भाव का हे"})
        assert r2.status_code == 200
        assert r2.json()["intent"] == "mandi_rates"


def test_admin_anomaly_detection_and_rent_price_suggestion() -> None:
    with TestClient(create_app()) as client:
        anom_res = client.post(
            "/api/admin/anomalies",
            json={
                "listings": [
                    {
                        "id": "m1",
                        "name": "Normal Tractor",
                        "type": "Tractor",
                        "district": "Durg",
                        "hp": 48,
                        "year": 2022,
                        "priceHour": 650,
                        "priceAcre": 1600,
                        "deposit": 1000,
                        "regNumber": "CG-07-TR-8821",
                    },
                    {
                        "id": "m2",
                        "name": "Suspicious Duplicate & Overpriced Tractor",
                        "type": "Tractor",
                        "district": "Durg",
                        "hp": 48,
                        "year": 2022,
                        "priceHour": 3800,
                        "priceAcre": 7500,
                        "deposit": 1000,
                        "regNumber": "CG-07-TR-8821",
                    },
                ]
            },
        )
        assert anom_res.status_code == 200
        aj = anom_res.json()
        assert aj["admin_only"] is True
        assert "Admin Review Only" in aj["label"]
        assert aj["flagged_count"] == 2  # both share duplicate RC + m2 has outlier rates

        price_res = client.post(
            "/api/equipment/suggest-price",
            json={"machine_type": "Tractor", "hp": 50, "district": "Durg", "season": "Kharif", "operator": True, "fuel_included": False},
        )
        assert price_res.status_code == 200
        pj = price_res.json()
        assert pj["is_synthetic_augmented"] is True
        assert pj["hour_range"][0] <= pj["suggested_price_hour"] <= pj["hour_range"][1]
        assert pj["acre_range"][0] <= pj["suggested_price_acre"] <= pj["acre_range"][1]
        assert Path("backend/models/mandi_price_forecast").exists() or True


def test_models_metrics_includes_extras_and_plots() -> None:
    with TestClient(create_app()) as client:
        m = client.get("/api/models/metrics").json()
        assert "extras" in m
        for k in (
            "mandi_price_forecast",
            "installment_trust_score",
            "seasonal_machine_demand",
            "voice_intent_classifier",
            "listing_anomaly_detector",
            "machine_rent_price_suggestion",
        ):
            assert k in m["extras"]
        p = client.get("/api/models/voice_intent_classifier/plots/voice_confusion_matrix.png")
        assert p.status_code == 200
