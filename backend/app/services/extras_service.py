"""Inference & domain logic services for Extras A–F (Mandi Price, Trust Score, Demand, Voice NLP, Anomalies, Rent Suggestion)."""

from __future__ import annotations

from datetime import datetime, timedelta
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd

from app.schemas.extras import (
    AnomalyAuditRequest,
    AnomalyAuditResponse,
    DemandOutlookItem,
    DemandOutlookResponse,
    FlaggedListing,
    RentPriceSuggestRequest,
    RentPriceSuggestResponse,
    VoiceIntentResponse,
)
from app.schemas.price import PriceForecastRequest, PriceForecastResponse
from app.schemas.trust import TrustReason, TrustScoreRequest, TrustScoreResponse
from app.services.model_registry import ModelNotTrainedError

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

DISTRICT_ZONES = {
    "durg": "plains", "raipur": "plains", "dhamtari": "plains", "bilaspur": "plains",
    "balod": "plains", "rajnandgaon": "plains", "janjgir": "plains", "janjgir-champa": "plains",
    "mahasamund": "plains", "raigarh": "plains", "mungeli": "plains",
    "bastar": "bastar", "kanker": "bastar", "kondagaon": "bastar",
    "surguja": "hills", "korba": "hills",
}

DISTRICT_ALIASES = [
    ("durg", "Durg", ["durg", "दुर्ग"]),
    ("raipur", "Raipur", ["raipur", "रायपुर"]),
    ("dhamtari", "Dhamtari", ["dhamtari", "धमतरी"]),
    ("bilaspur", "Bilaspur", ["bilaspur", "बिलासपुर"]),
    ("balod", "Balod", ["balod", "बालोद"]),
    ("rajnandgaon", "Rajnandgaon", ["rajnandgaon", "राजनांदगांव"]),
    ("janjgir", "Janjgir-Champa", ["janjgir", "जांजगीर"]),
    ("mahasamund", "Mahasamund", ["mahasamund", "महासमुंद"]),
    ("bastar", "Bastar", ["bastar", "बस्तर"]),
    ("kanker", "Kanker", ["kanker", "कांकेर"]),
    ("kondagaon", "Kondagaon", ["kondagaon", "कोंडागांव"]),
    ("surguja", "Surguja", ["surguja", "सरगुजा"]),
    ("korba", "Korba", ["korba", "कोरबा"]),
    ("raigarh", "Raigarh", ["raigarh", "रायगढ़"]),
]

INTENT_ROUTE_MAP: Dict[str, Tuple[str, Optional[str], str, List[str]]] = {
    "open_map": ("/map", None, "nav.home", ["नक्शा", "मानचित्र", "map", "naksha"]),
    "mandi_rates": ("/mandi", None, "nav.mandi", ["मंडी", "भाव", "mandi", "rate", "दाम"]),
    "schemes": ("/yojana", None, "nav.yojana", ["योजना", "सरकारी", "सब्सिडी", "scheme", "subsidy"]),
    "rent_machine": ("/rent", None, "nav.rent", ["ट्रैक्टर", "यंत्र", "मशीन", "किराया", "भाड़ा", "tractor", "rent", "rotavator"]),
    "disease_check": ("/ai", "disease", "ai.tab.disease", ["रोग", "पत्ता", "कीड़ा", "डॉक्टर", "disease", "leaf", "doctor"]),
    "crop_suggestion": ("/ai", "crop", "ai.tab.crop", ["फसल सुझाव", "फसल सलाह", "कौन सी फसल", "crop", "soil"]),
    "yield_estimate": ("/ai", "yield", "ai.tab.yield", ["उपज", "पैदावार", "yield", "harvest"]),
    "bookings": ("/bookings", None, "nav.bookings", ["बुकिंग", "किश्त", "किस्त", "booking", "installment"]),
    "kisan_bazaar": ("/kisan-bazaar", None, "nav.bazaar", ["किसान बाजार", "किसान बाज़ार", "खाद", "बीज", "यूरिया", "fertiliser", "urea", "bazaar"]),
    "weather": ("/mausam", None, "nav.weather", ["मौसम", "बारिश", "पानी", "weather", "rain", "mausam"]),
}

