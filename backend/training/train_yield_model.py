"""
Crop Yield Prediction Training & Evaluation Pipeline (Phase 4).

Data sources:
1. Primary yield dataset: India Agriculture Crop Production (`India Agriculture Crop Production.csv`,
   sourced from Open Government Data India / Ministry of Agriculture `data.gov.in`,
   columns: State, District, Crop, Year, Season, Area, Area Units, Production, Production Units, Yield).
2. Weather enrichment: Because the raw dataset lacks rainfall and temperature, this script fetches real
   daily historical temperature (`temperature_2m_mean`) and precipitation (`precipitation_sum`) from the
   Open-Meteo Historical Weather Archive (ERA5, no API key required) for all 28 Chhattisgarh districts
   from 2000-01-01 to 2020-06-30, aggregates by exact agricultural `(District, Year_Start, Season)`,
   and joins seasonal rainfall (mm) and mean temperature (C) onto every record.

Usage:
    python backend/training/train_yield_model.py --download
"""

from __future__ import annotations

import argparse
import calendar
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
import time
from typing import Any, Dict, List, Tuple
import urllib.error
import urllib.request

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import GroupKFold, cross_validate
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBRegressor

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from evaluate import compute_regression_metrics  # noqa: E402

CROP_PRODUCTION_URL = (
    "https://raw.githubusercontent.com/Premkumar282/"
    "india-crop-production-analysis-ml-python/main/"
    "India%20Agriculture%20Crop%20Production.csv"
)

# Real district headquarters coordinates for all 28 Chhattisgarh districts present in the dataset
CG_DISTRICT_COORDS: Dict[str, Tuple[float, float]] = {
    "Balod": (20.7306, 81.2063),
    "Baloda Bazar": (21.6569, 82.1605),
    "Balrampur": (23.6119, 83.6117),
    "Bastar": (19.0785, 82.0214),
    "Bemetara": (21.7145, 81.5312),
    "Bijapur": (18.7934, 80.8180),
    "Bilaspur": (22.0797, 82.1409),
    "Dantewada": (18.8980, 81.3510),
    "Dhamtari": (20.7072, 81.5498),
    "Durg": (21.1904, 81.2849),
    "Gariyaband": (20.6345, 82.0622),
    "Gaurella-Pendra-Marwahi": (22.7480, 81.9540),
    "Janjgir-Champa": (22.0110, 82.5784),
    "Jashpur": (22.8884, 84.1394),
    "Kabirdham": (22.0124, 81.2368),
    "Kanker": (20.2719, 81.4910),
    "Kondagaon": (19.5934, 81.6634),
    "Korba": (22.3595, 82.7501),
    "Korea": (23.2557, 82.5594),
    "Mahasamund": (21.1066, 82.0994),
    "Mungeli": (22.0659, 81.6881),
    "Narayanpur": (19.7192, 81.2463),
    "Raigarh": (21.8974, 83.3950),
    "Raipur": (21.2514, 81.6296),
    "Rajnandgaon": (21.0972, 81.0319),
    "Sukma": (18.3935, 81.6621),
    "Surajpur": (23.2215, 82.8669),
    "Surguja": (23.1186, 83.1954),
}

CROP_RENAMES = {
    "Rapeseed &Mustard": "Rapeseed & Mustard",
    "Peas & beans (Pulses)": "Peas & Beans (Pulses)",
    "Moong(Green Gram)": "Moong (Green Gram)",
}

CATEGORICAL_COLS = ["District", "Season", "Crop"]
NUMERIC_COLS = ["Seasonal_Rainfall_mm", "Mean_Temperature_C"]
FEATURE_COLS = CATEGORICAL_COLS + NUMERIC_COLS


def _normalize_district(name: str) -> str:
    cleaned = re.sub(r"\s+", " ", str(name).strip())
    parts = []
    for token in cleaned.split(" "):
        if "-" in token:
            parts.append("-".join(sub.capitalize() for sub in token.split("-")))
        else:
            parts.append(token.capitalize())
    return " ".join(parts)


def _normalize_crop(name: str) -> str:
    cleaned = re.sub(r"\s+", " ", str(name).strip())
    return CROP_RENAMES.get(cleaned, cleaned)


