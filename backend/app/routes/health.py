"""Health check endpoint."""

from fastapi import APIRouter, Request

from app.config import get_settings
from app.schemas.common import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check(request: Request) -> HealthResponse:
    """Return service status and current loaded status of each ML model."""
    settings = get_settings()
    registry = request.app.state.registry
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        models_loaded=registry.status_map(),
    )