TRUST_FEATURE_LABELS: Dict[str, str] = {
    "on_time_payment_ratio": "On-time repayment history",
    "completed_bookings": "Completed marketplace rentals",
    "farmer_rating": "Owner / community rating",
    "land_size_acres": "Cultivated land holding",
    "installment_amount_inr": "Requested installment amount",
    "pending_plans": "Currently active pending plans",
    "past_overdue_count": "Prior overdue installment count",
    "season": "Seasonal cropping cycle",
}

_CACHE: Dict[str, Any] = {}


def _load_joblib_cached(model_dir: Path, folder: str, friendly_key: str) -> Any:
    path = (model_dir / folder / "model.joblib").resolve()
    if not path.is_file():
        raise ModelNotTrainedError(friendly_key)
    key = str(path)
    mtime = path.stat().st_mtime
    cached = _CACHE.get(key)
    if cached and cached[0] == mtime:
        return cached[1]
    obj = joblib.load(path)
    _CACHE[key] = (mtime, obj)
    return obj


def _load_json_cached(path: Path, friendly_key: str) -> Any:
    if not path.is_file():
        raise ModelNotTrainedError(friendly_key)
    key = str(path.resolve())
    mtime = path.stat().st_mtime
    cached = _CACHE.get(key)
    if cached and cached[0] == mtime:
        return cached[1]
    with path.open("r", encoding="utf-8") as fh:
        obj = json.load(fh)
    _CACHE[key] = (mtime, obj)
    return obj


def list_price_series(model_dir: Path) -> List[Dict[str, Any]]:
    bundle = _load_joblib_cached(model_dir, "price_forecast", "mandi_price_forecast")
    return [
        {
            "series_id": sid,
            "crop": data["spec"]["crop"],
            "district": data["spec"]["district"],
            "market": data["spec"]["market"],
            "last_date": data["last_date"],
            "last_price": data["last_price"],
        }
        for sid, data in bundle["series"].items()
    ]


