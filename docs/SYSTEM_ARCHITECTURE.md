# System Architecture & Cloud Deployment

## 1. End-to-End Architecture

```mermaid
flowchart TB
    subgraph Client ["Browser Client (React 19 + Vite + TanStack Router)"]
        UI["Pages: /, /rent, /ai, /model-performance, /fasal-doctor, /chat, /bookings"]
        Speech["Web Speech API (Mic + Read Aloud) + WhatsApp Share"]
        LocalStore["LocalStorage Cache (Preferences, Opt-in History Fallback, Bookings)"]
    end

    subgraph Edge ["Vercel Static Edge CDN"]
        VercelSPA["SPA Build (dist/) with vercel.json rewrites"]
    end

    subgraph Backend ["FastAPI Inference Container (Hugging Face Spaces / Render)"]
        API["FastAPI App + CORS + Rate Limiter (15 req/min)"]
        Registry["ModelRegistry (Startup Artifact Loader)"]
        CropSvc["Crop Service (.joblib RF)"]
        DiseaseSvc["Disease Service (.onnx MobileNetV2, 224x224)"]
        YieldSvc["Yield Service (.joblib GBR + historical_stats.json)"]
        EquipSvc["Rule-Based Equipment Scorer (JSON rules + machineSeed catalog)"]
        RagSvc["Curated KB TF-IDF RAG + Safety Guardrails"]
        HistDB["SQLite / Supabase RLS Prediction History"]
    end

    subgraph External ["External Services (Server-Side / Optional)"]
        Gemini["Google Gemini 2.5 Flash API (GEMINI_API_KEY on server only)"]
        OpenMeteo["Open-Meteo Forecast API (no key, optional district weather fill)"]
        Supabase["PostgreSQL / Supabase (001_prediction_history.sql with RLS)"]
    end

    VercelSPA --> UI
    UI -->|VITE_API_URL HTTPS| API
    API --> Registry
    Registry --> CropSvc
    Registry --> DiseaseSvc
    Registry --> YieldSvc
    API --> EquipSvc
    API --> RagSvc
    API --> HistDB
    CropSvc -->|Optional convenience fill| OpenMeteo
    RagSvc -->|HTTPS with server key| Gemini
    HistDB -.->|Production migration| Supabase
```

---

## 2. Deployment Blueprint & Free-Tier Memory Analysis

### Why ONNX Runtime Instead of Full TensorFlow in Production?
- **Model Weights On Disk**:
  - `crop/model.joblib`: `6.33 MiB` (`6,639,408` bytes)
  - `disease/model.onnx`: `8.56 MiB` (`8,976,224` bytes) — exported from `model.keras` (`21.00 MiB`) with **identical `95.00%` test accuracy**
  - `yield_prediction/model.joblib` + `historical_stats.json`: `1.67 MiB` combined
- **Honest Free-Tier Memory Assessment**:
  - Installing full `tensorflow==2.21.0` adds `~351 MB` wheel size (`~1.2 GB` unpacked) and pushes idle + inference RSS past `512 MB`, causing Out-Of-Memory (OOM) crashes on Render's 512 MB free tier.
  - Using `onnxruntime==1.21.0` + `scikit-learn` (`backend/requirements.txt`) keeps runtime memory around **~240–320 MB RSS** (single Uvicorn worker). Even so, spikes during concurrent multi-image uploads can approach `512 MB` on Render Free.
  - **Recommended Free Host**: **Hugging Face Spaces (Docker SDK)** provides **16 GB RAM & 2 vCPU free**, giving >15 GB headroom with zero OOM risk and native port `7860` support via [backend/Dockerfile](../backend/Dockerfile).

### Step-by-Step Deployment

#### A. Backend on Hugging Face Spaces (Docker)
1. Create a new Space on Hugging Face choosing **SDK: Docker**.
2. Push the `backend/` folder contents (`app/`, `migrations/`, `models/`, `requirements.txt`, `Dockerfile`, `.dockerignore`) to the Space repository (note: ensure `.joblib`, `.onnx`, `metrics.json`, `labels.json`, `historical_stats.json`, and `plots/*.png` are uploaded via Git LFS in the Space repo so models start as `TRAINED`).
3. In Space **Settings → Variables & Secrets**, add:
   - Secret: `GEMINI_API_KEY=<your-fresh-rotated-key>`
   - Variable: `ALLOWED_ORIGINS=https://kisan-sangwari.vercel.app,http://localhost:5173`
4. Verify `https://<your-space>.hf.space/api/health` returns `{"status":"ok","models_loaded":{...}}`.

#### B. Alternative Backend on Render (Web Service)
1. Connect repository with Root Directory = `backend`, Environment = `Docker` (using `backend/Dockerfile`).
2. Add environment variables `GEMINI_API_KEY`, `ALLOWED_ORIGINS`, `WEB_CONCURRENCY=1`.
3. Note cold starts (~30–50s on free tier); the React frontend detects timeouts/502/504 and shows *"Waking up the AI server…"* with automatic retry.

#### C. Frontend on Vercel
1. Keep Root Directory = `.` (configured by [vercel.json](../vercel.json)).
2. Set Public Environment Variable in Vercel Project Settings:
   - `VITE_API_URL=https://<your-backend-url>`
3. Do **not** place `GEMINI_API_KEY` or any private key in Vercel `VITE_*` variables.
4. Redeploy so `/ai`, `/model-performance`, `/fasal-doctor`, `/rent`, and `/chat` connect to the deployed backend over HTTPS.

#### D. Database Migration (Supabase)
Apply [backend/migrations/001_prediction_history.sql](../backend/migrations/001_prediction_history.sql) in the Supabase SQL Editor to provision `public.prediction_history` with strict Row Level Security (`auth.uid() = user_id`).
