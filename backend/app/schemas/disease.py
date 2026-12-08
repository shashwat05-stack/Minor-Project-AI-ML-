"""Schemas for Crop Disease Detection endpoint."""

from typing import List, Literal, Optional
from pydantic import BaseModel


class DiseaseCandidate(BaseModel):
    label: str
    crop_name: str
    disease_name: str
    confidence: float


class DiseasePredictResponse(BaseModel):
    status: str = "OK"
    diagnosis_status: Literal["CONFIDENT", "LOW_CONFIDENCE"]
    predicted_class: str
    crop_name: str
    disease_name: str
    confidence: float
    confidence_threshold: float
    top_candidates: List[DiseaseCandidate]
    symptoms: List[str]
    prevention_guidance: List[str]
    safety_advice: str
    uncertainty_message: str
    crop_hint: Optional[str] = None
    model_version: str
    disclaimer: str
