"""Common health and error response schemas."""

from typing import Dict, Literal
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    models_loaded: Dict[str, Literal["TRAINED", "NOT_TRAINED", "RULE_BASED"]]


class NotTrainedResponse(BaseModel):
    status: Literal["NOT_TRAINED"] = "NOT_TRAINED"
    model: str
    message: str