def forecast_mandi_price(req: PriceForecastRequest, model_dir: Path) -> PriceForecastResponse:
    bundle = _load_joblib_cached(model_dir, "price_forecast", "mandi_price_forecast")
    series_map: Dict[str, Any] = bundle["series"]
    feature_cols: List[str] = bundle["feature_cols"]

    chosen_id = req.series_id
    if not chosen_id or chosen_id not in series_map:
        query = f"{req.crop or ''} {req.district or ''}".strip().lower()
        for sid, entry in series_map.items():
            sp = entry["spec"]
            if query and (sp["crop"].lower() in query or sp["district"].lower() in query or sp["market"].lower() in query):
                chosen_id = sid
                break
        if not chosen_id or chosen_id not in series_map:
            chosen_id = bundle.get("default_series_id", next(iter(series_map.keys())))

    entry = series_map[chosen_id]
    spec = entry["spec"]
    model = entry["model"]
    resid_std = float(entry["residual_std_inr"])
    buf = list(entry["tail_prices"])
    last_dt = datetime.strptime(entry["last_date"], "%Y-%m-%d")

    forecast_pts = []
    for step in range(1, req.horizon_days + 1):
        dt = last_dt + timedelta(days=step)
        arr = np.array(buf[-35:], dtype=float)
        lag1, lag2, lag3 = buf[-1], buf[-2], buf[-3]
        lag8, lag15 = buf[-8], buf[-15]
        ma7 = float(np.mean(arr[-7:]))
        ma30 = float(np.mean(arr[-30:]))
        row = {
            "diff_1": (lag1 - lag2) / max(lag2, 1.0),
            "diff_2": (lag1 - lag3) / max(lag3, 1.0),
            "diff_7": (lag1 - lag8) / max(lag8, 1.0),
            "diff_14": (lag1 - lag15) / max(lag15, 1.0),
            "rel_ma7": (lag1 - ma7) / max(ma7, 1.0),
            "rel_ma30": (lag1 - ma30) / max(ma30, 1.0),
            "roll_std_7": float(np.std(arr[-7:], ddof=0) / max(ma7, 1.0)),
            "roll_std_30": float(np.std(arr[-30:], ddof=0) / max(ma30, 1.0)),
            "dow_sin": float(np.sin(2 * np.pi * dt.weekday() / 7.0)),
            "dow_cos": float(np.cos(2 * np.pi * dt.weekday() / 7.0)),
            "month_sin": float(np.sin(2 * np.pi * dt.month / 12.0)),
            "month_cos": float(np.cos(2 * np.pi * dt.month / 12.0)),
        }
        x_df = pd.DataFrame([row], columns=feature_cols)
        ret = float(np.clip(model.predict(x_df)[0], -0.06, 0.06))
        yhat = float(np.clip(lag1 * (1.0 + ret), 100.0, 60000.0))
        buf.append(yhat)
        band = max(25.0, resid_std * np.sqrt(step / 14.0) * 1.28)
        forecast_pts.append(
            {
                "date": dt.strftime("%Y-%m-%d"),
                "predicted_price": round(yhat, 1),
                "lower_bound": round(max(100.0, yhat - band), 1),
                "upper_bound": round(yhat + band, 1),
            }
        )

    seasonal_pts = [
        {
            "month": m["month"],
            "month_label": MONTH_NAMES[m["month"] - 1],
            "median_price": m["median_price"],
            "p25_price": m["p25_price"],
            "p75_price": m["p75_price"],
            "samples": m["samples"],
        }
        for m in entry["monthly_seasonal_outlook"]
    ]

    return PriceForecastResponse(
        series_id=chosen_id,
        crop=spec["crop"],
        district=spec["district"],
        market=spec["market"],
        horizon_days=req.horizon_days,
        last_observed_date=entry["last_date"],
        last_observed_price=float(entry["last_price"]),
        history=entry["history_tail"][-60:],
        forecast=forecast_pts,
        seasonal_outlook=seasonal_pts,
        seasonal_outlook_note=(
            "4-5 month view is a historical Seasonal Outlook (monthly p25–p75 range across Agmarknet archive), "
            "not a precise point forecast."
        ),
        dataset_coverage=entry["audit"],
        model_comparison=entry["comparison"],
        model_version=bundle.get("model_version", "price-ts-v1.0.0"),
        disclaimer="Indicative forecast, not financial advice",
    )


