"""Server-side assistant tools & Gemini function declarations grounded in live APIs and Chhattisgarh data."""

from __future__ import annotations

import json
import math
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

from app.schemas.crop import CropRecommendRequest
from app.services.crop_service import recommend_crop
from app.services.mausam_service import build_mausam_advisor_response
from app.services.model_registry import ModelRegistry

REPO_ROOT = Path(__file__).resolve().parents[3]
SRC_DATA_DIR = REPO_ROOT / "src" / "data"


def _load_src_json(filename: str, default: Any) -> Any:
    path = SRC_DATA_DIR / filename
    if not path.is_file():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


# Gemini `tools` declaration list
GEMINI_TOOL_DECLARATIONS: List[Dict[str, Any]] = [
    {
        "name": "get_weather",
        "description": "Get current weather, rainfall, IMD category, active alerts, and top farm advisories for a Chhattisgarh district.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "district": {"type": "STRING", "description": "Chhattisgarh district id or name, e.g. durg, raipur, bastar, bilaspur"},
            },
            "required": ["district"],
        },
    },
    {
        "name": "get_mandi_price",
        "description": "Get Chhattisgarh local mandi rates vs CACP MSP and trend for crops like paddy, dhan, wheat, gram, kodo, ragi, maize, lakhdi, or forest produce.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "crop": {"type": "STRING", "description": "Crop name or keyword, e.g. paddy, dhan, wheat, kodo, ragi, gram, mahua"},
                "district": {"type": "STRING", "description": "Optional Chhattisgarh district name"},
            },
            "required": ["crop"],
        },
    },
    {
        "name": "search_machines",
        "description": "Search real farm machinery available to rent in Kisan Sangwari by type, district, max price, or installment eligibility.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "machine_type": {"type": "STRING", "description": "e.g. Tractor, Rotavator, Paddy Transplanter, Combine Harvester, Sprayer, Drone, Seed Drill"},
                "district": {"type": "STRING", "description": "Optional Chhattisgarh district slug like durg, raipur, balod"},
                "max_price_hour": {"type": "NUMBER", "description": "Optional max hourly price in INR"},
                "installments_only": {"type": "BOOLEAN", "description": "Filter for installment-enabled machines"},
            },
        },
    },
    {
        "name": "estimate_rent_cost",
        "description": "Estimate total rental cost breakdown and installment plan preview WITHOUT creating any booking or payment.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "machine_id_or_name": {"type": "STRING", "description": "Machine ID or partial name, or machine type"},
                "acres": {"type": "NUMBER", "description": "Number of acres (default 2)"},
                "hours": {"type": "NUMBER", "description": "Optional hours instead of acres"},
                "installments_count": {"type": "INTEGER", "description": "2, 3, or 4 installments"},
            },
        },
    },
    {
        "name": "recommend_crop_ml",
        "description": "Call the real trained Random Forest Crop Recommendation ML model using soil NPK, pH, temperature, humidity, and seasonal rainfall.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "N": {"type": "NUMBER", "description": "Nitrogen kg/ha (default 85)"},
                "P": {"type": "NUMBER", "description": "Phosphorus kg/ha (default 45)"},
                "K": {"type": "NUMBER", "description": "Potassium kg/ha (default 40)"},
                "temperature": {"type": "NUMBER", "description": "Celsius (default 27)"},
                "humidity": {"type": "NUMBER", "description": "Relative humidity % (default 78)"},
                "ph": {"type": "NUMBER", "description": "Soil pH (default 6.5)"},
                "rainfall": {"type": "NUMBER", "description": "Seasonal rainfall mm (default 210)"},
            },
        },
    },
    {
        "name": "check_scheme_eligibility",
        "description": "Check Chhattisgarh government agriculture scheme details and eligibility (SMAM machinery subsidy, Krishak Unnati, Bihan SHG, PM-KUSUM solar pump).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "topic": {"type": "STRING", "description": "Keyword like subsidy, tractor, paddy, women, shg, solar, pump, insurance"},
                "is_woman_shg": {"type": "BOOLEAN", "description": "Whether farmer is in a Women SHG"},
                "has_pacs_reg": {"type": "BOOLEAN", "description": "Whether registered with PACS paddy procurement"},
            },
        },
    },
    {
        "name": "get_my_bookings",
        "description": "Check the logged-in user's active/upcoming/completed rental bookings. Requires user login.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "get_my_installments",
        "description": "Check the logged-in user's pending installment plans (max 3 rule). Requires user login.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "open_page",
        "description": "Provide a direct clickable shortcut card to a Kisan Sangwari page with optional filters.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "page": {"type": "STRING", "description": "One of: rent, mausam, mandi, yojana, ai, bookings, kisan-bazaar, fasal-doctor"},
                "district": {"type": "STRING", "description": "Optional district slug"},
                "machine_type": {"type": "STRING", "description": "Optional machine type filter for rent"},
                "tab": {"type": "STRING", "description": "Optional tab for /ai (crop, disease, yield, equipment, performance, history)"},
            },
            "required": ["page"],
        },
    },
]