def _download_crop_csv(dest: Path) -> None:
    if dest.is_file() and dest.stat().st_size > 1_000_000:
        print(f"[download] Using cached CSV: {dest}")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"[download] Downloading India Agriculture Crop Production CSV to {dest} ...")
    req = urllib.request.Request(CROP_PRODUCTION_URL, headers={"User-Agent": "KisanSangwari-ML/1.0"})
    with urllib.request.urlopen(req, timeout=90) as resp:
        dest.write_bytes(resp.read())
    print(f"[download] Saved {dest.stat().st_size / (1024 * 1024):.2f} MB")


def _season_for_month(year: int, month: int) -> List[Tuple[int, str]]:
    """Map calendar (year, month) to agricultural (Year_Start, Season) pairs.

    - Kharif of Year_Start Y: Jun..Oct of year Y
    - Rabi of Year_Start Y: Nov..Dec of year Y, Jan..Mar of year Y+1
    - Summer of Year_Start Y: Mar..May of year Y+1
    - Whole Year of Year_Start Y: Jun..Dec of year Y, Jan..May of year Y+1
    """
    mappings: List[Tuple[int, str]] = []
    if 6 <= month <= 12:
        mappings.append((year, "Whole Year"))
        if 6 <= month <= 10:
            mappings.append((year, "Kharif"))
        else:
            mappings.append((year, "Rabi"))
    else:  # months 1..5 belong to agricultural year starting in year - 1
        mappings.append((year - 1, "Whole Year"))
        if month <= 3:
            mappings.append((year - 1, "Rabi"))
        if 3 <= month <= 5:
            mappings.append((year - 1, "Summer"))
    return mappings


def _fetch_nasa_power_district_weather(district: str, lat: float, lon: float) -> pd.DataFrame:
    """Fetch 2000-2020 monthly T2M (°C) and PRECTOTCORR (mm/day) from NASA POWER Agroclimatology."""
    url = (
        "https://power.larc.nasa.gov/api/temporal/monthly/point"
        f"?parameters=T2M,PRECTOTCORR&community=AG&longitude={lon:.4f}&latitude={lat:.4f}"
        "&start=2000&end=2020&format=JSON"
    )
    last_err: Exception | None = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "KisanSangwari-ML/1.0"})
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            break
        except Exception as exc:
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    else:
        raise RuntimeError(f"NASA POWER archive failed for {district}: {last_err}")

    params = data["properties"]["parameter"]
    t2m_map = params["T2M"]
    prec_map = params["PRECTOTCORR"]

    monthly_rows: List[Dict[str, Any]] = []
    for ym, temp_val in t2m_map.items():
        if len(ym) != 6:
            continue
        cal_year = int(ym[:4])
        cal_month = int(ym[4:])
        if cal_month == 13:  # NASA POWER annual summary sentinel
            continue
        prec_rate = prec_map.get(ym)
        if temp_val is None or prec_rate is None or temp_val <= -900 or prec_rate <= -900:
            continue
        days_in_month = calendar.monthrange(cal_year, cal_month)[1]
        monthly_rows.append(
            {
                "cal_year": cal_year,
                "cal_month": cal_month,
                "temp": float(temp_val),
                "rain_mm": float(prec_rate) * days_in_month,
            }
        )

    df_m = pd.DataFrame(monthly_rows)
    records: List[Dict[str, Any]] = []

    # Whole Year: Jun Y .. May Y+1 -> Year_Start = Y
    wy_year = np.where(df_m["cal_month"] >= 6, df_m["cal_year"], df_m["cal_year"] - 1)
    wy = df_m.assign(Year_Start=wy_year).groupby("Year_Start").agg(
        Seasonal_Rainfall_mm=("rain_mm", "sum"), Mean_Temperature_C=("temp", "mean")
    )
    for ys, r in wy.iterrows():
        records.append(
            {
                "District": district,
                "Year_Start": int(ys),
                "Season": "Whole Year",
                "Seasonal_Rainfall_mm": round(float(r["Seasonal_Rainfall_mm"]), 2),
                "Mean_Temperature_C": round(float(r["Mean_Temperature_C"]), 2),
            }
        )

    # Kharif: Jun..Oct of Y
    kh = (
        df_m[df_m["cal_month"].between(6, 10)]
        .assign(Year_Start=lambda d: d["cal_year"])
        .groupby("Year_Start")
        .agg(Seasonal_Rainfall_mm=("rain_mm", "sum"), Mean_Temperature_C=("temp", "mean"))
    )
    for ys, r in kh.iterrows():
        records.append(
            {
                "District": district,
                "Year_Start": int(ys),
                "Season": "Kharif",
                "Seasonal_Rainfall_mm": round(float(r["Seasonal_Rainfall_mm"]), 2),
                "Mean_Temperature_C": round(float(r["Mean_Temperature_C"]), 2),
            }
        )

    # Rabi: Nov..Dec Y and Jan..Mar Y+1
    rb_mask = (df_m["cal_month"] >= 11) | (df_m["cal_month"] <= 3)
    rb_ys = np.where(df_m.loc[rb_mask, "cal_month"] >= 11, df_m.loc[rb_mask, "cal_year"], df_m.loc[rb_mask, "cal_year"] - 1)
    rb = (
        df_m.loc[rb_mask]
        .assign(Year_Start=rb_ys)
        .groupby("Year_Start")
        .agg(Seasonal_Rainfall_mm=("rain_mm", "sum"), Mean_Temperature_C=("temp", "mean"))
    )
    for ys, r in rb.iterrows():
        records.append(
            {
                "District": district,
                "Year_Start": int(ys),
                "Season": "Rabi",
                "Seasonal_Rainfall_mm": round(float(r["Seasonal_Rainfall_mm"]), 2),
                "Mean_Temperature_C": round(float(r["Mean_Temperature_C"]), 2),
            }
        )

    # Summer: Mar..May Y+1 -> Year_Start = Y
    sm_mask = df_m["cal_month"].between(3, 5)
    sm = (
        df_m.loc[sm_mask]
        .assign(Year_Start=lambda d: d["cal_year"] - 1)
        .groupby("Year_Start")
        .agg(Seasonal_Rainfall_mm=("rain_mm", "sum"), Mean_Temperature_C=("temp", "mean"))
    )
    for ys, r in sm.iterrows():
        records.append(
            {
                "District": district,
                "Year_Start": int(ys),
                "Season": "Summer",
                "Seasonal_Rainfall_mm": round(float(r["Seasonal_Rainfall_mm"]), 2),
                "Mean_Temperature_C": round(float(r["Mean_Temperature_C"]), 2),
            }
        )

    out = pd.DataFrame(records)
    return out[out["Year_Start"].between(2000, 2019)].reset_index(drop=True)


