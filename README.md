# Kisan Sangwari (किसान संगवारी)

**Chhattisgarh's AI-Powered Farm Machinery Rental Marketplace & Crop Intelligence Platform**

- **Live Web App (Vercel)**: https://kisan-sangwari.vercel.app/
- **GitHub Repository**: https://github.com/shashwat05-stack/kisan-sangwari
- **Tech Stack**: React + Vite + TanStack Router + Tailwind CSS (Frontend) • Python FastAPI + scikit-learn + ONNX Runtime (ML Backend) • Gemini + Curated Markdown RAG (Assistant)

---

## Problem Statement

Small and mid-size farmers in Chhattisgarh need specialized agricultural machinery (transplanters, rotavators, harvesters, sprayers, threshers) only a few days per Kharif or Rabi season, making ownership unaffordable. **Kisan Sangwari** solves machinery access through pay-per-hour / pay-per-acre rentals, harvest-linked installments (capped at max 3 pending plans), verified owner listings, and genuine trained ML models that help farmers decide **what to grow**, **screen crop leaf diseases**, **estimate district yield**, and **pick the right machine at a fair cost**.

---

## System Architecture

```mermaid
flowchart LR
    Farmer["Farmer / Owner Browser\n(EN | हिंदी | छत्तीसगढ़ी + Voice)"] --> Vercel["React + Vite SPA on Vercel\n(/, /rent, /ai, /model-performance, /fasal-doctor, /chat)"]
    Vercel -->|VITE_API_URL HTTPS| FastAPI["FastAPI ML Backend\n(HF Spaces Docker / Render)"]
    FastAPI --> Crop["Crop Classifier\nRandom Forest (.joblib, 6.64 MB)"]
    FastAPI --> Disease["Disease CNN\nMobileNetV2 (.onnx, 8.56 MB)"]
    FastAPI --> Yield["Yield Regressor\nGradient Boosting (.joblib, 1.45 MB)"]
    FastAPI --> Equip["Equipment Scorer\nRule-Based JSON + Live Catalog"]
    FastAPI --> Assist["AI Krishi Assistant\nTF-IDF RAG + Gemini (Server Key)"]
    FastAPI --> DB["History Persistence\nSQLite (local) / Supabase RLS Migration"]
    FastAPI --> OpenMeteo["Open-Meteo Weather\n(Optional District Defaults)"]
```

Detailed diagrams and data flows are documented in [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md).

---

## Key Features

- **Marketplace & Harvest Installments**: 16 verified Chhattisgarh machines (`Durg`, `Raipur`, `Dhamtari`, `Bilaspur`, `Bastar`, `Balod`, `Kanker`, `Rajnandgaon`, `Janjgir-Champa`), owner listings, per-hour / per-acre calculator, OTP handshake workflow, printed receipts, and max-3 pending installment rule.
- **2D Krishi Map of Chhattisgarh**: Interactive D3-geo map across Chhattisgarh districts (Crop Area, Agro-Zones, Machines, Rainfall layers).
- **AI Krishi Intelligence (`/ai`)**:
  - **Crop Recommendation**: Top-3 suitable crops from soil NPK, pH, temperature, humidity, and rainfall (`99.55%` held-out test accuracy), with optional Open-Meteo district weather convenience fill.
  - **Leaf Disease Detection (Fasal Doctor CNN)**: MobileNetV2 ONNX leaf classifier (`95.00%` held-out accuracy across 10 PlantVillage classes), Grad-CAM explainability, `55%` low-confidence KVK deferral, general non-dosage guidance, and SHA-256 privacy hashing.
  - **District Crop Yield Prediction**: Time-aware Gradient Boosting regressor trained on `2000–2020` Chhattisgarh OGD records + NASA POWER weather (`0.6036 t/ha` test MAE across `39` crops), showing typical MAE error bands and historical benchmarks.
  - **Smart Equipment Finder**: Transparent rule-based scoring engine (explicitly labelled **rule-based scoring, not a trained model**) over real catalog machines with Rent-vs-Buy illustrative savings and one-click `Rent now`.
  - **Academic Model Performance (`/model-performance`)**: Live metrics, confusion matrix heatmaps, Grad-CAM plots, training curves, and Model Cards read strictly from `GET /api/models/metrics`.
- **Safe RAG + Gemini AI Chat (`/chat`)**: Bilingual EN / Hindi / Chhattisgarhi assistant grounded in curated markdown docs (`backend/app/data/kb/`), prediction explainer, zero chemical dosages, medical/legal/financial refusals, Web Speech API voice input, `🔊 सुनव` read-aloud, and `429` rate limiting.
- **Multilingual & Voice Co-Pilot**: Full `EN | हिंदी | छत्तीसगढ़ी` switcher, waving flag header, and voice commands (`फसल सुझाव`, `रोग जांच`, `उपज अनुमान`, `मशीन सुझाव`).

---

## Local Setup

### 1. Start the Python ML Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive Swagger docs: `http://127.0.0.1:8000/docs`  
Optional environment file (`backend/.env` or root `.env` — never commit `.env`):
```env
GEMINI_API_KEY=your-server-only-gemini-key
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,https://kisan-sangwari.vercel.app
```

### 2. Start the React Frontend

```powershell
npm install
npm run dev
```

To point the frontend to a non-default backend URL, copy `.env.example` to `.env.local` and set `VITE_API_URL=http://127.0.0.1:8000`.

### 3. Run Tests & Checks

```powershell
# Backend (30 unit & API tests)
.\backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend lint & build
npm run lint
npm run build
```

---

## Evaluation Visuals & Screenshots

Real training plots generated by our pipelines are stored in `docs/figures/`:

| Model | Highlights | Figure |
|---|---|---|
| Crop Recommendation | Random Forest (`99.55%` Acc, `0.9955` F1) | ![Crop Feature Importance](docs/figures/crop_feature_importance.png) |
| Crop Disease CNN | MobileNetV2 (`95.00%` Acc) + Grad-CAM | ![Disease Grad-CAM](docs/figures/disease_gradcam_samples.png) |
| Crop Yield Estimator | Time-Aware GBR (`0.6036 t/ha` MAE, `0.5569` R²) | ![Yield Actual vs Predicted](docs/figures/yield_actual_vs_predicted.png) |

---

## Known Limitations

- **Crop Recommendation**: Trained on Kaggle national soil NPK benchmarks (`2,200` rows), not Chhattisgarh block-level Soil Health Card samples.
- **Disease Detection**: Trained on clean uniform-background PlantVillage lab photos (`10` classes, `1,200` images in local subset); real outdoor field photos (`backend/datasets/field_test/`) were not evaluated and typically show lower confidence.
- **Yield Estimation**: District-level seasonal weather comes from `~0.5°` NASA POWER reanalysis; farm-level irrigation, variety, and pest shocks are unmodeled.
- **Equipment Recommendation**: Deterministic rule-based scoring (`RULE_BASED`, not a trained ML model), using illustrative purchase prices for Rent-vs-Buy comparison.

---

## Deployment Guide

See [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md), [docs/MODEL_TRAINING_GUIDE.md](docs/MODEL_TRAINING_GUIDE.md), and the step-by-step Vercel + Hugging Face Spaces / Render Docker guide using [backend/Dockerfile](backend/Dockerfile) below in [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md).