async def execute_tool(
    name: str,
    args: Dict[str, Any],
    *,
    registry: Optional[ModelRegistry],
    user_context: Dict[str, Any],
) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """Execute one server-side tool and return (model_data_json, rich_ui_card_dict)."""
    args = args or {}
    default_dist = str(user_context.get("district") or "durg").lower()
    is_auth = bool(user_context.get("is_authenticated"))

    if name == "get_weather":
        dist = str(args.get("district") or default_dist).strip().lower()
        res = await build_mausam_advisor_response(district_id=dist, days=5)
        today = res.daily[0] if res.daily else None
        card = {
            "type": "weather",
            "district": res.district.name,
            "district_hi": res.district.hi,
            "temp_c": res.current.temp_c,
            "condition": res.current.condition_label,
            "humidity_pct": res.current.humidity_pct,
            "wind_kmh": res.current.wind_speed_kmh,
            "today_rain_mm": today.precip_sum_mm if today else 0.0,
            "imd_label": today.imd_category.label_en if today else "Dry",
            "alert": res.alert.title if res.alert else None,
            "top_advisories": [{"title": a.title, "status": a.status, "headline": a.headline} for a in res.advisories[:3]],
            "route": "/mausam",
        }
        return card, card

    if name == "get_mandi_price":
        mandi = _load_src_json("mandi.json", {"crops": [], "forestProduce": [], "metadata": {}})
        q = str(args.get("crop") or "").strip().lower()
        items = list(mandi.get("crops") or []) + list(mandi.get("forestProduce") or [])
        alias_map = {
            "paddy": "dhan", "rice": "dhan", "धान": "dhan",
            "wheat": "wheat", "गेहूं": "wheat", "गेहूँ": "wheat",
            "gram": "gram", "chana": "gram", "चना": "gram",
            "millet": "kodo", "ragi": "ragi", "कोदो": "kodo", "मड़िया": "ragi",
            "mahua": "mahua", "महुआ": "mahua",
        }
        norm_q = alias_map.get(q, q)
        matches = [
            it for it in items
            if not norm_q or norm_q in f"{it.get('crop','')} {it.get('hi','')} {it.get('cg','')} {it.get('id','')}".lower()
        ]
        if not matches:
            matches = items[:3]
        top_items = [
            {
                "name": m.get("crop"),
                "hi": m.get("hi"),
                "local_inr": m.get("local"),
                "msp_inr": m.get("msp"),
                "msp_season": m.get("mspSeason") or m.get("mspNote"),
                "trend_pct": m.get("trend", 0),
            }
            for m in matches[:4]
        ]
        card = {
            "type": "mandi_price",
            "district": args.get("district") or default_dist.title(),
            "as_of": (mandi.get("metadata") or {}).get("asOf", "2026-12-05"),
            "source": (mandi.get("metadata") or {}).get("mspSource", "CACP / Sample Local Mandi"),
            "items": top_items,
            "route": "/mandi",
        }
        return card, card

    if name == "search_machines":
        machines = _load_src_json("machines.json", [])
        mtype = str(args.get("machine_type") or "").strip().lower()
        dist = str(args.get("district") or "").strip().lower()
        max_p = args.get("max_price_hour")
        inst_only = bool(args.get("installments_only", False))

        # Hindi aliases for machine searches
        type_aliases = {
            "ट्रैक्टर": "tractor", "रोटावेटर": "rotavator", "रोपा": "transplanter",
            "हार्वेस्टर": "harvester", "स्प्रेयर": "sprayer", "ड्रोन": "drone", "थ्रेशर": "thresher",
        }
        mtype = type_aliases.get(mtype, mtype)

        filtered = []
        for m in machines:
            if mtype and mtype not in f"{m.get('type','')} {m.get('name','')}".lower():
                continue
            if dist and dist != "all" and m.get("district", "").lower() != dist:
                continue
            if max_p is not None and float(m.get("priceHour", 99999)) > float(max_p):
                continue
            if inst_only and not m.get("installments"):
                continue
            filtered.append(m)

        # Fallback without strict district if 0 found in that specific district
        relaxed_note = None
        if not filtered and dist:
            for m in machines:
                if not mtype or mtype in f"{m.get('type','')} {m.get('name','')}".lower():
                    filtered.append(m)
            if filtered:
                relaxed_note = f"No exact match inside {dist}; showing nearest Chhattisgarh listings."

        top3 = filtered[:3]
        card = {
            "type": "machines",
            "total_found": len(filtered),
            "relaxed_note": relaxed_note,
            "items": [
                {
                    "id": m["id"],
                    "name": m["name"],
                    "hi": m.get("hi"),
                    "machine_type": m["type"],
                    "district": m.get("districtName") or m.get("district"),
                    "village": m.get("village"),
                    "price_hour": m.get("priceHour"),
                    "price_acre": m.get("priceAcre"),
                    "rating": m.get("rating"),
                    "installments": bool(m.get("installments")),
                    "rent_url": f"/rent/{m['id']}",
                    "book_url": f"/book/{m['id']}",
                }
                for m in top3
            ],
            "browse_url": f"/rent?district={quote(dist or default_dist)}" + (f"&type={quote(top3[0]['type'])}" if mtype and top3 else ""),
        }
        return card, card

    if name == "estimate_rent_cost":
        machines = _load_src_json("machines.json", [])
        target_q = str(args.get("machine_id_or_name") or "").strip().lower()
        picked = None
        for m in machines:
            if target_q and (target_q == m["id"].lower() or target_q in f"{m['name']} {m['type']}".lower()):
                picked = m
                break
        if not picked and machines:
            picked = machines[0]
        if not picked:
            return {"error": "No catalog machine available"}, None

        acres = float(args.get("acres") or 0)
        hours = float(args.get("hours") or 0)
        use_acres = acres > 0 or hours <= 0
        qty = acres if acres > 0 else (hours if hours > 0 else 2.0)
        unit_rate = float(picked.get("priceAcre", 1500) if use_acres else picked.get("priceHour", 600))
        base = round(qty * unit_rate)
        operator = round(qty * (150 if use_acres else 80)) if picked.get("operator", True) else 0
        fuel = 0 if picked.get("fuelIncluded") else round(base * 0.12)
        fee = round(base * 0.03)
        total = base + operator + fuel + fee
        trust = int(user_context.get("trust", 75))
        down_pct = 20 if trust >= 80 else 30 if trust >= 65 else 40
        down_inr = round(total * down_pct / 100)
        n_inst = max(2, min(4, int(args.get("installments_count") or 3)))
        per_inst = math.floor(max(0, total - down_inr) / n_inst)

        card = {
            "type": "rent_estimate",
            "machine_id": picked["id"],
            "machine_name": picked["name"],
            "quantity_label": f"{qty:g} {'acres' if use_acres else 'hours'}",
            "base_inr": base,
            "operator_inr": operator,
            "fuel_inr": fuel,
            "platform_fee_inr": fee,
            "total_inr": total,
            "deposit_inr": picked.get("deposit", 1000),
            "installments_eligible": bool(picked.get("installments")),
            "down_percent": down_pct,
            "down_inr": down_inr,
            "installment_count": n_inst,
            "per_installment_inr": per_inst,
            "confirmation_required": True,
            "book_url": f"/book/{picked['id']}",
        }
        return card, card

    if name == "recommend_crop_ml":
        if registry is None or not registry.get("crop_recommendation").trained:
            res_obj = {"type": "crop_recommendation", "status": "NOT_TRAINED", "message": "Crop Recommendation model is NOT TRAINED yet."}
            return res_obj, res_obj
        req = CropRecommendRequest(
            N=float(args.get("N", 85)),
            P=float(args.get("P", 45)),
            K=float(args.get("K", 40)),
            temperature=float(args.get("temperature", 27)),
            humidity=float(args.get("humidity", 78)),
            ph=float(args.get("ph", 6.5)),
            rainfall=float(args.get("rainfall", 210)),
        )
        out = recommend_crop(registry, req)
        card = {
            "type": "crop_recommendation",
            "status": "OK",
            "model_version": out.model_version,
            "inputs": req.model_dump(),
            "recommendations": [
                {"crop": r.crop, "probability_pct": round(r.probability * 100, 1)}
                for r in out.top_3_recommendations
            ],
            "explanation": out.explanation_summary,
            "route": "/ai?tab=crop",
        }
        return card, card

    if name == "check_scheme_eligibility":
        schemes = _load_src_json("schemes.json", [])
        topic = str(args.get("topic") or "").strip().lower()
        matches = []
        for s in schemes:
            hay = f"{s.get('id','')} {s.get('name','')} {s.get('hi','')} {s.get('summary','')} {' '.join(s.get('tags',[]))}".lower()
            if not topic or topic in hay:
                matches.append(s)
        if not matches:
            matches = schemes[:3]
        card = {
            "type": "schemes",
            "items": [
                {
                    "id": s["id"],
                    "name": s["name"],
                    "hi": s.get("hi"),
                    "benefit": s.get("benefit"),
                    "eligibility": (s.get("eligibility") or [])[:3],
                    "docs": (s.get("docs") or [])[:3],
                    "official_url": s.get("source"),
                }
                for s in matches[:3]
            ],
            "route": "/yojana",
        }
        return card, card

    if name in ("get_my_bookings", "get_my_installments"):
        if not is_auth:
            card = {
                "type": "auth_required",
                "tool": name,
                "message": "Personal bookings and installment schedules require signing in first.",
                "login_url": "/login",
            }
            return card, card
        if name == "get_my_bookings":
            bookings = list(user_context.get("bookings") or [])
            card = {
                "type": "bookings",
                "count": len(bookings),
                "items": bookings[:4],
                "route": "/bookings",
            }
            return card, card
        plans = list(user_context.get("installments") or [])
        active_plans = [p for p in plans if p.get("status", "active") != "completed"]
        card = {
            "type": "installments",
            "active_count": len(active_plans),
            "max_pending_allowed": 3,
            "items": plans[:4],
            "route": "/bookings",
        }
        return card, card

    if name == "open_page":
        page = str(args.get("page") or "rent").strip("/").lower()
        route_map = {
            "rent": "/rent",
            "mausam": "/mausam",
            "mandi": "/mandi",
            "yojana": "/yojana",
            "ai": "/ai",
            "bookings": "/bookings",
            "kisan-bazaar": "/kisan-bazaar",
            "fasal-doctor": "/fasal-doctor",
        }
        base = route_map.get(page, "/rent")
        qs = []
        if args.get("district") and page in ("rent", "mausam"):
            qs.append(f"district={quote(str(args['district']))}")
        if args.get("machine_type") and page == "rent":
            qs.append(f"type={quote(str(args['machine_type']))}")
        if args.get("tab") and page == "ai":
            qs.append(f"tab={quote(str(args['tab']))}")
        url = f"{base}?{'&'.join(qs)}" if qs else base
        card = {
            "type": "navigation",
            "page": page,
            "label": f"Open {page.replace('-', ' ').title()}",
            "route": url,
        }
        return card, card

    return {"error": f"Unknown tool {name}"}, None