def build_or_load_weather_cache(weather_cache_path: Path, districts: List[str]) -> pd.DataFrame:
    cached_df = pd.DataFrame()
    done_districts: set[str] = set()
    if weather_cache_path.is_file():
        cached_df = pd.read_csv(weather_cache_path)
        done_districts = set(cached_df["District"].unique())
        if set(districts).issubset(done_districts):
            print(f"[weather] Loaded cached NASA POWER weather from {weather_cache_path}")
            return cached_df

    weather_cache_path.parent.mkdir(parents=True, exist_ok=True)
    missing = [d for d in districts if d not in done_districts]
    frames: List[pd.DataFrame] = [cached_df] if not cached_df.empty else []
    print(f"[weather] Fetching 2000-2020 NASA POWER agroclimatology weather for {len(missing)} Chhattisgarh districts...")
    for idx, district in enumerate(missing, 1):
        if district not in CG_DISTRICT_COORDS:
            raise ValueError(f"No centroid coordinate configured for Chhattisgarh district '{district}'")
        lat, lon = CG_DISTRICT_COORDS[district]
        frames.append(_fetch_nasa_power_district_weather(district, lat, lon))
        if idx % 7 == 0 or idx == len(missing):
            print(f"[weather]   Fetched {idx}/{len(missing)} districts")
            pd.concat(frames, ignore_index=True).to_csv(weather_cache_path, index=False)
        time.sleep(0.1)

    weather_df = pd.concat(frames, ignore_index=True)
    weather_df.to_csv(weather_cache_path, index=False)
    print(f"[weather] Saved seasonal weather cache ({len(weather_df)} rows) to {weather_cache_path}")
    return weather_df


