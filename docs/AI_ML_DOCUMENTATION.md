# Kisan Sangwari — AI/ML Technical Documentation

## 1. Problem Statement
Smallholder farmers in Chhattisgarh and across India routinely face four interconnected decision bottlenecks:
1. **Crop Selection Uncertainty**: Choosing crops based solely on habit rather than local N-P-K soil chemistry, soil pH, temperature, humidity, and rainfall leads to suboptimal soil utilization and lower returns.
2. **Delayed Leaf Disease Identification**: Fungal and bacterial leaf infections spread rapidly; without fast visual triage and preventative guidance, yield losses escalate before an agriculture officer can inspect the field.
3. **Lack of Localized Yield Benchmarks**: Farmers lack district- and season-specific historical yield expectations calibrated to seasonal rainfall and temperature when planning credit, inputs, and storage.
4. **Disconnected Equipment Sourcing**: Even when farmers know the crop and operation (land preparation, sowing, spraying, harvesting, threshing), finding suitably sized machinery (tractor HP, attachments) with transparent rental cost breakdowns in their district remains manual and fragmented.

**Kisan Sangwari AI Krishi Intelligence** integrates three empirically evaluated machine learning models, one transparent rule-based equipment scoring engine, and a safety-guarded RAG assistant into the existing farm machinery rental marketplace.

---

## 2. Objectives
1. Build and evaluate a multi-class **Crop Recommendation** classifier on soil/weather parameters (`N`, `P`, `K`, `temperature`, `humidity`, `ph`, `rainfall`) with calibrated top-3 probabilities and feature-level explainability.
2. Build and evaluate a **Crop Disease Detection** CNN (`MobileNetV2` transfer learning vs a custom baseline CNN) with Grad-CAM visual attribution and lightweight `ONNX Runtime` inference.
3. Build and evaluate a **Crop Yield Prediction** regressor on district-level Chhattisgarh historical production records joined with satellite-derived weather (`NASA POWER`), using a time-aware train/test split to prevent temporal leakage.
4. Implement a transparent, auditable **Rule-Based Smart Equipment Recommendation** engine (`RULE_BASED` — explicitly distinguished from trained ML) connected directly to the real catalog in `src/lib/machineSeed.js` (`backend/app/data/machines_snapshot.json` fallback).
5. Provide a trilingual (`EN` | `हिंदी` | `छत्तीसगढ़ी`) **Safe AI Krishi Assistant** backed by server-side Gemini (`GEMINI_API_KEY`) + local Markdown TF-IDF RAG, plus strict non-dosage and scope guardrails.
6. Expose full empirical transparency via a dedicated **Model Performance** dashboard powered exclusively by `GET /api/models/metrics`.

---

## 3. Existing System vs Proposed System

| Dimension | Existing System (Pre-Upgrade) | Proposed System (AI Krishi Intelligence) |
| :--- | :--- | :--- |
| **Crop Guidance** | Static or manual advisory outside the rental flow | Trained `Random Forest` classifier (`crop-clf-v1.0.0`) returning top-3 crops, calibrated probabilities, and feature attributions |
| **Fasal Doctor (Disease Check)** | Simulated client-side UI flow (`Demo live video` / placeholder preview) | Real `MobileNetV2` ONNX CNN (`1.0.0`, 10 PlantVillage RGB classes) with image validation, confidence bars, uncertainty warning, and Grad-CAM verification plots; existing live demo mode preserved separately as **Demo** |
| **Yield Expectation** | None | `Gradient Boosting Regressor (log-yield)` (`1.0.0`) trained on 14,088 cleaned Chhattisgarh rows (`2000-01` to `2019-20`) with NASA POWER `T2M` & `PRECTOTCORR` weather + historical comparison chart |
| **Equipment Rental Discovery** | Manual browsing and filtering across catalog cards | Rule-based scoring engine (`RULE_BASED`, not a trained model) matching `crop + season + operation` rules to real catalog machines, scoring HP suitability, district proximity, budget fit, rating, and verified status, plus Rent vs Buy comparison |
| **Farmer Q&A Chat** | Basic/static responses or ungrounded chat | Server-side Gemini endpoint (`POST /api/assistant/chat`) grounded in curated local `.md` knowledge base via TF-IDF retrieval, citation display, prediction-context explainer, chemical dosage stripping, and medical/legal/financial refusals |
| **Evaluation Transparency** | None | Live `/model-performance` & `/ai?tab=performance` dashboard reading `GET /api/models/metrics` + `Model Cards` + prediction history persistence |

