# Model Training & Reproduction Guide

All training scripts use deterministic random seeds (`--seed 42`) and write standardized evaluation outputs (`metrics.json`), serialized inference weights, and plots into `backend/models/`.

## Prerequisites

Install both inference and heavy training dependencies inside `backend/.venv`:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-train.txt
```

> **Note**: Do **not** install `requirements-train.txt` inside the lightweight deployment container — the production container only needs `requirements.txt` because Disease CNN runs on **ONNX Runtime**.

---

## 1. Crop Recommendation Classifier

- **Script**: [backend/training/train_crop_model.py](../backend/training/train_crop_model.py)
- **Colab Notebook**: [backend/notebooks/crop_recommendation_colab.ipynb](../backend/notebooks/crop_recommendation_colab.ipynb)

```powershell
.\backend\.venv\Scripts\python.exe backend\training\train_crop_model.py
```

**Outputs** (`backend/models/crop/`):
- `model.joblib` (tuned `RandomForestClassifier` pipeline with `StandardScaler`)
- `metrics.json` (model comparison across RF, XGBoost, Decision Tree, SVM, KNN + SHAP single-sample explanation)
- `plots/` (`class_balance.png`, `correlation_heatmap.png`, `feature_distributions.png`, `feature_importance.png`, `confusion_matrix.png`, `missing_values.png`, `shap_single_prediction.png`)

---

## 2. Crop Disease Detection CNN

- **Script**: [backend/training/train_disease_model.py](../backend/training/train_disease_model.py)
- **Colab GPU Notebook**: [backend/notebooks/disease_detection_colab.ipynb](../backend/notebooks/disease_detection_colab.ipynb)

**Laptop CPU Run (Reduced-sample mode — 10 classes × 120 images):**
```powershell
.\backend\.venv\Scripts\python.exe -u backend\training\train_disease_model.py --download --max-per-class 120 --baseline-epochs 8 --head-epochs 8 --finetune-epochs 8 --batch-size 32 --seed 42
```

**Colab GPU Run (All available images per class):**
```bash
python backend/training/train_disease_model.py --download --max-per-class 0 --baseline-epochs 12 --head-epochs 10 --finetune-epochs 12 --batch-size 32 --seed 42
```

**Outputs** (`backend/models/disease/`):
- `model.onnx` (served in production via `onnxruntime`), `model.tflite`, `model.keras`
- `labels.json`, `metrics.json` (Baseline CNN vs MobileNetV2 comparison, `.keras`/`.tflite`/`.onnx` size-vs-accuracy comparison, field robustness check)
- `plots/` (`class_distribution.png`, `sample_images.png`, `image_sizes.png`, `training_curves.png`, `confusion_matrix.png`, `gradcam_samples.png`)

---

## 3. Crop Yield Estimation Regressor

- **Script**: [backend/training/train_yield_model.py](../backend/training/train_yield_model.py)
- **Colab Notebook**: [backend/notebooks/yield_prediction_colab.ipynb](../backend/notebooks/yield_prediction_colab.ipynb)

```powershell
.\backend\.venv\Scripts\python.exe -u backend\training\train_yield_model.py --download --seed 42
```

**Outputs** (`backend/models/yield_prediction/`):
- `model.joblib` (`GradientBoostingRegressor` inside `log1p`/`expm1` `TransformedTargetRegressor` + `ColumnTransformer`)
- `historical_stats.json` (valid districts/crops/seasons, per-crop held-out MAE, 2000–2020 historical benchmarks)
- `metrics.json` (time-aware split metrics, 4-model comparison, per-crop errors)
- `plots/` (`model_comparison.png`, `actual_vs_predicted.png`, `residuals.png`, `per_crop_mae.png`, `feature_importances.png`)

---

## 4. Verify All Models & Endpoints

```powershell
.\backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```
