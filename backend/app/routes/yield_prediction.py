"""Crop yield prediction routes."""

from fastapi import APIRouter, HTTPException, Request

from app.schemas.yield_schema import YieldOptionsResponse, YieldPredictRequest, YieldPredictResponse
from app.services.yield_service import get_yield_options, predict_yield

router = APIRouter(prefix="/api/yield", tags=["yield"])


@router.get("/options", response_model=YieldOptionsResponse)
def yield_options_route(request: Request) -> YieldOptionsResponse:
    """Return supported Chhattisgarh districts, crops, and seasons for yield prediction."""
    return get_yield_options(request.app.state.registry)


@router.post("/predict", response_model=YieldPredictResponse)
def predict_yield_route(payload: YieldPredictRequest, request: Request) -> YieldPredictResponse:
    """Estimate crop yield in tonnes/hectare, total production, and typical error band."""
    try:
        return predict_yield(request.app.state.registry, payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