---

## 4. Datasets, Preprocessing & Algorithms

### 4.1 Crop Recommendation (`crop-clf-v1.0.0`)
- **Dataset**: Kaggle Crop Recommendation Dataset (`atharvaingle/crop-recommendation-dataset`).
- **Size & Quality**: `2,200` samples across `22` balanced classes (`100` samples per class), `0` missing values, `0` duplicate rows.
- **Split**: Stratified `80/20` split (`1,760` train, `440` held-out test; `352` samples per fold in 5-fold stratified cross-validation) with fixed seed `42`.
- **Algorithms Compared**: KNN, SVM (RBF), Decision Tree, XGBoost, Random Forest (tuned via `GridSearchCV`).
- **Selected Model**: `Random Forest (GridSearchCV tuned)` (`n_estimators=200`, `min_samples_split=5`, `max_depth=None`), saved via Joblib (`6,639,408` bytes / `6.33 MiB`).
- **Explainability**: Global feature importances + sample-level SHAP attribution plot.

### 4.2 Crop Disease Detection (`1.0.0`)
- **Dataset**: PlantVillage Color RGB Subset (`spMohanty/PlantVillage-Dataset/raw/color`).
- **Subset & Integrity**: `10` classes × `120` images = `1,200` total images (`256x256` RGB, `0` corrupt images, `0` duplicates).
- **Split**: Clean `840` train / `180` validation / `180` held-out test (`18` images per class in test).
- **Preprocessing**: Resize to `224x224`, normalization, and training augmentations (flip, rotation, zoom, brightness).
- **Algorithms Compared**: Baseline Small Custom CNN (`8` epochs) vs `MobileNetV2` ImageNet transfer learning + top-30 layer fine-tuning (`16` epochs).
- **Export & Serving**: Saved as Keras (`.keras`, `20.996 MB`), TFLite (`.tflite`, `8.524 MB`), and ONNX (`.onnx`, `8.560 MB`), all achieving identical `0.95` test accuracy. Production FastAPI serves `.onnx` via `onnxruntime` so TensorFlow is not required in the inference container.
- **Explainability**: Grad-CAM saliency overlays saved for visual audit.

### 4.3 Crop Yield Prediction (`1.0.0`)
- **Dataset**: OGD India Agriculture Crop Production (`345,407` all-India rows; `15,285` Chhattisgarh raw rows; `14,791` `Tonnes` rows) joined with `2000–2020` NASA POWER Agroclimatology (`T2M` mean temperature and `PRECTOTCORR` precipitation) across `28` Chhattisgarh districts.
- **Cleaning & Outliers**: Filtered to weight-unit (`Tonnes`) rows and removed `248` per-crop IQR outliers, yielding `14,088` cleaned rows spanning `39` crops, `4` seasons, and years `2000-01` to `2019-20`.
- **Time-Aware Split**: Train (`<=2016`, crop years `2000-01`..`2016-17`): `11,592` rows evaluated with 5-fold `GroupKFold` grouped by `Year_Start`; Held-out Test (`>=2017`, `2017-18`..`2019-20`): `2,496` rows.
- **Preprocessing Pipeline**: Scikit-learn column pipeline encoding categorical features (`Crop`, `District`, `Season`) + numeric weather (`Seasonal_Rainfall_mm`, `Mean_Temperature_C`) with `TransformedTargetRegressor` (`log1p` / `expm1`).
- **Algorithms Compared**: Linear Regression, Random Forest (log-yield), Gradient Boosting (log-yield), XGBoost (log-yield).
- **Selected Model**: `Gradient Boosting Regressor (log-yield)` (`model.joblib`: `1,448,859` bytes / `1.38 MiB`, plus `historical_stats.json`: `306,620` bytes).

