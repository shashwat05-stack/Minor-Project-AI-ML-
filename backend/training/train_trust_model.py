"""Train and evaluate Installment Risk / Trust Score Classifier (Extra B).

HONESTY & SYNTHETIC DATA DISCLOSURE:
  No public dataset exists for Kisan Sangwari machinery installment repayment defaults.
  This pipeline generates a reproducible, rule-documented SYNTHETIC dataset (seed=42)
  strictly for academic benchmarking and decision-SUPPORT scoring alongside the hard
  platform rule (max 3 pending installment plans). Never used alone to block a farmer.

Compares Logistic Regression vs Gradient Boosting Classifier with:
  - ROC-AUC, Precision, Recall, F1, Brier Score & calibration bins
  - SHAP TreeExplainer + permutation/linear attributions

Usage:
    python backend/training/train_trust_model.py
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
import shap
from sklearn.calibration import calibration_curve
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

SEED = 42
BACKEND_DIR = Path(__file__).resolve().parents[1]
DATASET_DIR = BACKEND_DIR / "datasets" / "installment_risk"
SYNTH_CSV = DATASET_DIR / "synthetic_installment_risk.csv"
MODEL_DIR = BACKEND_DIR / "models" / "trust_score"
PLOTS_DIR = MODEL_DIR / "plots"

NUM_FEATURES = [
    "on_time_payment_ratio",
    "completed_bookings",
    "farmer_rating",
    "land_size_acres",
    "installment_amount_inr",
    "pending_plans",
    "past_overdue_count",
]
CAT_FEATURES = ["season"]


def generate_synthetic_dataset(n_samples: int = 2500) -> pd.DataFrame:
    """Generate explicitly labelled SYNTHETIC installment repayment records."""
    rng = np.random.default_rng(SEED)

    completed_bookings = rng.integers(0, 18, size=n_samples)
    on_time_ratio = np.clip(
        0.55 + 0.025 * completed_bookings + rng.normal(0.12, 0.16, size=n_samples),
        0.15,
        1.0,
    )
    farmer_rating = np.clip(3.2 + 1.4 * on_time_ratio + rng.normal(0, 0.35, size=n_samples), 2.0, 5.0)
    land_size_acres = np.round(np.clip(rng.gamma(shape=2.2, scale=2.0, size=n_samples), 0.5, 25.0), 1)
    season = rng.choice(["Kharif", "Rabi", "Zaid"], size=n_samples, p=[0.52, 0.35, 0.13])
    installment_amount_inr = np.round(
        np.clip(rng.normal(4200, 2100, size=n_samples), 1000, 16000),
        -1,
    )
    pending_plans = rng.choice([0, 1, 2, 3], size=n_samples, p=[0.32, 0.36, 0.22, 0.10])
    past_overdue_count = np.clip(
        rng.poisson(lam=np.maximum(0.08, (1.0 - on_time_ratio) * 2.2)),
        0,
        5,
    )

    # Documented causal log-odds assumptions (SYNTHETIC)
    season_risk = np.where(season == "Zaid", 0.35, np.where(season == "Rabi", -0.10, 0.0))
    amount_pressure = (installment_amount_inr - 4000.0) / 3500.0
    logit = (
        -1.1
        - 3.4 * (on_time_ratio - 0.72)
        - 0.14 * completed_bookings
        - 0.65 * (farmer_rating - 4.0)
        - 0.06 * land_size_acres
        + 0.48 * amount_pressure
        + 0.75 * pending_plans
        + 1.05 * past_overdue_count
        + season_risk
        + rng.normal(0, 0.45, size=n_samples)
    )
    prob = 1.0 / (1.0 + np.exp(-logit))
    high_risk = (rng.uniform(0, 1, size=n_samples) < prob).astype(int)

    return pd.DataFrame(
        {
            "on_time_payment_ratio": np.round(on_time_ratio, 3),
            "completed_bookings": completed_bookings,
            "farmer_rating": np.round(farmer_rating, 2),
            "land_size_acres": land_size_acres,
            "season": season,
            "installment_amount_inr": installment_amount_inr,
            "pending_plans": pending_plans,
            "past_overdue_count": past_overdue_count,
            "high_risk": high_risk,
            "dataset_origin": "SYNTHETIC_GENERATED_V1",
        }
    )


def main() -> int:
    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    df = generate_synthetic_dataset(2500)
    df.to_csv(SYNTH_CSV, index=False)
    print(f"Saved SYNTHETIC dataset ({len(df)} rows, risk rate={df['high_risk'].mean():.3f}) to {SYNTH_CSV}")

    X = df[NUM_FEATURES + CAT_FEATURES]
    y = df["high_risk"].values

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=SEED
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUM_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT_FEATURES),
        ]
    )

    logreg = Pipeline(
        [
            ("prep", preprocessor),
            ("clf", LogisticRegression(max_iter=1000, random_state=SEED)),
        ]
    )
    gbm = Pipeline(
        [
            ("prep", preprocessor),
            ("clf", GradientBoostingClassifier(n_estimators=160, max_depth=3, learning_rate=0.05, random_state=SEED)),
        ]
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    models = {
        "Logistic Regression": logreg,
        "Gradient Boosting Classifier": gbm,
    }
    comp_rows: List[Dict[str, Any]] = []
    fitted: Dict[str, Any] = {}

    for name, pipe in models.items():
        cv_auc = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="roc_auc")
        pipe.fit(X_train, y_train)
        fitted[name] = pipe
        proba = pipe.predict_proba(X_test)[:, 1]
        pred = (proba >= 0.5).astype(int)
        comp_rows.append(
            {
                "model": name,
                "cv_roc_auc_mean": round(float(cv_auc.mean()), 4),
                "cv_roc_auc_std": round(float(cv_auc.std()), 4),
                "roc_auc": round(float(roc_auc_score(y_test, proba)), 4),
                "precision": round(float(precision_score(y_test, pred, zero_division=0)), 4),
                "recall": round(float(recall_score(y_test, pred, zero_division=0)), 4),
                "f1": round(float(f1_score(y_test, pred, zero_division=0)), 4),
                "brier_score": round(float(brier_score_loss(y_test, proba)), 4),
            }
        )

    best_name = max(comp_rows, key=lambda r: r["roc_auc"])["model"]
    best_pipe = fitted[best_name]
    best_metrics = next(r for r in comp_rows if r["model"] == best_name)
    proba_best = best_pipe.predict_proba(X_test)[:, 1]

    # SHAP explainability on the winning model
    prep = best_pipe.named_steps["prep"]
    clf = best_pipe.named_steps["clf"]
    feature_names = list(prep.get_feature_names_out())
    X_train_t = prep.transform(X_train)
    X_test_t = prep.transform(X_test.iloc[:150])

    if isinstance(clf, GradientBoostingClassifier):
        explainer = shap.TreeExplainer(clf)
        shap_vals = explainer.shap_values(X_test_t)
        expected_val = float(np.atleast_1d(explainer.expected_value)[0])
    else:
        explainer = shap.LinearExplainer(clf, X_train_t)
        shap_vals = explainer.shap_values(X_test_t)
        expected_val = float(np.atleast_1d(explainer.expected_value)[0])

    mean_abs_shap = np.mean(np.abs(shap_vals), axis=0)
    # Collapse encoded season into single readable group
    grouped_shap: Dict[str, float] = {}
    for fname, sval in zip(feature_names, mean_abs_shap):
        clean = fname.replace("num__", "").replace("cat__", "")
        if clean.startswith("season_"):
            clean = "season"
        grouped_shap[clean] = grouped_shap.get(clean, 0.0) + float(sval)
    total_shap = max(sum(grouped_shap.values()), 1e-9)
    feature_importances = {
        k: round(v / total_shap, 4)
        for k, v in sorted(grouped_shap.items(), key=lambda kv: kv[1], reverse=True)
    }

    # Plots: Calibration + ROC curves + SHAP summary bar
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.4))
    for name, pipe in fitted.items():
        pr = pipe.predict_proba(X_test)[:, 1]
        fpr, tpr, _ = roc_curve(y_test, pr)
        auc = roc_auc_score(y_test, pr)
        ax1.plot(fpr, tpr, label=f"{name} (AUC={auc:.3f})", linewidth=1.8)
        frac_pos, mean_pred = calibration_curve(y_test, pr, n_bins=8)
        ax2.plot(mean_pred, frac_pos, marker="o", label=name)
    ax1.plot([0, 1], [0, 1], "--", color="#94A3B8")
    ax1.set_title("Synthetic Installment Risk — ROC Curve")
    ax1.set_xlabel("False Positive Rate")
    ax1.set_ylabel("True Positive Rate")
    ax1.legend(fontsize=8)
    ax1.grid(alpha=0.25)

    ax2.plot([0, 1], [0, 1], "--", color="#94A3B8", label="Perfect Calibration")
    ax2.set_title("Probability Calibration (Synthetic Test)")
    ax2.set_xlabel("Mean Predicted Risk")
    ax2.set_ylabel("Observed Fraction")
    ax2.legend(fontsize=8)
    ax2.grid(alpha=0.25)
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "trust_roc_calibration.png", dpi=150)
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(8.2, 4.5))
    keys = list(feature_importances.keys())[::-1]
    vals = [feature_importances[k] for k in keys]
    ax.barh(keys, vals, color="#1B431E")
    ax.set_xlabel("Normalized Mean |SHAP Value|")
    ax.set_title("Installment Trust/Risk — Global SHAP Importances (Synthetic)")
    ax.grid(axis="x", alpha=0.25)
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "trust_shap_importance.png", dpi=150)
    plt.close(fig)

    # Calibration bins for metrics JSON
    frac_pos, mean_pred = calibration_curve(y_test, proba_best, n_bins=8)
    calib_bins = [
        {"predicted": round(float(mp), 4), "observed": round(float(fp), 4)}
        for mp, fp in zip(mean_pred, frac_pos)
    ]

    # Save linear coefficients from Logistic Regression as fast zero-SHAP-dependency runtime attribution proxy
    lr_prep = fitted["Logistic Regression"].named_steps["prep"]
    lr_clf = fitted["Logistic Regression"].named_steps["clf"]
    num_means = lr_prep.named_transformers_["num"].mean_.tolist()
    num_scales = lr_prep.named_transformers_["num"].scale_.tolist()
    lr_coefs = lr_clf.coef_[0].tolist()

    artifact = {
        "pipeline": best_pipe,
        "logreg_explainer": {
            "num_features": NUM_FEATURES,
            "num_means": num_means,
            "num_scales": num_scales,
            "feature_names": list(lr_prep.get_feature_names_out()),
            "coefs": lr_coefs,
        },
        "expected_base_logit": expected_val,
        "feature_importances": feature_importances,
        "model_version": "trust-synth-v1.0.0",
        "is_synthetic": True,
    }
    joblib.dump(artifact, MODEL_DIR / "model.joblib")

    metrics_doc = {
        "model_name": "installment_trust_score",
        "model_version": "trust-synth-v1.0.0",
        "is_synthetic": True,
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": SEED,
        "algorithm": f"{best_name} (Trained on SYNTHETIC Data)",
        "dataset": {
            "name": "Synthetic Farmer Installment Repayment Dataset (SYNTHETIC — generated for benchmarking)",
            "source": "Synthetic simulator in backend/training/train_trust_model.py (seed=42)",
            "total_samples": int(len(df)),
            "train_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
            "positive_rate": round(float(df["high_risk"].mean()), 4),
            "assumptions": [
                "Higher on-time payment ratio, completed bookings, farmer rating, and land size reduce default risk.",
                "Higher installment amount relative to ₹4,000, pending plans (0-3), and past overdues raise risk.",
                "SYNTHETIC ONLY: real repayment default records do not yet exist in Kisan Sangwari.",
            ],
        },
        "metrics": {
            "roc_auc": best_metrics["roc_auc"],
            "precision": best_metrics["precision"],
            "recall": best_metrics["recall"],
            "f1": best_metrics["f1"],
            "brier_score": best_metrics["brier_score"],
            "calibration_curve": calib_bins,
        },
        "model_comparison": comp_rows,
        "feature_importances": feature_importances,
        "limitations": [
            "SYNTHETIC DATA: Trained on rule-generated synthetic borrower records, not real historical loan defaults.",
            "DECISION SUPPORT ONLY: Used alongside the hard platform limit (max 3 pending installment plans) and never as the sole blocker against a farmer.",
        ],
    }
    with (MODEL_DIR / "metrics.json").open("w", encoding="utf-8") as fh:
        json.dump(metrics_doc, fh, indent=2)
    print(f"Trust Score ({best_name}): ROC-AUC={best_metrics['roc_auc']}, Brier={best_metrics['brier_score']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
