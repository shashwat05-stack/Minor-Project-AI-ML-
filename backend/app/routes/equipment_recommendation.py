"""Farm equipment recommendation routes (transparent rule-based scoring engine)."""

from typing import Any, Dict

from fastapi import APIRouter, HTTPException, status

from app.schemas.equipment import EquipmentRecommendRequest, EquipmentRecommendResponse
from app.services.equipment_service import (
    load_equipment_rules,
    load_purchase_prices,
    recommend_equipment_rule_based,
)

router = APIRouter(prefix="/api/equipment", tags=["equipment"])


@router.get("/rules")
def get_equipment_rules() -> Dict[str, Any]:
    """Return editable rule-based scoring weights, operation mappings, and illustrative prices."""
    return {
        "engine_type": "rule-based scoring, not a trained model",
        "rules": load_equipment_rules(),
        "illustrative_purchase_prices": load_purchase_prices(),
    }


@router.post("/recommend", response_model=EquipmentRecommendResponse)
def recommend_equipment_route(
    payload: EquipmentRecommendRequest,
) -> EquipmentRecommendResponse:
    """Score and rank real catalog machines with cost & illustrative Rent-vs-Buy estimates."""
    try:
        return recommend_equipment_rule_based(payload)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"status": "RULES_UNAVAILABLE", "message": str(exc)},
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
