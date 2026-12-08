"""Prediction history persistence endpoints enforcing per-user row ownership."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request

from app.schemas.history import (
    PredictionHistoryCreate,
    PredictionHistoryListResponse,
    PredictionHistoryRecord,
)
from app.services.history_db import HistoryDatabase

router = APIRouter(prefix="/api/history", tags=["history"])


def _get_db(request: Request) -> HistoryDatabase:
    db = getattr(request.app.state, "history_db", None)
    if db is None:
        db = HistoryDatabase()
        request.app.state.history_db = db
    return db


@router.get("", response_model=PredictionHistoryListResponse)
def list_history(
    request: Request,
    user_id: str = Query(..., min_length=1, max_length=120),
    tool_type: Optional[str] = Query(default=None),
) -> PredictionHistoryListResponse:
    """List prediction history rows strictly owned by user_id."""
    items = _get_db(request).list_for_user(user_id=user_id, tool_type=tool_type)
    return PredictionHistoryListResponse(items=items, count=len(items))


@router.post("", response_model=PredictionHistoryRecord)
def create_history(
    payload: PredictionHistoryCreate,
    request: Request,
) -> PredictionHistoryRecord:
    """Persist prediction inputs, outputs, model_version, and optional image SHA-256 hash."""
    rec = _get_db(request).create(
        user_id=payload.user_id,
        tool_type=payload.tool_type,
        title=payload.title,
        inputs=payload.inputs,
        outputs=payload.outputs,
        summary=payload.summary,
        image_sha256=payload.image_sha256,
        model_version=payload.model_version,
    )
    return PredictionHistoryRecord(**rec)


@router.delete("/{item_id}")
def delete_history(
    item_id: str,
    request: Request,
    user_id: str = Query(..., min_length=1, max_length=120),
):
    """Delete a prediction history row only if owned by user_id."""
    deleted = _get_db(request).delete_for_user(item_id=item_id, user_id=user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="History record not found for this user.")
    return {"status": "DELETED", "id": item_id}
