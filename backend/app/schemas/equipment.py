"""Schemas for Transparent Rule-Based Farm Equipment Recommendation endpoint."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import AliasChoices, BaseModel, Field


class ScoringWeights(BaseModel):
    suitability: float = Field(default=35.0, ge=0, le=100)
    budget: float = Field(default=25.0, ge=0, le=100)
    distance: float = Field(default=15.0, ge=0, le=100)
    availability: float = Field(default=15.0, ge=0, le=100)
    trust_rating: float = Field(default=10.0, ge=0, le=100)


class EquipmentRecommendRequest(BaseModel):
    crop: str = Field(..., min_length=2, max_length=60, description="Target crop, e.g. Paddy, Wheat, Millet, Maize")
    land_acres: float = Field(
        ...,
        validation_alias=AliasChoices("land_acres", "land_size_acres", "acres"),
        gt=0,
        le=500,
        description="Farm size in acres",
    )
    district: str = Field(default="Durg", min_length=2, max_length=60)
    season: str = Field(default="Kharif", min_length=2, max_length=30, description="Kharif, Rabi, Summer, Whole Year")
    operation: str = Field(
        ...,
        min_length=2,
        max_length=60,
        description="land preparation, sowing/transplanting, spraying, harvesting, threshing, irrigation",
    )
    budget_inr: Optional[float] = Field(
        default=None,
        validation_alias=AliasChoices("budget_inr", "max_budget_inr", "budget"),
        gt=0,
        description="Optional maximum rental budget in INR",
    )
    duration_value: Optional[float] = Field(
        default=None,
        gt=0,
        le=500,
        description="Requested duration (acres or hours depending on duration_unit); defaults to land_acres or estimated hours",
    )
    duration_unit: Literal["acres", "hours"] = Field(default="acres")
    requested_date: Optional[str] = Field(default=None, description="Optional ISO date YYYY-MM-DD")
    operator_required: bool = True
    custom_purchase_price_inr: Optional[float] = Field(default=None, gt=0)
    seasons_per_year: int = Field(default=2, ge=1, le=3)
    pending_installment_plans: int = Field(default=0, ge=0, le=20)
    weights: Optional[ScoringWeights] = None
    extra_machines: Optional[List[Dict[str, Any]]] = None
    booked_machine_dates: Optional[Dict[str, List[str]]] = None


class ScoreBreakdown(BaseModel):
    suitability: float
    suitability_max: float
    budget: float
    budget_max: float
    distance: float
    distance_max: float
    availability: float
    availability_max: float
    trust_rating: float
    trust_rating_max: float
    total_score: float
    max_score: float
    percentage: float


class RentalCostEstimate(BaseModel):
    billing_mode: Literal["acres", "hours"]
    quantity: float
    unit_rate_inr: float
    base_rent_inr: int
    operator_fee_inr: int
    fuel_estimate_inr: int
    platform_fee_inr: int
    rent_total_inr: int
    deposit_inr: int
    total_payable_with_deposit_inr: int


class RentVsBuyComparison(BaseModel):
    purchase_price_inr: int
    purchase_price_source: Literal["user_provided", "illustrative_reference"]
    price_label: str = "illustrative"
    annual_ownership_cost_inr: int
    this_rental_cost_inr: int
    estimated_annual_rent_inr: int
    estimated_season_saving_inr: int
    estimated_annual_saving_inr: int
    break_even_rentals_needed: float
    illustrative_notice: str


class InstallmentEligibility(BaseModel):
    eligible: bool
    machine_supports_installments: bool
    meets_min_total_1000: bool
    pending_plans_count: int
    max_pending_plans: int = 3
    reason: str


class EquipmentRecommendationItem(BaseModel):
    rank: int
    machine_id: str
    name: str
    machine_type: str
    hp: int
    year: int
    fuel: str
    district: str
    district_name: str
    village: str
    owner: str
    owner_verified: bool
    rating: float
    reviews: int
    price_hour: float
    price_acre: float
    distance_km: float
    operator_available: bool
    fuel_included: bool
    status: str
    image: Optional[str] = None
    score_breakdown: ScoreBreakdown
    cost_estimate: RentalCostEstimate
    rent_vs_buy: RentVsBuyComparison
    installment_eligibility: InstallmentEligibility
    why_recommended: List[str]
    booking_url: str


class EquipmentRecommendResponse(BaseModel):
    status: Literal["OK", "EMPTY"]
    engine_type: str = "rule-based scoring, not a trained model"
    engine_label: str = "Transparent Rule-Based Scoring Engine (not a trained ML model)"
    query_summary: Dict[str, Any]
    weights_used: Dict[str, float]
    total_machines_scanned: int
    matching_candidates_count: int
    recommendations: List[EquipmentRecommendationItem]
    empty_state_message: Optional[str] = None
    installment_policy_note: str
    disclaimer: str
