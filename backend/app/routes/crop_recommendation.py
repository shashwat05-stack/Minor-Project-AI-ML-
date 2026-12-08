"""Crop recommendation and optional Open-Meteo convenience routes."""

from fastapi import APIRouter, HTTPException, Query, Request
import httpx

from app.schemas.crop import (
    CropRecommendRequest,
    CropRecommendResponse,
    WeatherConvenienceResponse,
)
from app.services.crop_service import recommend_crop
from app.services.weather_helper import fetch_district_weather_defaults

router = APIRouter(prefix="/api/crop", tags=["crop"])


@router.post("/recommend", response_model=CropRecommendResponse)
def recommend_crop_route(payload: CropRecommendRequest, request: Request) -> CropRecommendResponse:
    """Recommend top 3 crops based on soil NPK, pH, temperature, humidity, and rainfall."""
    return recommend_crop(request.app.state.registry, payload)


@router.get("/weather-defaults", response_model=WeatherConvenienceResponse)
async def get_weather_defaults(
    district: str = Query(default="durg", description="Chhattisgarh district slug (e.g. durg, raipur, bastar)"),
) -> WeatherConvenienceResponse:
    """Optional convenience endpoint fetching live weather from Open-Meteo (no API key required)."""
    try:
        return await fetch_district_weather_defaults(district)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Optional Open-Meteo weather lookup failed: {exc}",
        ) from exc
