# Kisan Sangwari — Minor Project Report Outline

> Use this chapter-by-chapter blueprint for the academic minor-project report. All tables, sample counts, and figure paths below reference verified outputs in `backend/models/*/metrics.json` and `docs/figures/`.

---

## Chapter 1: Introduction & Problem Statement
- **1.1 Background**: Need for accessible, regional-language decision support (`English`, `हिंदी`, `छत्तीसगढ़ी`) combined with affordable farm machinery rental in Chhattisgarh.
- **1.2 Problem Statement**:
  - Unscientific crop choice without NPK/pH/climate profiling.
  - Delayed visual triage of leaf diseases.
  - Lack of district- and season-specific yield expectations under rainfall variability.
  - Fragmented matching between agronomic operations and nearby rentable machinery.
- **1.3 Objectives & Scope**:
  - Train and evaluate three genuine ML models (Classification, Computer Vision CNN, Tabular Regression).
  - Build a transparent rule-based Smart Equipment Recommender linked to real catalog data.
  - Integrate a RAG-grounded, dosage-safe Gemini assistant and an audit-ready `/model-performance` dashboard.

---

## Chapter 2: Existing System vs Proposed System
- **2.1 Limitations of Existing Agricultural Apps & Marketplaces**: Disconnected advisory portals, simulated/static disease demos, no local language parity, zero model evaluation transparency.
- **2.2 Proposed System Architecture**:
  - React + Vite + Tailwind CSS SPA on Vercel communicating over HTTPS with FastAPI on Hugging Face Spaces Docker / Render.
  - Lightweight inference (`scikit-learn` Joblib + `ONNX Runtime` + `Open-Meteo` weather auto-fill + `Gemini` server-side RAG).
  - Reference `docs/SYSTEM_ARCHITECTURE.md`.

---

## Chapter 3: Datasets, Data Sources & Exploratory Data Analysis (EDA)
- **3.1 Crop Recommendation Dataset**: Kaggle (`atharvaingle/crop-recommendation-dataset`), `2,200` rows, `22` classes (`100` each), `0` missing, `0` duplicates.
  - Insert Figure 3.1: `docs/figures/crop_class_balance.png`
  - Insert Figure 3.2: `docs/figures/crop_correlation_heatmap.png`
- **3.2 Plant Disease Dataset**: PlantVillage Color RGB (`spMohanty/PlantVillage-Dataset/raw/color`), `10` classes × `120` images = `1,200` images (`256x256`, `0` corrupt, `0` duplicates), `840` train / `180` val / `180` test.
  - Insert Figure 3.3: `docs/figures/disease_class_distribution.png`
- **3.3 Chhattisgarh Crop Yield & Climate Dataset**: OGD India (`345,407` all-India rows -> `15,285` CG rows -> `14,791` Tonnes rows -> `248` IQR outliers removed -> `14,088` cleaned rows across `28` districts, `39` crops, `4` seasons, `2000-01`..`2019-20`) joined with NASA POWER (`T2M`, `PRECTOTCORR`).
  - Reference `docs/DATASET_SOURCES.md` for licenses and download steps.

---

## Chapter 4: Methodology & System Design
- **4.1 Validation Strategy & Leakage Prevention**:
  - Stratified 80/20 split + 5-fold CV for crop classification (`seed=42`).
  - Strict train/val/test isolation for leaf image classification (`seed=42`).
  - Time-aware split (`<=2016` train `11,592` rows with 5-fold `GroupKFold` by `Year_Start`; `>=2017` test `2,496` rows) for yield regression.
- **4.2 Preprocessing Pipelines**: Scaling/encoding via scikit-learn pipelines, `224x224` normalization & image augmentation, `TransformedTargetRegressor` (`log1p`/`expm1`) for skewed crop yields.
- **4.3 API & Database Design**:
  - Endpoints documented in `docs/API_DOCUMENTATION.md`.
  - Prediction persistence schema (`backend/migrations/001_prediction_history.sql`) with Supabase RLS and SQLite fallback, SHA-256 image hashing, and opt-in image storage.

---

