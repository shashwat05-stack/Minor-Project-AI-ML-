"""Unit and API tests for the transparent Rule-Based Equipment Recommendation engine."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_equipment_rules_endpoint_exposes_transparent_weights_and_prices() -> None:
    with TestClient(create_app()) as client:
        res = client.get("/api/equipment/rules")
        assert res.status_code == 200
        body = res.json()
        assert body["engine_type"] == "rule-based scoring, not a trained model"
        assert "suitability" in body["rules"]["default_weights"]
        assert body["illustrative_purchase_prices"]["label"] == "illustrative"


def test_equipment_ranking_same_district_and_score_breakdown() -> None:
    with TestClient(create_app()) as client:
        res = client.post(
            "/api/equipment/recommend",
            json={
                "crop": "Paddy",
                "land_acres": 3.0,
                "district": "Durg",
                "season": "Kharif",
                "operation": "land preparation",
                "duration_unit": "acres",
                "operator_required": True,
                "pending_installment_plans": 1,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "OK"
        assert body["engine_type"] == "rule-based scoring, not a trained model"
        recs = body["recommendations"]
        assert len(recs) >= 3
        scores = [r["score_breakdown"]["total_score"] for r in recs]
        assert scores == sorted(scores, reverse=True)
        # Same-district Durg Rotavator or Tractor should rank near top
        top = recs[0]
        assert top["district"] == "durg"
        assert top["why_recommended"]
        assert top["booking_url"].startswith(f"/book/{top['machine_id']}?")
        assert top["rent_vs_buy"]["price_label"] == "illustrative"
        # Pricing parity check: base + operator + fuel + fee == rent_total
        c = top["cost_estimate"]
        assert c["base_rent_inr"] + c["operator_fee_inr"] + c["fuel_estimate_inr"] + c["platform_fee_inr"] == c["rent_total_inr"]


def test_equipment_budget_filtering_excludes_expensive_machines() -> None:
    with TestClient(create_app()) as client:
        # 2 acres spraying: Boom Sprayer (~₹1,227) fits <= ₹1,300 while Kisan Drone (~₹1,639) & Tractors are filtered out
        res = client.post(
            "/api/equipment/recommend",
            json={
                "crop": "Paddy",
                "land_acres": 2.0,
                "district": "Raipur",
                "season": "Kharif",
                "operation": "spraying",
                "budget_inr": 1300,
                "duration_unit": "acres",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "OK"
        ids = [r["machine_id"] for r in body["recommendations"]]
        assert "machine-sprayer-1" in ids
        assert "machine-drone-1" not in ids
        for rec in body["recommendations"]:
            assert rec["cost_estimate"]["rent_total_inr"] <= 1300


def test_equipment_no_machines_found_returns_honest_empty_state() -> None:
    with TestClient(create_app()) as client:
        # Budget ₹200 for 10 acres harvesting will filter out every real machine honestly
        res = client.post(
            "/api/equipment/recommend",
            json={
                "crop": "Paddy",
                "land_acres": 10.0,
                "district": "Durg",
                "season": "Kharif",
                "operation": "harvesting",
                "budget_inr": 200,
                "duration_unit": "acres",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "EMPTY"
        assert body["recommendations"] == []
        assert body["empty_state_message"] is not None
        assert "exceeded budget" in body["empty_state_message"]


def test_equipment_respects_max_3_pending_installment_plans_and_date_availability() -> None:
    with TestClient(create_app()) as client:
        res = client.post(
            "/api/equipment/recommend",
            json={
                "crop": "Paddy",
                "land_acres": 4.0,
                "district": "Raipur",
                "season": "Kharif",
                "operation": "harvesting",
                "requested_date": "2026-11-10",
                "booked_machine_dates": {"machine-harvester-1": ["2026-11-10"]},
                "pending_installment_plans": 3,
                "custom_purchase_price_inr": 2000000,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "OK"
        ids = [r["machine_id"] for r in body["recommendations"]]
        # Booked machine excluded cleanly on requested_date
        assert "machine-harvester-1" not in ids
        # 3 pending plans -> installments blocked cleanly
        top = body["recommendations"][0]
        assert top["installment_eligibility"]["eligible"] is False
        assert "3/3" in top["installment_eligibility"]["reason"]
        assert top["rent_vs_buy"]["purchase_price_source"] == "user_provided"
        assert top["rent_vs_buy"]["purchase_price_inr"] == 2000000
