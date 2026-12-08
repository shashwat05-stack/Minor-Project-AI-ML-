"""Transparent Rule-Based Equipment Recommendation & Rent-vs-Buy Scoring Service.

NOTE: This module implements a deterministic, transparent rule-based scoring algorithm
("rule-based scoring, not a trained model") grounded in real catalog machines from
`src/lib/machineSeed.js` and the exact pricing formula from `src/lib/installments.js`.
"""

from functools import lru_cache
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.schemas.equipment import (
    EquipmentRecommendationItem,
    EquipmentRecommendRequest,
    EquipmentRecommendResponse,
    InstallmentEligibility,
    RentalCostEstimate,
    RentVsBuyComparison,
    ScoreBreakdown,
)
from app.services.equipment_catalog import load_base_machines

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
RULES_PATH = DATA_DIR / "equipment_rules.json"
PURCHASE_PRICES_PATH = DATA_DIR / "equipment_purchase_prices.json"

MIN_INSTALLMENT_TOTAL = 1000
MAX_PENDING_PLANS = 3

CROP_CATALOG_ALIASES = {
    "rice": "Paddy",
    "paddy": "Paddy",
    "dhan": "Paddy",
    "wheat": "Wheat",
    "gehun": "Wheat",
    "maize": "Maize",
    "corn": "Maize",
    "gram": "Pulses",
    "chickpea": "Pulses",
    "chana": "Pulses",
    "arhar/tur": "Pulses",
    "arhar": "Pulses",
    "urad": "Pulses",
    "moong": "Pulses",
    "pulses": "Pulses",
    "soyabean": "Pulses",
    "soybean": "Pulses",
    "ragi": "Millet",
    "kodo": "Millet",
    "millet": "Millet",
    "millets": "Millet",
    "small millets": "Millet",
    "potato": "Vegetables",
    "onion": "Vegetables",
    "tomato": "Vegetables",
    "vegetables": "Vegetables",
}


@lru_cache
def load_equipment_rules() -> Dict[str, Any]:
    if not RULES_PATH.is_file():
        raise FileNotFoundError(f"Equipment rules file missing: {RULES_PATH}")
    return json.loads(RULES_PATH.read_text(encoding="utf-8"))


@lru_cache
def load_purchase_prices() -> Dict[str, Any]:
    if not PURCHASE_PRICES_PATH.is_file():
        raise FileNotFoundError(f"Equipment purchase price reference file missing: {PURCHASE_PRICES_PATH}")
    return json.loads(PURCHASE_PRICES_PATH.read_text(encoding="utf-8"))


def _resolve_operation(raw_op: str, rules: Dict[str, Any]) -> Tuple[str, Dict[str, Any]]:
    norm = raw_op.strip().lower()
    ops = rules.get("operations", {})
    if norm in ops:
        return norm, ops[norm]
    for op_key, op_cfg in ops.items():
        if norm in [a.lower() for a in op_cfg.get("aliases", [])]:
            return op_key, op_cfg
    raise ValueError(
        f"Unknown operation '{raw_op}'. Supported operations: {', '.join(ops.keys())}."
    )


def _norm_crop(raw_crop: str) -> str:
    key = raw_crop.strip().lower()
    return CROP_CATALOG_ALIASES.get(key, raw_crop.strip().title())


def _resolve_target_types(
    op_cfg: Dict[str, Any], crop_norm: str, season: str
) -> Tuple[List[str], List[str]]:
    overrides = op_cfg.get("crop_overrides", {})
    season_norm = season.strip().title()
    crop_block = None
    for k, v in overrides.items():
        if k.lower() == crop_norm.lower():
            crop_block = v
            break
    if crop_block:
        chosen = crop_block.get(season_norm) or crop_block.get("default")
        if chosen:
            return list(chosen.get("primary_types", [])), list(chosen.get("secondary_types", []))
    return list(op_cfg.get("primary_types", [])), list(op_cfg.get("secondary_types", []))