## Chapter 5: Implementation & Algorithms
- **5.1 Crop Recommendation**: Comparison of KNN, SVM (RBF), Decision Tree, XGBoost, and tuned Random Forest (`GridSearchCV`, `n_estimators=200`, `min_samples_split=5`).
- **5.2 Disease Detection CNN**: Baseline Custom CNN (`8` epochs) vs MobileNetV2 ImageNet transfer learning + top-30 fine-tuning (`16` epochs), exported to `.keras`, `.tflite`, and `.onnx` (`8.560 MB` served via `onnxruntime`).
- **5.3 Yield Prediction**: Comparison of Linear Regression, Random Forest, Gradient Boosting (`log-yield`), and XGBoost (`log-yield`).
- **5.4 Rule-Based Equipment Recommendation Engine**: `equipment_rules.json` mapping + HP/district/budget/rating scoring (`RULE_BASED`, not a trained model) + `calcEstimate` parity + Rent vs Buy.
- **5.5 Safe AI Krishi Assistant**: Server-side `GEMINI_API_KEY`, TF-IDF RAG over curated Markdown KB (`backend/app/data/kb/*.md`), non-dosage safety filtering, and 3-language UI.

---

## Chapter 6: Results, Evaluation & Explainability
- **6.1 Crop Recommendation Performance**:
  - Tuned Random Forest: `0.9926 ± 0.0058` 5-fold CV accuracy; Test Accuracy `0.9955`, Macro Precision `0.9957`, Macro Recall `0.9955`, Macro F1 `0.9955`.
  - Top importances: `rainfall` (`0.2208`), `humidity` (`0.2202`), `K` (`0.1783`), `P` (`0.1488`), `N` (`0.1067`), `temperature` (`0.0746`), `ph` (`0.0507`).
  - Insert Figure 6.1: `docs/figures/crop_confusion_matrix.png`
  - Insert Figure 6.2: `docs/figures/crop_feature_importance.png`
  - Insert Figure 6.3: `docs/figures/crop_shap_sample.png`
- **6.2 Disease Detection Performance**:
  - Baseline Custom CNN: Accuracy `0.6500`, Macro P `0.6733`, Macro R `0.6500`, Macro F1 `0.6313`.
  - MobileNetV2: Accuracy `0.9500`, Macro P `0.9552`, Macro R `0.9500`, Macro F1 `0.9477` (verified across `.keras`, `.tflite`, and `.onnx`).
  - Insert Figure 6.4: `docs/figures/disease_training_curves.png`
  - Insert Figure 6.5: `docs/figures/disease_confusion_matrix.png`
  - Insert Figure 6.6: `docs/figures/disease_gradcam_samples.png`
- **6.3 Yield Prediction Performance**:
  - Gradient Boosting (log-yield): CV MAE `0.5118 ± 0.0801`; Held-out `>=2017` Test MAE `0.6036`, RMSE `2.5324`, R² `0.5569`.
  - Field-grain vs horticultural error analysis (`Rice` MAE `0.3336`, `Wheat` MAE `0.2957` vs `Banana` MAE `13.0874`).
  - Insert Figure 6.7: `docs/figures/yield_model_comparison.png`
  - Insert Figure 6.8: `docs/figures/yield_actual_vs_predicted.png`
  - Insert Figure 6.9: `docs/figures/yield_residuals.png`
  - Insert Figure 6.10: `docs/figures/yield_per_crop_mae.png`
  - Insert Figure 6.11: `docs/figures/yield_feature_importances.png`

---

## Chapter 7: Testing, Deployment & Model Governance
- **7.1 Automated Backend & Frontend Verification**: `pytest` test suite covering schemas, missing-model `503 NOT_TRAINED` behavior, invalid inputs, oversized uploads, wrong MIME types, rate limits, RAG refusals, and Vite production build (`npm run build`).
- **7.2 Multi-Viewport & Multilingual UX Verification**: Desktop (`1280px`, `1920px`), Tablet (`768px`), and Mobile (`360px`) testing in `EN`, `हिंदी`, and `छत्तीसगढ़ी`.
- **7.3 Containerized Deployment & Memory Footprint**: `backend/Dockerfile` (`onnxruntime` replacing TensorFlow so total model artifacts stay ~`16.5 MiB`) deployed to Hugging Face Spaces Docker / Render + React SPA on Vercel (`vercel.json` SPA rewrites).

---

## Chapter 8: Limitations, Ethical Notes & Future Scope
- **8.1 Dataset & Real-World Gaps**: PlantVillage lab-background bias (`field_robustness.status: "NOT_PROVIDED"`), district-level weather averaging, and exclusion of economic price dynamics in crop suitability.
- **8.2 Ethical Guardrails & Safety**: Transparent distinction between trained ML and rule-based heuristics, non-dosage policy, and KVK agriculture officer escalation.
- **8.3 Future Enhancements**: In-field Chhattisgarh leaf dataset collection, plot-level soil health card OCR, mandi price forecasting integration, and Supabase multi-device user sync.