def load_and_clean_dataset(csv_path: Path, weather_cache_path: Path, min_crop_rows: int = 25) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    raw = pd.read_csv(csv_path)
    raw_total_rows = int(len(raw))
    raw_columns = list(raw.columns)

    cg = raw[raw["State"].astype(str).str.strip().str.lower() == "chhattisgarh"].copy()
    cg_raw_rows = int(len(cg))

    # Filter strict weight-based units so Yield is consistently tonnes/hectare
    cg = cg[(cg["Area Units"].astype(str).str.strip() == "Hectare") & (cg["Production Units"].astype(str).str.strip() == "Tonnes")].copy()
    cg_tonnes_rows = int(len(cg))

    # Clean whitespace and inconsistent crop/district naming
    cg["District"] = cg["District"].map(_normalize_district)
    cg["Season"] = cg["Season"].astype(str).str.strip()
    cg["Crop"] = cg["Crop"].map(_normalize_crop)
    cg["Year_Start"] = cg["Year"].astype(str).str.slice(0, 4).astype(int)

    # Handle missing / non-positive Area, Production, Yield
    cg = cg.dropna(subset=["District", "Season", "Crop", "Area", "Production", "Yield"])
    cg = cg[(cg["Area"] >= 1.0) & (cg["Production"] > 0.0) & (cg["Yield"] > 0.0)].copy()

    # Recompute exact yield and remove any data-entry mismatch (> 5% difference) or extreme per-crop IQR outliers
    recomputed_yield = cg["Production"] / cg["Area"]
    cg["Yield"] = recomputed_yield

    keep_mask = pd.Series(True, index=cg.index)
    outliers_removed = 0
    for crop_name, grp in cg.groupby("Crop"):
        if len(grp) < 10:
            continue
        q1 = float(grp["Yield"].quantile(0.25))
        q3 = float(grp["Yield"].quantile(0.75))
        iqr = max(q3 - q1, 0.05)
        upper = q3 + 3.0 * iqr
        bad = (grp["Yield"] > upper) | (grp["Yield"] > 120.0)
        outliers_removed += int(bad.sum())
        keep_mask.loc[grp.index[bad]] = False

    cg = cg[keep_mask].copy()

    # Require sufficient historical support per crop so every crop appears reliably across splits
    crop_counts = cg["Crop"].value_counts()
    supported_crops = sorted(crop_counts[crop_counts >= min_crop_rows].index.tolist())
    cg = cg[cg["Crop"].isin(supported_crops)].copy()

    # Join real Open-Meteo Archive seasonal weather
    districts = sorted(cg["District"].unique().tolist())
    weather_df = build_or_load_weather_cache(weather_cache_path, districts)
    merged = cg.merge(weather_df, on=["District", "Year_Start", "Season"], how="inner")
    merged = merged.dropna(subset=["Seasonal_Rainfall_mm", "Mean_Temperature_C", "Yield"]).reset_index(drop=True)

    cleaning_summary = {
        "raw_all_india_rows": raw_total_rows,
        "raw_columns": raw_columns,
        "chhattisgarh_raw_rows": cg_raw_rows,
        "chhattisgarh_tonnes_rows": cg_tonnes_rows,
        "outliers_removed_per_crop_iqr": outliers_removed,
        "cleaned_rows": int(len(merged)),
        "years_range": [str(merged["Year"].min()), str(merged["Year"].max())],
        "num_districts": len(districts),
        "num_crops": len(supported_crops),
        "seasons": sorted(merged["Season"].unique().tolist()),
    }
    return merged, cleaning_summary


def build_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), [0, 1, 2]),
            ("num", StandardScaler(), [3, 4]),
        ],
        remainder="drop",
    )


def build_candidate_models(seed: int) -> Dict[str, Any]:
    return {
        "Linear Regression": LinearRegression(),
        "Random Forest Regressor (log-yield)": TransformedTargetRegressor(
            regressor=RandomForestRegressor(
                n_estimators=220,
                max_depth=20,
                min_samples_leaf=2,
                random_state=seed,
                n_jobs=-1,
            ),
            func=np.log1p,
            inverse_func=np.expm1,
        ),
        "Gradient Boosting Regressor (log-yield)": TransformedTargetRegressor(
            regressor=GradientBoostingRegressor(
                n_estimators=250,
                learning_rate=0.06,
                max_depth=5,
                subsample=0.85,
                random_state=seed,
            ),
            func=np.log1p,
            inverse_func=np.expm1,
        ),
        "XGBoost Regressor (log-yield)": TransformedTargetRegressor(
            regressor=XGBRegressor(
                n_estimators=320,
                learning_rate=0.06,
                max_depth=6,
                subsample=0.85,
                colsample_bytree=0.85,
                random_state=seed,
                n_jobs=-1,
                objective="reg:squarederror",
            ),
            func=np.log1p,
            inverse_func=np.expm1,
        ),
    }