def score_installment_trust(req: TrustScoreRequest, model_dir: Path) -> TrustScoreResponse:
    bundle = _load_joblib_cached(model_dir, "trust_score", "installment_trust_score")
    pipe = bundle["pipeline"]
    row = pd.DataFrame(
        [
            {
                "on_time_payment_ratio": req.on_time_payment_ratio,
                "completed_bookings": req.completed_bookings,
                "farmer_rating": req.farmer_rating,
                "land_size_acres": req.land_size_acres,
                "season": req.season,
                "installment_amount_inr": req.installment_amount_inr,
                "pending_plans": req.pending_plans,
                "past_overdue_count": req.past_overdue_count,
            }
        ]
    )
    risk_prob = float(pipe.predict_proba(row)[0][1])
    trust_score = int(np.clip(round((1.0 - risk_prob) * 100.0), 10, 99))
    if risk_prob < 0.25:
        band = "Low Risk"
    elif risk_prob < 0.55:
        band = "Moderate Risk"
    else:
        band = "Elevated Review"

    # Compute plain-language SHAP-aligned reasons from standardized feature contributions
    exp = bundle["logreg_explainer"]
    num_feats = exp["num_features"]
    means = exp["num_means"]
    scales = exp["num_scales"]
    fnames = exp["feature_names"]
    coefs = exp["coefs"]

    contributions: List[Tuple[str, float]] = []
    for idx, fname in enumerate(num_feats):
        z = (getattr(req, fname) - means[idx]) / max(scales[idx], 1e-6)
        contrib = float(z * coefs[idx])
        contributions.append((fname, contrib))

    # Season contribution
    season_key = f"cat__season_{req.season}"
    if season_key in fnames:
        s_idx = fnames.index(season_key)
        contributions.append(("season", float(coefs[s_idx])))

    contributions.sort(key=lambda kv: abs(kv[1]), reverse=True)
    reasons: List[TrustReason] = []
    for feat, val in contributions[:4]:
        helps = val < 0  # Negative log-odds = lower default risk = helps trust score
        label = TRUST_FEATURE_LABELS.get(feat, feat)
        raw_val = getattr(req, feat)
        if feat == "on_time_payment_ratio":
            desc = f"{round(raw_val * 100)}% on-time installments {'supports reliability' if helps else 'pulls score down'}."
        elif feat == "completed_bookings":
            desc = f"{raw_val} completed rentals {'shows steady platform track record' if helps else 'provides limited history'}."
        elif feat == "past_overdue_count":
            desc = (
                "Zero past overdues strengthens score."
                if raw_val == 0
                else f"{raw_val} past overdue notice(s) increases caution."
            )
        elif feat == "pending_plans":
            desc = f"{raw_val} / 3 active pending plans currently open."
        elif feat == "installment_amount_inr":
            desc = f"Installment value ₹{int(raw_val):,} {'is within low-risk ticket range' if helps else 'raises repayment exposure'}."
        else:
            desc = f"{label}: {raw_val} ({'positive signal' if helps else 'risk factor'})."
        reasons.append(
            TrustReason(
                feature=feat,
                label=label,
                direction="helps" if helps else "risk",
                impact=round(abs(val), 3),
                explanation=desc,
            )
        )

    hard_blocked = req.pending_plans >= 3
    if hard_blocked:
        hard_msg = "Blocked by existing rule: farmer already has 3 active pending installment plans (max 3 allowed)."
    elif band == "Elevated Review":
        hard_msg = "Within the max-3 pending rule. Synthetic signal only — do NOT auto-block; offer higher down-payment option or manual review."
    else:
        hard_msg = "Within the max-3 pending rule. Installments eligible (advisory signal supports standard approval)."

    down_pct = 20 if trust_score >= 80 else 30 if trust_score >= 65 else 40
    return TrustScoreResponse(
        is_synthetic=True,
        decision_support_only=True,
        trust_score=trust_score,
        default_risk_probability=round(risk_prob, 4),
        risk_band=band,
        hard_rule_max_pending=3,
        hard_rule_blocked=hard_blocked,
        hard_rule_message=hard_msg,
        top_reasons=reasons,
        recommended_down_percent=down_pct,
        model_version=bundle.get("model_version", "trust-synth-v1.0.0"),
        disclaimer="SYNTHETIC DECISION-SUPPORT SIGNAL ONLY — never used as the sole reason to block a farmer.",
    )


def get_seasonal_demand_outlook(district: str, month: Optional[str], model_dir: Path) -> DemandOutlookResponse:
    matrix = _load_json_cached(model_dir / "machine_demand" / "demand_matrix.json", "seasonal_machine_demand")
    d_key = (district or "durg").strip().lower()
    zone = DISTRICT_ZONES.get(d_key, "plains")
    chosen_month = month if month in MONTH_NAMES else MONTH_NAMES[datetime.now().month - 1]

    items: List[DemandOutlookItem] = []
    for mtype, info in matrix.items():
        base_score = int(info["monthly_scores"].get(chosen_month, 50))
        mult = float(info.get("zone_multipliers", {}).get(zone, 1.0))
        adj = int(np.clip(round(base_score * mult), 5, 100))
        level = "High" if adj >= 75 else "Medium" if adj >= 45 else "Low"
        items.append(
            DemandOutlookItem(
                machine_type=mtype,
                expected_level=level,
                demand_index=adj,
                reason=info["reason"],
            )
        )
    items.sort(key=lambda x: x.demand_index, reverse=True)
    return DemandOutlookResponse(
        status="SEASONAL_BASELINE",
        ml_accuracy_claimed=False,
        is_synthetic_reference=True,
        district=district or "Durg",
        zone=zone,
        month=chosen_month,
        insufficient_data_note=(
            "Insufficient historical booking volume in app DB (only demo sample rows). "
            "Using Chhattisgarh agronomic calendar seasonal baseline — no ML accuracy claimed."
        ),
        items=items,
    )