def infer_fallback_tool_calls(message: str, district: str) -> List[Tuple[str, Dict[str, Any]]]:
    """Deterministic tool planner when Gemini function-calling isn't invoked or API key is absent."""
    q = message.lower()
    calls: List[Tuple[str, Dict[str, Any]]] = []

    if any(k in q for k in ("weather", "rain", "mausam", "forecast", "मौसम", "बारिश", "पानी", "हवा")):
        calls.append(("get_weather", {"district": district}))
    if any(k in q for k in ("mandi", "msp", "price", "rate", "भाव", "मंडी", "दाम", "dhan", "paddy", "kodo", "ragi")):
        crop_kw = "dhan" if ("धान" in q or "paddy" in q or "dhan" in q) else "kodo" if ("kodo" in q or "कोदो" in q) else "ragi" if ("ragi" in q or "मड़िया" in q) else "wheat" if ("wheat" in q or "गेहूं" in q) else ""
        calls.append(("get_mandi_price", {"crop": crop_kw, "district": district}))
    if any(k in q for k in ("rent cost", "estimate cost", "कितना किराया", "खर्च अनुमान", "installment breakdown", "calculate rent")):
        calls.append(("estimate_rent_cost", {"machine_id_or_name": "tractor", "acres": 3, "installments_count": 3}))
    elif any(k in q for k in ("tractor", "rotavator", "transplanter", "harvester", "sprayer", "drone", "rent machine", "machine", "ट्रैक्टर", "मशीन", "यंत्र", "किराया")):
        mtype = ""
        for cand in ("tractor", "rotavator", "transplanter", "harvester", "sprayer", "drone", "thresher", "ट्रैक्टर", "रोटावेटर", "रोपा", "हार्वेस्टर", "स्प्रेयर"):
            if cand in q:
                mtype = cand
                break
        calls.append(("search_machines", {"machine_type": mtype, "district": district}))
    if any(k in q for k in ("recommend crop", "crop suggestion", "which crop", "कौन सी फसल", "फसल सुझाव", "फसल सलाह", "npk")):
        calls.append(("recommend_crop_ml", {"N": 85, "P": 45, "K": 40, "temperature": 27, "humidity": 78, "ph": 6.5, "rainfall": 210}))
    if any(k in q for k in ("scheme", "subsidy", "smam", "bihan", "krishak", "kusum", "pm-kisan", "योजना", "सब्सिडी", "अनुदान")):
        topic = "smam" if "smam" in q else "bihan" if ("bihan" in q or "women" in q) else "solar" if ("solar" in q or "kusum" in q) else "paddy" if "krishak" in q else ""
        calls.append(("check_scheme_eligibility", {"topic": topic}))
    if any(k in q for k in ("my booking", "my rentals", "मेरी बुकिंग", "बुकिंग दिखाओ")):
        calls.append(("get_my_bookings", {}))
    if any(k in q for k in ("my installment", "pending installment", "मेरी किस्त", "किस्त स्थिति")):
        calls.append(("get_my_installments", {}))

    return calls[:2]