### 4.4 Smart Equipment Recommendation (`RULE_BASED`)
- **Methodology**: Explicitly labeled **`rule-based scoring, not a trained model`**.
- **Mechanism**: Reads editable crop/season/operation rules (`backend/app/data/equipment_rules.json`), queries real catalog machines (`src/lib/machineSeed.js` or `machines_snapshot.json`), scores suitability (machine-type match, HP/capacity vs land size, budget alignment, district match, availability, rating, verified status), and calculates rent/operator/fuel/platform fee/deposit + illustrative Rent vs Buy payback.

---

## 5. Experimental Results

### 5.1 Crop Recommendation Results (Held-out Test `n = 440`, `22` classes)
| Model | 5-Fold CV Accuracy (Mean ± Std) | Test Accuracy |
| :--- | :--- | :--- |
| **Random Forest (GridSearchCV tuned)** | **0.9926 ± 0.0058** | **0.9955** |
| XGBoost | 0.9909 ± 0.0021 | — |
| Decision Tree | 0.9852 ± 0.0068 | — |
| SVM (RBF) | 0.9790 ± 0.0103 | — |
| KNN | 0.9653 ± 0.0121 | — |

Final `Random Forest (GridSearchCV tuned)` test metrics:
- **Accuracy**: `0.9955` | **Macro Precision**: `0.9957` | **Macro Recall**: `0.9955` | **Macro F1**: `0.9955`
- **Feature Importances**: `rainfall` (`0.2208`), `humidity` (`0.2202`), `K` (`0.1783`), `P` (`0.1488`), `N` (`0.1067`), `temperature` (`0.0746`), `ph` (`0.0507`).

Figures:
- ![Crop Class Balance](../docs/figures/crop_class_balance.png)
- ![Crop Correlation Heatmap](../docs/figures/crop_correlation_heatmap.png)
- ![Crop Feature Importance](../docs/figures/crop_feature_importance.png)
- ![Crop Confusion Matrix](../docs/figures/crop_confusion_matrix.png)
- ![Crop SHAP Sample](../docs/figures/crop_shap_sample.png)

### 5.2 Crop Disease Detection Results (Held-out Test `n = 180`, `10` classes)
| Model | Epochs | Test Accuracy | Macro Precision | Macro Recall | Macro F1 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Baseline Small Custom CNN | 8 | 0.6500 | 0.6733 | 0.6500 | 0.6313 |
| **MobileNetV2 (ImageNet + Top-30 Fine-Tuning)** | **16** | **0.9500** | **0.9552** | **0.9500** | **0.9477** |

Export parity verification:
- `.keras` (`20.996 MB` / `22,015,560` bytes): Test Accuracy `0.95`
- `.tflite` (`8.524 MB` / `8,938,388` bytes): Test Accuracy `0.95`
- `.onnx` (`8.560 MB` / `8,976,224` bytes): Test Accuracy `0.95`
- Field Robustness Test Status: `NOT_PROVIDED` (evaluated on controlled PlantVillage RGB backgrounds only).

Figures:
- ![Disease Class Distribution](../docs/figures/disease_class_distribution.png)
- ![Disease Training Curves](../docs/figures/disease_training_curves.png)
- ![Disease Confusion Matrix](../docs/figures/disease_confusion_matrix.png)
- ![Disease Grad-CAM Samples](../docs/figures/disease_gradcam_samples.png)

### 5.3 Crop Yield Prediction Results (Time-Aware Test `>= 2017`, `n = 2,496`)
| Model | 5-Fold GroupKFold CV MAE | CV RMSE | Test MAE (t/ha) | Test RMSE (t/ha) | Test R² |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Linear Regression | 0.5588 ± 0.0890 | 1.9645 | 0.7187 | 2.6576 | 0.5120 |
| Random Forest (log-yield) | 0.5216 ± 0.0796 | — | 0.6107 | 2.5450 | 0.5525 |
| **Gradient Boosting (log-yield)** | **0.5118 ± 0.0801** | — | **0.6036** | **2.5324** | **0.5569** |
| XGBoost (log-yield) | 0.5161 ± 0.0797 | — | 0.6135 | 2.6255 | 0.5238 |

