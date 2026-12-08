"""SQLite persistence store for authenticated chat conversations, messages, feedback & HelpTickets."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any, Dict, List, Optional
import uuid

DEFAULT_ASSISTANT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "assistant_store.db"


class AssistantDatabase:
    def __init__(self, db_path: Path = DEFAULT_ASSISTANT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chat_conversations (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    language TEXT NOT NULL DEFAULT 'en',
                    district TEXT NOT NULL DEFAULT 'durg',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_conv_user_upd ON chat_conversations(user_id, updated_at DESC)"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chat_messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    tool_cards_json TEXT NOT NULL DEFAULT '[]',
                    citations_json TEXT NOT NULL DEFAULT '[]',
                    followups_json TEXT NOT NULL DEFAULT '[]',
                    feedback TEXT,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_msg_conv ON chat_messages(conversation_id, created_at ASC)"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS help_tickets (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    ticket_type TEXT NOT NULL,
                    booking_id TEXT,
                    issue_category TEXT NOT NULL,
                    description TEXT NOT NULL,
                    phone TEXT,
                    district TEXT NOT NULL DEFAULT 'durg',
                    status TEXT NOT NULL DEFAULT 'open',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def list_conversations(self, user_id: str, query: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        sql = "SELECT * FROM chat_conversations WHERE user_id = ?"
        params: List[Any] = [user_id]
        if query and query.strip():
            sql += " AND lower(title) LIKE ?"
            params.append(f"%{query.strip().lower()}%")
        sql += " ORDER BY updated_at DESC LIMIT ?"
        params.append(limit)
        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()
        return [dict(r) for r in rows]

    def create_conversation(
        self,
        *,
        user_id: str,
        title: str = "New Chat",
        language: str = "en",
        district: str = "durg",
        conv_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        cid = conv_id or str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO chat_conversations (id, user_id, title, language, district, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (cid, user_id, title[:120], language, district, now, now),
            )
            conn.commit()
        return {
            "id": cid,
            "user_id": user_id,
            "title": title[:120],
            "language": language,
            "district": district,
            "created_at": now,
            "updated_at": now,
        }

    def get_conversation(self, conv_id: str, user_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM chat_conversations WHERE id = ? AND user_id = ?",
                (conv_id, user_id),
            ).fetchone()
            if not row:
                return None
            msgs = conn.execute(
                "SELECT * FROM chat_messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC",
                (conv_id, user_id),
            ).fetchall()
        out = dict(row)
        out["messages"] = [
            {
                "id": m["id"],
                "conversation_id": m["conversation_id"],
                "role": m["role"],
                "content": m["content"],
                "tool_cards": json.loads(m["tool_cards_json"] or "[]"),
                "citations": json.loads(m["citations_json"] or "[]"),
                "followups": json.loads(m["followups_json"] or "[]"),
                "feedback": m["feedback"],
                "created_at": m["created_at"],
            }
            for m in msgs
        ]
        return out

    def rename_conversation(self, conv_id: str, user_id: str, title: str) -> Optional[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        clean_title = title.strip()[:120] or "Untitled Chat"
        with self._connect() as conn:
            cur = conn.execute(
                "UPDATE chat_conversations SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (clean_title, now, conv_id, user_id),
            )
            conn.commit()
            if cur.rowcount == 0:
                return None
        return self.get_conversation(conv_id, user_id)

    def delete_conversation(self, conv_id: str, user_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM chat_conversations WHERE id = ? AND user_id = ?",
                (conv_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0

    def append_message(
        self,
        *,
        conversation_id: str,
        user_id: str,
        role: str,
        content: str,
        tool_cards: Optional[List[Dict[str, Any]]] = None,
        citations: Optional[List[Dict[str, Any]]] = None,
        followups: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        mid = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO chat_messages (
                    id, conversation_id, user_id, role, content,
                    tool_cards_json, citations_json, followups_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    mid,
                    conversation_id,
                    user_id,
                    role,
                    content,
                    json.dumps(tool_cards or [], ensure_ascii=False),
                    json.dumps(citations or [], ensure_ascii=False),
                    json.dumps(followups or [], ensure_ascii=False),
                    now,
                ),
            )
            conn.execute(
                "UPDATE chat_conversations SET updated_at = ? WHERE id = ? AND user_id = ?",
                (now, conversation_id, user_id),
            )
            conn.commit()
        return {
            "id": mid,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "tool_cards": tool_cards or [],
            "citations": citations or [],
            "followups": followups or [],
            "feedback": None,
            "created_at": now,
        }

    def set_message_feedback(self, msg_id: str, user_id: str, feedback: Optional[str]) -> bool:
        with self._connect() as conn:
            cur = conn.execute(
                "UPDATE chat_messages SET feedback = ? WHERE id = ? AND user_id = ?",
                (feedback, msg_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0

    def create_ticket(
        self,
        *,
        user_id: str,
        ticket_type: str,
        booking_id: Optional[str],
        issue_category: str,
        description: str,
        phone: Optional[str],
        district: str,
    ) -> Dict[str, Any]:
        tid = f"HT-{str(uuid.uuid4())[:6].upper()}"
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO help_tickets (
                    id, user_id, ticket_type, booking_id, issue_category,
                    description, phone, district, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
                """,
                (tid, user_id, ticket_type, booking_id, issue_category, description[:1000], phone, district, now),
            )
            conn.commit()
        return {
            "id": tid,
            "user_id": user_id,
            "ticket_type": ticket_type,
            "booking_id": booking_id,
            "issue_category": issue_category,
            "description": description[:1000],
            "phone": phone,
            "district": district,
            "status": "open",
            "created_at": now,
        }

    def list_tickets(self, user_id: str, limit: int = 25) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM help_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        return [dict(r) for r in rows]
