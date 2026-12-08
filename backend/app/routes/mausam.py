"""FastAPI routes for Mausam Farm Weather Advisor, Crop Calendar, Gemini Explainer, and Alert Subscriptions."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query

from app.schemas.mausam import (
    AlertSubscribeRequest,
    AlertSubscriptionRecord,
    DistrictCoordItem,
    MausamAdvisorResponse,
    WeatherExplainRequest,
    WeatherExplainResponse,
)
from app.services.mausam_service import (
    build_mausam_advisor_response,
    create_alert_subscription,
    explain_weather_simple,
    list_alert_subscriptions,
    load_crop_calendar,
    load_districts_map,
)

router = APIRouter(prefix="/api/weather", tags=["mausam-weather"])


@router.get("/districts", response_model=List[DistrictCoordItem])
def get_weather_districts() -> List[DistrictCoordItem]:
    """Return verified coordinates for all 33 Chhattisgarh districts."""
    return list(load_districts_map().values())


@router.get("/crop-calendar")
def get_weather_crop_calendar() -> Dict[str, Any]:
    """Return the documented editable Chhattisgarh crop-stage calendar and advisory rules JSON."""
    return load_crop_calendar()


@router.get("/forecast", response_model=MausamAdvisorResponse)
async def get_weather_forecast(
    district: str = Query(default="durg"),
    days: int = Query(default=8, ge=1, le=16),
    crop: str = Query(default="paddy"),
    sowing_date: Optional[str] = Query(default=None),
    area_acres: float = Query(default=2.0, ge=0.2, le=500.0),
) -> MausamAdvisorResponse:
    """Proxy Open-Meteo hourly/daily forecast with caching, IMD alerts, rules, and 5-month outlook."""
    try:
        return await build_mausam_advisor_response(
            district_id=district,
            days=days,
            crop_id=crop,
            sowing_date=sowing_date,
            area_acres=area_acres,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/explain", response_model=WeatherExplainResponse)
async def post_weather_explain(req: WeatherExplainRequest) -> WeatherExplainResponse:
    """Generate simple farmer summary strictly grounded in displayed weather & advisory numbers."""
    return await explain_weather_simple(req)


@router.post("/subscribe", response_model=AlertSubscriptionRecord)
async def post_weather_subscribe(req: AlertSubscribeRequest) -> AlertSubscriptionRecord:
    """Save a district weather alert threshold subscription and evaluate current 72h trigger status."""
    return await create_alert_subscription(req)


@router.get("/subscriptions", response_model=List[AlertSubscriptionRecord])
def get_weather_subscriptions() -> List[AlertSubscriptionRecord]:
    """List saved local district alert subscriptions."""
    return list_alert_subscriptions()