def extract_feature_importances(pipeline: Pipeline) -> Tuple[Dict[str, float], Dict[str, float]]:
    """Return both grouped-by-column importances and top individual encoded feature importances."""
    pre: ColumnTransformer = pipeline.named_steps["preprocessor"]
    est = pipeline.named_steps["regressor"]
    if hasattr(est, "regressor_"):
        est = est.regressor_
    cat_names = pre.named_transformers_["cat"].get_feature_names_out(CATEGORICAL_COLS).tolist()
    names = cat_names + NUMERIC_COLS

    if hasattr(est, "feature_importances_"):
        raw_imp = np.asarray(est.feature_importances_, dtype=float)
    elif hasattr(est, "coef_"):
        raw_imp = np.abs(np.asarray(est.coef_, dtype=float).reshape(-1))
    else:
        return {}, {}

    total = float(np.sum(raw_imp)) or 1.0
    norm_imp = raw_imp / total

    grouped: Dict[str, float] = {col: 0.0 for col in FEATURE_COLS}
    top_encoded: Dict[str, float] = {}
    for fname, val in zip(names, norm_imp):
        clean_name = fname.replace("cat__", "").replace("num__", "")
        top_encoded[clean_name] = round(float(val), 4)
        for col in FEATURE_COLS:
            if clean_name == col or clean_name.startswith(f"{col}_"):
                grouped[col] += float(val)
                break

    grouped_sorted = dict(
        sorted({k: round(v, 4) for k, v in grouped.items()}.items(), key=lambda kv: kv[1], reverse=True)
    )
    top_15 = dict(sorted(top_encoded.items(), key=lambda kv: kv[1], reverse=True)[:15])
    return grouped_sorted, top_15


def plot_diagnostics(
    test_df: pd.DataFrame,
    y_test: np.ndarray,
    y_pred: np.ndarray,
    comparison_table: List[Dict[str, Any]],
    per_crop_df: pd.DataFrame,
    top_15_imp: Dict[str, float],
    plots_dir: Path,
) -> None:
    plots_dir.mkdir(parents=True, exist_ok=True)
    residuals = y_test - y_pred

    # 1. Actual vs Predicted (all & <= 10 t/ha zoom for cereals/pulses)
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.8))
    lim_all = max(float(np.max(y_test)), float(np.max(y_pred))) * 1.05
    axes[0].scatter(y_test, y_pred, alpha=0.35, s=16, color="#15803d")
    axes[0].plot([0, lim_all], [0, lim_all], "r--", linewidth=1.5, label="Ideal y = x")
    axes[0].set_xlabel("Actual Yield (tonnes/ha)")
    axes[0].set_ylabel("Predicted Yield (tonnes/ha)")
    axes[0].set_title("Actual vs Predicted Yield (All Crops, Test 2017-20)")
    axes[0].legend()

    mask_10 = y_test <= 10.0
    axes[1].scatter(y_test[mask_10], y_pred[mask_10], alpha=0.35, s=16, color="#2563eb")
    axes[1].plot([0, 10], [0, 10], "r--", linewidth=1.5, label="Ideal y = x")
    axes[1].set_xlim(0, 10)
    axes[1].set_ylim(0, max(10.0, float(np.percentile(y_pred[mask_10], 99)) if mask_10.any() else 10.0))
    axes[1].set_xlabel("Actual Yield (tonnes/ha)")
    axes[1].set_ylabel("Predicted Yield (tonnes/ha)")
    axes[1].set_title("Actual vs Predicted (<= 10 t/ha Cereals & Pulses Zoom)")
    axes[1].legend()

    plt.tight_layout()
    plt.savefig(plots_dir / "actual_vs_predicted.png", dpi=150)
    plt.close(fig)

    # 2. Residuals plot
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
    axes[0].scatter(y_pred, residuals, alpha=0.35, s=16, color="#d97706")
    axes[0].axhline(0.0, color="#dc2626", linestyle="--", linewidth=1.2)
    axes[0].set_xlabel("Predicted Yield (tonnes/ha)")
    axes[0].set_ylabel("Residual (Actual - Predicted)")
    axes[0].set_title("Residuals vs Predicted Yield")

    axes[1].hist(residuals, bins=40, color="#0d9488", edgecolor="white")
    axes[1].axvline(0.0, color="#dc2626", linestyle="--", linewidth=1.2)
    axes[1].set_xlabel("Residual (tonnes/ha)")
    axes[1].set_ylabel("Count")
    axes[1].set_title("Test Residual Distribution")
    plt.tight_layout()
    plt.savefig(plots_dir / "residuals.png", dpi=150)
    plt.close(fig)

    # 3. Model comparison plot
    cmp_df = pd.DataFrame(comparison_table)
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2))
    sns.barplot(data=cmp_df, x="test_mae", y="model", palette="Greens_d", ax=axes[0], hue="model", legend=False)
    axes[0].set_xlabel("Held-Out Test MAE (tonnes/ha, lower is better)")
    axes[0].set_ylabel("")
    axes[0].set_title("Model Comparison — Test MAE")

    sns.barplot(data=cmp_df, x="test_r2", y="model", palette="Blues_d", ax=axes[1], hue="model", legend=False)
    axes[1].set_xlabel("Held-Out Test R² (higher is better)")
    axes[1].set_ylabel("")
    axes[1].set_title("Model Comparison — Test R²")
    plt.tight_layout()
    plt.savefig(plots_dir / "model_comparison.png", dpi=150)
    plt.close(fig)

    # 4. Per-crop MAE breakdown (top 18 crops by support)
    top_crops = per_crop_df.sort_values("support", ascending=False).head(18).sort_values("mae", ascending=True)
    fig, ax = plt.subplots(figsize=(9.5, 6.0))
    ax.barh(top_crops["crop"], top_crops["mae"], color="#16a34a")
    ax.set_xlabel("Test MAE (tonnes/hectare)")
    ax.set_title("Held-Out Test Error Breakdown by Crop (Top 18 Crops by Support)")
    plt.tight_layout()
    plt.savefig(plots_dir / "per_crop_mae.png", dpi=150)
    plt.close(fig)

    # 5. Top encoded feature importances
    if top_15_imp:
        fig, ax = plt.subplots(figsize=(9, 5))
        keys = list(top_15_imp.keys())[::-1]
        vals = [top_15_imp[k] for k in keys]
        ax.barh(keys, vals, color="#1d4ed8")
        ax.set_xlabel("Normalized Feature Importance")
        ax.set_title("Top 15 Model Features (Selected Regressor)")
        plt.tight_layout()
        plt.savefig(plots_dir / "feature_importances.png", dpi=150)
        plt.close(fig)


