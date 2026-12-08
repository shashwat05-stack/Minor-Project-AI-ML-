"""Pydantic schemas for Installment Risk / Trust Score (Extra B — Synthetic Support Signal)."""

from typing import List, Literal
from pydantic import BaseModel, Field


class TrustScoreRequest(BaseModel):
    on_time_payment_ratio: float = Field(..., ge=0.0, le=1.0)
    completed_bookings: int = Field(..., ge=0, le=200)
    farmer_rating: float = Field(..., ge=1.0, le=5.0)
    land_size_acres: float = Field(..., ge=0.1, le=200.0)
    season: Literal["Kharif", "Rabi", "Zaid"] = "Kharif"
    installment_amount_inr: float = Field(..., ge=500.0, le=100000.0)
    pending_plans: int = Field(..., ge=0, le=10)
    past_overdue_count: int = Field(default=0, ge=0, le=20)


class TrustReason(BaseModel):
    feature: str
    label: str
    direction: Literal["helps", "risk"]
    impact: float
    explanation: str


class TrustScoreResponse(BaseModel):
    status: str = "OK"
    is_synthetic: bool = True
    decision_support_only: bool = True
    trust_score: int = Field(..., ge=0, le=100)
    default_risk_probability: float
    risk_band: Literal["Low Risk", "Moderate Risk", "Elevated Review"]
    hard_rule_max_pending: int = 3
    hard_rule_blocked: bool
    hard_rule_message: str
    top_reasons: List[TrustReason]
    recommended_down_percent: int
    model_version: str
    disclaimer: str
