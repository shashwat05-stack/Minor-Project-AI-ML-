"""Unit and API tests for Mausam Farm Weather Advisor & Seasonal Rainfall Outlook."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.schemas.mausam import DailyForecastPoint, WeatherExplainRequest
from app.services.mausam_service import (
    classify_imd_rainfall,
    compute_continuous_5_month_outlook,
    compute_farm_advisories,
    compute_weather_alert,
    explain_weather_simple,
    load_crop_calendar,
    load_districts_map,
    _parse_daily,
    _parse_hourly_48h,
)


def _mock_open_meteo_payload(rain_vals):
    days = len(rain_vals)
    base = datetime(2026, 8, 15, 0, 0)
    daily_dates = [(base + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days)]
    hourly_times = [(base + timedelta(hours=h)).strftime("%Y-%m-%dT%H:00") for h in range(days * 24)]
    return {
        "current": {
            "time": hourly_times[12],
            "temperature_2m": 28.5,
            "apparent_temperature": 31.2,
            "relative_humidity_2m": 74,
            "precipitation": 0.0,
            "weather_code": 2,
            "wind_speed_10m": 8.2,
            "wind_gusts_10m": 15.0,
            "uv_index": 5.0,
        },
        "hourly": {
            "time": hourly_times,
            "temperature_2m": [27.0 + (h % 6) for h in range(len(hourly_times))],
            "relative_humidity_2m": [72.0 for _ in hourly_times],
            "precipitation": [0.0 for _ in hourly_times],
            "precipitation_probability": [20.0 for _ in hourly_times],
            "wind_speed_10m": [8.0 for _ in hourly_times],
            "wind_gusts_10m": [14.0 for _ in hourly_times],
            "weather_code": [2 for _ in hourly_times],
            "et0_fao_evapotranspiration": [0.2 for _ in hourly_times],
            "soil_moisture_0_to_7cm": [0.25 for _ in hourly_times],
            "uv_index": [4.0 for _ in hourly_times],
        },
        "daily": {
            "time": daily_dates,
            "weather_code": [2 if r < 2.5 else 61 if r < 64.5 else 65 for r in rain_vals],
            "temperature_2m_max": [31.5 for _ in rain_vals],
            "temperature_2m_min": [23.5 for _ in rain_vals],
            "precipitation_sum": rain_vals,
            "precipitation_probability_max": [25 if r < 10 else 70 for r in rain_vals],
            "wind_speed_10m_max": [12.0 for _ in rain_vals],
            "wind_gusts_10m_max": [20.0 for _ in rain_vals],
            "et0_fao_evapotranspiration_sum": [3.8 for _ in rain_vals],
            "uv_index_max": [6.0 for _ in rain_vals],
        },
    }


def test_all_33_chhattisgarh_districts_coords():
    dists = load_districts_map()
    assert len(dists) == 33
    assert "durg" in dists
    assert "raipur" in dists
    assert "bastar" in dists
    for d in dists.values():
        assert 17.5 <= d.latitude <= 24.5
        assert 80.0 <= d.longitude <= 84.5


def test_imd_rainfall_thresholds_exact():
    cal = load_crop_calendar()
    assert classify_imd_rainfall(0.0, cal).id == "dry"
    assert classify_imd_rainfall(1.5, cal).id == "very_light"
    assert classify_imd_rainfall(8.0, cal).id == "light"
    assert classify_imd_rainfall(40.0, cal).id == "moderate"
    assert classify_imd_rainfall(80.0, cal).id == "heavy"
    assert classify_imd_rainfall(150.0, cal).id == "very_heavy"
    assert classify_imd_rainfall(220.0, cal).id == "extremely_heavy"


def test_computed_alert_none_on_light_rain_and_active_on_heavy():
    cal = load_crop_calendar()
    # Light rain 8 mm (< 35 mm moderate advisory / 64.5 mm heavy) MUST emit None
    raw_light = _mock_open_meteo_payload([0.5, 8.0, 4.0, 0.0, 0.0, 0.0, 0.0, 0.0])
    daily_light = _parse_daily(raw_light, 8, cal)
    assert len(daily_light) == 8
    assert daily_light[0].is_today is True
    assert daily_light[1].is_today is False
    assert compute_weather_alert(daily_light, cal) is None

    # Heavy rain 85 mm (>= 64.5 mm IMD Heavy Rain) MUST trigger watch & storm_alert_active
    raw_heavy = _mock_open_meteo_payload([2.0, 85.0, 10.0, 0.0, 0.0, 0.0, 0.0, 0.0])
    daily_heavy = _parse_daily(raw_heavy, 8, cal)
    alert = compute_weather_alert(daily_heavy, cal)
    assert alert is not None
    assert alert.trigger_type == "heavy_rain"
    assert alert.storm_alert_active is True


def test_continuous_5_month_outlook_includes_sept_and_oct():
    dists = load_districts_map()
    durg = dists["durg"]
    # Starting in August 2026 MUST continuously cover Aug, Sep, Oct, Nov, Dec (never skipping Sep/Oct!)
    aug_dt = datetime(2026, 8, 10, 12, 0, tzinfo=timezone(timedelta(hours=5, minutes=30)))
    outlook = compute_continuous_5_month_outlook(durg, Path(__file__).resolve().parents[1] / "models", now_ist=aug_dt)
    assert len(outlook.months) == 5
    assert [m.month_index for m in outlook.months] == [8, 9, 10, 11, 12]
    assert "Indicative outlook, not a forecast" in outlook.indicative_label


def test_advisories_and_disease_disclaimer():
    cal = load_crop_calendar()
    raw = _mock_open_meteo_payload([0.0, 0.2, 0.0, 0.0, 0.0, 0.0, 0.0])
    hourly = _parse_hourly_48h(raw, datetime(2026, 8, 15, 6, 0))
    daily = _parse_daily(raw, 7, cal)
    advs = compute_farm_advisories(hourly, daily, cal)
    keys = {a.key for a in advs}
    assert {"spray", "irrigation", "harvest", "sowing", "thermal_stress", "disease_risk"}.issubset(keys)
    disease = next(a for a in advs if a.key == "disease_risk")
    assert disease.disclaimer and "not a disease diagnosis" in disease.disclaimer.lower()


def test_mausam_api_endpoints():
    with TestClient(app) as client:
        r_dist = client.get("/api/weather/districts")
        assert r_dist.status_code == 200
        assert len(r_dist.json()) == 33

        r_metrics = client.get("/api/models/metrics")
        assert r_metrics.status_code == 200
        assert "seasonal_rainfall" in (r_metrics.json().get("extras") or {})

        r_exp = client.post(
            "/api/weather/explain",
            json={
                "district_id": "durg",
                "lang": "hi",
                "weather_summary": {"district_name": "Durg", "temp_c": 29, "today_rain_mm": 0, "wind_speed_kmh": 8},
            },
        )
        assert r_exp.status_code == 200
        assert r_exp.json()["model_label"] == "Language model summary"
        assert "29" in r_exp.json()["summary_text"]
