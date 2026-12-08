# FastAPI Backend API Documentation

Base URL (local): `http://127.0.0.1:8000`  
Interactive Swagger UI: `GET /docs`

---

## 1. Health & Model Inventory

### `GET /api/health`
Returns service readiness and status of all 4 ML/scoring subsystems (`TRAINED`, `NOT_TRAINED`, or `RULE_BASED`).

```json
{
  "status": "ok",
  "service": "Kisan Sangwari ML API",
  "version": "0.1.0",
  "models_loaded": {
    "crop_recommendation": "TRAINED",
    "disease_detection": "TRAINED",
    "yield_prediction": "TRAINED",
    "equipment_recommendation": "RULE_BASED"
  }
}
```

### `GET /api/models/metrics`
Returns real `metrics.json` evaluation reports, comparison tables, confusion matrices, per-crop errors, `available_plots`, and `model_card` metadata (returns `status: "NOT_TRAINED"` and `metrics: null` if any model file is missing).

### `GET /api/models/{model_name}/plots/{filename}`
Serves saved evaluation `.png` files (e.g., `/api/models/disease_detection/plots/gradcam_samples.png`).

---

## 2. Crop Recommendation

### `POST /api/crop/recommend`
**Request:**
```json
{
  "N": 90,
  "P": 42,
  "K": 43,
  "temperature": 20.9,
  "humidity": 82.0,
  "ph": 6.5,
  "rainfall": 203.0
}
```
**Response (`200 OK`, or `503 NOT_TRAINED`):**
Returns `recommended_crop`, `confidence`, `top_candidates` (top 3 probabilities from `predict_proba`), `top_features`, human-readable `explanation`, `model_version`, and `disclaimer`.

### `GET /api/crop/weather-defaults?district=durg`
Optional Open-Meteo current temperature, humidity, and 7-day precipitation helper (no API key).

---

## 3. Leaf Disease Detection (CNN)

### `POST /api/disease/predict` (`multipart/form-data`)
- **Fields**: `image` (`image/jpeg`, `image/png`, `image/webp`, max `5 MB`), optional `crop_hint` (form field).
- **Errors**: `400` unsupported MIME/corrupt file, `413` >5 MB, `503 {"status": "NOT_TRAINED"}` if ONNX model missing.
- **Response (`200 OK`)**: Returns `diagnosis_status` (`"CONFIDENT"` or `"LOW_CONFIDENCE"` when top score `< 0.55` -> `"Not confident, please consult an expert/KVK"`), `top_candidates` (top 3), curated `symptoms`, non-dosage `prevention_guidance`, `safety_advice`, `uncertainty_message`, and `disclaimer`.

---

## 4. Crop Yield Prediction

### `GET /api/yield/options`
Returns valid dataset `crops`, `districts` (`28` Chhattisgarh districts), and `seasons`.

### `POST /api/yield/predict`
**Request:**
```json
{
  "district": "Raipur",
  "season": "Kharif",
  "crop": "Rice",
  "area": 2.5,
  "area_unit": "hectares",
  "rainfall": 1180.0,
  "temperature": 28.4
}
```
**Response (`200 OK`, or `422` for unknown crop/district):**
Returns `predicted_yield_tonnes_per_hectare`, `estimated_total_production_tonnes`, `typical_yield_range_tonnes_per_hectare` (based on held-out per-crop MAE), `historical_comparison` (2000–2020 dataset mean/median/min/max & % diff), and `disclaimer`.

---

## 5. Smart Equipment Recommendation (Rule-Based)

### `POST /api/equipment/recommend`
Explicitly labelled `"engine_type": "rule-based scoring, not a trained model"`. Scores live catalog machinery from `src/lib/machineSeed.js` using editable rules in `backend/app/data/equipment_rules.json` and illustrative prices in `equipment_purchase_prices.json`.

**Request:**
```json
{
  "crop": "Paddy",
  "land_acres": 3.0,
  "district": "durg",
  "season": "Kharif",
  "operation": "land preparation",
  "budget_inr": 6000,
  "duration_unit": "acres",
  "operator_required": true,
  "pending_installment_plans": 1
}
```
**Response (`200 OK`)**: Returns `status` (`"OK"` or `"EMPTY"` with actionable `empty_state_message` when budget/date yields zero candidates), `recommendations` with transparent `score_breakdown`, `cost_estimate`, illustrative `rent_vs_buy`, `installment_eligibility` (max 3 pending cap), `why_recommended`, and `booking_url`.

---

## 6. AI Krishi Assistant & History Persistence

### `POST /api/assistant/chat`
Rate-limited (`15` requests / `60s` per user/IP -> `429`), RAG-grounded over curated `.md` docs, prediction explainer (`latest_predictions`), chemical dosage stripping, and medical/legal/financial refusals (`REFUSED`, `NO_KB_MATCH`, `KEY_NOT_CONFIGURED`, or `OK` via Gemini `2.5-flash`).

### `GET /api/history?user_id=...` | `POST /api/history` | `DELETE /api/history/{id}?user_id=...`
User-scoped prediction persistence storing inputs, outputs, `model_version`, `created_at`, and leaf image `image_sha256`.
