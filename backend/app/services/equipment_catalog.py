"""Loader for the existing Kisan Sangwari machine catalog (`src/lib/machineSeed.js`).

Queries the real frontend data layer directly instead of maintaining a duplicate dummy catalog.
"""

from functools import lru_cache
import json
from pathlib import Path
import re
from typing import Any, Dict, List


MACHINES_JSON_PATH = (
    Path(__file__).resolve().parent.parent.parent.parent / "src" / "data" / "machines.json"
)
MACHINE_SEED_PATH = (
    Path(__file__).resolve().parent.parent.parent.parent / "src" / "lib" / "machineSeed.js"
)
SNAPSHOT_PATH = Path(__file__).resolve().parent.parent / "data" / "machines_snapshot.json"


def _strip_js_comments(src: str) -> str:
    out: List[str] = []
    i = 0
    in_str: str | None = None
    n = len(src)
    while i < n:
        ch = src[i]
        if in_str:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch in ('"', "'"):
            in_str = ch
            out.append(ch)
            i += 1
            continue
        if ch == "/" and i + 1 < n and src[i + 1] == "/":
            while i < n and src[i] != "\n":
                i += 1
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def _js_object_to_json(js_text: str) -> str:
    """Convert JS object/array literal with unquoted keys and trailing commas into strict JSON."""
    cleaned = _strip_js_comments(js_text)
    # Quote unquoted keys outside strings while preserving strings intact
    tokens: List[str] = []
    i = 0
    n = len(cleaned)
    while i < n:
        ch = cleaned[i]
        if ch == '"':
            j = i + 1
            while j < n:
                if cleaned[j] == "\\" and j + 1 < n:
                    j += 2
                    continue
                if cleaned[j] == '"':
                    j += 1
                    break
                j += 1
            tokens.append(cleaned[i:j])
            i = j
            continue
        # Match unquoted identifier immediately followed by ':'
        m = re.match(r"([A-Za-z_][A-Za-z0-9_]*)\s*:", cleaned[i:])
        if m:
            prev = "".join(tokens).rstrip()[-1:] if tokens else ""
            if prev in ("", "{", ","):
                tokens.append(f'"{m.group(1)}":')
                i += m.end()
                continue
        tokens.append(ch)
        i += 1

    text = "".join(tokens)
    # Remove trailing commas before closing } or ]
    text = re.sub(r",\s*([}\]])", r"\1", text)
    return text


def _parse_machine_seed(seed_path: Path) -> List[Dict[str, Any]]:
    raw = seed_path.read_text(encoding="utf-8")

    photos_match = re.search(r"const\s+PHOTOS\s*=\s*(\{.*?\});", raw, re.DOTALL)
    photos_map: Dict[str, str] = {}
    if photos_match:
        photos_map = json.loads(_js_object_to_json(photos_match.group(1)))

    arr_match = re.search(r"export\s+const\s+MACHINE_SEED\s*=\s*(\[.*\]);", raw, re.DOTALL)
    if not arr_match:
        raise ValueError(f"Could not locate MACHINE_SEED array in {seed_path}")

    arr_text = arr_match.group(1)
    for key, val in photos_map.items():
        arr_text = re.sub(rf"\bPHOTOS\.{re.escape(key)}\b", json.dumps(val), arr_text)

    machines = json.loads(_js_object_to_json(arr_text))
    if not isinstance(machines, list):
        raise ValueError("Parsed MACHINE_SEED is not a list")
    return machines


@lru_cache
def load_base_machines() -> List[Dict[str, Any]]:
    """Load real machines directly from `src/data/machines.json`, or container snapshot when isolated."""
    if MACHINES_JSON_PATH.is_file():
        return json.loads(MACHINES_JSON_PATH.read_text(encoding="utf-8"))
    if MACHINE_SEED_PATH.is_file():
        try:
            return _parse_machine_seed(MACHINE_SEED_PATH)
        except Exception:
            pass
    if SNAPSHOT_PATH.is_file():
        return json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
    return []
