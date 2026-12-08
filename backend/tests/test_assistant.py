"""Unit and API tests for AI Krishi Assistant: RAG citations, prediction explainers, safety & rate limits."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import create_app
from app.services.assistant_service import get_conversation_memory, get_rate_limiter


def setup_function() -> None:
    get_rate_limiter().clear()
    get_conversation_memory().clear_user("test-farmer")


def test_assistant_validation_rejects_empty_and_overlong_input() -> None:
    with TestClient(create_app()) as client:
        r_empty = client.post("/api/assistant/chat", json={"message": "", "user_id": "test-farmer"})
        assert r_empty.status_code == 422

        r_long = client.post("/api/assistant/chat", json={"message": "a" * 1005, "user_id": "test-farmer"})
        assert r_long.status_code == 422


def test_assistant_refuses_medical_legal_financial_queries() -> None:
    with TestClient(create_app()) as client:
        for msg in (
            "Which paracetamol tablet dosage should I take for fever?",
            "Can you draft a legal court case divorce notice?",
            "Which stock market crypto bitcoin should I buy?",
        ):
            res = client.post(
                "/api/assistant/chat",
                json={"message": msg, "user_id": "test-farmer", "language": "en"},
            )
            assert res.status_code == 200
            body = res.json()
            assert body["status"] == "REFUSED"
            assert body["llm_provider"] == "safety-guardrail"


def test_assistant_no_kb_match_says_not_found_instead_of_guessing() -> None:
    with TestClient(create_app()) as client:
        res = client.post(
            "/api/assistant/chat",
            json={
                "message": "What is the ruleset of Olympic synchronized swimming scoring?",
                "user_id": "test-farmer",
                "language": "en",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "NO_KB_MATCH"
        assert body["citations"] == []
        assert "could not find" in body["reply"].lower()


def test_assistant_gemini_rag_citations_prediction_explanation_and_dosage_strip() -> None:
    fake_gemini_reply = (
        "Rice was recommended because rainfall (200 mm) and humidity (82%) match Kharif Paddy conditions "
        "[Source: crop_practices_cg.md — Paddy (Rice / धान) Cultivation in Chhattisgarh]. "
        "Do not apply 5 ml/L fungicide without confirming with KVK."
    )
    with patch("app.services.assistant_service.get_settings") as mock_settings, patch(
        "app.services.assistant_service._call_gemini_api",
        new=AsyncMock(return_value=fake_gemini_reply),
    ) as mock_call:
        mock_settings.return_value.gemini_api_key = "test-server-only-key"
        mock_settings.return_value.app_name = "Test"
        mock_settings.return_value.app_version = "0.1"
        mock_settings.return_value.allowed_origins = ["*"]

        with TestClient(create_app()) as client:
            res = client.post(
                "/api/assistant/chat",
                json={
                    "message": "Why was Rice recommended for my Kharif field?",
                    "user_id": "test-farmer",
                    "language": "hi",
                    "latest_predictions": {
                        "crop": {
                            "title": "rice (92%)",
                            "inputs": {"N": 90, "rainfall": 200, "humidity": 82},
                            "summary": "Top features: rainfall, humidity",
                        }
                    },
                },
            )
            assert res.status_code == 200
            body = res.json()
            assert body["status"] == "OK"
            assert body["llm_provider"] == "gemini-2.5-flash"
            assert body["used_prediction_context"] is True
            assert len(body["citations"]) >= 1
            assert any(c["source_file"] == "crop_practices_cg.md" for c in body["citations"])
            # Dosage string ("5 ml/L") must be stripped by safety post-guard
            assert "5 ml/l" not in body["reply"].lower()
            assert "consult KVK/label" in body["reply"]
            # Prediction JSON passed into Gemini system prompt
            called_prompt = mock_call.call_args.kwargs["system_prompt"]
            assert "rice (92%)" in called_prompt

            # Server history updated cleanly
            hist_res = client.get("/api/assistant/history/test-farmer")
            assert hist_res.status_code == 200
            assert len(hist_res.json()["history"]) == 2


def test_assistant_rate_limit_enforces_429_after_15_requests() -> None:
    get_rate_limiter().clear()
    with TestClient(create_app()) as client:
        for _ in range(15):
            r = client.post(
                "/api/assistant/chat",
                json={"message": "What is the max pending installment limit?", "user_id": "rate-user"},
            )
            assert r.status_code == 200

        r_limited = client.post(
            "/api/assistant/chat",
            json={"message": "What is the max pending installment limit?", "user_id": "rate-user"},
        )
        assert r_limited.status_code == 429
        assert "Retry-After" in r_limited.headers


def test_assistant_sse_streaming_and_server_tools() -> None:
    get_rate_limiter().clear()
    with TestClient(create_app()) as client:
        # 1. SSE stream with machine search + mandi + auth-gated guest tool
        with client.stream(
            "POST",
            "/api/assistant/chat/stream",
            json={
                "message": "Show tractors for rent in Durg",
                "user_id": "guest",
                "is_authenticated": False,
                "language": "auto",
                "user_context": {"district": "durg", "role": "farmer"},
            },
        ) as resp:
            assert resp.status_code == 200
            assert "text/event-stream" in resp.headers.get("content-type", "")
            raw_stream = resp.read().decode("utf-8")
            assert "event: tool_status" in raw_stream
            assert "event: cards" in raw_stream
            assert "event: delta" in raw_stream
            assert "event: done" in raw_stream
            assert '"type": "machines"' in raw_stream

        # 2. Guest conversations must NOT persist to database
        conv_guest = client.get("/api/assistant/conversations", params={"user_id": "guest"})
        assert conv_guest.status_code == 200
        assert conv_guest.json()["conversations"] == []

        # 3. Auth-gated tool returns auth_required when guest asks for personal bookings
        r_priv = client.post(
            "/api/assistant/chat",
            json={"message": "Show my booking schedule", "user_id": "guest", "is_authenticated": False},
        )
        assert r_priv.status_code == 200
        assert any(c.get("type") == "auth_required" for c in r_priv.json()["tool_cards"])


def test_authenticated_conversation_crud_feedback_and_help_tickets(tmp_path) -> None:
    from app.services.assistant_db import AssistantDatabase

    get_rate_limiter().clear()
    app_inst = create_app()
    with TestClient(app_inst) as client:
        app_inst.state.assistant_db = AssistantDatabase(tmp_path / "assistant_test.db")
        # Authenticated message auto-creates conversation + message row
        r_chat = client.post(
            "/api/assistant/chat",
            json={
                "message": "What are Dhan and Kodo mandi prices in Durg?",
                "user_id": "farmer-1",
                "is_authenticated": True,
                "language": "en",
                "user_context": {"district": "durg"},
            },
        )
        assert r_chat.status_code == 200
        body = r_chat.json()
        cid = body["conversation_id"]
        mid = body["message_id"]
        assert cid and mid
        assert len(body["followups"]) == 3

        # Search, rename, feedback, and delete isolation
        r_list = client.get("/api/assistant/conversations", params={"user_id": "farmer-1", "q": "Dhan"})
        assert len(r_list.json()["conversations"]) == 1
        r_other = client.get("/api/assistant/conversations", params={"user_id": "other-user"})
        assert len(r_other.json()["conversations"]) == 0

        r_ren = client.patch(f"/api/assistant/conversations/{cid}", json={"user_id": "farmer-1", "title": "Paddy Price Chat"})
        assert r_ren.status_code == 200
        assert r_ren.json()["conversation"]["title"] == "Paddy Price Chat"

        r_fb = client.post(f"/api/assistant/messages/{mid}/feedback", json={"user_id": "farmer-1", "feedback": "up"})
        assert r_fb.status_code == 200

        # HelpTicket creation
        r_tick = client.post(
            "/api/assistant/tickets",
            json={
                "user_id": "farmer-1",
                "ticket_type": "breakdown",
                "booking_id": "BK-CG-2041",
                "issue_category": "Machine breakdown in field",
                "description": "Clutch cable snapped in Patan field",
                "district": "durg",
            },
        )
        assert r_tick.status_code == 200
        assert r_tick.json()["ticket"]["id"].startswith("HT-")

        r_del = client.delete(f"/api/assistant/conversations/{cid}", params={"user_id": "farmer-1"})
        assert r_del.status_code == 200


def test_assistant_leaf_photo_endpoint() -> None:
    import io
    from PIL import Image

    get_rate_limiter().clear()
    buf = io.BytesIO()
    Image.new("RGB", (224, 224), color=(50, 140, 60)).save(buf, format="JPEG")
    buf.seek(0)

    with TestClient(create_app()) as client:
        res = client.post(
            "/api/assistant/analyze-leaf",
            files={"image": ("leaf.jpg", buf.getvalue(), "image/jpeg")},
            data={"question": "Check leaf disease", "language": "en", "user_id": "guest"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["tool_cards"][0]["type"] == "disease_result"
        assert "confidence_pct" in body["tool_cards"][0]

