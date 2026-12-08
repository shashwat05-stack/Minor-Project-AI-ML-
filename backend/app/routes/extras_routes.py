"""FastAPI routes for Extras A–F (Mandi Price Forecast, Trust Score, Demand, Voice NLP, Admin Anomalies, Rent Price)."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Query

from app.config import get_settings
from app.schemas.extras import (
    AnomalyAuditRequest,
    AnomalyAuditResponse,
    DemandOutlookResponse,
    RentPriceSuggestRequest,
    RentPriceSuggestResponse,
    VoiceIntentRequest,
    VoiceIntentResponse,
)
from app.schemas.price import PriceForecastRequest, PriceForecastResponse
from app.schemas.trust import TrustScoreRequest, TrustScoreResponse
from app.services.extras_service import (
    audit_listing_anomalies,
    classify_voice_intent,
    forecast_mandi_price,
    get_seasonal_demand_outlook,
    list_price_series,
    score_installment_trust,
    suggest_owner_rent_price,
)

router = APIRouter(tags=["intelligence-extras"])


@router.get("/api/price/series")
def get_price_series() -> Dict[str, List[Dict[str, Any]]]:
    settings = get_settings()
    return {"series": list_price_series(settings.model_dir)}


@router.post("/api/price/forecast", response_model=PriceForecastResponse)
def post_price_forecast(req: PriceForecastRequest) -> PriceForecastResponse:
    settings = get_settings()
    return forecast_mandi_price(req, settings.model_dir)


@router.post("/api/trust/score", response_model=TrustScoreResponse)
def post_trust_score(req: TrustScoreRequest) -> TrustScoreResponse:
    settings = get_settings()
    return score_installment_trust(req, settings.model_dir)


@router.get("/api/demand/outlook", response_model=DemandOutlookResponse)
def get_demand_outlook(
    district: str = Query(default="Durg"),
    month: Optional[str] = Query(default=None),
) -> DemandOutlookResponse:
    settings = get_settings()
    return get_seasonal_demand_outlook(district, month, settings.model_dir)


@router.post("/api/voice/intent", response_model=VoiceIntentResponse)
def post_voice_intent(req: VoiceIntentRequest) -> VoiceIntentResponse:
    settings = get_settings()
    return classify_voice_intent(req.text, settings.model_dir)


@router.post("/api/admin/anomalies", response_model=AnomalyAuditResponse)
def post_admin_anomalies(req: AnomalyAuditRequest) -> AnomalyAuditResponse:
    settings = get_settings()
    return audit_listing_anomalies(req, settings.model_dir)


@router.post("/api/equipment/suggest-price", response_model=RentPriceSuggestResponse)
def post_suggest_rent_price(req: RentPriceSuggestRequest) -> RentPriceSuggestResponse:
    settings = get_settings()
    return suggest_owner_rent_price(req, settings.model_dir)