Selected `Gradient Boosting Regressor (log-yield)` grouped feature importances:
- `Crop`: `0.8824` | `Season`: `0.0929` | `District`: `0.0099` | `Seasonal_Rainfall_mm`: `0.0086` | `Mean_Temperature_C`: `0.0063`

Selected per-crop held-out test errors (`t/ha`):
| Crop | Support | Mean Actual Yield | MAE | RMSE | R² |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Rice | 82 | 1.6186 | 0.3336 | 0.4555 | 0.1651 |
| Wheat | 78 | 1.5425 | 0.2957 | 0.3832 | 0.0620 |
| Gram | 77 | 0.7722 | 0.2554 | 0.3086 | 0.0788 |
| Arhar/Tur | 80 | 0.4722 | 0.0994 | 0.1211 | 0.1180 |
| Urad | 149 | 0.3197 | 0.0665 | 0.0833 | 0.0833 |
| Potato | 106 | 5.8190 | 1.7233 | 2.3252 | 0.0567 |
| Banana | 56 | 21.1735 | 13.0874 | 16.2526 | -1.2520 |

Figures:
- ![Yield Model Comparison](../docs/figures/yield_model_comparison.png)
- ![Yield Actual vs Predicted](../docs/figures/yield_actual_vs_predicted.png)
- ![Yield Residuals](../docs/figures/yield_residuals.png)
- ![Yield Per-Crop MAE](../docs/figures/yield_per_crop_mae.png)
- ![Yield Feature Importances](../docs/figures/yield_feature_importances.png)

---

## 6. Known Limitations & Honest Guardrails
1. **PlantVillage Domain Gap (`status: "NOT_PROVIDED"`)**: The disease CNN achieves `0.9500` accuracy on uniform-background PlantVillage Color images across 10 classes. Real smartphone photos taken in harsh sunlight with cluttered soil backgrounds, overlapping leaves, or unseen diseases outside the 10 classes will have lower accuracy; the API attaches uncertainty warnings and recommends local Krishi Vigyan Kendra (KVK) verification.
2. **Crop Recommendation Feature Scope**: The `0.9955` test accuracy reflects clean curated Kaggle numeric distributions (`2,200` rows) and does not incorporate market prices, irrigation reliability, micronutrient deficiencies, or pest pressure.
3. **District-Level Yield Variance**: Aggregate crop/season statistics dominate `Gradient Boosting Regressor` (`Crop` `0.8824`, `Season` `0.0929`). High-tonnage horticultural crops such as `Banana` exhibit large absolute error (`MAE 13.0874 t/ha`, `R² -1.2520`) compared to field grains like `Rice` (`MAE 0.3336 t/ha`), and NASA POWER `T2M`/`PRECTOTCORR` captures district-scale averages rather than plot-level microclimate or irrigation.
4. **Assistant Safety & Non-Dosage Policy**: The AI Krishi Assistant never prescribes pesticide/fertilizer chemical dosages (`POST /api/assistant/chat` strips dosage directives), instructs users to follow product labels and consult local agriculture officers, refuses medical/legal/financial advice, and reports clearly when no relevant knowledge-base document is found.

---

## 7. Future Scope
1. Expand the disease CNN training set with in-field smartphone leaf imagery captured across Chhattisgarh (`Field Robustness` benchmark) and expand class coverage for regional Kharif/Rabi crops.
2. Incorporate plot-level soil health card OCR ingestion and irrigation source metadata into crop and yield pipelines.
3. Connect seasonal mandi price trends and minimum support price (MSP) schedules alongside agronomic suitability in crop recommendations.
4. Enable live Supabase Auth + Row Level Security sync across multi-device farmer deployments using `backend/migrations/001_prediction_history.sql`.
