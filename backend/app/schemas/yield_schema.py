"""Schemas for Crop Yield Prediction endpoint."""

from typing import List, Literal, Optional
from pydantic import AliasChoices, BaseModel, Field


class YieldPredictRequest(BaseModel):
    state: str = Field(default="Chhattisgarh", min_length=2, max_length=80)
    district: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=80,
        description="Chhattisgarh district name (e.g. Raipur, Durg, Dhamtari, Bilaspur)",
    )
    season: str = Field(..., min_length=2, max_length=40, description="e.g. Kharif, Rabi, Summer, Whole Year")
    crop: str = Field(..., min_length=2, max_length=80, description="e.g. Rice, Maize, Wheat, Gram")
    area: float = Field(
        ...,
        validation_alias=AliasChoices("area", "area_hectares"),
        gt=0,
        le=100000,
        description="Cultivated farm area",
    )
    area_unit: Literal["hectares", "acres"] = Field(
        default="hectares",
        description="Unit of `area` input ('hectares' or 'acres')",
    )
    rainfall: Optional[float] = Field(
        default=None,
        validation_alias=AliasChoices("rainfall", "seasonal_rainfall_mm", "annual_rainfall"),
        ge=0,
        le=6000,
        description="Seasonal rainfall total in mm",
    )
    temperature: Optional[float] = Field(
        default=None,
        validation_alias=AliasChoices("temperature", "mean_temperature_c"),
        ge=0,
        le=55,
        description="Seasonal mean temperature in °C",
    )


class HistoricalComparison(BaseModel):
    scope: str
    mean_yield_tonnes_per_hectare: Optional[float] = None
    median_yield_tonnes_per_hectare: Optional[float] = None
    min_yield_tonnes_per_hectare: Optional[float] = None
    max_yield_tonnes_per_hectare: Optional[float] = None
    sample_count: Optional[int] = None
    pct_difference_vs_historical_mean: Optional[float] = None
    summary: str


class YieldPredictResponse(BaseModel):
    status: str = "OK"
    predicted_yield_tonnes_per_hectare: float
    estimated_total_production_tonnes: float
    typical_yield_range_tonnes_per_hectare: List[float]
    typical_production_range_tonnes: List[float]
    error_margin_tonnes_per_hectare: float
    error_margin_source: str
    area_hectares: float
    input_area: float
    area_unit: str
    crop: str
    district: str
    season: str
    state: str
    rainfall_mm: float
    temperature_c: float
    historical_comparison: HistoricalComparison
    model_version: str
    disclaimer: str


class YieldOptionsResponse(BaseModel):
    status: str
    crops: List[str]
    districts: List[str]
    seasons: List[str]
