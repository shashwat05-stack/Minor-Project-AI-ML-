"""Train Machine Rent Price Suggestion Regressor for Owners (Extra F).

HONESTY & DATA DISCLOSURE:
  Only 16 real catalog machines exist in machines_snapshot.json, which is too small
  to fit a multi-district × multi-season regression model directly. We anchor on the
  real 16 machine baseline rates and generate a clearly labelled SYNTHETIC-AUGMENTED
  dataset (480 synthetic + 16 real = 496 rows) incorporating HP, district tier,
  Kharif/Rabi/Zaid season, seasonal demand level, operator, and fuel inclusion.

Compares Ridge Regression vs Random Forest vs Gradient Boosting (MultiOutputRegressor).
Predicts fair price_hour & price_acre with explicit ± MAE error margins.

Usage:
    python backend/training/train_rent_price_model.py
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from typing import Any, Dict, List

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import train_test_split
from sklearn.multioutput import MultiOutputRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

SEED = 42
BACKEND_DIR = Path(__file__).resolve().parents[1]
SNAPSHOT_PATH = BACKEND_DIR / "app" / "data" / "machines_snapshot.json"
DATASET_DIR = BACKEND_DIR / "datasets" / "equipment_pricing"
OUT_CSV = DATASET_DIR / "synthetic_equipment_rates.csv"
MODEL_DIR = BACKEND_DIR / "models" / "rent_price_suggestion"
PLOTS_DIR = MODEL_DIR / "plots"

NUM_COLS = ["hp", "demand_index", "operator", "fuel_included"]
CAT_COLS = ["machine_type", "district", "season"]


def build_dataset() -> tuple[pd.DataFrame, int]:
    with SNAPSHOT_PATH.open("r", encoding="utf-8") as fh:
        catalog: List[Dict[str, Any]] = json.load(fh)

    rng = np.random.default_rng(SEED)
    real_rows = []
    type_anchors: Dict[str, tuple[float, float, float]] = {}

    for m in catalog:
        t = str(m["type"])
        ph = float(m["priceHour"])
        pa = float(m["priceAcre"])
        hp = float(m["hp"])
        type_anchors.setdefault(t, (ph, pa, hp))
        real_rows.append(
            {
                "machine_type": t,
                "hp": hp,
                "district": str(m.get("districtName", "Durg")),
                "season": "Kharif",
                "demand_index": 75.0,
                "operator": int(bool(m.get("operator", True))),
                "fuel_included": int(bool(m.get("fuelIncluded", False))),
                "price_hour": ph,
                "price_acre": pa,
                "origin": "REAL_CATALOG",
            }
        )

    # Aggregate median anchor per machine_type from real catalog
    df_real = pd.DataFrame(real_rows)
    anchors = (
        df_real.groupby("machine_type")[["price_hour", "price_acre", "hp"]]
        .median()
        .to_dict(orient="index")
    )
    districts = ["Raipur", "Durg", "Dhamtari", "Bilaspur", "Bastar", "Balod", "Rajnandgaon", "Kanker", "Surguja", "Raigarh"]
    district_premium = {"Raipur": 1.05, "Durg": 1.03, "Bastar": 0.94, "Kanker": 0.95, "Surguja": 0.96}
    seasons = ["Kharif", "Rabi", "Zaid"]
    season_mult = {"Kharif": 1.06, "Rabi": 1.00, "Zaid": 0.94}

    synth_rows = []
    mtypes = list(anchors.keys())
    for _ in range(480):
        mt = str(rng.choice(mtypes))
        base = anchors[mt]
        hp = float(np.clip(base["hp"] * rng.uniform(0.85, 1.2), 3.0, 110.0))
        dist = str(rng.choice(districts))
        seas = str(rng.choice(seasons, p=[0.5, 0.35, 0.15]))
        demand = float(np.clip(rng.normal(72 if seas == "Kharif" else 58, 16), 20, 98))
        op = int(rng.choice([0, 1], p=[0.22, 0.78]))
        fuel = int(rng.choice([0, 1], p=[0.65, 0.35]))

        hp_factor = 1.0 + 0.18 * ((hp - base["hp"]) / max(base["hp"], 10.0))
        dem_factor = 0.92 + 0.18 * (demand / 100.0)
        d_mult = district_premium.get(dist, 1.0)
        s_mult = season_mult[seas]
        op_add_hr = 65.0 if op else 0.0
        op_add_ac = 130.0 if op else 0.0
        fuel_mult = 1.12 if fuel else 1.0

        ph = round(float(base["price_hour"] * hp_factor * dem_factor * d_mult * s_mult * fuel_mult + op_add_hr + rng.normal(0, 32)), -1)
        pa = round(float(base["price_acre"] * hp_factor * dem_factor * d_mult * s_mult * fuel_mult + op_add_ac + rng.normal(0, 65)), -1)
        synth_rows.append(
            {
                "machine_type": mt,
                "hp": round(hp, 1),
                "district": dist,
                "season": seas,
                "demand_index": round(demand, 1),
                "operator": op,
                "fuel_included": fuel,
                "price_hour": max(180.0, ph),
                "price_acre": max(350.0, pa),
                "origin": "SYNTHETIC_AUGMENTED",
            }
        )

    full = pd.concat([df_real, pd.DataFrame(synth_rows)], ignore_index=True)
    return full, len(df_real)


def main() -> int:
    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    df, real_count = build_dataset()
    df.to_csv(OUT_CSV, index=False)
    print(f"Saved {len(df)} rent pricing rows ({real_count} real + {len(df)-real_count} SYNTHETIC) to {OUT_CSV}")

    X = df[NUM_COLS + CAT_COLS]
    Y = df[["price_hour", "price_acre"]].values
    X_train, X_test, Y_train, Y_test = train_test_split(X, Y, test_size=0.20, random_state=SEED)

    prep = ColumnTransformer(
        [
            ("num", StandardScaler(), NUM_COLS),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT_COLS),
        ]
    )

    candidates = {
        "Ridge Regression": MultiOutputRegressor(Ridge(alpha=1.0)),
        "Random Forest Regressor": RandomForestRegressor(n_estimators=180, random_state=SEED, n_jobs=2),
        "Gradient Boosting Regressor": MultiOutputRegressor(
            GradientBoostingRegressor(n_estimators=180, max_depth=3, learning_rate=0.06, random_state=SEED)
        ),
    }

    comp_rows = []
    fitted = {}
    for name, est in candidates.items():
        pipe = Pipeline([("prep", prep), ("reg", est)])
        pipe.fit(X_train, Y_train)
        fitted[name] = pipe
        pred = pipe.predict(X_test)
        mae_h = float(mean_absolute_error(Y_test[:, 0], pred[:, 0]))
        rmse_h = float(root_mean_squared_error(Y_test[:, 0], pred[:, 0]))
        mae_a = float(mean_absolute_error(Y_test[:, 1], pred[:, 1]))
        rmse_a = float(root_mean_squared_error(Y_test[:, 1], pred[:, 1]))
        r2_avg = float((r2_score(Y_test[:, 0], pred[:, 0]) + r2_score(Y_test[:, 1], pred[:, 1])) / 2.0)
        comp_rows.append(
            {
                "model": name,
                "mae_hour_inr": round(mae_h, 1),
                "rmse_hour_inr": round(rmse_h, 1),
                "mae_acre_inr": round(mae_a, 1),
                "rmse_acre_inr": round(rmse_a, 1),
                "r2_avg": round(r2_avg, 4),
            }
        )

    best = max(comp_rows, key=lambda r: r["r2_avg"])
    best_pipe = fitted[best["model"]]
    best_pred = best_pipe.predict(X_test)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.2, 4.4))
    ax1.scatter(Y_test[:, 0], best_pred[:, 0], alpha=0.65, color="#1B431E")
    lims1 = [0, max(Y_test[:, 0].max(), best_pred[:, 0].max()) * 1.05]
    ax1.plot(lims1, lims1, "--", color="#D97706")
    ax1.set_title(f"Hourly Rate Actual vs Pred (MAE ₹{best['mae_hour_inr']})")
    ax1.set_xlabel("Actual ₹/hr")
    ax1.set_ylabel("Predicted ₹/hr")
    ax1.grid(alpha=0.25)

    ax2.scatter(Y_test[:, 1], best_pred[:, 1], alpha=0.65, color="#1B431E")
    lims2 = [0, max(Y_test[:, 1].max(), best_pred[:, 1].max()) * 1.05]
    ax2.plot(lims2, lims2, "--", color="#D97706")
    ax2.set_title(f"Per-Acre Rate Actual vs Pred (MAE ₹{best['mae_acre_inr']})")
    ax2.set_xlabel("Actual ₹/acre")
    ax2.set_ylabel("Predicted ₹/acre")
    ax2.grid(alpha=0.25)
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "rent_price_actual_vs_pred.png", dpi=150)
    plt.close(fig)

    joblib.dump(
        {
            "pipeline": best_pipe,
            "mae_hour_inr": best["mae_hour_inr"],
            "mae_acre_inr": best["mae_acre_inr"],
            "model_version": "rent-price-synth-v1.0.0",
            "is_synthetic_augmented": True,
        },
        MODEL_DIR / "model.joblib",
    )

    metrics_doc = {
        "model_name": "machine_rent_price_suggestion",
        "model_version": "rent-price-synth-v1.0.0",
        "is_synthetic_augmented": True,
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": SEED,
        "algorithm": f"{best['model']} (Trained on {real_count} Real Catalog + {len(df) - real_count} Synthetic Records)",
        "dataset": {
            "name": "Chhattisgarh Machinery Catalog + Synthetic Seasonal Rate Expansion",
            "source": f"backend/app/data/machines_snapshot.json (n={real_count}) + backend/datasets/equipment_pricing/synthetic_equipment_rates.csv",
            "real_catalog_samples": real_count,
            "synthetic_samples": int(len(df) - real_count),
            "total_samples": int(len(df)),
            "train_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
        },
        "metrics": {
            "mae": best["mae_hour_inr"],
            "rmse": best["rmse_hour_inr"],
            "r2": best["r2_avg"],
            "mae_hour_inr": best["mae_hour_inr"],
            "rmse_hour_inr": best["rmse_hour_inr"],
            "mae_acre_inr": best["mae_acre_inr"],
            "rmse_acre_inr": best["rmse_acre_inr"],
        },
        "model_comparison": comp_rows,
        "limitations": [
            f"SYNTHETIC-AUGMENTED: Real marketplace has only {real_count} machines; {len(df) - real_count} synthetic district/season variations were added around those real medians.",
            "Suggested rates include explicit ± MAE error bands and remain purely advisory for owners.",
        ],
    }
    with (MODEL_DIR / "metrics.json").open("w", encoding="utf-8") as fh:
        json.dump(metrics_doc, fh, indent=2)
    print(f"Rent Price Suggestion ({best['model']}): Hour MAE=₹{best['mae_hour_inr']}, Acre MAE=₹{best['mae_acre_inr']}, R2={best['r2_avg']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
