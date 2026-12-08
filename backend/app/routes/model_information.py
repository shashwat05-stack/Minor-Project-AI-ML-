"""Model evaluation metrics, model cards, plot artifacts, and metadata routes."""

from pathlib import Path
import re
from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from app.config import get_settings
from app.schemas.models_info import (
    ModelInfoItem,
    ModelMetricEntry,
    ModelsInfoResponse,
    ModelsMetricsResponse,
)
from app.utils.metrics_loader import EXTRA_MODEL_SPECS, MODEL_SPECS, load_model_metrics, resolve_model_folder

router = APIRouter(prefix="/api/models", tags=["models"])

SAFE_PLOT_NAME = re.compile(r"^[A-Za-z0-9_.-]+\.png$")

INTENDED_USE_MAP: Dict[str, Dict[str, Any]] = {
    "crop_recommendation": {
        "intended_use": "Decision-support tool recommending top-3 candidate crops from Soil Health Card NPK, pH, temperature, humidity, and seasonal rainfall.",
        "ethical_notes": [
            "Confidence scores are statistical probabilities, not guarantees of farm income or harvest.",
            "Farmers should cross-check water availability, mandi demand, and local Soil Health Card tests before sowing.",
        ],
    },
    "disease_detection": {
        "intended_use": "Preliminary visual screening of single-leaf photos (Corns, Potato, Tomato classes trained) with confidence-threshold deferral to KVK experts.",
        "ethical_notes": [
            "Defers to KVK / agriculture officers below 55% confidence instead of issuing false certainty.",
            "Never recommends specific pesticide dosages; agricultural extension confirmation is mandatory prior to spraying.",
            "Photos are hashed with SHA-256 and never stored permanently unless the farmer explicitly opts in.",
        ],
    },
    "yield_prediction": {
        "intended_use": "Pre-season district-scale yield & production range estimation across 28 Chhattisgarh districts using OGD India records and NASA POWER weather.",
        "ethical_notes": [
            "Reported MAE error bands should always be read alongside predictions to reflect district-level variability.",
            "Not suitable for loan underwriting, insurance claim adjudication, or individual plot guarantees.",
        ],
    },
    "equipment_recommendation": {
        "intended_use": "Transparent rule-based matcher ranking real Kisan Sangwari marketplace machinery against crop, season, operation, land size, and budget.",
        "ethical_notes": [
            "Explicitly labelled as rule-based scoring, not a trained ML model.",
            "Rent-vs-Buy comparison uses illustrative reference purchase prices only; preserves the max-3 pending installment rule.",
        ],
    },
}


def _list_plots(model_dir: Path, model_name: str) -> List[str]:
    plots_dir = resolve_model_folder(model_dir, model_name) / "plots"
    if not plots_dir.is_dir():
        return []
    return sorted(p.name for p in plots_dir.iterdir() if p.is_file() and p.suffix.lower() == ".png")


def _build_model_card(model_name: str, m: Dict[str, Any], spec: Dict[str, Any]) -> Dict[str, Any]:
    card_meta = INTENDED_USE_MAP.get(model_name, {})
    ds = m.get("dataset") or {}
    ds_name = ds.get("name") or spec["expected_dataset"]
    ds_src = ds.get("source") or "Local repository metadata"
    return {
        "intended_use": card_meta.get("intended_use", spec["display_name"]),
        "training_data": f"{ds_name} ({ds_src})",
        "known_limitations": m.get("limitations") or [],
        "ethical_notes": card_meta.get("ethical_notes", []),
    }


