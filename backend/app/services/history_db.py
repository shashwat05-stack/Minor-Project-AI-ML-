"""SQLite persistence store for per-user AI prediction history with ownership isolation."""

from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any, Dict, List, Optional
import uuid


DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "prediction_history.db"


class HistoryDatabase:
    def __init__(self, db_path: Path = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS prediction_history (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    tool_type TEXT NOT NULL,
                    title TEXT NOT NULL,
                    inputs_json TEXT NOT NULL,
                    outputs_json TEXT NOT NULL,
                    summary TEXT,
                    image_sha256 TEXT,
                    model_version TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_ph_user_created ON prediction_history(user_id, created_at DESC)"
            )
            conn.commit()

    def create(
        self,
        *,
        user_id: str,
        tool_type: str,
        title: str,
        inputs: Dict[str, Any],
        outputs: Dict[str, Any],
        summary: Optional[str],
        image_sha256: Optional[str],
        model_version: str,
    ) -> Dict[str, Any]:
        rec_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO prediction_history (
                    id, user_id, tool_type, title, inputs_json, outputs_json,
                    summary, image_sha256, model_version, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rec_id,
                    user_id,
                    tool_type,
                    title,
                    json.dumps(inputs, ensure_ascii=False),
                    json.dumps(outputs, ensure_ascii=False),
                    summary,
                    image_sha256,
                    model_version,
                    now,
                ),
            )
            conn.commit()
        return {
            "id": rec_id,
            "user_id": user_id,
            "tool_type": tool_type,
            "title": title,
            "inputs": inputs,
            "outputs": outputs,
            "summary": summary,
            "image_sha256": image_sha256,
            "model_version": model_version,
            "created_at": now,
        }

    def list_for_user(self, user_id: str, tool_type: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
        query = "SELECT * FROM prediction_history WHERE user_id = ?"
        params: List[Any] = [user_id]
        if tool_type:
            query += " AND tool_type = ?"
            params.append(tool_type)
        query += " ORDER BY created_at DESC LIMIT ?"
        params.append(limit)
        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
        return [
            {
                "id": r["id"],
                "user_id": r["user_id"],
                "tool_type": r["tool_type"],
                "title": r["title"],
                "inputs": json.loads(r["inputs_json"]),
                "outputs": json.loads(r["outputs_json"]),
                "summary": r["summary"],
                "image_sha256": r["image_sha256"],
                "model_version": r["model_version"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    def delete_for_user(self, item_id: str, user_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM prediction_history WHERE id = ? AND user_id = ?",
                (item_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0
