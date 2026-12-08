"""Mausam Farm Weather Advisor service: Open-Meteo proxy, disk+memory cache, IMD thresholds, rules & Gemini explainer."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote
import uuid

import httpx
import joblib
import numpy as np

from app.config import get_settings
from app.schemas.mausam import (
    AdvisoryItem,
    AlertSubscribeRequest,
    AlertSubscriptionRecord,
    ComputedWeatherAlert,
    CurrentWeatherSnapshot,
    DailyForecastPoint,
    DistrictCoordItem,
    HourlyForecastPoint,
    ImdRainCategory,
    MausamAdvisorResponse,
    MyFarmStageAdvisory,
    RentalBridgeRecommendation,
    SeasonalMonthOutlook,
    SeasonalOutlookSection,
    WeatherExplainRequest,
    WeatherExplainResponse,
)

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
COORDS_PATH = DATA_DIR / "cg_districts_coords.json"
CALENDAR_PATH = DATA_DIR / "crop_calendar.json"
WEATHER_CACHE_PATH = DATA_DIR / "weather_cache.json"
SUBSCRIPTIONS_PATH = DATA_DIR / "alert_subscriptions.json"

IST = timezone(timedelta(hours=5, minutes=30))
CACHE_TTL_SECONDS = 20 * 60  # 20 minutes (within 15-30 min requirement)
OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"

MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

# Climatology agronomic guidance by month index (1..12) for Chhattisgarh Plains/Bastar/Hills
CHHATTISGARH_MONTHLY_AGRONOMY: Dict[int, Tuple[str, str, str]] = {
    1: ("12–26°C", "Irrigate Rabi wheat (crown/tillering) & harvest early mustard/gram", "Water Pump + Sprayer"),
    2: ("15–30°C", "Protect wheat grain-filling & monitor aphid incidence in pulses", "Sprayer + Water Pump"),
    3: ("19–35°C", "Harvest Rabi wheat/gram & prepare summer moong/tilhan plots", "Combine Harvester + Thresher"),
    4: ("24–40°C", "Summer deep ploughing to control soil pests & check irrigation pumps", "Rotavator + Cultivator"),
    5: ("26–42°C", "Collect soil samples, procure certified Kharif seed & repair field bunds", "Rotavator + Power Tiller"),
    6: ("26–36°C", "Prepare paddy nurseries & sow upland millets/maize after first soak", "Rotavator + Seed Drill"),
    7: ("24–32°C", "Transplant Kharif paddy (SRI / line transplanting) with 3–5 cm standing water", "Paddy Transplanter"),
    8: ("24–31°C", "Complete active tillering weeding & calm-wind pest/blast monitoring", "Sprayer + Drone"),
    9: ("24–31°C", "Protect panicle initiation & drain excess water before late monsoon spells", "Water Pump + Sprayer"),
    10: ("21–31°C", "Drain maturing paddy fields 10–12 days prior to harvesting; prepare Rabi moisture", "Power Tiller + Sprayer"),
    11: ("16–29°C", "Harvest Kharif paddy on dry streaks & zero-till sow Rabi wheat/chana", "Combine Harvester + Seed Drill"),
    12: ("12–26°C", "Finish Rabi wheat/pulses sowing & schedule 21-day CRI irrigation", "Seed Drill + Water Pump"),
}

# Fallback climatology rainfall (mm) per zone & calendar month (1..12) if model not trained yet
ZONE_MONTH_CLIMATOLOGY_MM: Dict[str, Dict[int, float]] = {
    "plains": {1: 14, 2: 12, 3: 11, 4: 14, 5: 24, 6: 185, 7: 345, 8: 335, 9: 215, 10: 55, 11: 12, 12: 7},
    "bastar": {1: 10, 2: 14, 3: 18, 4: 34, 5: 58, 6: 225, 7: 380, 8: 365, 9: 245, 10: 95, 11: 22, 12: 8},
    "hills":  {1: 19, 2: 18, 3: 15, 4: 18, 5: 30, 6: 205, 7: 375, 8: 350, 9: 225, 10: 62, 11: 14, 12: 9},
}

_MEMORY_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}


def wmo_code_label(code: Optional[int]) -> str:
    c = int(code or 0)
    if c == 0:
        return "Clear sky"
    if c in (1, 2):
        return "Partly cloudy"
    if c == 3:
        return "Overcast"
    if c in (45, 48):
        return "Fog / mist"
    if c in (51, 53, 55, 56, 57):
        return "Drizzle"
    if c in (61, 63, 80):
        return "Rain"
    if c in (65, 66, 67, 81, 82):
        return "Heavy rain showers"
    if c in (71, 73, 75, 77, 85, 86):
        return "Sleet / hail"
    if c in (95, 96, 99):
        return "Thunderstorm"
    return "Variable clouds"


def load_districts_map() -> Dict[str, DistrictCoordItem]:
    raw = json.loads(COORDS_PATH.read_text(encoding="utf-8"))
    return {
        k: DistrictCoordItem(
            id=v["id"],
            name=v["name"],
            hi=v["hi"],
            cg=v.get("cg", v["hi"]),
            zone=v["zone"],
            latitude=float(v["latitude"]),
            longitude=float(v["longitude"]),
            coord_source=v["coord_source"],
        )
        for k, v in raw.items()
    }


def load_crop_calendar() -> Dict[str, Any]:
    return json.loads(CALENDAR_PATH.read_text(encoding="utf-8"))


def classify_imd_rainfall(mm_24h: float, calendar: Optional[Dict[str, Any]] = None) -> ImdRainCategory:
    cal = calendar or load_crop_calendar()
    val = round(float(mm_24h or 0.0), 2)
    cats = cal.get("imd_rainfall_categories_mm_24h", [])
    for cat in cats:
        if float(cat["min_mm"]) <= val <= float(cat["max_mm"]):
            return ImdRainCategory(
                id=cat["id"],
                label_en=cat["label_en"],
                label_hi=cat["label_hi"],
                label_cg=cat["label_cg"],
                severity=cat["severity"],
            )
    if val >= 204.5:
        return ImdRainCategory(
            id="extremely_heavy", label_en="Extremely Heavy Rain", label_hi="अत्यंत भारी बारिश", label_cg="भयानक भारी बरसा", severity="warning"
        )
    return ImdRainCategory(id="dry", label_en="Dry / No Rain", label_hi="सूखा / बारिश नहीं", label_cg="सुक्खा / बरसा नइ", severity="none")


def _read_disk_cache() -> Dict[str, Any]:
    if not WEATHER_CACHE_PATH.is_file():
        return {}
    try:
        data = json.loads(WEATHER_CACHE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _write_disk_cache(cache_data: Dict[str, Any]) -> None:
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        WEATHER_CACHE_PATH.write_text(json.dumps(cache_data, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass


async def _fetch_open_meteo_payload(district: DistrictCoordItem) -> Tuple[Dict[str, Any], float, bool]:
    """Fetch Open-Meteo 16-day hourly+daily payload using 20-min TTL memory cache + disk offline fallback."""
    now_ts = time.time()
    mem = _MEMORY_CACHE.get(district.id)
    if mem and (now_ts - mem[0]) < CACHE_TTL_SECONDS:
        return mem[1], mem[0], False

    params = {
        "latitude": district.latitude,
        "longitude": district.longitude,
        "current": "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,uv_index",
        "hourly": "temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code,et0_fao_evapotranspiration,soil_moisture_0_to_7cm,uv_index",
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration_sum,uv_index_max",
        "forecast_days": 16,
        "timezone": "Asia/Kolkata",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(OPEN_METEO_FORECAST_URL, params=params)
            resp.raise_for_status()
            payload = resp.json()
        if "daily" not in payload or "hourly" not in payload:
            raise ValueError("Incomplete Open-Meteo response")
        _MEMORY_CACHE[district.id] = (now_ts, payload)
        disk = _read_disk_cache()
        disk[district.id] = {"cached_ts": now_ts, "payload": payload}
        _write_disk_cache(disk)
        return payload, now_ts, False
    except Exception as exc:
        if mem:
            return mem[1], mem[0], True
        disk = _read_disk_cache()
        entry = disk.get(district.id)
        if isinstance(entry, dict) and isinstance(entry.get("payload"), dict):
            ts = float(entry.get("cached_ts") or now_ts)
            _MEMORY_CACHE[district.id] = (ts, entry["payload"])
            return entry["payload"], ts, True
        raise RuntimeError(f"Weather API unreachable and no offline cache exists for {district.name}: {exc}") from exc


def _parse_hourly_48h(raw: Dict[str, Any], now_ist: datetime) -> List[HourlyForecastPoint]:
    hourly = raw.get("hourly") or {}
    times: List[str] = hourly.get("time") or []
    temps = hourly.get("temperature_2m") or []
    rhs = hourly.get("relative_humidity_2m") or []
    precs = hourly.get("precipitation") or []
    probs = hourly.get("precipitation_probability") or []
    winds = hourly.get("wind_speed_10m") or []
    gusts = hourly.get("wind_gusts_10m") or []
    codes = hourly.get("weather_code") or []
    et0s = hourly.get("et0_fao_evapotranspiration") or []
    soils = hourly.get("soil_moisture_0_to_7cm") or []
    uvs = hourly.get("uv_index") or []

    now_hour_prefix = now_ist.strftime("%Y-%m-%dT%H")
    start_idx = 0
    for i, t_str in enumerate(times):
        if t_str[:13] >= now_hour_prefix:
            start_idx = i
            break

    points: List[HourlyForecastPoint] = []
    for idx in range(start_idx, min(len(times), start_idx + 48)):
        t_str = times[idx]
        code = int(codes[idx] or 0) if idx < len(codes) and codes[idx] is not None else 0
        points.append(
            HourlyForecastPoint(
                time=t_str,
                hour_label=t_str[11:16] if len(t_str) >= 16 else t_str,
                temp_c=round(float(temps[idx] or 0.0), 1) if idx < len(temps) and temps[idx] is not None else 0.0,
                humidity_pct=round(float(rhs[idx] or 0.0), 0) if idx < len(rhs) and rhs[idx] is not None else 0.0,
                precip_mm=round(float(precs[idx] or 0.0), 2) if idx < len(precs) and precs[idx] is not None else 0.0,
                precip_prob_pct=round(float(probs[idx] or 0.0), 0) if idx < len(probs) and probs[idx] is not None else 0.0,
                wind_speed_kmh=round(float(winds[idx] or 0.0), 1) if idx < len(winds) and winds[idx] is not None else 0.0,
                wind_gusts_kmh=round(float(gusts[idx] or 0.0), 1) if idx < len(gusts) and gusts[idx] is not None else 0.0,
                weather_code=code,
                condition_label=wmo_code_label(code),
                et0_mm=round(float(et0s[idx]), 2) if idx < len(et0s) and et0s[idx] is not None else None,
                soil_moisture_m3=round(float(soils[idx]), 3) if idx < len(soils) and soils[idx] is not None else None,
                uv_index=round(float(uvs[idx]), 1) if idx < len(uvs) and uvs[idx] is not None else None,
            )
        )
    return points


def _parse_daily(raw: Dict[str, Any], days: int, cal: Dict[str, Any]) -> List[DailyForecastPoint]:
    daily = raw.get("daily") or {}
    dates = daily.get("time") or []
    tmax = daily.get("temperature_2m_max") or []
    tmin = daily.get("temperature_2m_min") or []
    psum = daily.get("precipitation_sum") or []
    pprob = daily.get("precipitation_probability_max") or []
    wmax = daily.get("wind_speed_10m_max") or []
    gmax = daily.get("wind_gusts_10m_max") or []
    codes = daily.get("weather_code") or []
    et0s = daily.get("et0_fao_evapotranspiration_sum") or []
    uvs = daily.get("uv_index_max") or []

    limit = max(1, min(16, int(days)))
    out: List[DailyForecastPoint] = []
    for i in range(min(limit, len(dates))):
        rain_val = round(float(psum[i] or 0.0), 1) if i < len(psum) and psum[i] is not None else 0.0
        code = int(codes[i] or 0) if i < len(codes) and codes[i] is not None else 0
        out.append(
            DailyForecastPoint(
                date=dates[i],
                is_today=(i == 0),
                temp_max_c=round(float(tmax[i] or 0.0), 1) if i < len(tmax) and tmax[i] is not None else 0.0,
                temp_min_c=round(float(tmin[i] or 0.0), 1) if i < len(tmin) and tmin[i] is not None else 0.0,
                precip_sum_mm=rain_val,
                precip_prob_max_pct=round(float(pprob[i] or 0.0), 0) if i < len(pprob) and pprob[i] is not None else 0.0,
                wind_max_kmh=round(float(wmax[i] or 0.0), 1) if i < len(wmax) and wmax[i] is not None else 0.0,
                gust_max_kmh=round(float(gmax[i] or 0.0), 1) if i < len(gmax) and gmax[i] is not None else 0.0,
                weather_code=code,
                condition_label=wmo_code_label(code),
                et0_sum_mm=round(float(et0s[i]), 1) if i < len(et0s) and et0s[i] is not None else None,
                uv_max=round(float(uvs[i]), 1) if i < len(uvs) and uvs[i] is not None else None,
                imd_category=classify_imd_rainfall(rain_val, cal),
            )
        )
    return out


def compute_weather_alert(daily: List[DailyForecastPoint], cal: Dict[str, Any]) -> Optional[ComputedWeatherAlert]:
    """Compute alert strictly from actual 72-hour forecast thresholds; return None when nothing qualifies."""
    window = daily[:3] if len(daily) >= 3 else daily
    if not window:
        return None

    max_rain = max(d.precip_sum_mm for d in window)
    max_wind = max(max(d.wind_max_kmh, d.gust_max_kmh) for d in window)
    max_temp = max(d.temp_max_c for d in window)
    min_temp = min(d.temp_min_c for d in window)

    rules = cal.get("advisory_rules", {})
    thermal = rules.get("thermal_stress", {})
    heat_warn = float(thermal.get("heat_warn_max_temp_c", 40.0))
    heat_ext = float(thermal.get("heat_extreme_max_temp_c", 43.0))
    cold_warn = float(thermal.get("cold_warn_min_temp_c", 9.0))

    # 1. Very heavy / extremely heavy rain >= 115.6 mm (IMD warning)
    if max_rain >= 115.6:
        q_dates = [d.date for d in window if d.precip_sum_mm >= 115.6]
        return ComputedWeatherAlert(
            severity="warning",
            trigger_type="heavy_rain",
            title="IMD Very Heavy Rain Warning (next 72h)",
            summary=f"Forecast up to {max_rain:.1f} mm/day ({', '.join(q_dates)}). Clear field drainage and postpone harvesting/spraying.",
            max_24h_rain_mm=max_rain,
            max_wind_kmh=max_wind,
            max_temp_c=max_temp,
            min_temp_c=min_temp,
            qualified_dates=q_dates,
            storm_alert_active=True,
        )

    # 2. Heavy rain >= 64.5 mm (IMD heavy threshold)
    if max_rain >= 64.5:
        q_dates = [d.date for d in window if d.precip_sum_mm >= 64.5]
        return ComputedWeatherAlert(
            severity="watch",
            trigger_type="heavy_rain",
            title="Heavy Rain Watch (>= 64.5 mm IMD threshold)",
            summary=f"Forecast rainfall peaks at {max_rain:.1f} mm/day on {', '.join(q_dates)}. Pre-book combine/drainage equipment or pool harvesting early.",
            max_24h_rain_mm=max_rain,
            max_wind_kmh=max_wind,
            max_temp_c=max_temp,
            min_temp_c=min_temp,
            qualified_dates=q_dates,
            storm_alert_active=True,
        )

    # 3. High wind gusts >= 45 km/h
    if max_wind >= 45.0:
        q_dates = [d.date for d in window if max(d.wind_max_kmh, d.gust_max_kmh) >= 45.0]
        return ComputedWeatherAlert(
            severity="watch",
            trigger_type="high_wind",
            title="High Wind Gust Watch",
            summary=f"Wind/gusts up to {max_wind:.0f} km/h on {', '.join(q_dates)}. Suspend boom/drone spraying and avoid flood irrigation on tall wheat/paddy.",
            max_24h_rain_mm=max_rain,
            max_wind_kmh=max_wind,
            max_temp_c=max_temp,
            min_temp_c=min_temp,
            qualified_dates=q_dates,
            storm_alert_active=True,
        )

    # 4. Heat stress >= 40C
    if max_temp >= heat_warn:
        q_dates = [d.date for d in window if d.temp_max_c >= heat_warn]
        sev = "warning" if max_temp >= heat_ext else "watch"
        return ComputedWeatherAlert(
            severity=sev,
            trigger_type="heatwave",
            title="Heat Stress Advisory (>= 40°C)" if sev == "watch" else "Severe Heat Stress Warning (>= 43°C)",
            summary=f"Daytime temperature peaks at {max_temp:.1f}°C ({', '.join(q_dates)}). Irrigate in early morning/evening and avoid midday field work.",
            max_24h_rain_mm=max_rain,
            max_wind_kmh=max_wind,
            max_temp_c=max_temp,
            min_temp_c=min_temp,
            qualified_dates=q_dates,
            storm_alert_active=False,
        )

    # 5. Significant moderate rain >= 35 mm/day (advisory, NOT "Heavy rain" and NOT emergency banner)
    if max_rain >= 35.0:
        q_dates = [d.date for d in window if d.precip_sum_mm >= 35.0]
        return ComputedWeatherAlert(
            severity="advisory",
            trigger_type="moderate_rain",
            title="Moderate Rain Advisory (35–64 mm)",
            summary=f"Notable rain of {max_rain:.1f} mm/day expected on {', '.join(q_dates)}. Hold fertiliser top-dressing and skip scheduled irrigation.",
            max_24h_rain_mm=max_rain,
            max_wind_kmh=max_wind,
            max_temp_c=max_temp,
            min_temp_c=min_temp,
            qualified_dates=q_dates,
            storm_alert_active=False,
        )

    # 6. Cold stress <= 9C
    if min_temp <= cold_warn:
        q_dates = [d.date for d in window if d.temp_min_c <= cold_warn]
        return ComputedWeatherAlert(
            severity="advisory",
            trigger_type="cold_wave",
            title="Cold Night Advisory (<= 9°C)",
            summary=f"Night minimum dips to {min_temp:.1f}°C ({', '.join(q_dates)}). Light evening irrigation helps insulate tender vegetable/wheat plots.",
            max_24h_rain_mm=max_rain,
            max_wind_kmh=max_wind,
            max_temp_c=max_temp,
            min_temp_c=min_temp,
            qualified_dates=q_dates,
            storm_alert_active=False,
        )

    # Nothing qualifies -> NO alert!
    return None


def compute_farm_advisories(
    hourly_48h: List[HourlyForecastPoint],
    daily: List[DailyForecastPoint],
    cal: Dict[str, Any],
) -> List[AdvisoryItem]:
    """Compute transparent rule-based advisories directly from hourly & daily weather fields."""
    rules = cal.get("advisory_rules", {})
    advisories: List[AdvisoryItem] = []

    # 1. Spray Window (48h hourly scan)
    sr = rules.get("spray_window", {})
    max_w = float(sr.get("max_wind_kmh", 15.0))
    max_g = float(sr.get("max_gust_kmh", 24.0))
    max_p = float(sr.get("max_rain_prob_pct", 25.0))
    max_r = float(sr.get("max_rain_mm_6h", 0.5))
    min_t = float(sr.get("min_temp_c", 12.0))
    max_t = float(sr.get("max_temp_c", 36.0))
    need_h = int(sr.get("min_contiguous_hours", 3))

    good_runs: List[List[HourlyForecastPoint]] = []
    cur_run: List[HourlyForecastPoint] = []
    for i, h in enumerate(hourly_48h):
        next_6h_rain = sum(x.precip_mm for x in hourly_48h[i : i + 6])
        hr_num = int(h.hour_label[:2]) if len(h.hour_label) >= 2 and h.hour_label[:2].isdigit() else 12
        daylight = 6 <= hr_num <= 18
        ok = (
            daylight
            and h.wind_speed_kmh <= max_w
            and h.wind_gusts_kmh <= max_g
            and h.precip_prob_pct <= max_p
            and next_6h_rain <= max_r
            and min_t <= h.temp_c <= max_t
        )
        if ok:
            cur_run.append(h)
        else:
            if len(cur_run) >= need_h:
                good_runs.append(cur_run)
            cur_run = []
    if len(cur_run) >= need_h:
        good_runs.append(cur_run)

    if good_runs:
        best = good_runs[0]
        w_desc = f"{best[0].time[:10]} {best[0].hour_label}–{best[-1].hour_label}"
        advisories.append(
            AdvisoryItem(
                key="spray",
                title="Spray Window",
                status="good",
                headline=f"Open window: {w_desc} ({len(best)}h)",
                reason=f"Wind {best[0].wind_speed_kmh} km/h, next-6h rain <= {max_r} mm, probability <= {int(max_p)}%.",
                threshold_basis=sr.get("rule_summary", ""),
                window_detail=w_desc,
            )
        )
    else:
        advisories.append(
            AdvisoryItem(
                key="spray",
                title="Spray Window",
                status="avoid",
                headline="Hold spraying for next 48 hours",
                reason="Wind/gusts or rain probability exceed calm-spray safety thresholds across daylight hours.",
                threshold_basis=sr.get("rule_summary", ""),
            )
        )

    # 2. 3-day Irrigation need (ET0 vs rain & soil moisture)
    ir = rules.get("irrigation_3d", {})
    d3 = daily[:3]
    et0_3d = round(sum(float(d.et0_sum_mm or 4.0) for d in d3), 1)
    rain_3d = round(sum(d.precip_sum_mm for d in d3), 1)
    net_deficit = round(et0_3d - rain_3d, 1)
    soil_vals = [h.soil_moisture_m3 for h in hourly_48h[:24] if h.soil_moisture_m3 is not None]
    avg_soil = round(sum(soil_vals) / len(soil_vals), 3) if soil_vals else None

    if rain_3d >= float(ir.get("heavy_rain_skip_mm", 12.0)):
        irr_status = "good"
        irr_head = "Skip irrigation — rain covers crop water"
        irr_reason = f"3-day expected rain ({rain_3d} mm) offsets FAO ET0 demand ({et0_3d} mm)."
    elif net_deficit > float(ir.get("deficit_trigger_mm", 6.0)) and (
        avg_soil is None or avg_soil < float(ir.get("low_soil_moisture_threshold", 0.22))
    ):
        irr_status = "caution"
        soil_txt = f" Topsoil moisture {avg_soil:.2f} m³/m³." if avg_soil is not None else ""
        irr_head = f"Irrigate within 48h (deficit {net_deficit} mm)"
        irr_reason = f"3-day ET0 ({et0_3d} mm) minus rain ({rain_3d} mm) = {net_deficit} mm.{soil_txt}"
    else:
        irr_status = "good"
        soil_txt = f" Topsoil moisture {avg_soil:.2f} m³/m³." if avg_soil is not None else ""
        irr_head = "Soil moisture adequate"
        irr_reason = f"3-day ET0 {et0_3d} mm vs {rain_3d} mm rain.{soil_txt}"

    advisories.append(
        AdvisoryItem(
            key="irrigation",
            title="3-Day Irrigation Balance",
            status=irr_status,
            headline=irr_head,
            reason=irr_reason,
            threshold_basis=ir.get("rule_summary", ""),
        )
    )

    # 3. Harvest Window (7-day dry streak)
    hr = rules.get("harvest_window", {})
    max_d_rain = float(hr.get("dry_day_max_rain_mm", 1.0))
    max_d_prob = float(hr.get("dry_day_max_prob_pct", 35.0))
    min_streak = int(hr.get("min_dry_days", 3))
    d7 = daily[:7]

    best_streak: List[str] = []
    cur_streak: List[str] = []
    for d in d7:
        if d.precip_sum_mm <= max_d_rain and d.precip_prob_max_pct <= max_d_prob:
            cur_streak.append(d.date)
            if len(cur_streak) > len(best_streak):
                best_streak = list(cur_streak)
        else:
            cur_streak = []

    if len(best_streak) >= min_streak:
        advisories.append(
            AdvisoryItem(
                key="harvest",
                title="Harvest Window (7d)",
                status="good",
                headline=f"{len(best_streak)} consecutive dry days",
                reason=f"Dry window from {best_streak[0]} to {best_streak[-1]} (< {max_d_rain} mm/day, <= {int(max_d_prob)}% chance).",
                threshold_basis=hr.get("rule_summary", ""),
                window_detail=f"{best_streak[0]} → {best_streak[-1]}",
            )
        )
    else:
        advisories.append(
            AdvisoryItem(
                key="harvest",
                title="Harvest Window (7d)",
                status="caution" if best_streak else "avoid",
                headline="Fragmented harvest window",
                reason=f"Longest dry stretch is {len(best_streak)} day(s); tarpaulin cover or dryer timing advised for mature crop.",
                threshold_basis=hr.get("rule_summary", ""),
            )
        )

    # 4. Sowing / Transplanting Window
    sw = rules.get("sowing_window", {})
    rain_7d = round(sum(d.precip_sum_mm for d in d7), 1)
    avg_temp = round(sum((d.temp_max_c + d.temp_min_c) / 2.0 for d in d3) / max(1, len(d3)), 1)
    flood_cap = float(sw.get("max_7d_flood_rain_mm", 90.0))
    soil_ok = (avg_soil is not None and avg_soil >= float(sw.get("min_soil_moisture", 0.20))) or rain_3d >= float(sw.get("min_3d_rain_mm", 10.0))

    if rain_7d > flood_cap:
        sow_status, sow_head = "avoid", "Delay sowing — heavy runoff risk"
        sow_reason = f"7-day rain sum ({rain_7d} mm) exceeds {flood_cap:.0f} mm threshold; risk of seed wash-out."
    elif soil_ok and float(sw.get("min_temp_c", 15.0)) <= avg_temp <= float(sw.get("max_temp_c", 38.0)):
        sow_status, sow_head = "good", "Favourable sowing / transplanting"
        sow_reason = f"Mean temp {avg_temp}°C with sufficient moisture (soil={avg_soil or 'N/A'}, 3d rain={rain_3d} mm)."
    else:
        sow_status, sow_head = "caution", "Pre-sowing irrigation needed"
        sow_reason = f"3-day rain ({rain_3d} mm) & topsoil moisture ({avg_soil if avg_soil is not None else 'N/A'}) are dry for direct sowing without pre-watering."
    advisories.append(
        AdvisoryItem(
            key="sowing",
            title="Sowing / Transplanting",
            status=sow_status,
            headline=sow_head,
            reason=sow_reason,
            threshold_basis=sw.get("rule_summary", ""),
        )
    )

    # 5. Heat / Cold Stress
    th = rules.get("thermal_stress", {})
    max7_t = max((d.temp_max_c for d in d7), default=30.0)
    min7_t = min((d.temp_min_c for d in d7), default=18.0)
    if max7_t >= float(th.get("heat_warn_max_temp_c", 40.0)):
        t_stat, t_head = "avoid", f"Heat stress alert ({max7_t}°C peak)"
        t_reason = "Shift spraying and manual work before 09:30 AM or after 05:00 PM."
    elif min7_t <= float(th.get("cold_warn_min_temp_c", 9.0)):
        t_stat, t_head = "caution", f"Cold night stress ({min7_t}°C min)"
        t_reason = "Minimum temperature approaches cold-injury zone; light irrigation can buffer tender seedlings."
    else:
        t_stat, t_head = "good", f"Comfortable temp range ({min7_t}°C – {max7_t}°C)"
        t_reason = "7-day temperatures remain outside heat (>=40°C) and cold (<=9°C) stress zones."
    advisories.append(
        AdvisoryItem(
            key="thermal_stress",
            title="Heat & Cold Stress",
            status=t_stat,
            headline=t_head,
            reason=t_reason,
            threshold_basis=th.get("rule_summary", ""),
        )
    )

    # 6. Fungal / Paddy Blast Disease-Risk Weather Indicator
    dr = rules.get("disease_risk_indicator", {})
    rh_cut = float(dr.get("paddy_blast_humidity_pct", 85.0))
    tmin_b = float(dr.get("paddy_blast_temp_min_c", 20.0))
    tmax_b = float(dr.get("paddy_blast_temp_max_c", 30.0))
    min_hrs = int(dr.get("blight_min_humid_hours", 12))

    humid_hours = sum(
        1 for h in hourly_48h
        if h.humidity_pct >= rh_cut and tmin_b <= h.temp_c <= tmax_b
    )
    if humid_hours >= min_hrs:
        d_stat, d_head = "caution", f"Elevated humidity window ({humid_hours}/48h)"
        d_reason = f"{humid_hours} hours next 48h combine RH >= {int(rh_cut)}% & {int(tmin_b)}–{int(tmax_b)}°C, favouring paddy blast/blight scouting."
    else:
        d_stat, d_head = "good", f"Low fungal-weather index ({humid_hours}/48h)"
        d_reason = f"Only {humid_hours} hours meet sustained RH >= {int(rh_cut)}% & {int(tmin_b)}–{int(tmax_b)}°C criteria."

    advisories.append(
        AdvisoryItem(
            key="disease_risk",
            title="Crop Disease Weather Risk",
            status=d_stat,
            headline=d_head,
            reason=d_reason,
            threshold_basis=dr.get("rule_summary", ""),
            disclaimer="Weather risk indicator only, not a disease diagnosis. Use Fasal Doctor AI or KVK inspection to confirm.",
        )
    )
    return advisories


def compute_my_farm_and_rentals(
    district: DistrictCoordItem,
    daily: List[DailyForecastPoint],
    hourly_48h: List[HourlyForecastPoint],
    cal: Dict[str, Any],
    crop_id: str = "paddy",
    sowing_date: Optional[str] = None,
    area_acres: float = 2.0,
) -> MyFarmStageAdvisory:
    crops = cal.get("crops", {})
    crop = crops.get((crop_id or "paddy").lower(), crops.get("paddy"))

    das: Optional[int] = None
    if sowing_date:
        try:
            sd = date.fromisoformat(sowing_date)
            das = (datetime.now(IST).date() - sd).days
        except ValueError:
            das = None

    stages = crop.get("stages", [])
    chosen_stage = stages[0] if stages else {
        "name": "Planning", "hi": "तैयारी", "cg": "तैयारी", "water_sensitivity": "moderate", "weekly_tasks": [], "recommended_machine": "Rotavator"
    }
    if das is not None and stages:
        if das < 0:
            chosen_stage = stages[0]
        else:
            for st in stages:
                if int(st["start_das"]) <= das <= int(st["end_das"]):
                    chosen_stage = st
                    break
            else:
                chosen_stage = stages[-1]
    elif stages:
        # Infer season-appropriate default stage by current month if sowing date not provided
        m_now = datetime.now(IST).month
        if crop["id"] == "paddy":
            idx = 1 if m_now in (6, 7) else 2 if m_now in (8, 9) else 4 if m_now in (10, 11) else 0
        elif crop["id"] == "wheat":
            idx = 0 if m_now in (11, 12) else 1 if m_now == 1 else 3 if m_now in (3, 4) else 0
        else:
            idx = 0
        chosen_stage = stages[min(idx, len(stages) - 1)]

    d7 = daily[:7]
    dry_days = [d.date for d in d7 if d.precip_sum_mm <= 1.0 and d.precip_prob_max_pct <= 35]
    calm_days = [d.date for d in d7 if d.precip_sum_mm <= 1.5 and d.wind_max_kmh <= 18.0]

    rentals: List[RentalBridgeRecommendation] = []
    stage_machine = chosen_stage.get("recommended_machine") or "Tractor"
    rentals.append(
        RentalBridgeRecommendation(
            machine_type=stage_machine,
            reason=f"Matched to your {crop['name']} stage ({chosen_stage['name']}) for {area_acres:g} acre plot.",
            best_dates=(dry_days[:3] if stage_machine in ("Combine Harvester", "Thresher", "Rotavator") else calm_days[:3]) or [d.date for d in d7[:2]],
            rent_url=f"/rent?district={quote(district.id)}&type={quote(stage_machine)}",
        )
    )
    if dry_days and stage_machine != "Combine Harvester":
        rentals.append(
            RentalBridgeRecommendation(
                machine_type="Combine Harvester",
                reason="Dry weather window available this week for clean field harvesting/clearing.",
                best_dates=dry_days[:3],
                rent_url=f"/rent?district={quote(district.id)}&type={quote('Combine Harvester')}",
            )
        )
    if calm_days and stage_machine != "Sprayer":
        rentals.append(
            RentalBridgeRecommendation(
                machine_type="Sprayer",
                reason="Low-wind dry days reduce chemical drift during crop protection rounds.",
                best_dates=calm_days[:3],
                rent_url=f"/rent?district={quote(district.id)}&type={quote('Sprayer')}",
            )
        )

    return MyFarmStageAdvisory(
        crop_id=crop["id"],
        crop_name=crop["name"],
        crop_hi=crop["hi"],
        crop_cg=crop["cg"],
        season=crop["season"],
        sowing_date=sowing_date,
        area_acres=area_acres,
        days_after_sowing=das,
        stage_name=chosen_stage["name"],
        stage_hi=chosen_stage["hi"],
        stage_cg=chosen_stage["cg"],
        water_sensitivity=chosen_stage.get("water_sensitivity", "moderate"),
        weekly_tasks=chosen_stage.get("weekly_tasks", []),
        rental_recommendations=rentals,
    )


def compute_continuous_5_month_outlook(
    district: DistrictCoordItem,
    model_dir: Path,
    now_ist: Optional[datetime] = None,
) -> SeasonalOutlookSection:
    """Return a continuous next-5-month rainfall & agromet outlook backed by seasonal_rainfall ML or honest climatology."""
    now = now_ist or datetime.now(IST)
    sr_dir = model_dir / "seasonal_rainfall"
    metrics_path = sr_dir / "metrics.json"
    bundle_path = sr_dir / "model.joblib"

    trained = metrics_path.is_file() and bundle_path.is_file()
    metrics_data: Dict[str, Any] = {}
    bundle: Dict[str, Any] = {}
    if trained:
        try:
            metrics_data = json.loads(metrics_path.read_text(encoding="utf-8"))
            bundle = joblib.load(bundle_path)
        except Exception:
            trained = False

    zone_climo = ZONE_MONTH_CLIMATOLOGY_MM.get(district.zone, ZONE_MONTH_CLIMATOLOGY_MM["plains"])
    beats_clim: Optional[bool] = None
    if trained:
        beats_clim = bool((metrics_data.get("metrics") or {}).get("beats_climatology_baseline", False))

    months_out: List[SeasonalMonthOutlook] = []
    cur_m = now.month
    cur_y = now.year

    # Prepare model lookup if trained
    dist_history: Dict[int, List[float]] = {}
    clf = bundle.get("tercile_classifier") if trained else None
    reg = bundle.get("regressor") if trained else None
    dist_month_climo: Dict[Tuple[str, int], Dict[str, float]] = bundle.get("climatology", {}) if trained else {}
    dist_tail: List[float] = list((bundle.get("recent_tails") or {}).get(district.id, [])) if trained else []

    for offset in range(5):
        m_zero = (cur_m - 1 + offset) % 12
        m_num = m_zero + 1
        yr = cur_y + ((cur_m - 1 + offset) // 12)
        m_name = MONTH_NAMES[m_zero]
        temp_range, agro_focus, rec_machine = CHHATTISGARH_MONTHLY_AGRONOMY[m_num]

        climo_entry = dist_month_climo.get((district.id, m_num)) or dist_month_climo.get((district.zone, m_num))
        base_mm = float(climo_entry["mean_mm"]) if climo_entry else float(zone_climo[m_num])
        q33 = float(climo_entry.get("q33_mm", base_mm * 0.80)) if climo_entry else round(base_mm * 0.80, 1)
        q67 = float(climo_entry.get("q67_mm", base_mm * 1.20)) if climo_entry else round(base_mm * 1.20, 1)

        pred_mm = base_mm
        probs = {"below": 30.0, "normal": 45.0, "above": 25.0}
        if trained and reg is not None:
            try:
                lag_1 = dist_tail[-1] if len(dist_tail) >= 1 else base_mm
                lag_2 = dist_tail[-2] if len(dist_tail) >= 2 else base_mm
                lag_12 = base_mm
                roll_3 = float(np.mean(dist_tail[-3:])) if dist_tail else base_mm
                sin_m = float(np.sin(2.0 * np.pi * m_num / 12.0))
                cos_m = float(np.cos(2.0 * np.pi * m_num / 12.0))
                feats = np.array([[district.latitude, district.longitude, base_mm, lag_1, lag_2, lag_12, roll_3, sin_m, cos_m]])
                ml_pred = max(0.0, float(reg.predict(feats)[0]))
                # If ML did not beat climatology on held-out 2019-2025 test years, stay honest and report climatology!
                pred_mm = round(ml_pred if beats_clim else base_mm, 1)
                dist_tail.append(pred_mm)

                if clf is not None and hasattr(clf, "predict_proba"):
                    p_raw = clf.predict_proba(feats)[0]
                    classes = list(clf.classes_)
                    mapped = {str(c): round(float(p) * 100.0, 1) for c, p in zip(classes, p_raw)}
                    probs = {
                        "below": mapped.get("below", 33.3),
                        "normal": mapped.get("normal", 33.4),
                        "above": mapped.get("above", 33.3),
                    }
            except Exception:
                pred_mm = round(base_mm, 1)

        if pred_mm < q33:
            tercile = "below"
        elif pred_mm > q67:
            tercile = "above"
        else:
            tercile = "normal"

        months_out.append(
            SeasonalMonthOutlook(
                month_index=m_num,
                month_name=m_name,
                year=yr,
                label=f"{m_name[:3]} {yr}",
                climatology_mm=round(base_mm, 1),
                predicted_mm=round(pred_mm, 1),
                tercile=tercile,
                tercile_probs=probs,
                temp_range_c=temp_range,
                agronomic_focus=agro_focus,
                recommended_machine=rec_machine,
            )
        )

    if trained:
        m_dict = metrics_data.get("metrics") or {}
        ds_info = metrics_data.get("dataset") or {}
        test_yrs = str(metrics_data.get("test_years", "2019–2025"))
        algo = str(metrics_data.get("algorithm", "Gradient Boosting vs Climatology Baseline"))
        mae_ml = m_dict.get("mae_mm")
        mae_base = m_dict.get("climatology_baseline_mae_mm")
        acc_tercile = m_dict.get("tercile_accuracy")
        if beats_clim:
            note = f"Held-out {test_yrs} MAE {mae_ml} mm vs Climatology MAE {mae_base} mm (Tercile acc: {acc_tercile})."
        else:
            note = (
                f"Honest benchmark ({test_yrs}): ML MAE {mae_ml} mm did NOT beat Climatology MAE {mae_base} mm "
                f"(Tercile acc: {acc_tercile}). Showing 1990–2025 climatology normal + tercile guide instead of over-claiming skill."
            )
        return SeasonalOutlookSection(
            status="TRAINED",
            indicative_label="Indicative outlook, not a forecast",
            model_name=algo,
            dataset=str(ds_info.get("name", "Open-Meteo Archive 1990–2025 Chhattisgarh Monthly Rainfall")),
            test_years=test_yrs,
            beats_climatology=beats_clim,
            honest_score_note=note,
            months=months_out,
        )

    return SeasonalOutlookSection(
        status="NOT_TRAINED",
        indicative_label="Indicative outlook, not a forecast",
        model_name="NOT TRAINED (showing Chhattisgarh zone climatology normals)",
        dataset="Zone-level monthly reference (train seasonal_rainfall model on 1990–2025 archive to activate ML benchmark)",
        test_years="N/A",
        beats_climatology=None,
        honest_score_note="Seasonal ML model has not been trained yet; showing reference zone normals continuously for next 5 months.",
        months=months_out,
    )


async def build_mausam_advisor_response(
    district_id: str = "durg",
    days: int = 8,
    crop_id: str = "paddy",
    sowing_date: Optional[str] = None,
    area_acres: float = 2.0,
) -> MausamAdvisorResponse:
    districts = load_districts_map()
    d_key = (district_id or "durg").strip().lower().replace(" ", "")
    district = districts.get(d_key)
    if not district:
        # Try alias/name substring match
        for item in districts.values():
            if d_key in item.id or d_key in item.name.lower().replace("-", "").replace(" ", ""):
                district = item
                break
    if not district:
        district = districts["durg"]

    cal = load_crop_calendar()
    raw, cached_ts, is_offline = await _fetch_open_meteo_payload(district)
    now_ts = time.time()
    age_min = round(max(0.0, (now_ts - cached_ts) / 60.0), 1)
    now_ist = datetime.now(IST)
    cached_dt = datetime.fromtimestamp(cached_ts, IST)

    hourly_48h = _parse_hourly_48h(raw, now_ist)
    daily = _parse_daily(raw, days, cal)

    cur_raw = raw.get("current") or {}
    h0 = hourly_48h[0] if hourly_48h else None
    d0 = daily[0] if daily else None
    cur_code = int(cur_raw.get("weather_code") if cur_raw.get("weather_code") is not None else (h0.weather_code if h0 else 0))

    current = CurrentWeatherSnapshot(
        time=str(cur_raw.get("time") or now_ist.isoformat(timespec="minutes")),
        temp_c=round(float(cur_raw.get("temperature_2m") if cur_raw.get("temperature_2m") is not None else (h0.temp_c if h0 else 28.0)), 1),
        apparent_temp_c=round(float(cur_raw["apparent_temperature"]), 1) if cur_raw.get("apparent_temperature") is not None else None,
        humidity_pct=round(float(cur_raw.get("relative_humidity_2m") if cur_raw.get("relative_humidity_2m") is not None else (h0.humidity_pct if h0 else 65.0)), 0),
        wind_speed_kmh=round(float(cur_raw.get("wind_speed_10m") if cur_raw.get("wind_speed_10m") is not None else (h0.wind_speed_kmh if h0 else 8.0)), 1),
        wind_gusts_kmh=round(float(cur_raw.get("wind_gusts_10m") if cur_raw.get("wind_gusts_10m") is not None else (h0.wind_gusts_kmh if h0 else 14.0)), 1),
        precip_mm=round(float(cur_raw.get("precipitation") if cur_raw.get("precipitation") is not None else (d0.precip_sum_mm if d0 else 0.0)), 2),
        precip_prob_pct=float(h0.precip_prob_pct if h0 else (d0.precip_prob_max_pct if d0 else 0.0)),
        weather_code=cur_code,
        condition_label=wmo_code_label(cur_code),
        uv_index=round(float(cur_raw["uv_index"]), 1) if cur_raw.get("uv_index") is not None else (h0.uv_index if h0 else None),
        soil_moisture_m3=h0.soil_moisture_m3 if h0 else None,
        et0_mm=h0.et0_mm if h0 else None,
        imd_category=d0.imd_category if d0 else classify_imd_rainfall(0.0, cal),
    )

    alert = compute_weather_alert(daily, cal)
    advisories = compute_farm_advisories(hourly_48h, daily, cal)
    my_farm = compute_my_farm_and_rentals(district, daily, hourly_48h, cal, crop_id=crop_id, sowing_date=sowing_date, area_acres=area_acres)

    settings = get_settings()
    seasonal_outlook = compute_continuous_5_month_outlook(district, settings.model_dir, now_ist=now_ist)

    offline_banner = None
    if is_offline:
        offline_banner = f"Last updated {age_min:.0f} min ago — offline cache active"

    return MausamAdvisorResponse(
        district=district,
        source="Open-Meteo Forecast API (no-key proxy) • IMD 24h rainfall scale • IGKV/ICAR crop rules",
        official_imd_url="https://mausam.imd.gov.in/",
        updated_at=now_ist.isoformat(timespec="minutes"),
        cached_at=cached_dt.isoformat(timespec="minutes"),
        cache_age_minutes=age_min,
        cache_ttl_minutes=CACHE_TTL_SECONDS // 60,
        is_offline_cache=is_offline,
        offline_banner=offline_banner,
        current=current,
        hourly_48h=hourly_48h,
        daily=daily,
        alert=alert,
        storm_alert_active=bool(alert and alert.storm_alert_active),
        advisories=advisories,
        my_farm=my_farm,
        seasonal_outlook=seasonal_outlook,
        advisory_sources=cal.get("_meta", {}).get("sources", []),
    )


def _deterministic_explain_summary(req: WeatherExplainRequest) -> str:
    ws = req.weather_summary or {}
    d_name = str(ws.get("district_name") or req.district_id.title())
    temp = ws.get("temp_c", "—")
    rain = ws.get("today_rain_mm", 0)
    wind = ws.get("wind_speed_kmh", "—")
    advs = ws.get("advisories") or []
    adv_txt = "; ".join(f"{a.get('title')}: {a.get('headline')}" for a in advs[:3])

    if req.lang == "hi":
        return (
            f"{d_name} में अभी तापमान {temp}°C, हवा {wind} km/h और आज संभावित बारिश {rain} mm है। "
            f"मुख्य कृषि सलाह: {adv_txt or 'आज सामान्य खेत कार्य सुरक्षित हैं'}। "
            f"(यह दिए गए मौसम आँकड़ों पर आधारित सरल सारांश है।)"
        )
    if req.lang == "cg":
        return (
            f"{d_name} म अभी तापमान {temp}°C, हवा {wind} km/h अउ आज बरसा लगभग {rain} mm हवय। "
            f"जरूरी सलाह: {adv_txt or 'आज किसानी काम आराम ले कर सकत हव'}। "
            f"(ये देहे गे मौसम नंबर के सरल सारांश आय।)"
        )
    return (
        f"In {d_name}, temperature is {temp}°C with {wind} km/h wind and {rain} mm expected rainfall today. "
        f"Key actions: {adv_txt or 'Regular fieldwork conditions apply'}. "
        f"(Summary strictly generated from displayed forecast data.)"
    )


async def explain_weather_simple(req: WeatherExplainRequest) -> WeatherExplainResponse:
    settings = get_settings()
    ws = req.weather_summary or {}
    d_name = str(ws.get("district_name") or req.district_id.title())
    lang_label = {"hi": "Hindi (Devanagari)", "cg": "Chhattisgarhi (simple rural Hindi/Chhattisgarhi mix)", "en": "simple English"}.get(req.lang, "simple English")

    if settings.gemini_api_key:
        prompt = (
            f"You are an agriculture extension helper in Chhattisgarh. Write a short 3-sentence summary in {lang_label} "
            f"explaining ONLY the JSON weather and rule-based advisory numbers supplied below. "
            f"STRICT RULE: Use ONLY numbers present in the JSON; never invent rainfall, temperature, prices, or chemical dosages.\n\n"
            f"JSON DATA:\n{json.dumps(ws, ensure_ascii=False)}"
        )
        body = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 240},
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(f"{GEMINI_URL}?key={settings.gemini_api_key}", json=body)
                if res.status_code == 200:
                    data = res.json()
                    txt = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                    if txt:
                        return WeatherExplainResponse(
                            district=d_name,
                            lang=req.lang,
                            used_gemini=True,
                            summary_text=txt,
                            grounding_note="Language model summary grounded strictly in displayed Open-Meteo & rule-engine JSON.",
                        )
        except Exception:
            pass

    return WeatherExplainResponse(
        district=d_name,
        lang=req.lang,
        used_gemini=False,
        summary_text=_deterministic_explain_summary(req),
        grounding_note="Language model summary (offline deterministic formatter using exact displayed numbers).",
    )


def _read_subscriptions() -> List[Dict[str, Any]]:
    if not SUBSCRIPTIONS_PATH.is_file():
        return []
    try:
        raw = json.loads(SUBSCRIPTIONS_PATH.read_text(encoding="utf-8"))
        return raw if isinstance(raw, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def _write_subscriptions(items: List[Dict[str, Any]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SUBSCRIPTIONS_PATH.write_text(json.dumps(items[-50:], ensure_ascii=False, indent=2), encoding="utf-8")


async def create_alert_subscription(req: AlertSubscribeRequest) -> AlertSubscriptionRecord:
    districts = load_districts_map()
    d = districts.get(req.district_id.lower()) or districts["durg"]

    triggered = False
    reasons: List[str] = []
    try:
        advisor = await build_mausam_advisor_response(district_id=d.id, days=3)
        max_rain = max((x.precip_sum_mm for x in advisor.daily[:3]), default=0.0)
        max_wind = max((max(x.wind_max_kmh, x.gust_max_kmh) for x in advisor.daily[:3]), default=0.0)
        max_temp = max((x.temp_max_c for x in advisor.daily[:3]), default=0.0)
        if max_rain >= req.rain_mm_threshold:
            triggered = True
            reasons.append(f"3-day peak rain {max_rain} mm >= {req.rain_mm_threshold} mm")
        if max_wind >= req.wind_kmh_threshold:
            triggered = True
            reasons.append(f"3-day wind/gust {max_wind} km/h >= {req.wind_kmh_threshold} km/h")
        if max_temp >= req.temp_max_threshold:
            triggered = True
            reasons.append(f"3-day max temp {max_temp}°C >= {req.temp_max_threshold}°C")
    except Exception:
        pass

    reason_text = "; ".join(reasons) if reasons else "No threshold crossed in next 72 hours (monitoring active)."
    msg_txt = (
        f"Kisan Sangwari Mausam Alert ({d.name}): Rain >= {req.rain_mm_threshold}mm, "
        f"Wind >= {req.wind_kmh_threshold}km/h, Temp >= {req.temp_max_threshold}C. Status: {reason_text}"
    )
    wa_url = f"https://wa.me/{(req.phone or '').lstrip('+').replace(' ', '')}?text={quote(msg_txt)}"

    rec = AlertSubscriptionRecord(
        id=str(uuid.uuid4())[:8],
        district_id=d.id,
        district_name=req.district_name or d.name,
        rain_mm_threshold=req.rain_mm_threshold,
        wind_kmh_threshold=req.wind_kmh_threshold,
        temp_max_threshold=req.temp_max_threshold,
        channel=req.channel,
        phone=req.phone,
        triggered_now=triggered,
        trigger_reason=reason_text,
        whatsapp_preview_url=wa_url,
        created_at=datetime.now(IST).isoformat(timespec="seconds"),
    )
    items = _read_subscriptions()
    items.append(rec.model_dump())
    _write_subscriptions(items)
    return rec


def list_alert_subscriptions() -> List[AlertSubscriptionRecord]:
    return [AlertSubscriptionRecord(**x) for x in _read_subscriptions()]
