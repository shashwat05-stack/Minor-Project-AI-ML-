"""Train, compare, tune, and evaluate Crop Recommendation models.

Dataset: Kaggle 'Crop Recommendation Dataset' (atharvaingle/crop-recommendation-dataset)
Place CSV at: backend/datasets/crop_recommendation/Crop_recommendation.csv
Or pass --download to attempt Kaggle CLI / public GitHub mirror download.
"""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import sys
from typing import Any, Dict, List, Tuple
import urllib.request

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import accuracy_score, precision_recall_fscore_support
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_validate, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

try:
    from xgboost import XGBClassifier

    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False

try:
    import shap

    HAS_SHAP = True
except ImportError:
    HAS_SHAP = False

from evaluate import compute_classification_metrics


RANDOM_SEED = 42
MODEL_VERSION = "crop-clf-v1.0.0"
FEATURE_COLS = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
TARGET_COL = "label"

BACKEND_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATASET_DIR = BACKEND_ROOT / "datasets" / "crop_recommendation"
DEFAULT_OUTPUT_DIR = BACKEND_ROOT / "models" / "crop"
MIRROR_URL = "https://raw.githubusercontent.com/gabbygab1233/Crop-Recommender/main/Crop_recommendation.csv"


def ensure_dataset(dataset_dir: Path, allow_download: bool = False) -> Path:
    """Locate Crop_recommendation.csv or provide clear Kaggle + manual download instructions."""
    dataset_dir.mkdir(parents=True, exist_ok=True)
    expected = dataset_dir / "Crop_recommendation.csv"
    if expected.is_file():
        return expected

    csvs = sorted(dataset_dir.glob("*.csv"))
    if csvs:
        return csvs[0]

    if allow_download:
        # 1. Try Kaggle CLI if configured
        try:
            subprocess.run(
                [
                    "kaggle",
                    "datasets",
                    "download",
                    "-d",
                    "atharvaingle/crop-recommendation-dataset",
                    "-p",
                    str(dataset_dir),
                    "--unzip",
                ],
                check=True,
                capture_output=True,
                text=True,
            )
            if expected.is_file():
                return expected
        except Exception:
            pass

        # 2. Fallback to public GitHub raw mirror of atharvaingle/crop-recommendation-dataset
        try:
            print(f"[dataset] Downloading Crop_recommendation.csv from mirror: {MIRROR_URL}")
            urllib.request.urlretrieve(MIRROR_URL, expected)
            if expected.is_file():
                return expected
        except Exception as exc:
            print(f"[dataset] Mirror download failed: {exc}")

    raise FileNotFoundError(
        "Crop_recommendation.csv not found.\n"
        "Option A (Kaggle CLI): kaggle datasets download -d atharvaingle/crop-recommendation-dataset "
        f"-p {dataset_dir} --unzip\n"
        f"Option B (Manual): Download from https://www.kaggle.com/datasets/atharvaingle/crop-recommendation-dataset "
        f"and place Crop_recommendation.csv in {dataset_dir}\n"
        "Option C (Script): Re-run with --download"
    )


