"""Pydantic schemas for Mandi Price Forecasting (Extra A)."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class PriceForecastRequest(BaseModel):
    series_id: Optional[str] = Field(
        default=None,
        description="Identifier e.g. maize_keshkal, wheat_bhatapara, arhar_munguli",
    )
    crop: Optional[str] = Field(default=None, description="Crop name fallback e.g. Maize, Wheat, Arhar")
    district: Optional[str] = Field(default=None, description="Optional Chhattisgarh district")
    horizon_days: int = Field(default=14, ge=7, le=30, description="Short-term forecast horizon (7 to 30 days)")


class HistoricalPricePoint(BaseModel):
    date: str
    price: float
    observed: bool = True


class ForecastPricePoint(BaseModel):
    date: str
    predicted_price: float
    lower_bound: float
    upper_bound: float


class SeasonalOutlookPoint(BaseModel):
    month: int
    month_label: str
    median_price: float
    p25_price: float
    p75_price: float
    samples: int


class PriceForecastResponse(BaseModel):
    status: str = "OK"
    series_id: str
    crop: str
    district: str
    market: str
    horizon_days: int
    last_observed_date: str
    last_observed_price: float
    history: List[HistoricalPricePoint]
    forecast: List[ForecastPricePoint]
    seasonal_outlook: List[SeasonalOutlookPoint]
    seasonal_outlook_note: str
    dataset_coverage: Dict[str, Any]
    model_comparison: List[Dict[str, Any]]
    model_version: str
    disclaimer: str = "Indicative forecast, not financial advice"
