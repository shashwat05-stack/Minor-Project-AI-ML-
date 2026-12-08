# Lightweight CPU inference container for Hugging Face Spaces (port 7860) and Render (uses $PORT)
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app
COPY migrations ./migrations

# Copy trained inference weights & metrics cleanly (ONNX used instead of TensorFlow to fit 512MB-2GB free tiers)
# Note: when building from `backend/`, ensure trained model artifacts (`models/crop/*.joblib`, `models/disease/*.onnx`,
# `models/yield_prediction/*.joblib`, `models/*/metrics.json`, `models/*/plots/*.png`) exist under `backend/models/`,
# or download them from Hugging Face Hub on startup if deploying from git without binaries.
COPY models ./models

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