def calculate_rental_cost(
    machine: Dict[str, Any],
    *,
    acres: float,
    hours: float,
    billing_mode: str,
    with_operator: bool,
) -> RentalCostEstimate:
    """Exact parity with `calcEstimate` in `src/lib/installments.js`."""
    use_acres = billing_mode == "acres" and acres > 0
    qty = float(acres) if use_acres else max(1.0, float(hours))
    unit_rate = float(machine.get("priceAcre") or 1500) if use_acres else float(machine.get("priceHour") or 600)
    base = int(round(qty * unit_rate))
    op_available = bool(machine.get("operator"))
    operator = int(round(qty * (150 if use_acres else 80))) if (with_operator and op_available) else 0
    fuel = 0 if machine.get("fuelIncluded") else int(round(base * 0.12))
    fee = int(round(base * 0.03))
    rent_total = base + operator + fuel + fee
    deposit = int(machine.get("deposit") if machine.get("deposit") is not None else 1000)

    return RentalCostEstimate(
        billing_mode="acres" if use_acres else "hours",
        quantity=round(qty, 2),
        unit_rate_inr=unit_rate,
        base_rent_inr=base,
        operator_fee_inr=operator,
        fuel_estimate_inr=fuel,
        platform_fee_inr=fee,
        rent_total_inr=rent_total,
        deposit_inr=deposit,
        total_payable_with_deposit_inr=rent_total + deposit,
    )


def compute_rent_vs_buy(
    machine_type: str,
    rent_total_inr: int,
    seasons_per_year: int,
    custom_purchase_price_inr: Optional[float],
    ref_prices: Dict[str, Any],
) -> RentVsBuyComparison:
    type_entry = (ref_prices.get("machine_types") or {}).get(machine_type, {})
    if custom_purchase_price_inr is not None:
        purchase_price = int(round(custom_purchase_price_inr))
        source = "user_provided"
    else:
        purchase_price = int(type_entry.get("illustrative_purchase_price_inr", 250000))
        source = "illustrative_reference"

    useful_years = max(1, int(ref_prices.get("typical_useful_life_years", 8)))
    overhead_pct = float(ref_prices.get("annual_ownership_overhead_pct", 0.12))
    annual_depreciation = purchase_price / useful_years
    annual_maintenance = purchase_price * overhead_pct
    annual_ownership_cost = int(round(annual_depreciation + annual_maintenance))

    annual_rent_all_seasons = int(round(rent_total_inr * seasons_per_year))
    annual_saving = annual_ownership_cost - annual_rent_all_seasons
    season_saving = int(round((annual_ownership_cost / max(1, seasons_per_year)) - rent_total_inr))
    breakeven = round(purchase_price / max(rent_total_inr, 1), 1)

    return RentVsBuyComparison(
        purchase_price_inr=purchase_price,
        purchase_price_source=source,
        price_label="illustrative",
        annual_ownership_cost_inr=annual_ownership_cost,
        this_rental_cost_inr=rent_total_inr,
        estimated_annual_rent_inr=annual_rent_all_seasons,
        estimated_season_saving_inr=season_saving,
        estimated_annual_saving_inr=annual_saving,
        break_even_rentals_needed=breakeven,
        illustrative_notice=(
            "Illustrative purchase price & ownership benchmark (~8 yr straight-line depreciation + 12% "
            "maintenance/storage) — verify dealer quote and SMAM subsidy before buying."
        ),
    )


def _hp_fit_ratio(machine_type: str, hp: int, land_acres: float, rules: Dict[str, Any]) -> Tuple[float, str]:
    bands = rules.get("hp_land_bands", {})
    if land_acres <= float(bands.get("small_max_acres", 3.0)):
        band = "small"
    elif land_acres <= float(bands.get("medium_max_acres", 10.0)):
        band = "medium"
    else:
        band = "large"

    rng = (bands.get("preferred_hp_ranges") or {}).get(machine_type, {}).get(band)
    if not rng or len(rng) != 2:
        return 0.75, f"{hp} HP capacity check"
    lo, hi = rng
    if lo <= hp <= hi:
        return 1.0, f"{hp} HP fits {land_acres:g} acres ({band} plot band {lo}-{hi} HP)"
    if hp < lo:
        gap = max(0.35, 1.0 - (lo - hp) / max(lo, 1))
        return gap, f"{hp} HP is light for {land_acres:g} acres (typical {lo}-{hi} HP)"
    return 0.8, f"{hp} HP offers surplus power for {land_acres:g} acres"


