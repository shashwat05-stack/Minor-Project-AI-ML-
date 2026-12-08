"""Schemas for model evaluation metrics and metadata endpoints."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel


class ModelMetricEntry(BaseModel):
    model_name: str
    display_name: str
    task_type: str
    status: Literal["TRAINED", "NOT_TRAINED", "RULE_BASED"]
    algorithm: Optional[str] = None
    dataset: Optional[Dict[str, Any]] = None
    sample_counts: Optional[Dict[str, int]] = None
    metrics: Optional[Dict[str, Any]] = None
    confusion_matrix: Optional[Dict[str, Any]] = None
    comparison_table: Optional[List[Dict[str, Any]]] = None
    export_comparison: Optional[List[Dict[str, Any]]] = None
    field_robustness: Optional[Dict[str, Any]] = None
    per_crop_errors: Optional[Dict[str, Any]] = None
    available_plots: Optional[List[str]] = None
    model_card: Optional[Dict[str, Any]] = None
    feature_importances: Optional[Dict[str, float]] = None
    best_params: Optional[Dict[str, Any]] = None
    eda_summary: Optional[Dict[str, Any]] = None
    shap_sample: Optional[Dict[str, Any]] = None
    model_version: Optional[str] = None
    training_date: Optional[str] = None
    random_seed: Optional[int] = None
    limitations: Optional[List[str]] = None
    message: Optional[str] = None


class ModelsMetricsResponse(BaseModel):
    models: Dict[str, ModelMetricEntry]
    extras: Dict[str, Any] = {}


class ModelInfoItem(BaseModel):
    model_name: str
    display_name: str
    task_type: str
    endpoint: str
    status: Literal["TRAINED", "NOT_TRAINED", "RULE_BASED"]
    expected_dataset: str
    artifact_filename: str
    model_version: Optional[str] = None
    algorithm: Optional[str] = None
    limitations: Optional[List[str]] = None


class ModelsInfoResponse(BaseModel):
    service: str
    version: str
    models: List[ModelInfoItem]
