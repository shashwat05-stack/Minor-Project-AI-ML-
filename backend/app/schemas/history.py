"""Schemas for prediction history persistence endpoints."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class PredictionHistoryCreate(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=120)
    tool_type: Literal["crop", "disease", "yield", "equipment"]
    title: str = Field(..., min_length=1, max_length=200)
    inputs: Dict[str, Any] = Field(default_factory=dict)
    outputs: Dict[str, Any] = Field(default_factory=dict)
    summary: Optional[str] = Field(default=None, max_length=1000)
    image_sha256: Optional[str] = Field(default=None, max_length=128)
    model_version: str = Field(default="unknown", max_length=60)


class PredictionHistoryRecord(BaseModel):
    id: str
    user_id: str
    tool_type: Literal["crop", "disease", "yield", "equipment"]
    title: str
    inputs: Dict[str, Any]
    outputs: Dict[str, Any]
    summary: Optional[str] = None
    image_sha256: Optional[str] = None
    model_version: str
    created_at: str


class PredictionHistoryListResponse(BaseModel):
    items: List[PredictionHistoryRecord]
    count: int
