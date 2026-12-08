"""Optional Open-Meteo convenience helper for autofilling district weather values.

Requires no API key. Clearly marked as an optional convenience — live weather snapshots
differ from seasonal rainfall totals expected by the crop recommendation dataset.
"""

import json
from pathlib import Path
from typing import Dict, Tuple

import httpx

from app.schemas.crop import WeatherConvenienceResponse

COORDS_PATH = Path(__file__).resolve().parent.parent / "data" / "cg_districts_coords.json"

_FALLBACK_COORDS: Dict[str, Tuple[str, float, float]] = {
    "raipur": ("Raipur", 21.2514, 81.6296),
    "durg": ("Durg", 21.1904, 81.2849),
    "dhamtari": ("Dhamtari", 20.7072, 81.5498),
    "bilaspur": ("Bilaspur", 22.0797, 82.1409),
}


def load_district_coords() -> Dict[str, Tuple[str, float, float]]:
    if COORDS_PATH.is_file():
        raw = json.loads(COORDS_PATH.read_text(encoding="utf-8"))
        return {
            k: (v["name"], float(v["latitude"]), float(v["longitude"]))
            for k, v in raw.items()
        }
    return dict(_FALLBACK_COORDS)


DISTRICT_COORDS: Dict[str, Tuple[str, float, float]] = load_district_coords()


async def fetch_district_weather_defaults(district_id: str) -> WeatherConvenienceResponse:
    """Fetch current temperature, relative humidity, and 7-day precipitation sum from Open-Meteo."""
    key = district_id.strip().lower()
    name, lat, lon = DISTRICT_COORDS.get(key, DISTRICT_COORDS["durg"])

    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "temperature_2m,relative_humidity_2m",
        "daily": "precipitation_sum",
        "past_days": 7,
        "forecast_days": 1,
        "timezone": "Asia/Kolkata",
    }

    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()

    current = data.get("current") or {}
    daily = data.get("daily") or {}
    precip_list = [float(v) for v in (daily.get("precipitation_sum") or []) if v is not None]

    return WeatherConvenienceResponse(
        district=name,
        latitude=lat,
        longitude=lon,
        temperature_c=current.get("temperature_2m"),
        humidity_pct=current.get("relative_humidity_2m"),
        rainfall_mm_recent_7d=round(sum(precip_list), 2) if precip_list else None,
        convenience_only=True,
        note=(
            "Optional live weather convenience from Open-Meteo. "
            "Model rainfall input represents seasonal rainfall (mm), not just a 7-day snapshot—adjust as needed."
        ),
    )