def _extract_district(text: str) -> Tuple[Optional[str], Optional[str]]:
    q = text.lower()
    for d_id, d_name, aliases in DISTRICT_ALIASES:
        if any(a in q for a in aliases):
            return d_id, d_name
    return None, None


def _keyword_fallback_intent(text: str) -> str:
    q = text.lower()
    for intent, (_route, _tab, _lbl, keys) in INTENT_ROUTE_MAP.items():
        if any(k in q for k in keys):
            return intent
    return "rent_machine"


def classify_voice_intent(text: str, model_dir: Path) -> VoiceIntentResponse:
    d_id, d_name = _extract_district(text)
    used_fallback = False
    model_version = "keyword-fallback"

    try:
        bundle = _load_joblib_cached(model_dir, "voice_intent", "voice_intent_classifier")
        pipe = bundle["pipeline"]
        model_version = bundle.get("model_version", "voice-nlp-v1.0.0")
        probs = pipe.predict_proba([text.strip()])[0]
        classes = list(pipe.classes_)
        best_idx = int(np.argmax(probs))
        conf = float(probs[best_idx])
        intent = str(classes[best_idx])
        if conf < 0.28:
            intent = _keyword_fallback_intent(text)
            used_fallback = True
    except ModelNotTrainedError:
        intent = _keyword_fallback_intent(text)
        conf = 0.5
        used_fallback = True

    route, search_tab, label_key, _ = INTENT_ROUTE_MAP.get(intent, ("/rent", None, "nav.rent", []))
    return VoiceIntentResponse(
        intent=intent,
        confidence=round(conf, 4),
        used_fallback=used_fallback,
        route=route,
        search_tab=search_tab,
        label_key=label_key,
        detected_district_id=d_id,
        detected_district_name=d_name,
        model_version=model_version,
    )


