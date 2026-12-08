"""Crop yield regression inference service."""

import re
from typing import Any, Dict, List, Optional

import numpy as np

from app.schemas.yield_schema import (
    HistoricalComparison,
    YieldOptionsResponse,
    YieldPredictRequest,
    YieldPredictResponse,
)
from app.services.model_registry import ModelRegistry

ACRES_TO_HECTARES = 0.40468564224

DISTRICT_ALIASES: Dict[str, str] = {
    "koriya": "Korea",
    "kawardha": "Kabirdham",
    "janjgir": "Janjgir-Champa",
    "janjgir champa": "Janjgir-Champa",
    "balodabazar": "Baloda Bazar",
    "dakshin bastar dantewada": "Dantewada",
    "uttar bastar kanker": "Kanker",
    "gaurella pendra marwahi": "Gaurella-Pendra-Marwahi",
    "gpm": "Gaurella-Pendra-Marwahi",
}

CROP_ALIASES: Dict[str, str] = {
    "paddy": "Rice",
    "rice": "Rice",
    "corn": "Maize",
    "maize": "Maize",
    "chickpea": "Gram",
    "gram": "Gram",
    "chana": "Gram",
    "arhar": "Arhar/Tur",
    "tur": "Arhar/Tur",
    "pigeonpea": "Arhar/Tur",
    "moong": "Moong (Green Gram)",
    "green gram": "Moong (Green Gram)",
    "blackgram": "Urad",
    "urad": "Urad",
    "mustard": "Rapeseed & Mustard",
    "rapeseed": "Rapeseed & Mustard",
    "rapeseed &mustard": "Rapeseed & Mustard",
    "soybean": "Soyabean",
    "soyabean": "Soyabean",
    "lentil": "Masoor",
    "masoor": "Masoor",
    "finger millet": "Ragi",
    "ragi": "Ragi",
}


def _norm_key(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip().lower())


def _match_canonical(raw_value: Optional[str], valid_list: List[str], aliases: Dict[str, str]) -> Optional[str]:
    if not raw_value:
        return None
    norm = _norm_key(raw_value)
    if norm in aliases:
        target = aliases[norm]
        if not valid_list or target in valid_list:
            return target
    lookup = {_norm_key(v): v for v in valid_list}
    return lookup.get(norm)


def get_yield_options(registry: ModelRegistry) -> YieldOptionsResponse:
    """Return valid Chhattisgarh crops, districts, and seasons from the trained model metadata."""
    entry = registry.get("yield_prediction")
    hist = (entry.metadata or {}).get("historical_stats", {})
    if not entry.trained or not hist:
        return YieldOptionsResponse(status="NOT_TRAINED", crops=[], districts=[], seasons=[])
    return YieldOptionsResponse(
        status="OK",
        crops=hist.get("valid_crops", []),
        districts=hist.get("valid_districts", []),
        seasons=hist.get("valid_seasons", []),
    )