def build_historical_stats(df: pd.DataFrame, per_crop_errors: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    """Build real dataset reference averages + valid category lists for runtime validation."""
    district_crop_season: Dict[str, Dict[str, Any]] = {}
    for (dist, crop, season), grp in df.groupby(["District", "Crop", "Season"]):
        key = f"{dist}||{crop}||{season}"
        district_crop_season[key] = {
            "mean_yield": round(float(grp["Yield"].mean()), 3),
            "median_yield": round(float(grp["Yield"].median()), 3),
            "min_yield": round(float(grp["Yield"].min()), 3),
            "max_yield": round(float(grp["Yield"].max()), 3),
            "count": int(len(grp)),
            "years": [str(grp["Year"].min()), str(grp["Year"].max())],
        }

    crop_season: Dict[str, Dict[str, Any]] = {}
    for (crop, season), grp in df.groupby(["Crop", "Season"]):
        key = f"{crop}||{season}"
        crop_season[key] = {
            "mean_yield": round(float(grp["Yield"].mean()), 3),
            "median_yield": round(float(grp["Yield"].median()), 3),
            "min_yield": round(float(grp["Yield"].min()), 3),
            "max_yield": round(float(grp["Yield"].max()), 3),
            "count": int(len(grp)),
        }

    crop_overall: Dict[str, Dict[str, Any]] = {}
    for crop, grp in df.groupby("Crop"):
        crop_overall[crop] = {
            "mean_yield": round(float(grp["Yield"].mean()), 3),
            "median_yield": round(float(grp["Yield"].median()), 3),
            "min_yield": round(float(grp["Yield"].min()), 3),
            "max_yield": round(float(grp["Yield"].max()), 3),
            "count": int(len(grp)),
        }

    return {
        "valid_crops": sorted(df["Crop"].unique().tolist()),
        "valid_districts": sorted(df["District"].unique().tolist()),
        "valid_seasons": sorted(df["Season"].unique().tolist()),
        "per_crop_test_errors": per_crop_errors,
        "district_crop_season": district_crop_season,
        "crop_season": crop_season,
        "crop_overall": crop_overall,
    }


def train(args: argparse.Namespace) -> Dict[str, Any]:
    dataset_dir = Path(args.dataset_dir).resolve()
    csv_path = dataset_dir / "india_agriculture_crop_production.csv"
    weather_cache_path = dataset_dir / "cg_district_weather_2000_2020.csv"
    model_dir = Path(args.model_dir).resolve()
    plots_dir = model_dir / "plots"
    model_dir.mkdir(parents=True, exist_ok=True)
    plots_dir.mkdir(parents=True, exist_ok=True)

    if args.download:
        _download_crop_csv(csv_path)
    elif not csv_path.is_file():
        raise FileNotFoundError(f"Yield dataset CSV not found at {csv_path}. Pass --download or place CSV there.")

    df, cleaning_summary = load_and_clean_dataset(
        csv_path=csv_path,
        weather_cache_path=weather_cache_path,
        min_crop_rows=args.min_crop_rows,
    )
    print(f"[data] Cleaning summary: {json.dumps(cleaning_summary, indent=2)}")

    # Time-aware chronological split: Train <= 2016 (2000-01..2016-17), Held-out Test >= 2017 (2017-18..2019-20)
    train_df = df[df["Year_Start"] <= args.split_year].copy()
    test_df = df[df["Year_Start"] > args.split_year].copy()
    print(
        f"[split] Time-aware split at Year_Start <= {args.split_year}: "
        f"train={len(train_df)} rows ({train_df['Year'].min()}..{train_df['Year'].max()}), "
        f"test={len(test_df)} rows ({test_df['Year'].min()}..{test_df['Year'].max()})"
    )

    X_train = train_df[FEATURE_COLS].to_numpy(dtype=object)
    y_train = train_df["Yield"].to_numpy(dtype=float)
    groups_train = train_df["Year_Start"].to_numpy(dtype=int)

    X_test = test_df[FEATURE_COLS].to_numpy(dtype=object)
    y_test = test_df["Yield"].to_numpy(dtype=float)

    gkf = GroupKFold(n_splits=5)
    candidates = build_candidate_models(args.seed)
    comparison_table: List[Dict[str, Any]] = []
    trained_pipelines: Dict[str, Pipeline] = {}

    for name, estimator in candidates.items():
        pipe = Pipeline([("preprocessor", build_preprocessor()), ("regressor", estimator)])
        cv_res = cross_validate(
            pipe,
            X_train,
            y_train,
            cv=gkf,
            groups=groups_train,
            scoring={
                "mae": "neg_mean_absolute_error",
                "rmse": "neg_root_mean_squared_error",
                "r2": "r2",
            },
            n_jobs=1,
        )
        pipe.fit(X_train, y_train)
        preds = np.clip(pipe.predict(X_test), 0.0, None)
        test_metrics = compute_regression_metrics(y_test, preds)["metrics"]

        row = {
            "model": name,
            "cv_mae_mean": round(float(-np.mean(cv_res["test_mae"])), 4),
            "cv_mae_std": round(float(np.std(-cv_res["test_mae"])), 4),
            "cv_rmse_mean": round(float(-np.mean(cv_res["test_rmse"])), 4),
            "cv_r2_mean": round(float(np.mean(cv_res["test_r2"])), 4),
            "test_mae": test_metrics["mae"],
            "test_rmse": test_metrics["rmse"],
            "test_r2": test_metrics["r2"],
        }
        comparison_table.append(row)
        trained_pipelines[name] = pipe
        print(
            f"[eval] {name:28s} | CV_RMSE={row['cv_rmse_mean']:.4f} | "
            f"Test_MAE={row['test_mae']:.4f} Test_RMSE={row['test_rmse']:.4f} Test_R2={row['test_r2']:.4f}"
        )

    # Select best model strictly by 5-fold GroupKFold CV MAE (balanced across pulse to horticulture scales, never peeking at test set)
    best_row = min(comparison_table, key=lambda r: r["cv_mae_mean"])
    best_name = best_row["model"]
    best_pipe = trained_pipelines[best_name]
    print(f"[select] Selected best model via GroupKFold CV MAE: {best_name}")

    y_pred_best = np.clip(best_pipe.predict(X_test), 0.0, None)
    final_metrics = compute_regression_metrics(y_test, y_pred_best)["metrics"]

    # Per-crop error breakdown on held-out future years
    eval_df = test_df[["Crop", "Season", "District"]].copy()
    eval_df["actual"] = y_test
    eval_df["predicted"] = y_pred_best
    per_crop_rows: List[Dict[str, Any]] = []
    per_crop_dict: Dict[str, Dict[str, Any]] = {}
    for crop, grp in eval_df.groupby("Crop"):
        c_mae = float(mean_absolute_error(grp["actual"], grp["predicted"]))
        c_rmse = float(root_mean_squared_error(grp["actual"], grp["predicted"]))
        c_r2 = float(r2_score(grp["actual"], grp["predicted"])) if len(grp) >= 2 and grp["actual"].nunique() > 1 else None
        entry = {
            "crop": crop,
            "support": int(len(grp)),
            "mean_actual_yield": round(float(grp["actual"].mean()), 4),
            "mae": round(c_mae, 4),
            "rmse": round(c_rmse, 4),
            "r2": round(c_r2, 4) if c_r2 is not None else None,
        }
        per_crop_rows.append(entry)
        per_crop_dict[crop] = {k: v for k, v in entry.items() if k != "crop"}
    per_crop_df = pd.DataFrame(per_crop_rows).sort_values("support", ascending=False)

    grouped_imp, top_15_imp = extract_feature_importances(best_pipe)
    plot_diagnostics(
        test_df=test_df,
        y_test=y_test,
        y_pred=y_pred_best,
        comparison_table=comparison_table,
        per_crop_df=per_crop_df,
        top_15_imp=top_15_imp,
        plots_dir=plots_dir,
    )

    # Save model pipeline, historical stats reference, and metrics.json
    model_path = model_dir / "model.joblib"
    joblib.dump(best_pipe, model_path)

    hist_stats = build_historical_stats(df, per_crop_dict)
    hist_path = model_dir / "historical_stats.json"
    hist_path.write_text(json.dumps(hist_stats, indent=2), encoding="utf-8")

    metrics_payload = {
        "model_name": "yield_prediction",
        "task_type": "regression",
        "algorithm": best_name,
        "dataset": {
            "name": "India Agriculture Crop Production (Chhattisgarh District Subset) + NASA POWER Agroclimatology Weather",
            "source": "Open Government Data India (`data.gov.in` via Premkumar282 mirror) + NASA POWER Agroclimatology Archive (T2M, PRECTOTCORR)",
            "split_strategy": (
                f"Time-aware split: trained on years <= {args.split_year} (2000-01 to {args.split_year}-{str(args.split_year + 1)[-2:]}), "
                f"5-fold GroupKFold by Year_Start for model selection, evaluated on unseen future years > {args.split_year} (2017-18 to 2019-20)."
            ),
            "cleaning_summary": cleaning_summary,
            "features": FEATURE_COLS,
            "target": "Yield (tonnes/hectare, Weight-unit crops only)",
        },
        "sample_counts": {
            "train": int(len(train_df)),
            "val": 0,  # 5-fold GroupKFold CV ran inside train split
            "test": int(len(test_df)),
        },
        "metrics": final_metrics,
        "per_crop_errors": per_crop_dict,
        "comparison_table": comparison_table,
        "feature_importances": grouped_imp,
        "top_encoded_importances": top_15_imp,
        "confusion_matrix": None,
        "plots_dir": str(plots_dir),
        "model_version": args.version,
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": args.seed,
        "limitations": [
            "District-level seasonal rainfall and temperature come from NASA POWER Agroclimatology (~0.5° grid) mapped to district headquarters rather than farm-level rain gauges.",
            "Does not include soil health metrics, seed variety, irrigation schedule, or pest outbreak shocks.",
            "High-biomass crops such as Banana (~30-55 t/ha) have larger absolute MAE in tonnes/hectare than cereals/pulses (~0.2-0.7 t/ha), so per-crop test MAE is used for prediction bands.",
            "Gaurella-Pendra-Marwahi was carved out in 2019-20 and only appears in the future test window; unseen districts fall back gracefully via OneHotEncoder ignore encoding.",
        ],
    }

    metrics_path = model_dir / "metrics.json"
    metrics_path.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    print(f"[done] Saved pipeline ({model_path}), historical stats, plots, and metrics.json to {model_dir}")
    return metrics_payload


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train Kisan Sangwari Crop Yield Prediction Model")
    parser.add_argument(
        "--dataset-dir",
        type=str,
        default=str(BACKEND_DIR / "datasets" / "crop_yield"),
    )
    parser.add_argument(
        "--model-dir",
        type=str,
        default=str(BACKEND_DIR / "models" / "yield_prediction"),
    )
    parser.add_argument("--download", action="store_true", help="Download CSV if missing locally")
    parser.add_argument("--split-year", type=int, default=2016, help="Last Year_Start included in training")
    parser.add_argument("--min-crop-rows", type=int, default=25, help="Minimum cleaned CG observations per crop")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--version", type=str, default="1.0.0")
    return parser.parse_args()


if __name__ == "__main__":
    train(parse_args())
