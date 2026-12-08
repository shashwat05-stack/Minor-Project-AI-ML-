"""AI Krishi Assistant routes: sync chat, SSE streaming, multimodal leaf check, conversations & HelpTickets."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse

from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    ConversationCreateRequest,
    ConversationRenameRequest,
    HelpTicketCreateRequest,
    MessageFeedbackRequest,
)
from app.services.assistant_db import AssistantDatabase
from app.services.assistant_service import (
    GUEST_RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_MAX_REQUESTS,
    analyze_leaf_with_assistant,
    get_conversation_memory,
    get_rate_limiter,
    handle_assistant_chat,
    stream_assistant_chat,
)
from app.utils.image_utils import ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


def _get_assistant_db(request: Request) -> AssistantDatabase:
    db = getattr(request.app.state, "assistant_db", None)
    if db is None:
        db = AssistantDatabase()
        request.app.state.assistant_db = db
    return db


def _enforce_rate_limit(payload: AssistantChatRequest, request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    is_guest = payload.user_id == "guest"
    rate_key = f"{payload.user_id}:{client_ip}"
    limit = GUEST_RATE_LIMIT_MAX_REQUESTS if is_guest else RATE_LIMIT_MAX_REQUESTS
    allowed, retry_after = get_rate_limiter().check_and_record(rate_key, limit=limit)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            headers={"Retry-After": str(retry_after)},
            detail={
                "status": "RATE_LIMITED",
                "message": (
                    f"Guest session limit reached. Sign in for higher limits or wait {retry_after}s."
                    if is_guest
                    else f"Too many assistant requests. Please wait {retry_after} seconds."
                ),
                "retry_after_seconds": retry_after,
            },
        )


@router.post("/chat", response_model=AssistantChatResponse)
async def assistant_chat_route(
    payload: AssistantChatRequest,
    request: Request,
) -> AssistantChatResponse:
    """Grounded RAG + server-side tools agricultural assistant endpoint with rate limiting & safety guards."""
    _enforce_rate_limit(payload, request)
    registry = getattr(request.app.state, "registry", None)
    adb = _get_assistant_db(request)
    return await handle_assistant_chat(payload, registry=registry, assistant_db=adb)


@router.post("/chat/stream")
async def assistant_chat_stream_route(
    payload: AssistantChatRequest,
    request: Request,
) -> StreamingResponse:
    """Server-Sent Events (SSE) streaming assistant endpoint with server-side tool cards & followups."""
    _enforce_rate_limit(payload, request)
    registry = getattr(request.app.state, "registry", None)
    adb = _get_assistant_db(request)
    return StreamingResponse(
        stream_assistant_chat(
            payload,
            registry=registry,
            assistant_db=adb,
            is_disconnected_fn=request.is_disconnected,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/analyze-leaf", response_model=AssistantChatResponse)
async def assistant_analyze_leaf_route(
    request: Request,
    image: UploadFile = File(..., description="Leaf photo JPG/PNG/WebP max 5 MB"),
    question: str = Form(default=""),
    language: str = Form(default="auto"),
    user_id: str = Form(default="guest"),
    is_authenticated: bool = Form(default=False),
    conversation_id: Optional[str] = Form(default=None),
    district: str = Form(default="durg"),
) -> AssistantChatResponse:
    """Upload crop leaf photo -> run real ONNX disease classifier -> explain safely in user language."""
    registry = getattr(request.app.state, "registry", None)
    if registry is None:
        raise HTTPException(status_code=503, detail="Model registry unavailable.")
    registry.require("disease_detection")

    if not image.content_type or image.content_type.lower() not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type '{image.content_type}'. Upload JPG, PNG, or WebP.",
        )

    raw_bytes = await image.read(MAX_IMAGE_BYTES + 1)
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 5 MB maximum size.")

    adb = _get_assistant_db(request)
    try:
        return await analyze_leaf_with_assistant(
            raw_bytes=raw_bytes,
            question=question[:500],
            language=language if language in ("auto", "en", "hi", "cg") else "auto",
            user_id=user_id,
            is_authenticated=is_authenticated,
            conversation_id=conversation_id,
            district=district,
            registry=registry,
            assistant_db=adb,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/conversations")
def list_conversations(
    request: Request,
    user_id: str = Query(..., min_length=1),
    q: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    if user_id == "guest":
        return {"conversations": []}
    adb = _get_assistant_db(request)
    return {"conversations": adb.list_conversations(user_id, query=q)}


@router.post("/conversations")
def create_conversation(req: ConversationCreateRequest, request: Request) -> Dict[str, Any]:
    if req.user_id == "guest":
        raise HTTPException(status_code=401, detail="Login required to store persistent conversations.")
    adb = _get_assistant_db(request)
    return {"conversation": adb.create_conversation(user_id=req.user_id, title=req.title, language=req.language, district=req.district)}


@router.get("/conversations/{conv_id}")
def get_conversation_detail(conv_id: str, request: Request, user_id: str = Query(...)) -> Dict[str, Any]:
    adb = _get_assistant_db(request)
    conv = adb.get_conversation(conv_id, user_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"conversation": conv}


@router.patch("/conversations/{conv_id}")
def rename_conversation(conv_id: str, req: ConversationRenameRequest, request: Request) -> Dict[str, Any]:
    adb = _get_assistant_db(request)
    conv = adb.rename_conversation(conv_id, req.user_id, req.title)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"conversation": conv}


@router.delete("/conversations/{conv_id}")
def delete_conversation(conv_id: str, request: Request, user_id: str = Query(...)) -> Dict[str, str]:
    adb = _get_assistant_db(request)
    deleted = adb.delete_conversation(conv_id, user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"status": "DELETED"}


@router.post("/messages/{msg_id}/feedback")
def rate_message(msg_id: str, req: MessageFeedbackRequest, request: Request) -> Dict[str, str]:
    adb = _get_assistant_db(request)
    ok = adb.set_message_feedback(msg_id, req.user_id, req.feedback)
    if not ok:
        raise HTTPException(status_code=404, detail="Message not found.")
    return {"status": "SAVED"}


@router.post("/tickets")
def create_help_ticket(req: HelpTicketCreateRequest, request: Request) -> Dict[str, Any]:
    adb = _get_assistant_db(request)
    ticket = adb.create_ticket(
        user_id=req.user_id,
        ticket_type=req.ticket_type,
        booking_id=req.booking_id,
        issue_category=req.issue_category,
        description=req.description,
        phone=req.phone,
        district=req.district,
    )
    return {"ticket": ticket}


@router.get("/tickets")
def list_help_tickets(request: Request, user_id: str = Query(default="guest")) -> Dict[str, List[Dict[str, Any]]]:
    adb = _get_assistant_db(request)
    return {"tickets": adb.list_tickets(user_id)}


@router.get("/history/{user_id}")
def get_user_chat_history(user_id: str) -> Dict[str, List[Dict[str, str]]]:
    """Return bounded server-side chat history for a user."""
    return {"history": get_conversation_memory().get(user_id)}


@router.delete("/history/{user_id}")
def clear_user_chat_history(user_id: str) -> Dict[str, str]:
    """Clear a user's stored conversation history."""
    get_conversation_memory().clear_user(user_id)
    return {"status": "CLEARED"}