@router.get("/metrics", response_model=ModelsMetricsResponse)
def get_models_metrics(request: Request) -> ModelsMetricsResponse:
    """Return real evaluation metrics loaded from models/<name>/metrics.json, or NOT_TRAINED."""
    registry = request.app.state.registry
    entries: Dict[str, ModelMetricEntry] = {}

    for name, spec in MODEL_SPECS.items():
        if name == "equipment_recommendation":
            limitations = [
                "Rule-based scoring, not a trained model — uses configurable JSON weights over real catalog attributes.",
                "Purchase prices used in Rent vs Buy comparison are illustrative reference estimates.",
            ]
            entries[name] = ModelMetricEntry(
                model_name=name,
                display_name=spec["display_name"],
                task_type=spec["task_type"],
                status="RULE_BASED",
                algorithm="Transparent Rule-Based Scoring Engine (not a trained ML model)",
                metrics=None,
                limitations=limitations,
                model_card=_build_model_card(
                    name,
                    {"dataset": {"name": spec["expected_dataset"], "source": "src/lib/machineSeed.js + equipment_rules.json"}, "limitations": limitations},
                    spec,
                ),
                message="Deterministic rule-based recommendation engine grounded in the live machine catalog.",
            )
            continue

        loaded = registry.get(name)
        m = loaded.metrics
        if not loaded.trained or not m:
            entries[name] = ModelMetricEntry(
                model_name=name,
                display_name=spec["display_name"],
                task_type=spec["task_type"],
                status="NOT_TRAINED",
                model_card=_build_model_card(name, {}, spec),
                message="Model artifact or metrics.json not found. Run training script first.",
            )
            continue

        entries[name] = ModelMetricEntry(
            model_name=name,
            display_name=spec["display_name"],
            task_type=m.get("task_type", spec["task_type"]),
            status="TRAINED",
            algorithm=m.get("algorithm"),
            dataset=m.get("dataset"),
            sample_counts=m.get("sample_counts"),
            metrics=m.get("metrics"),
            confusion_matrix=m.get("confusion_matrix"),
            comparison_table=m.get("comparison_table"),
            export_comparison=m.get("export_comparison"),
            field_robustness=m.get("field_robustness"),
            per_crop_errors=m.get("per_crop_errors"),
            available_plots=_list_plots(registry.model_dir, name),
            model_card=_build_model_card(name, m, spec),
            feature_importances=m.get("feature_importances"),
            best_params=m.get("best_params"),
            eda_summary=m.get("eda_summary"),
            shap_sample=m.get("shap_sample"),
            model_version=m.get("model_version"),
            training_date=m.get("training_date"),
            random_seed=m.get("random_seed"),
            limitations=m.get("limitations"),
        )

    extras_entries: Dict[str, Any] = {}
    for ex_name, ex_spec in EXTRA_MODEL_SPECS.items():
        ex_metrics = load_model_metrics(registry.model_dir, ex_name)
        if not ex_metrics:
            extras_entries[ex_name] = {
                "model_name": ex_name,
                "display_name": ex_spec["display_name"],
                "endpoint": ex_spec["endpoint"],
                "status": "NOT_TRAINED",
                "available_plots": [],
            }
            continue
        extras_entries[ex_name] = {
            **ex_metrics,
            "display_name": ex_spec["display_name"],
            "endpoint": ex_spec["endpoint"],
            "status": ex_metrics.get("status", "TRAINED"),
            "available_plots": _list_plots(registry.model_dir, ex_name),
        }

    return ModelsMetricsResponse(models=entries, extras=extras_entries)


@router.get("/{model_name}/plots/{filename}")
def get_model_plot(model_name: str, filename: str, request: Request) -> FileResponse:
    """Serve saved PNG evaluation plots (Grad-CAM, training curves, actual vs predicted, confusion matrix)."""
    if (model_name not in MODEL_SPECS and model_name not in EXTRA_MODEL_SPECS) or not SAFE_PLOT_NAME.match(filename):
        raise HTTPException(status_code=404, detail="Plot not found.")
    plots_dir = (resolve_model_folder(request.app.state.registry.model_dir, model_name) / "plots").resolve()
    target = (plots_dir / filename).resolve()
    if target.parent != plots_dir or not target.is_file():
        raise HTTPException(status_code=404, detail="Plot file not found.")
    return FileResponse(str(target), media_type="image/png")


@router.get("/info", response_model=ModelsInfoResponse)
def get_models_info(request: Request) -> ModelsInfoResponse:
    """Return inventory of ML models, endpoints, datasets, and training status."""
    settings = get_settings()
    registry = request.app.state.registry
    items: List[ModelInfoItem] = []

    for name, spec in MODEL_SPECS.items():
        if name == "equipment_recommendation":
            items.append(
                ModelInfoItem(
                    model_name=name,
                    display_name=spec["display_name"],
                    task_type=spec["task_type"],
                    endpoint=spec["endpoint"],
                    status="RULE_BASED",
                    expected_dataset=spec["expected_dataset"],
                    artifact_filename=spec["artifact_filename"],
                    model_version="rule-based-1.0",
                    algorithm="Transparent Rule-Based Scoring Engine (not a trained ML model)",
                    limitations=[
                        "Rule-based scoring, not a trained model.",
                        "Rent vs Buy purchase prices are illustrative reference prices only.",
                    ],
                )
            )
            continue

        loaded = registry.get(name)
        m = loaded.metrics or {}
        items.append(
            ModelInfoItem(
                model_name=name,
                display_name=spec["display_name"],
                task_type=spec["task_type"],
                endpoint=spec["endpoint"],
                status="TRAINED" if loaded.trained else "NOT_TRAINED",
                expected_dataset=spec["expected_dataset"],
                artifact_filename=spec["artifact_filename"],
                model_version=m.get("model_version") if loaded.trained else None,
                algorithm=m.get("algorithm") if loaded.trained else None,
                limitations=m.get("limitations") if loaded.trained else None,
            )
        )

    return ModelsInfoResponse(
        service=settings.app_name,
        version=settings.app_version,
        models=items,
    )
