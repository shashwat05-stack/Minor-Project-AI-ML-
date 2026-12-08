"""Startup model loader and registry.

Loads trained model artifacts once during FastAPI lifespan startup.
Never synthesizes fake predictions or fake metrics if a model is missing.
"""

from dataclasses import dataclass, field
import json
from pathlib import Path
from typing import Any, Dict, Optional

import joblib

from app.utils.metrics_loader import MODEL_SPECS, load_model_metrics, resolve_model_folder


class ModelNotTrainedError(Exception):
    """Raised when an endpoint is called for a model whose artifact is not trained/present."""

    def __init__(self, model_name: str, message: Optional[str] = None) -> None:
        self.model_name = model_name
        self.message = message or (
            f"Model '{model_name}' is not trained yet. Run the training script to generate its artifact and metrics."
        )
        super().__init__(self.message)


@dataclass
class LoadedModel:
    name: str
    artifact: Any = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    metrics: Optional[Dict[str, Any]] = None
    trained: bool = False


class ModelRegistry:
    """In-memory registry holding loaded ML artifacts and evaluation metrics."""

    def __init__(self, model_dir: Path) -> None:
        self.model_dir = Path(model_dir)
        self._models: Dict[str, LoadedModel] = {}

    def load_all(self) -> None:
        """Scan model_dir and load every available trained model artifact once."""
        self._models.clear()
        for name, spec in MODEL_SPECS.items():
            folder = resolve_model_folder(self.model_dir, name)
            artifact_path = folder / spec["artifact_filename"]
            metrics = load_model_metrics(self.model_dir, name)
            labels_path = folder / "labels.json"
            extra_meta: Dict[str, Any] = {}
            if labels_path.is_file():
                try:
                    extra_meta["labels"] = json.loads(labels_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    pass
            hist_path = folder / "historical_stats.json"
            if hist_path.is_file():
                try:
                    extra_meta["historical_stats"] = json.loads(hist_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    pass

            if not artifact_path.is_file() or metrics is None:
                self._models[name] = LoadedModel(name=name, metrics=metrics, trained=False)
                continue

            try:
                if artifact_path.suffix == ".onnx":
                    import onnxruntime as ort

                    artifact = ort.InferenceSession(str(artifact_path), providers=["CPUExecutionProvider"])
                else:
                    artifact = joblib.load(artifact_path)

                self._models[name] = LoadedModel(
                    name=name,
                    artifact=artifact,
                    metadata=extra_meta,
                    metrics=metrics,
                    trained=True,
                )
            except Exception:
                self._models[name] = LoadedModel(name=name, metrics=metrics, trained=False)

    def get(self, model_name: str) -> LoadedModel:
        return self._models.get(model_name, LoadedModel(name=model_name, trained=False))

    def require(self, model_name: str) -> LoadedModel:
        entry = self.get(model_name)
        if not entry.trained or entry.artifact is None:
            raise ModelNotTrainedError(model_name)
        return entry

    def status_map(self) -> Dict[str, str]:
        return {
            name: (
                "RULE_BASED"
                if name == "equipment_recommendation"
                else ("TRAINED" if self.get(name).trained else "NOT_TRAINED")
            )
            for name in MODEL_SPECS
        }