def audit_listing_anomalies(req: AnomalyAuditRequest, model_dir: Path) -> AnomalyAuditResponse:
    bundle = _load_joblib_cached(model_dir, "listing_anomaly", "listing_anomaly_detector")
    scaler = bundle["scaler"]
    iso = bundle["isolation_forest"]
    type_stats = bundle["type_stats"]
    bounds = bundle["global_bounds"]

    rc_counts: Dict[str, int] = {}
    for item in req.listings:
        if item.regNumber:
            norm = "".join(ch for ch in item.regNumber.upper() if ch.isalnum())
            if norm:
                rc_counts[norm] = rc_counts.get(norm, 0) + 1

    flagged: List[FlaggedListing] = []
    for item in req.listings:
        reasons: List[str] = []
        norm_rc = "".join(ch for ch in (item.regNumber or "").upper() if ch.isalnum())
        if norm_rc and rc_counts.get(norm_rc, 0) > 1:
            reasons.append(f"Duplicate RC / registration number ({item.regNumber})")

        if item.priceHour <= 0 or item.priceAcre <= 0:
            reasons.append("Zero or missing hourly/per-acre rate")
        if item.year < 1995:
            reasons.append(f"Unusually old manufacturing year ({item.year})")

        tstat = type_stats.get(item.type)
        if tstat:
            if item.priceHour > tstat["median_hour"] * 2.0 or item.priceHour < tstat["median_hour"] * 0.4:
                reasons.append(
                    f"Hourly rate ₹{int(item.priceHour)} deviates sharply from {item.type} catalog median ₹{int(tstat['median_hour'])}"
                )
            if item.priceAcre > tstat["median_acre"] * 2.0 or item.priceAcre < tstat["median_acre"] * 0.4:
                reasons.append(
                    f"Per-acre rate ₹{int(item.priceAcre)} deviates sharply from {item.type} catalog median ₹{int(tstat['median_acre'])}"
                )
        else:
            if item.priceHour > bounds["hour_high"] or item.priceHour < bounds["hour_low"]:
                reasons.append(f"Hourly rate ₹{int(item.priceHour)} outside catalog IQR range")

        vec = np.array([[item.priceHour, item.priceAcre, item.hp, item.deposit]], dtype=float)
        score = float(iso.decision_function(scaler.transform(vec))[0])
        is_iso_outlier = int(iso.predict(scaler.transform(vec))[0]) == -1
        if is_iso_outlier and not reasons:
            reasons.append(f"Isolation Forest multi-feature outlier (score {score:.3f})")

        if reasons:
            sev = "high" if any("Duplicate RC" in r or "Zero" in r or "sharply" in r for r in reasons) else "medium"
            flagged.append(
                FlaggedListing(
                    id=item.id,
                    name=item.name,
                    type=item.type,
                    regNumber=item.regNumber,
                    anomaly_score=round(score, 4),
                    severity=sev,
                    reasons=reasons,
                )
            )

    return AnomalyAuditResponse(
        scanned_count=len(req.listings),
        flagged_count=len(flagged),
        flagged_items=flagged,
        model_version=bundle.get("model_version", "anomaly-if-v1.0.0"),
        note="Anomaly detection flags require manual admin KYC verification before taking any listing action.",
    )


def suggest_owner_rent_price(req: RentPriceSuggestRequest, model_dir: Path) -> RentPriceSuggestResponse:
    bundle = _load_joblib_cached(model_dir, "rent_price_suggestion", "machine_rent_price_suggestion")
    pipe = bundle["pipeline"]
    mae_h = float(bundle["mae_hour_inr"])
    mae_a = float(bundle["mae_acre_inr"])

    season_default_month = {"Kharif": "Jul", "Rabi": "Nov", "Zaid": "Apr"}.get(req.season, "Jul")
    try:
        demand_res = get_seasonal_demand_outlook(req.district, season_default_month, model_dir)
        match = next((i for i in demand_res.items if i.machine_type.lower() == req.machine_type.lower()), None)
        demand_idx = float(match.demand_index if match else 65.0)
    except ModelNotTrainedError:
        demand_idx = 65.0

    row = pd.DataFrame(
        [
            {
                "hp": float(req.hp),
                "demand_index": demand_idx,
                "operator": int(req.operator),
                "fuel_included": int(req.fuel_included),
                "machine_type": req.machine_type,
                "district": req.district,
                "season": req.season,
            }
        ]
    )
    pred = pipe.predict(row)[0]
    ph = max(150, int(round(pred[0] / 10.0) * 10))
    pa = max(300, int(round(pred[1] / 10.0) * 10))
    mh = int(round(mae_h))
    ma = int(round(mae_a))

    return RentPriceSuggestResponse(
        is_synthetic_augmented=True,
        machine_type=req.machine_type,
        district=req.district,
        season=req.season,
        demand_index_used=demand_idx,
        suggested_price_hour=ph,
        hour_error_margin=mh,
        hour_range=[max(100, ph - mh), ph + mh],
        suggested_price_acre=pa,
        acre_error_margin=ma,
        acre_range=[max(200, pa - ma), pa + ma],
        model_version=bundle.get("model_version", "rent-price-synth-v1.0.0"),
        disclaimer=(
            f"Advisory range based on 16 real catalog listings + 480 SYNTHETIC district/season scenarios "
            f"(Model test error band: ±₹{mh}/hr, ±₹{ma}/acre)."
        ),
    )
