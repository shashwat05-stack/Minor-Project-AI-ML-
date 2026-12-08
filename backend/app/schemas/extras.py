"""Pydantic schemas for Demand Outlook (Extra C), Voice NLP (Extra D), Admin Anomalies (Extra E), and Rent Pricing (Extra F)."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


# --- Extra C: Seasonal Machine Demand ---
class DemandOutlookItem(BaseModel):
    machine_type: str
    expected_level: Literal["High", "Medium", "Low"]
    demand_index: int
    reason: str


class DemandOutlookResponse(BaseModel):
    status: str = "SEASONAL_BASELINE"
    ml_accuracy_claimed: bool = False
    is_synthetic_reference: bool = True
    district: str
    zone: str
    month: str
    insufficient_data_note: str
    items: List[DemandOutlookItem]


# --- Extra D: Voice Intent NLP ---
class VoiceIntentRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=400)


class VoiceIntentResponse(BaseModel):
    status: str = "OK"
    intent: str
    confidence: float
    used_fallback: bool
    route: str
    search_tab: Optional[str] = None
    label_key: str
    detected_district_id: Optional[str] = None
    detected_district_name: Optional[str] = None
    model_version: str


# --- Extra E: Listing Anomaly Flags (Admin Review Only) ---
class ListingAuditInput(BaseModel):
    id: str
    name: str
    type: str
    district: str = "Durg"
    hp: float = Field(default=35.0, ge=0.0, le=500.0)
    year: int = Field(default=2022, ge=1980, le=2030)
    priceHour: float = Field(..., ge=0.0, le=100000.0)
    priceAcre: float = Field(..., ge=0.0, le=200000.0)
    deposit: float = Field(default=1000.0, ge=0.0, le=200000.0)
    regNumber: Optional[str] = None


class AnomalyAuditRequest(BaseModel):
    listings: List[ListingAuditInput] = Field(..., min_length=1, max_length=200)


class FlaggedListing(BaseModel):
    id: str
    name: str
    type: str
    regNumber: Optional[str] = None
    anomaly_score: float
    severity: Literal["high", "medium"]
    reasons: List[str]


class AnomalyAuditResponse(BaseModel):
    status: str = "OK"
    label: str = "Anomaly Detection (Admin Review Only)"
    admin_only: bool = True
    scanned_count: int
    flagged_count: int
    flagged_items: List[FlaggedListing]
    model_version: str
    note: str


# --- Extra F: Owner Rent Price Suggestion ---
class RentPriceSuggestRequest(BaseModel):
    machine_type: str
    hp: float = Field(..., ge=1.0, le=250.0)
    district: str = "Durg"
    season: Literal["Kharif", "Rabi", "Zaid"] = "Kharif"
    operator: bool = True
    fuel_included: bool = False


class RentPriceSuggestResponse(BaseModel):
    status: str = "OK"
    is_synthetic_augmented: bool = True
    machine_type: str
    district: str
    season: str
    demand_index_used: float
    suggested_price_hour: int
    hour_error_margin: int
    hour_range: List[int]
    suggested_price_acre: int
    acre_error_margin: int
    acre_range: List[int]
    model_version: str
    disclaimer: str
