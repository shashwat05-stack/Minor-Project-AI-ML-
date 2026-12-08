# Kisan Sangwari — FastAPI ML Backend

FastAPI + Pydantic inference backend serving trained ML models for Kisan Sangwari.

## Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Run Server

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive API docs are available at `http://127.0.0.1:8000/docs`.

## Endpoints
- `GET /api/health`
- `POST /api/crop/recommend`
- `POST /api/disease/predict`
- `POST /api/yield/predict`
- `POST /api/equipment/recommend`
- `GET /api/models/metrics`
- `GET /api/models/info`

If a trained ML model artifact or `metrics.json` is not present, its prediction endpoint returns **HTTP 503** with `{"status": "NOT_TRAINED"}` rather than fake output.

## Equipment Recommendation Engine (Rule-Based Scoring)
`POST /api/equipment/recommend` uses a **transparent rule-based scoring algorithm (not a trained ML model)**:
- Operation + crop + season mapping & configurable weights: `app/data/equipment_rules.json`
- Illustrative purchase reference prices: `app/data/equipment_purchase_prices.json`
- Live machine catalog queried directly from `src/lib/machineSeed.js` (plus optional client-listed machines)
- Default weights (100 pts): Suitability (35), Budget Fit (25), Distance / Same District (15), Availability (15), Trust & Rating (10)
- Pricing mirrors `calcEstimate()` in `src/lib/installments.js` (`base + operator + 12% fuel if excluded + 3% fee`, refundable deposit, max 3 pending installment plans).

## Tests

```powershell
pytest -v
```
