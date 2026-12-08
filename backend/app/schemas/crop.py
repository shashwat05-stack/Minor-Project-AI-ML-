"""Schemas for Crop Recommendation endpoint and optional weather convenience helper."""

from typing import Dict, List, Optional
from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class CropRecommendRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    nitrogen: float = Field(
        ...,
        ge=0,
        le=200,
        validation_alias=AliasChoices("nitrogen", "N"),
        description="Soil Nitrogen (N) ratio (0–200 kg/ha)",
    )
    phosphorus: float = Field(
        ...,
        ge=0,
        le=200,
        validation_alias=AliasChoices("phosphorus", "P"),
        description="Soil Phosphorus (P) ratio (0–200 kg/ha)",
    )
    potassium: float = Field(
        ...,
        ge=0,
        le=250,
        validation_alias=AliasChoices("potassium", "K"),
        description="Soil Potassium (K) ratio (0–250 kg/ha)",
    )
    temperature: float = Field(..., ge=-5, le=55, description="Ambient temperature in Celsius (-5 to 55 °C)")
    humidity: float = Field(..., ge=5, le=100, description="Relative humidity (5–100 %)")
    ph: float = Field(..., ge=3.0, le=10.0, description="Soil pH (3.0–10.0)")
    rainfall: float = Field(..., ge=0, le=3000, description="Rainfall in mm (0–3000 mm)")


class CropCandidate(BaseModel):
    crop: str
    probability: float


class FeatureContribution(BaseModel):
    feature: str
    value: float
    importance: float


class CropRecommendResponse(BaseModel):
    status: str = "OK"
    recommended_crop: str
    confidence: float
    top_candidates: List[CropCandidate]
    input_summary: Dict[str, float]
    explanation: str
    top_features: List[FeatureContribution]
    model_version: str
    disclaimer: str


class WeatherConvenienceResponse(BaseModel):
    district: str
    latitude: float
    longitude: float
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    rainfall_mm_recent_7d: Optional[float] = None
    convenience_only: bool = True
    source: str = "Open-Meteo (open-meteo.com)"
    note: str
