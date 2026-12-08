"""Schemas for the AI Krishi Assistant (`POST /api/assistant/chat`, streaming, tools, conversations & tickets)."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2500)


class AssistantChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=1000,
        description="Farmer question in English, Hindi, or Chhattisgarhi-friendly Hindi",
    )
    user_id: str = Field(default="guest", min_length=1, max_length=120)
    is_authenticated: bool = Field(default=False)
    conversation_id: Optional[str] = Field(default=None, max_length=120)
    language: Literal["auto", "en", "hi", "cg"] = Field(default="en")
    history: Optional[List[ChatTurn]] = Field(default=None, max_length=14)
    latest_predictions: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Optional real prediction outputs saved from Crop/Disease/Yield/Equipment models",
    )
    user_context: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Server-bound user metadata: district, role, saved_farm, bookings, installments",
    )


class RagCitation(BaseModel):
    source_file: str
    section: str
    score: float
    excerpt: str


class AssistantChatResponse(BaseModel):
    status: Literal["OK", "REFUSED", "NO_KB_MATCH", "KEY_NOT_CONFIGURED"]
    reply: str
    language: Literal["en", "hi", "cg"]
    citations: List[RagCitation] = []
    tool_cards: List[Dict[str, Any]] = []
    followups: List[str] = []
    used_prediction_context: bool = False
    llm_provider: str
    safety_notice: str
    history_length: int
    conversation_id: Optional[str] = None
    message_id: Optional[str] = None


class ConversationCreateRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=120)
    title: str = Field(default="New Chat", min_length=1, max_length=120)
    language: Literal["en", "hi", "cg"] = Field(default="en")
    district: str = Field(default="durg", max_length=60)


class ConversationRenameRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=120)
    title: str = Field(..., min_length=1, max_length=120)


class MessageFeedbackRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=120)
    feedback: Optional[Literal["up", "down"]] = None


class HelpTicketCreateRequest(BaseModel):
    user_id: str = Field(default="guest", min_length=1, max_length=120)
    ticket_type: Literal["breakdown", "callback"]
    booking_id: Optional[str] = Field(default=None, max_length=80)
    issue_category: str = Field(..., min_length=2, max_length=120)
    description: str = Field(..., min_length=4, max_length=1000)
    phone: Optional[str] = Field(default=None, max_length=30)
    district: str = Field(default="durg", max_length=60)