def predict_yield(registry: ModelRegistry, payload: YieldPredictRequest) -> YieldPredictResponse:
    """Predict crop yield (tonnes/hectare) with range bands, historical comparison, and strict validation."""
    entry = registry.require("yield_prediction")
    pipeline = entry.artifact
    metrics = entry.metrics or {}
    hist: Dict[str, Any] = (entry.metadata or {}).get("historical_stats", {})

    valid_crops: List[str] = hist.get("valid_crops", [])
    valid_districts: List[str] = hist.get("valid_districts", [])
    valid_seasons: List[str] = hist.get("valid_seasons", ["Kharif", "Rabi", "Summer", "Whole Year"])

    canonical_crop = _match_canonical(payload.crop, valid_crops, CROP_ALIASES)
    if not canonical_crop:
        sample = ", ".join(valid_crops[:10])
        raise ValueError(
            f"Unknown crop '{payload.crop}'. Select a supported Chhattisgarh dataset crop (e.g. {sample})."
        )

    canonical_district = _match_canonical(payload.district, valid_districts, DISTRICT_ALIASES)
    if not canonical_district:
        sample = ", ".join(valid_districts[:10])
        raise ValueError(
            f"Unknown or missing district '{payload.district}'. Provide a valid Chhattisgarh district (e.g. {sample})."
        )

    canonical_season = _match_canonical(payload.season, valid_seasons, {})
    if not canonical_season:
        raise ValueError(
            f"Unknown season '{payload.season}'. Choose one of: {', '.join(valid_seasons)}."
        )

    if payload.rainfall is None or payload.temperature is None:
        raise ValueError("Both seasonal `rainfall` (mm) and mean `temperature` (°C) are required.")

    area_ha = (
        payload.area * ACRES_TO_HECTARES if payload.area_unit == "acres" else float(payload.area)
    )
    area_ha = round(area_ha, 4)

    # Prepare features matching FEATURE_COLS = ["District", "Season", "Crop", "Seasonal_Rainfall_mm", "Mean_Temperature_C"]
    row_dict = {
        "District": canonical_district,
        "Season": canonical_season,
        "Crop": canonical_crop,
        "Seasonal_Rainfall_mm": float(payload.rainfall),
        "Mean_Temperature_C": float(payload.temperature),
    }

    if hasattr(pipeline, "feature_names_in_"):
        import pandas as pd  # Only imported if serialized pipeline recorded DataFrame column names

        X_in = pd.DataFrame([row_dict])
    else:
        X_in = np.array(
            [[
                canonical_district,
                canonical_season,
                canonical_crop,
                float(payload.rainfall),
                float(payload.temperature),
            ]],
            dtype=object,
        )

    raw_pred = float(pipeline.predict(X_in)[0])
    pred_yield = max(0.0, round(raw_pred, 3))
    total_prod = round(pred_yield * area_ha, 3)

    # Typical error range from held-out test error (per-crop MAE when supported, else global test MAE)
    global_mae = float((metrics.get("metrics") or {}).get("mae") or 0.5)
    per_crop_err = hist.get("per_crop_test_errors", {}).get(canonical_crop) or (
        (metrics.get("per_crop_errors") or {}).get(canonical_crop)
    )
    if per_crop_err and int(per_crop_err.get("support", 0)) >= 5:
        margin = float(per_crop_err["mae"])
        margin_source = f"held_out_crop_mae ({canonical_crop}, n={per_crop_err['support']})"
    else:
        margin = global_mae
        margin_source = "global_test_mae"

    low_y = max(0.0, round(pred_yield - margin, 3))
    high_y = round(pred_yield + margin, 3)
    low_prod = round(low_y * area_ha, 3)
    high_prod = round(high_y * area_ha, 3)

    # Historical dataset comparison
    dcs_key = f"{canonical_district}||{canonical_crop}||{canonical_season}"
    cs_key = f"{canonical_crop}||{canonical_season}"
    hist_entry = (hist.get("district_crop_season") or {}).get(dcs_key)
    scope = f"{canonical_district} ({canonical_season})"
    if not hist_entry:
        hist_entry = (hist.get("crop_season") or {}).get(cs_key)
        scope = f"Chhattisgarh overall ({canonical_season})"
    if not hist_entry:
        hist_entry = (hist.get("crop_overall") or {}).get(canonical_crop)
        scope = "Chhattisgarh overall (all seasons)"

    if hist_entry and hist_entry.get("mean_yield"):
        mean_h = float(hist_entry["mean_yield"])
        pct_diff = round(((pred_yield - mean_h) / max(mean_h, 1e-6)) * 100.0, 1)
        direction = "above" if pct_diff >= 0 else "below"
        comparison = HistoricalComparison(
            scope=scope,
            mean_yield_tonnes_per_hectare=mean_h,
            median_yield_tonnes_per_hectare=hist_entry.get("median_yield"),
            min_yield_tonnes_per_hectare=hist_entry.get("min_yield"),
            max_yield_tonnes_per_hectare=hist_entry.get("max_yield"),
            sample_count=hist_entry.get("count"),
            pct_difference_vs_historical_mean=pct_diff,
            summary=(
                f"Estimated yield ({pred_yield:.2f} t/ha) is {abs(pct_diff):.1f}% {direction} "
                f"the 2000-2020 {scope} historical mean of {mean_h:.2f} t/ha (n={hist_entry.get('count')})."
            ),
        )
    else:
        comparison = HistoricalComparison(
            scope="unavailable",
            summary="No matching historical district/season benchmark available in the dataset.",
        )

    return YieldPredictResponse(
        predicted_yield_tonnes_per_hectare=pred_yield,
        estimated_total_production_tonnes=total_prod,
        typical_yield_range_tonnes_per_hectare=[low_y, high_y],
        typical_production_range_tonnes=[low_prod, high_prod],
        error_margin_tonnes_per_hectare=round(margin, 3),
        error_margin_source=margin_source,
        area_hectares=area_ha,
        input_area=float(payload.area),
        area_unit=payload.area_unit,
        crop=canonical_crop,
        district=canonical_district,
        season=canonical_season,
        state="Chhattisgarh",
        rainfall_mm=float(payload.rainfall),
        temperature_c=float(payload.temperature),
        historical_comparison=comparison,
        model_version=str(metrics.get("model_version", "unknown")),
        disclaimer=(
            "Historical district-level statistical estimate based on OGD India records (2000-2020) and "
            "NASA POWER agroclimatology archive — not a guaranteed harvest outcome. Actual yield varies with "
            "seed variety, irrigation timing, soil fertility, and pest incidence."
        ),
    )