def run_eda(df: pd.DataFrame, plots_dir: Path) -> Dict[str, Any]:
    """Perform EDA and save plots (class balance, distributions, correlation heatmap, missing values)."""
    plots_dir.mkdir(parents=True, exist_ok=True)

    missing_counts = {col: int(df[col].isna().sum()) for col in df.columns}
    duplicate_rows = int(df.duplicated().sum())
    class_counts = {str(k): int(v) for k, v in df[TARGET_COL].value_counts().sort_index().items()}

    # 1. Class balance bar chart
    fig, ax = plt.subplots(figsize=(11, 5))
    counts_series = df[TARGET_COL].value_counts().sort_index()
    sns.barplot(x=counts_series.index, y=counts_series.values, ax=ax, color="#1B431E")
    ax.set_title("Crop Recommendation Dataset — Class Distribution (22 Crops)")
    ax.set_xlabel("Crop Label")
    ax.set_ylabel("Sample Count")
    ax.tick_params(axis="x", rotation=45)
    plt.tight_layout()
    fig.savefig(plots_dir / "class_balance.png", dpi=150)
    plt.close(fig)

    # 2. Feature distributions
    fig, axes = plt.subplots(2, 4, figsize=(15, 7))
    for idx, col in enumerate(FEATURE_COLS):
        ax = axes[idx // 4, idx % 4]
        sns.histplot(df[col], kde=True, ax=ax, color="#2D6A31")
        ax.set_title(f"{col} Distribution")
    axes[1, 3].axis("off")
    plt.suptitle("Feature Distributions (N, P, K, Temperature, Humidity, pH, Rainfall)")
    plt.tight_layout()
    fig.savefig(plots_dir / "feature_distributions.png", dpi=150)
    plt.close(fig)

    # 3. Correlation heatmap
    fig, ax = plt.subplots(figsize=(8, 6))
    corr = df[FEATURE_COLS].corr(numeric_only=True)
    sns.heatmap(corr, annot=True, fmt=".2f", cmap="YlGn", ax=ax, square=True)
    ax.set_title("Soil & Climate Feature Correlation Heatmap")
    plt.tight_layout()
    fig.savefig(plots_dir / "correlation_heatmap.png", dpi=150)
    plt.close(fig)

    # 4. Missing values chart
    fig, ax = plt.subplots(figsize=(8, 3.5))
    cols = list(missing_counts.keys())
    vals = list(missing_counts.values())
    sns.barplot(x=cols, y=vals, ax=ax, color="#D97706")
    ax.set_title("Missing Values per Column")
    ax.set_ylabel("Missing Count")
    ax.tick_params(axis="x", rotation=30)
    plt.tight_layout()
    fig.savefig(plots_dir / "missing_values.png", dpi=150)
    plt.close(fig)

    feature_stats = {
        col: {
            "min": round(float(df[col].min()), 3),
            "median": round(float(df[col].median()), 3),
            "mean": round(float(df[col].mean()), 3),
            "max": round(float(df[col].max()), 3),
        }
        for col in FEATURE_COLS
    }

    return {
        "rows": int(len(df)),
        "columns": list(df.columns),
        "num_classes": len(class_counts),
        "class_balance": class_counts,
        "missing_values": missing_counts,
        "duplicate_rows": duplicate_rows,
        "feature_stats": feature_stats,
    }


def build_candidate_models(num_classes: int) -> List[Tuple[str, Any, Dict[str, Any]]]:
    """Return candidate models with hyperparameter tuning grids."""
    candidates: List[Tuple[str, Any, Dict[str, Any]]] = [
        (
            "Random Forest",
            Pipeline([
                ("scaler", StandardScaler()),
                ("clf", RandomForestClassifier(random_state=RANDOM_SEED)),
            ]),
            {
                "clf__n_estimators": [100, 200],
                "clf__max_depth": [None, 12, 20],
                "clf__min_samples_split": [2, 5],
            },
        ),
        (
            "Decision Tree",
            Pipeline([
                ("scaler", StandardScaler()),
                ("clf", DecisionTreeClassifier(random_state=RANDOM_SEED)),
            ]),
            {
                "clf__max_depth": [None, 8, 12, 16],
                "clf__min_samples_split": [2, 5, 10],
            },
        ),
        (
            "KNN",
            Pipeline([
                ("scaler", StandardScaler()),
                ("clf", KNeighborsClassifier()),
            ]),
            {
                "clf__n_neighbors": [3, 5, 7, 11],
                "clf__weights": ["uniform", "distance"],
            },
        ),
        (
            "SVM (RBF)",
            Pipeline([
                ("scaler", StandardScaler()),
                ("clf", SVC(probability=True, random_state=RANDOM_SEED)),
            ]),
            {
                "clf__C": [1.0, 5.0, 10.0],
                "clf__gamma": ["scale", "auto"],
            },
        ),
    ]

    if HAS_XGBOOST:
        candidates.append(
            (
                "XGBoost",
                Pipeline([
                    ("scaler", StandardScaler()),
                    (
                        "clf",
                        XGBClassifier(
                            random_state=RANDOM_SEED,
                            n_estimators=150,
                            eval_metric="mlogloss",
                            num_class=num_classes,
                        ),
                    ),
                ]),
                {
                    "clf__n_estimators": [100, 200],
                    "clf__max_depth": [3, 5, 7],
                    "clf__learning_rate": [0.05, 0.1],
                },
            )
        )
    else:
        candidates.append(
            (
                "Gradient Boosting",
                Pipeline([
                    ("scaler", StandardScaler()),
                    ("clf", GradientBoostingClassifier(random_state=RANDOM_SEED)),
                ]),
                {
                    "clf__n_estimators": [100, 150],
                    "clf__learning_rate": [0.05, 0.1],
                    "clf__max_depth": [3, 5],
                },
            )
        )
    return candidates


def plot_confusion_matrix(cm: List[List[int]], labels: List[str], out_path: Path) -> None:
    fig, ax = plt.subplots(figsize=(12, 10))
    sns.heatmap(cm, annot=True, fmt="d", cmap="Greens", xticklabels=labels, yticklabels=labels, ax=ax)
    ax.set_title("Held-Out Test Confusion Matrix — Crop Recommendation")
    ax.set_xlabel("Predicted Crop")
    ax.set_ylabel("True Crop")
    plt.xticks(rotation=45, ha="right")
    plt.yticks(rotation=0)
    plt.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def compute_and_plot_importances(
    pipeline: Pipeline,
    X_test: np.ndarray,
    y_test: np.ndarray,
    plots_dir: Path,
) -> Dict[str, float]:
    """Extract tree feature_importances_ or permutation importance and save chart."""
    clf = pipeline.named_steps["clf"]
    if hasattr(clf, "feature_importances_"):
        raw = np.asarray(clf.feature_importances_, dtype=float)
    else:
        perm = permutation_importance(pipeline, X_test, y_test, n_repeats=10, random_state=RANDOM_SEED, n_jobs=-1)
        raw = np.maximum(0.0, perm.importances_mean)

    total = float(raw.sum()) or 1.0
    norm = raw / total
    importances = {feat: round(float(val), 4) for feat, val in zip(FEATURE_COLS, norm)}

    ordered = sorted(importances.items(), key=lambda kv: kv[1], reverse=True)
    fig, ax = plt.subplots(figsize=(8, 4.5))
    sns.barplot(x=[v for _, v in ordered], y=[k for k, _ in ordered], ax=ax, color="#1B431E")
    ax.set_title("Feature Importances — Crop Recommendation Model")
    ax.set_xlabel("Relative Importance")
    ax.set_ylabel("Feature")
    plt.tight_layout()
    fig.savefig(plots_dir / "feature_importance.png", dpi=150)
    plt.close(fig)

    return importances


def compute_shap_explanation(
    pipeline: Pipeline,
    X_train: np.ndarray,
    X_test: np.ndarray,
    label_encoder: LabelEncoder,
    plots_dir: Path,
) -> Dict[str, Any] | None:
    """Compute SHAP values for one held-out test sample if shap is available."""
    if not HAS_SHAP:
        return None
    try:
        scaler = pipeline.named_steps["scaler"]
        clf = pipeline.named_steps["clf"]
        X_test_scaled = scaler.transform(X_test)
        sample_scaled = X_test_scaled[:1]
        pred_idx = int(pipeline.predict(X_test[:1])[0])
        pred_crop = str(label_encoder.inverse_transform([pred_idx])[0])

        if hasattr(clf, "feature_importances_"):
            explainer = shap.TreeExplainer(clf)
            shap_vals = explainer.shap_values(sample_scaled)
            # shap_values may be list[n_classes] of (1, n_features) or ndarray (1, n_features, n_classes)
            if isinstance(shap_vals, list):
                cls_vals = np.asarray(shap_vals[pred_idx][0], dtype=float)
            elif shap_vals.ndim == 3:
                cls_vals = np.asarray(shap_vals[0, :, pred_idx], dtype=float)
            else:
                cls_vals = np.asarray(shap_vals[0], dtype=float)
        else:
            bg = shap.sample(scaler.transform(X_train), 50, random_state=RANDOM_SEED)
            explainer = shap.KernelExplainer(clf.predict_proba, bg)
            shap_vals = explainer.shap_values(sample_scaled)
            if isinstance(shap_vals, list):
                cls_vals = np.asarray(shap_vals[pred_idx][0], dtype=float)
            else:
                cls_vals = np.asarray(shap_vals[0, :, pred_idx], dtype=float)

        contrib = {feat: round(float(v), 4) for feat, v in zip(FEATURE_COLS, cls_vals)}
        ordered = sorted(contrib.items(), key=lambda kv: abs(kv[1]), reverse=True)
        fig, ax = plt.subplots(figsize=(8, 4.5))
        colors = ["#1B431E" if v >= 0 else "#DC2626" for _, v in ordered]
        sns.barplot(x=[v for _, v in ordered], y=[k for k, _ in ordered], hue=[k for k, _ in ordered], palette=colors, legend=False, ax=ax)
        ax.axvline(0, color="#374151", linewidth=1)
        ax.set_title(f"SHAP Local Contribution for Sample Prediction: {pred_crop}")
        ax.set_xlabel("SHAP Value (Impact on Predicted Class)")
        plt.tight_layout()
        fig.savefig(plots_dir / "shap_single_prediction.png", dpi=150)
        plt.close(fig)

        return {
            "predicted_crop": pred_crop,
            "sample_input": {feat: round(float(val), 3) for feat, val in zip(FEATURE_COLS, X_test[0])},
            "shap_values_for_predicted_class": contrib,
        }
    except Exception as exc:
        print(f"[shap] Skipped SHAP plot due to: {exc}")
        return None


def train_and_evaluate(dataset_path: Path, output_dir: Path) -> Dict[str, Any]:
    """Run full EDA, CV comparison, GridSearchCV tuning, test evaluation, and artifact export."""
    plots_dir = output_dir / "plots"
    output_dir.mkdir(parents=True, exist_ok=True)
    plots_dir.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(dataset_path)
    missing_cols = [c for c in [*FEATURE_COLS, TARGET_COL] if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Dataset missing expected columns: {missing_cols}")

    df = df.dropna(subset=[*FEATURE_COLS, TARGET_COL]).reset_index(drop=True)
    eda_summary = run_eda(df, plots_dir)

    X = df[FEATURE_COLS].to_numpy(dtype=np.float64)
    label_encoder = LabelEncoder()
    y = label_encoder.fit_transform(df[TARGET_COL].astype(str))
    class_names = [str(c) for c in label_encoder.classes_]

    # Leakage-free stratified 80/20 split BEFORE any scaling/CV/tuning
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        stratify=y,
        random_state=RANDOM_SEED,
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_SEED)
    scoring = {
        "accuracy": "accuracy",
        "precision_macro": "precision_macro",
        "recall_macro": "recall_macro",
        "f1_macro": "f1_macro",
    }

    candidates = build_candidate_models(num_classes=len(class_names))
    comparison_table: List[Dict[str, Any]] = []
    best_name = ""
    best_cv_f1 = -1.0
    best_pipeline = None
    best_grid: Dict[str, Any] = {}

    for name, pipeline, param_grid in candidates:
        cv_res = cross_validate(pipeline, X_train, y_train, cv=cv, scoring=scoring, n_jobs=-1)
        row = {
            "algorithm": name,
            "accuracy": round(float(np.mean(cv_res["test_accuracy"])), 4),
            "precision_macro": round(float(np.mean(cv_res["test_precision_macro"])), 4),
            "recall_macro": round(float(np.mean(cv_res["test_recall_macro"])), 4),
            "f1_macro": round(float(np.mean(cv_res["test_f1_macro"])), 4),
            "cv_mean": round(float(np.mean(cv_res["test_accuracy"])), 4),
            "cv_std": round(float(np.std(cv_res["test_accuracy"])), 4),
        }
        comparison_table.append(row)
        if row["f1_macro"] > best_cv_f1:
            best_cv_f1 = row["f1_macro"]
            best_name = name
            best_pipeline = pipeline
            best_grid = param_grid

    comparison_table.sort(key=lambda r: (r["f1_macro"], r["cv_mean"]), reverse=True)

    # Hyperparameter tune the CV-winning model ONLY on X_train / y_train
    grid_search = GridSearchCV(
        estimator=best_pipeline,
        param_grid=best_grid,
        cv=cv,
        scoring="f1_macro",
        n_jobs=-1,
        refit=True,
    )
    grid_search.fit(X_train, y_train)
    final_model: Pipeline = grid_search.best_estimator_

    # Evaluate once on the held-out test set
    y_test_pred = final_model.predict(X_test)
    y_test_labels = label_encoder.inverse_transform(y_test)
    y_pred_labels = label_encoder.inverse_transform(y_test_pred)

    eval_bundle = compute_classification_metrics(
        y_true=list(y_test_labels),
        y_pred=list(y_pred_labels),
        labels=class_names,
    )
    eval_bundle["metrics"]["cv_best_f1_macro"] = round(float(grid_search.best_score_), 4)
    eval_bundle["metrics"]["test_accuracy_exact"] = round(float(accuracy_score(y_test, y_test_pred)), 4)

    plot_confusion_matrix(
        eval_bundle["confusion_matrix"]["matrix"],
        eval_bundle["confusion_matrix"]["labels"],
        plots_dir / "confusion_matrix.png",
    )

    feature_importances = compute_and_plot_importances(final_model, X_test, y_test, plots_dir)
    shap_sample = compute_shap_explanation(final_model, X_train, X_test, label_encoder, plots_dir)

    # Save joblib bundle containing pipeline, label_encoder, feature names, and feature importances
    bundle = {
        "pipeline": final_model,
        "label_encoder": label_encoder,
        "feature_names": FEATURE_COLS,
        "feature_importances": feature_importances,
        "model_version": MODEL_VERSION,
    }
    joblib.dump(bundle, output_dir / "model.joblib")

    metrics_payload = {
        "model_name": "crop_recommendation",
        "task_type": "classification",
        "status": "TRAINED",
        "algorithm": f"{best_name} (GridSearchCV tuned)",
        "dataset": {
            "name": "Crop Recommendation Dataset",
            "source": "https://www.kaggle.com/datasets/atharvaingle/crop-recommendation-dataset",
            "license": "CC0 / Public (Kaggle)",
            "synthetic": False,
            "classes": class_names,
        },
        "sample_counts": {
            "train": int(len(X_train)),
            "val_cv_per_fold": int(len(X_train) // 5),
            "test": int(len(X_test)),
            "total": int(len(df)),
        },
        "metrics": eval_bundle["metrics"],
        "confusion_matrix": eval_bundle["confusion_matrix"],
        "comparison_table": comparison_table,
        "best_params": {str(k): (v if isinstance(v, (str, int, float, bool)) or v is None else str(v)) for k, v in grid_search.best_params_.items()},
        "feature_importances": feature_importances,
        "eda_summary": eda_summary,
        "shap_sample": shap_sample,
        "model_version": MODEL_VERSION,
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": RANDOM_SEED,
        "limitations": [
            "Trained on national-level aggregated soil NPK and climate ranges (2,200 rows across 22 crops), not local Chhattisgarh soil-health-card lab samples.",
            "Does not account for irrigation availability, market demand, soil depth, or micro-climate pests.",
            "Model probabilities measure classifier confidence on training distributions, not guaranteed crop yield or financial success.",
        ],
    }

    metrics_path = output_dir / "metrics.json"
    metrics_path.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    return metrics_payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Train Crop Recommendation model.")
    parser.add_argument("--dataset-dir", type=Path, default=DEFAULT_DATASET_DIR)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--download", action="store_true", help="Attempt automatic download if CSV is missing.")
    args = parser.parse_args()

    dataset_path = ensure_dataset(args.dataset_dir, allow_download=args.download)
    report = train_and_evaluate(dataset_path, args.output_dir)

    print("\n=== Model Comparison Table (5-Fold Stratified CV on Train Set) ===")
    for row in report["comparison_table"]:
        print(
            f"{row['algorithm']:18s} | Acc={row['accuracy']:.4f} | Prec={row['precision_macro']:.4f} "
            f"| Rec={row['recall_macro']:.4f} | F1={row['f1_macro']:.4f} "
            f"| CV={row['cv_mean']:.4f} ± {row['cv_std']:.4f}"
        )

    print("\n=== Final Tuned Model (Held-Out Test Set) ===")
    print(f"Algorithm: {report['algorithm']}")
    print(f"Best Params: {report['best_params']}")
    print(f"Test Accuracy: {report['metrics']['accuracy']:.4f}")
    print(f"Test F1 Macro: {report['metrics']['f1_macro']:.4f}")
    print(f"Feature Importances: {report['feature_importances']}")
    print(f"Saved model + metrics + plots under: {args.output_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
