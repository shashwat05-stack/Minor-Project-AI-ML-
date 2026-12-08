"""Crop leaf disease detection route."""

from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from app.schemas.disease import DiseasePredictResponse
from app.services.disease_service import predict_disease
from app.utils.image_utils import ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES

router = APIRouter(prefix="/api/disease", tags=["disease"])


@router.post("/predict", response_model=DiseasePredictResponse)
async def predict_disease_route(
    request: Request,
    image: UploadFile = File(..., description="Crop leaf image (JPG, PNG, or WebP, max 5 MB)"),
    crop_hint: Optional[str] = Form(default=None),
) -> DiseasePredictResponse:
    """Classify crop leaf disease from an uploaded multipart image."""
    # Ensure missing/untrained model returns HTTP 503 {"status": "NOT_TRAINED"} before file handling
    request.app.state.registry.require("disease_detection")

    if not image.content_type or image.content_type.lower() not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type '{image.content_type}'. Upload JPG, PNG, or WebP.",
        )

    raw_bytes = await image.read(MAX_IMAGE_BYTES + 1)
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 5 MB maximum size.")

    try:
        return predict_disease(request.app.state.registry, raw_bytes, crop_hint=crop_hint)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
