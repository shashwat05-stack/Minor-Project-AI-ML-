"""FastAPI application entrypoint for Kisan Sangwari ML API."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routes import (
    assistant,
    crop_recommendation,
    disease_detection,
    equipment_recommendation,
    extras_routes,
    health,
    history,
    mausam,
    model_information,
    yield_prediction,
)
from app.services.assistant_db import AssistantDatabase
from app.services.history_db import HistoryDatabase
from app.services.model_registry import ModelNotTrainedError, ModelRegistry


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load trained ML models once at server startup."""
    settings = get_settings()
    registry = ModelRegistry(settings.model_dir)
    registry.load_all()
    app.state.registry = registry
    app.state.history_db = HistoryDatabase()
    app.state.assistant_db = AssistantDatabase()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Genuine ML inference API for Kisan Sangwari (Chhattisgarh farm machinery & crop intelligence).",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(ModelNotTrainedError)
    async def model_not_trained_handler(_request: Request, exc: ModelNotTrainedError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={
                "status": "NOT_TRAINED",
                "model": exc.model_name,
                "message": exc.message,
            },
        )

    app.include_router(health.router)
    app.include_router(crop_recommendation.router)
    app.include_router(disease_detection.router)
    app.include_router(yield_prediction.router)
    app.include_router(equipment_recommendation.router)
    app.include_router(model_information.router)
    app.include_router(assistant.router)
    app.include_router(history.router)
    app.include_router(extras_routes.router)
    app.include_router(mausam.router)

    return app


app = create_app()
