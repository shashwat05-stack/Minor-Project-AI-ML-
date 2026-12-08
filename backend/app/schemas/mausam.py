"""Pydantic schemas for the Mausam Farm Weather Advisor endpoints."""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class DistrictCoordItem(BaseModel):
    id: str
    name: str
    hi: str
    cg: str
    zone: str
    latitude: float
    longitude: float
    coord_source: str


class ImdRainCategory(BaseModel):
    id: str
    label_en: str
    label_hi: str
    label_cg: str
    severity: str


class CurrentWeatherSnapshot(BaseModel):
    time: str
    temp_c: float
    apparent_temp_c: Optional[float] = None
    humidity_pct: float
    wind_speed_kmh: float
    wind_gusts_kmh: float
    precip_mm: float
    precip_prob_pct: float
    weather_code: int
    condition_label: str
    uv_index: Optional[float] = None
    soil_moisture_m3: Optional[float] = None
    et0_mm: Optional[float] = None
    imd_category: ImdRainCategory


class HourlyForecastPoint(BaseModel):
    time: str
    hour_label: str
    temp_c: float
    humidity_pct: float
    precip_mm: float
    precip_prob_pct: float
    wind_speed_kmh: float
    wind_gusts_kmh: float
    weather_code: int
    condition_label: str
    et0_mm: Optional[float] = None
    soil_moisture_m3: Optional[float] = None
    uv_index: Optional[float] = None


class DailyForecastPoint(BaseModel):
    date: str
    is_today: bool
    temp_max_c: float
    temp_min_c: float
    precip_sum_mm: float
    precip_prob_max_pct: float
    wind_max_kmh: float
    gust_max_kmh: float
    weather_code: int
    condition_label: str
    et0_sum_mm: Optional[float] = None
    uv_max: Optional[float] = None
    imd_category: ImdRainCategory


class ComputedWeatherAlert(BaseModel):
    severity: str  # "advisory" | "watch" | "warning"
    trigger_type: str  # "heavy_rain" | "moderate_rain" | "heatwave" | "cold_wave" | "high_wind"
    title: str
    summary: str
    max_24h_rain_mm: float
    max_wind_kmh: float
    max_temp_c: float
    min_temp_c: float
    qualified_dates: List[str] = Field(default_factory=list)
    official_imd_url: str = "https://mausam.imd.gov.in/"
    storm_alert_active: bool = False


class AdvisoryItem(BaseModel):
    key: str
    title: str
    status: str  # "good" | "caution" | "avoid" | "info"
    rule_label: str = "Rule-based advisory"
    headline: str
    reason: str
    threshold_basis: str
    window_detail: Optional[str] = None
    disclaimer: Optional[str] = None


class RentalBridgeRecommendation(BaseModel):
    machine_type: str
    reason: str
    best_dates: List[str] = Field(default_factory=list)
    rent_url: str


class MyFarmStageAdvisory(BaseModel):
    crop_id: str
    crop_name: str
    crop_hi: str
    crop_cg: str
    season: str
    sowing_date: Optional[str] = None
    area_acres: float = 2.0
    days_after_sowing: Optional[int] = None
    stage_name: str
    stage_hi: str
    stage_cg: str
    water_sensitivity: str
    weekly_tasks: List[str] = Field(default_factory=list)
    rental_recommendations: List[RentalBridgeRecommendation] = Field(default_factory=list)


class SeasonalMonthOutlook(BaseModel):
    month_index: int
    month_name: str
    year: int
    label: str
    climatology_mm: float
    predicted_mm: float
    tercile: str  # "below" | "normal" | "above"
    tercile_probs: Dict[str, float]  # {"below": %, "normal": %, "above": %}
    temp_range_c: str
    agronomic_focus: str
    recommended_machine: str


class SeasonalOutlookSection(BaseModel):
    status: str  # "TRAINED" | "NOT_TRAINED" | "CLIMATOLOGY_FALLBACK"
    indicative_label: str = "Indicative outlook, not a forecast"
    model_name: str
    dataset: str
    test_years: str
    beats_climatology: Optional[bool] = None
    honest_score_note: str
    months: List[SeasonalMonthOutlook] = Field(default_factory=list)


class MausamAdvisorResponse(BaseModel):
    district: DistrictCoordItem
    source: str
    official_imd_url: str
    updated_at: str
    cached_at: str
    cache_age_minutes: float
    cache_ttl_minutes: int
    is_offline_cache: bool = False
    offline_banner: Optional[str] = None
    current: CurrentWeatherSnapshot
    hourly_48h: List[HourlyForecastPoint] = Field(default_factory=list)
    daily: List[DailyForecastPoint] = Field(default_factory=list)
    alert: Optional[ComputedWeatherAlert] = None
    storm_alert_active: bool = False
    advisories: List[AdvisoryItem] = Field(default_factory=list)
    my_farm: MyFarmStageAdvisory
    seasonal_outlook: SeasonalOutlookSection
    advisory_sources: List[str] = Field(default_factory=list)


class WeatherExplainRequest(BaseModel):
    district_id: str = "durg"
    lang: str = "en"
    weather_summary: Dict[str, Any] = Field(default_factory=dict)


class WeatherExplainResponse(BaseModel):
    district: str
    lang: str
    model_label: str = "Language model summary"
    used_gemini: bool = False
    summary_text: str
    grounding_note: str


class AlertSubscribeRequest(BaseModel):
    district_id: str
    district_name: Optional[str] = None
    rain_mm_threshold: float = Field(default=35.0, ge=1.0, le=300.0)
    wind_kmh_threshold: float = Field(default=35.0, ge=10.0, le=120.0)
    temp_max_threshold: float = Field(default=41.0, ge=30.0, le=50.0)
    channel: str = "in_app"
    phone: Optional[str] = None
    lang: str = "en"


class AlertSubscriptionRecord(BaseModel):
    id: str
    district_id: str
    district_name: str
    rain_mm_threshold: float
    wind_kmh_threshold: float
    temp_max_threshold: float
    channel: str
    phone: Optional[str] = None
    triggered_now: bool = False
    trigger_reason: str = ""
    whatsapp_preview_url: str = ""
    created_at: str