def recommend_equipment_rule_based(payload: EquipmentRecommendRequest) -> EquipmentRecommendResponse:
    """Rank real marketplace machines transparently using editable JSON rules."""
    rules = load_equipment_rules()
    ref_prices = load_purchase_prices()

    op_key, op_cfg = _resolve_operation(payload.operation, rules)
    crop_norm = _norm_crop(payload.crop)
    primary_types, secondary_types = _resolve_target_types(op_cfg, crop_norm, payload.season)
    allowed_types = primary_types + secondary_types

    w_cfg = payload.weights.model_dump() if payload.weights else dict(rules["default_weights"])
    max_score = round(sum(w_cfg.values()), 2)

    # Duration resolution
    default_hours = round(max(1.0, payload.land_acres * float(op_cfg.get("default_hours_per_acre", 1.4))), 1)
    if payload.duration_unit == "acres":
        calc_acres = float(payload.duration_value or payload.land_acres)
        calc_hours = default_hours
    else:
        calc_acres = 0.0
        calc_hours = float(payload.duration_value or default_hours)

    # Query REAL machine catalog (+ optional live user-listed machines passed by client)
    catalog = list(load_base_machines())
    if payload.extra_machines:
        seen_ids = {str(m.get("id")) for m in catalog}
        for extra in payload.extra_machines:
            if extra.get("id") and str(extra["id"]) not in seen_ids:
                catalog.append(extra)
                seen_ids.add(str(extra["id"]))

    dist_norm = payload.district.strip().lower()
    adj_districts = set((rules.get("adjacent_districts") or {}).get(dist_norm, []))
    booked_map = payload.booked_machine_dates or {}

    scored_items: List[Tuple[float, EquipmentRecommendationItem]] = []
    excluded_reasons: Dict[str, int] = {"type_mismatch": 0, "unavailable": 0, "over_budget": 0}

    for m in catalog:
        m_type = str(m.get("type", ""))
        if m_type not in allowed_types:
            excluded_reasons["type_mismatch"] += 1
            continue

        # Check status + requested date availability
        m_id = str(m.get("id", ""))
        booked_dates = set(booked_map.get(m_id, []))
        is_available = str(m.get("status", "available")).lower() == "available" and (
            not payload.requested_date or payload.requested_date not in booked_dates
        )
        if not is_available:
            excluded_reasons["unavailable"] += 1
            continue

        cost = calculate_rental_cost(
            m,
            acres=calc_acres,
            hours=calc_hours,
            billing_mode=payload.duration_unit,
            with_operator=payload.operator_required,
        )

        # Strict budget filter when user gives a budget
        if payload.budget_inr is not None and cost.rent_total_inr > payload.budget_inr:
            excluded_reasons["over_budget"] += 1
            continue

        # --- Transparent Weight-Based Scoring ---
        reasons: List[str] = []

        # 1. Suitability (type match + crop match + HP/land fit)
        is_primary = m_type in primary_types
        type_frac = 0.57 if is_primary else 0.34  # 20/35 vs 12/35
        m_crops = [c.lower() for c in (m.get("crops") or [])]
        crop_match = crop_norm.lower() in m_crops or payload.crop.strip().lower() in m_crops
        crop_frac = 0.23 if crop_match else 0.08
        hp_ratio, hp_note = _hp_fit_ratio(m_type, int(m.get("hp") or 35), payload.land_acres, rules)
        hp_frac = 0.20 * hp_ratio
        suit_score = round(w_cfg["suitability"] * min(1.0, type_frac + crop_frac + hp_frac), 2)

        reasons.append(
            f"{'Primary' if is_primary else 'Compatible'} match ({m_type}) for {op_key} in {payload.season}"
        )
        if crop_match:
            reasons.append(f"Listed crop compatibility with {crop_norm}")
        reasons.append(hp_note)

        # 2. Budget score
        if payload.budget_inr is not None:
            savings_ratio = max(0.0, (payload.budget_inr - cost.rent_total_inr) / max(payload.budget_inr, 1.0))
            budget_score = round(w_cfg["budget"] * min(1.0, 0.55 + 0.45 * savings_ratio), 2)
            reasons.append(
                f"Estimated rent ₹{cost.rent_total_inr:,} fits within ₹{int(payload.budget_inr):,} budget"
            )
        else:
            # No budget set: reward economical per-acre pricing softly relative to ₹3000 benchmark
            eff_ratio = max(0.25, min(1.0, 1.0 - (cost.unit_rate_inr - 400) / 3000.0))
            budget_score = round(w_cfg["budget"] * eff_ratio, 2)

        # 3. Distance / Same-district score
        m_dist = str(m.get("district", "")).strip().lower()
        dist_km = float(m.get("distance") or 15.0)
        if m_dist == dist_norm:
            prox_bonus = 0.35 if dist_km <= 10 else 0.20
            dist_score = round(w_cfg["distance"] * min(1.0, 0.65 + prox_bonus), 2)
            reasons.append(f"Same district ({m.get('districtName')}, ~{dist_km:g} km away)")
        elif m_dist in adj_districts:
            dist_score = round(w_cfg["distance"] * 0.55, 2)
            reasons.append(f"Neighboring district ({m.get('districtName')}, ~{dist_km:g} km)")
        else:
            dist_score = round(w_cfg["distance"] * 0.20, 2)

        # 4. Availability score (already verified available & date clear)
        avail_score = round(w_cfg["availability"], 2)
        if payload.requested_date:
            reasons.append(f"Available on requested date {payload.requested_date}")

        # 5. Trust & Rating score
        rating = float(m.get("rating") or 0.0)
        verified = bool(m.get("ownerVerified"))
        trust_frac = (min(rating, 5.0) / 5.0) * 0.60 + (0.40 if verified else 0.0)
        trust_score = round(w_cfg["trust_rating"] * trust_frac, 2)
        if verified:
            reasons.append(f"KYC/CHC verified owner ({m.get('owner')}, ★{rating:.1f})")

        total_score = round(suit_score + budget_score + dist_score + avail_score + trust_score, 2)
        pct = round((total_score / max(max_score, 1e-6)) * 100.0, 1)

        rent_vs_buy = compute_rent_vs_buy(
            machine_type=m_type,
            rent_total_inr=cost.rent_total_inr,
            seasons_per_year=payload.seasons_per_year,
            custom_purchase_price_inr=payload.custom_purchase_price_inr,
            ref_prices=ref_prices,
        )

        # Installment eligibility respecting MAX_PENDING_PLANS = 3
        m_inst = bool(m.get("installments"))
        meets_min = cost.rent_total_inr >= MIN_INSTALLMENT_TOTAL
        under_cap = payload.pending_installment_plans < MAX_PENDING_PLANS
        inst_ok = m_inst and meets_min and under_cap
        if not m_inst:
            inst_reason = "Machine owner accepts full payment only."
        elif not meets_min:
            inst_reason = f"Installments apply for rentals >= ₹{MIN_INSTALLMENT_TOTAL:,}."
        elif not under_cap:
            inst_reason = f"Installment cap reached ({payload.pending_installment_plans}/{MAX_PENDING_PLANS} pending plans active)."
        else:
            inst_reason = f"Eligible for harvest installments ({payload.pending_installment_plans}/{MAX_PENDING_PLANS} pending plans used)."

        booking_url = (
            f"/book/{m_id}?acres={calc_acres:g}&hours={calc_hours:g}"
            f"&op={1 if (payload.operator_required and bool(m.get('operator'))) else 0}"
        )

        item = EquipmentRecommendationItem(
            rank=0,
            machine_id=m_id,
            name=str(m.get("name")),
            machine_type=m_type,
            hp=int(m.get("hp") or 0),
            year=int(m.get("year") or 2023),
            fuel=str(m.get("fuel") or "Diesel"),
            district=m_dist,
            district_name=str(m.get("districtName") or m_dist.title()),
            village=str(m.get("village") or ""),
            owner=str(m.get("owner") or ""),
            owner_verified=verified,
            rating=rating,
            reviews=int(m.get("reviews") or 0),
            price_hour=float(m.get("priceHour") or 0),
            price_acre=float(m.get("priceAcre") or 0),
            distance_km=dist_km,
            operator_available=bool(m.get("operator")),
            fuel_included=bool(m.get("fuelIncluded")),
            status=str(m.get("status") or "available"),
            image=m.get("image"),
            score_breakdown=ScoreBreakdown(
                suitability=suit_score,
                suitability_max=w_cfg["suitability"],
                budget=budget_score,
                budget_max=w_cfg["budget"],
                distance=dist_score,
                distance_max=w_cfg["distance"],
                availability=avail_score,
                availability_max=w_cfg["availability"],
                trust_rating=trust_score,
                trust_rating_max=w_cfg["trust_rating"],
                total_score=total_score,
                max_score=max_score,
                percentage=pct,
            ),
            cost_estimate=cost,
            rent_vs_buy=rent_vs_buy,
            installment_eligibility=InstallmentEligibility(
                eligible=inst_ok,
                machine_supports_installments=m_inst,
                meets_min_total_1000=meets_min,
                pending_plans_count=payload.pending_installment_plans,
                max_pending_plans=MAX_PENDING_PLANS,
                reason=inst_reason,
            ),
            why_recommended=reasons,
            booking_url=booking_url,
        )
        scored_items.append((total_score, item))

    scored_items.sort(key=lambda pair: (-pair[0], pair[1].cost_estimate.rent_total_inr, pair[1].distance_km))
    ranked_items: List[EquipmentRecommendationItem] = []
    for idx, (_, item) in enumerate(scored_items, 1):
        ranked_items.append(item.model_copy(update={"rank": idx}))

    empty_msg: Optional[str] = None
    if not ranked_items:
        if excluded_reasons["over_budget"] > 0:
            empty_msg = (
                f"No suitable machines for '{op_key}' ({', '.join(allowed_types)}) fit within "
                f"your ₹{int(payload.budget_inr):,} budget ({excluded_reasons['over_budget']} machine(s) exceeded budget). "
                "Try increasing budget, switching billing to hours, or removing operator fee."
            )
        elif excluded_reasons["unavailable"] > 0:
            empty_msg = (
                f"Suitable {', '.join(allowed_types)} machines exist in the catalog, but all are "
                f"currently booked on {payload.requested_date}. Try another date."
            )
        else:
            empty_msg = (
                f"No matching machines found for crop='{crop_norm}', operation='{op_key}' "
                f"(needed: {', '.join(allowed_types)})."
            )

    return EquipmentRecommendResponse(
        status="OK" if ranked_items else "EMPTY",
        query_summary={
            "crop": crop_norm,
            "season": payload.season,
            "operation": op_key,
            "land_acres": payload.land_acres,
            "district": payload.district,
            "budget_inr": payload.budget_inr,
            "duration_unit": payload.duration_unit,
            "duration_value": calc_acres if payload.duration_unit == "acres" else calc_hours,
            "primary_machine_types": primary_types,
            "secondary_machine_types": secondary_types,
        },
        weights_used=w_cfg,
        total_machines_scanned=len(catalog),
        matching_candidates_count=len(ranked_items),
        recommendations=ranked_items,
        empty_state_message=empty_msg,
        installment_policy_note=(
            f"Installment plans apply to bookings >= ₹{MIN_INSTALLMENT_TOTAL:,} on eligible machines, "
            f"with a maximum of {MAX_PENDING_PLANS} pending plans per farmer."
        ),
        disclaimer=(
            "Rule-based scoring, not a trained ML model. Rental estimates mirror Kisan Sangwari's "
            "pricing calculator; Rent-vs-Buy purchase figures are illustrative reference prices only."
        ),
    )
