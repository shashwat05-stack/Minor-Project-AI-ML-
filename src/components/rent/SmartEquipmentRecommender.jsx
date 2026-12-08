import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Sparkles,
  SlidersHorizontal,
  ShieldCheck,
  Star,
  MapPin,
  Calculator,
  Scale,
  ArrowRight,
  Loader2,
  Wallet,
  Volume2,
  Share2,
} from "lucide-react";
import { WakeUpAlert } from "@/components/ai/ServerStatusBanner";
import { mlApi } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { DISTRICTS } from "@/lib/demoData";
import { useI18n } from "@/lib/i18n";
import { readLocalRecords } from "@/lib/localData";
import { MAX_PENDING_PLANS, planStatus } from "@/lib/installments";
import { getActiveHistoryUserId, savePredictionWithPersistence } from "@/lib/predictionHistory";
import { speak, waShare } from "@/lib/speech";
import { inr } from "@/lib/format";

const OPERATIONS = [
  { id: "land preparation", label: "Land Preparation / Ploughing" },
  { id: "sowing/transplanting", label: "Sowing / Transplanting" },
  { id: "spraying", label: "Spraying" },
  { id: "harvesting", label: "Harvesting" },
  { id: "threshing", label: "Threshing" },
  { id: "irrigation", label: "Irrigation" },
];

const CROPS = ["Paddy", "Wheat", "Maize", "Pulses", "Millet", "Vegetables"];
const SEASONS = ["Kharif", "Rabi", "Summer", "Whole Year"];

export default function SmartEquipmentRecommender({ defaultOpen = false, onSavedHistory }) {
  const { t, lang } = useI18n();
  const { district, persona } = useApp();
  const { user } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  const [showWeights, setShowWeights] = useState(false);
  const [loading, setLoading] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const [form, setForm] = useState({
    crop: "Paddy",
    season: "Kharif",
    operation: "land preparation",
    district: district || persona?.district?.toLowerCase() || "durg",
    landAcres: persona?.land || 3,
    durationUnit: "acres",
    durationValue: "",
    budgetInr: "",
    requestedDate: "",
    customPurchasePriceInr: "",
    operatorRequired: true,
  });

  const [weights, setWeights] = useState({
    suitability: 35,
    budget: 25,
    distance: 15,
    availability: 15,
    trust_rating: 10,
  });

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const pendingPlansCount = useMemo(() => {
    let savedActive = 0;
    try {
      const plans = readLocalRecords("installment-plans").filter(
        (p) => !p.farmer_id || p.farmer_id === persona?.id
      );
      savedActive = plans.filter((p) => planStatus(p) !== "completed").length;
    } catch {
      savedActive = 0;
    }
    return Math.max(Number(persona?.pendingPlans || 0), savedActive);
  }, [persona?.id, persona?.pendingPlans]);

  const runRecommend = async (e) => {
    e?.preventDefault();
    setLoading(true);
    setWakingUp(false);
    setError(null);

    let extraMachines = [];
    const bookedDatesMap = {};
    try {
      extraMachines = readLocalRecords("machines");
    } catch {
      extraMachines = [];
    }
    try {
      const bookings = readLocalRecords("bookings");
      for (const b of bookings) {
        if (b?.machine_id && b?.work_date && b?.status !== "cancelled") {
          const mid = String(b.machine_id);
          bookedDatesMap[mid] = [...(bookedDatesMap[mid] || []), String(b.work_date)];
        }
      }
    } catch {
      // Ignore unreadable local bookings
    }

    try {
      const payload = {
        crop: form.crop,
        season: form.season,
        operation: form.operation,
        district: form.district,
        land_acres: Number(form.landAcres) || 2,
        duration_unit: form.durationUnit,
        duration_value: form.durationValue ? Number(form.durationValue) : null,
        budget_inr: form.budgetInr ? Number(form.budgetInr) : null,
        requested_date: form.requestedDate || null,
        custom_purchase_price_inr: form.customPurchasePriceInr
          ? Number(form.customPurchasePriceInr)
          : null,
        operator_required: form.operatorRequired,
        pending_installment_plans: pendingPlansCount,
        weights,
        extra_machines: extraMachines,
        booked_machine_dates: bookedDatesMap,
      };
      const data = await mlApi.recommendEquipment(payload, {
        onWakingUp: () => setWakingUp(true),
      });
      setResult(data);

      const userId = getActiveHistoryUserId(user, persona);
      const top = data.recommendations?.[0];
      await savePredictionWithPersistence(userId, {
        tool: "equipment",
        title: top
          ? `${top.name} (${top.score_breakdown.percentage}% match)`
          : `${form.operation} — No Match Found`,
        inputs: {
          crop: form.crop,
          operation: form.operation,
          acres: form.landAcres,
          district: form.district,
          budget: form.budgetInr || "Any",
        },
        outputs: {
          status: data.status,
          engine_type: data.engine_type,
          matching_candidates_count: data.matching_candidates_count,
          top_recommendation: top || null,
        },
        summary: top
          ? `Rent: ₹${top.cost_estimate.rent_total_inr} | Season Saving vs Buy: ₹${top.rent_vs_buy.estimated_season_saving_inr}`
          : data.empty_state_message,
        modelVersion: "rule-based-1.0",
      });
      onSavedHistory?.();
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
      setWakingUp(false);
    }
  };

  return (
    <section className="mb-4 overflow-hidden rounded-2xl border border-forest/15 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-forest px-4 py-3 text-[#FDF6E3]">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-gold" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[17px] leading-tight">{t("ai.equip.title")}</h2>
              <span className="rounded-full bg-gold px-2 py-0.5 text-[10.5px] font-extrabold text-forest">
                {t("ai.equip.badge")}
              </span>
            </div>
            <p className="text-[12px] text-[#FDF6E3]/80">{t("ai.equip.sub")}</p>
          </div>
        </div>
        {!defaultOpen && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="min-h-10 rounded-xl bg-[#FDF6E3] px-3.5 text-[12.5px] font-bold text-forest transition hover:bg-gold"
          >
            {open ? t("ai.equip.closeBtn") : t("ai.equip.openBtn")}
          </button>
        )}
      </div>

      {open && (
        <div className="p-4 space-y-3">
          {(wakingUp || error) && (
            <WakeUpAlert
              isNotTrained={Boolean(error?.isNotTrained)}
              message={error?.message}
              onRetry={runRecommend}
            />
          )}

          <form onSubmit={runRecommend} className="space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">{t("ai.yield.crop")}</label>
                <select
                  value={form.crop}
                  onChange={(e) => setField("crop", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
                >
                  {CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">{t("ai.yield.season")}</label>
                <select
                  value={form.season}
                  onChange={(e) => setField("season", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
                >
                  {SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">Operation</label>
                <select
                  value={form.operation}
                  onChange={(e) => setField("operation", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
                >
                  {OPERATIONS.map((op) => <option key={op.id} value={op.id}>{op.label}</option>)}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">{t("ai.yield.district")}</label>
                <select
                  value={form.district}
                  onChange={(e) => setField("district", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
                >
                  {DISTRICTS.map((d) => (
                    <option key={d.id} value={d.id}>{lang === "en" ? d.name : d.hi}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">{t("doctor.land")} ({t("common.acres")})</label>
                <input
                  type="number"
                  min="0.5"
                  max="500"
                  step="0.5"
                  value={form.landAcres}
                  onChange={(e) => setField("landAcres", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">Billing / Duration</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    placeholder={form.durationUnit === "acres" ? `${form.landAcres}` : "Auto"}
                    value={form.durationValue}
                    onChange={(e) => setField("durationValue", e.target.value)}
                    className="min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
                  />
                  <select
                    value={form.durationUnit}
                    onChange={(e) => setField("durationUnit", e.target.value)}
                    className="min-h-10 rounded-xl border border-forest/15 bg-secondary/60 px-2 text-[12.5px] font-bold text-forest"
                  >
                    <option value="acres">{t("ai.yield.acres")}</option>
                    <option value="hours">{t("common.hours")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">Max Budget (₹, optional)</label>
                <input
                  type="number"
                  min="100"
                  step="100"
                  placeholder="Any budget"
                  value={form.budgetInr}
                  onChange={(e) => setField("budgetInr", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-forest/75">Preferred Date (optional)</label>
                <input
                  type="date"
                  value={form.requestedDate}
                  onChange={(e) => setField("requestedDate", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
              <label className="flex items-center gap-1.5 font-semibold text-forest">
                <input
                  type="checkbox"
                  checked={form.operatorRequired}
                  onChange={(e) => setField("operatorRequired", e.target.checked)}
                  className="h-4 w-4 accent-[#1B431E]"
                />
                {t("rent.withOp")}
              </label>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-forest/75">Buy Price Override (₹):</span>
                <input
                  type="number"
                  min="1000"
                  step="5000"
                  placeholder={t("ai.equip.illustrative")}
                  value={form.customPurchasePriceInr}
                  onChange={(e) => setField("customPurchasePriceInr", e.target.value)}
                  className="min-h-9 w-40 rounded-lg border border-forest/15 px-2 text-[12.5px] font-semibold text-forest"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowWeights((s) => !s)}
                className="ml-auto inline-flex items-center gap-1 font-bold text-forest/80 hover:text-forest"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Scoring Weights
              </button>
            </div>

            {showWeights && (
              <div className="grid gap-2 rounded-xl border border-forest/10 bg-secondary/40 p-3 sm:grid-cols-5">
                {Object.entries(weights).map(([k, val]) => (
                  <label key={k} className="text-[11.5px] font-bold text-forest">
                    <span className="capitalize">{k.replace("_", " & ")}</span> ({val})
                    <input
                      type="range"
                      min="0"
                      max="50"
                      value={val}
                      onChange={(e) => setWeights((w) => ({ ...w, [k]: Number(e.target.value) }))}
                      className="mt-1 w-full accent-[#1B431E]"
                    />
                  </label>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] text-forest/65">
                Installment plans ({persona?.name}): <strong>{pendingPlansCount}/{MAX_PENDING_PLANS}</strong>
              </p>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest px-5 text-[13.5px] font-bold text-[#FDF6E3] disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-gold" />}
                {t("ai.equip.submit")}
              </button>
            </div>
          </form>

          {result && result.status === "EMPTY" && (
            <div className="rounded-xl border border-dashed border-forest/25 bg-secondary/40 p-5 text-center">
              <p className="text-[13.5px] font-bold text-forest">{t("rent.noResults")}</p>
              <p className="mt-1 text-[12.5px] text-forest/75">{result.empty_state_message}</p>
            </div>
          )}

          {result && result.recommendations?.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-forest/70">
                <span>
                  Scanned <strong>{result.total_machines_scanned}</strong> machines •{" "}
                  <strong>{result.matching_candidates_count}</strong> ranked
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 font-semibold text-forest">
                  {t("ai.equip.badge")}
                </span>
              </div>

              {result.recommendations.map((rec) => {
                const acresParam = rec.cost_estimate.billing_mode === "acres" ? rec.cost_estimate.quantity : 0;
                const hoursParam = rec.cost_estimate.billing_mode === "hours" ? rec.cost_estimate.quantity : 0;
                const opParam = form.operatorRequired && rec.operator_available ? 1 : 0;
                const summaryText = `#${rec.rank} ${rec.name} (${rec.machine_type}), ${rec.district_name}, Rent ₹${rec.cost_estimate.rent_total_inr}, Score ${rec.score_breakdown.percentage}%`;

                return (
                  <div key={rec.machine_id} className="rounded-2xl border border-forest/15 bg-secondary/20 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-extrabold text-gold">
                            #{rec.rank} • {rec.score_breakdown.total_score}/{rec.score_breakdown.max_score} ({rec.score_breakdown.percentage}%)
                          </span>
                          <span className="rounded-full border border-forest/15 bg-white px-2.5 py-0.5 text-[11px] font-bold text-forest">
                            {rec.machine_type}
                          </span>
                          {rec.owner_verified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-forest">
                              <ShieldCheck className="h-3.5 w-3.5 text-forest" /> {t("common.verified")}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 font-display text-[17px] text-forest">{rec.name}</h3>
                        <p className="flex flex-wrap items-center gap-3 text-[12px] text-forest/70">
                          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {rec.district_name} (~{rec.distance_km} {t("common.km")})</span>
                          <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 text-gold" /> {rec.rating} ({rec.reviews})</span>
                          <span>{rec.hp} HP • {rec.owner}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => speak(summaryText, lang)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-forest/20 bg-white px-3 text-[12px] font-bold text-forest"
                        >
                          <Volume2 className="h-3.5 w-3.5" /> {t("common.listen")}
                        </button>
                        <button
                          type="button"
                          onClick={() => waShare(`🚜 Kisan Sangwari:\n${summaryText}`)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-[#25D366] px-3 text-[12px] font-bold text-[#0B3D1F]"
                        >
                          <Share2 className="h-3.5 w-3.5" /> {t("common.share")}
                        </button>
                        <Link
                          to="/book/$machineId"
                          params={{ machineId: rec.machine_id }}
                          search={{ acres: acresParam, hours: hoursParam, op: opParam }}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-forest px-4 text-[13px] font-bold text-[#FDF6E3] hover:bg-forest/90"
                        >
                          {t("ai.equip.rentNow")} <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2.5 lg:grid-cols-3">
                      <div className="rounded-xl border border-forest/10 bg-white p-2.5 text-[12px]">
                        <p className="mb-1 font-bold text-forest">{t("ai.equip.why")}</p>
                        <ul className="list-disc space-y-0.5 pl-4 text-forest/80">
                          {rec.why_recommended.map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                        <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 border-t border-forest/10 pt-1.5 text-[11px] text-forest/70">
                          <span>Suitability: {rec.score_breakdown.suitability}/{rec.score_breakdown.suitability_max}</span>
                          <span>Budget: {rec.score_breakdown.budget}/{rec.score_breakdown.budget_max}</span>
                          <span>Distance: {rec.score_breakdown.distance}/{rec.score_breakdown.distance_max}</span>
                          <span>Availability: {rec.score_breakdown.availability}/{rec.score_breakdown.availability_max}</span>
                          <span>Trust: {rec.score_breakdown.trust_rating}/{rec.score_breakdown.trust_rating_max}</span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-forest/10 bg-white p-2.5 text-[12px]">
                        <p className="mb-1 flex items-center gap-1 font-bold text-forest">
                          <Calculator className="h-3.5 w-3.5" /> {t("book.estimate")} ({rec.cost_estimate.quantity} {rec.cost_estimate.billing_mode})
                        </p>
                        <div className="space-y-0.5 text-forest/80">
                          <div className="flex justify-between"><span>{t("book.rentAmt")}</span><span>{inr(rec.cost_estimate.base_rent_inr)}</span></div>
                          <div className="flex justify-between"><span>{t("book.opAmt")}</span><span>{rec.cost_estimate.operator_fee_inr === 0 ? "—" : inr(rec.cost_estimate.operator_fee_inr)}</span></div>
                          <div className="flex justify-between"><span>{t("book.fuelAmt")}</span><span>{rec.cost_estimate.fuel_estimate_inr === 0 ? t("rent.fuelIn") : inr(rec.cost_estimate.fuel_estimate_inr)}</span></div>
                          <div className="flex justify-between"><span>{t("book.fee")}</span><span>{inr(rec.cost_estimate.platform_fee_inr)}</span></div>
                          <div className="flex justify-between border-t border-forest/10 pt-1 font-extrabold text-forest">
                            <span>{t("common.total")}</span><span>{inr(rec.cost_estimate.rent_total_inr)}</span>
                          </div>
                          <div className="flex justify-between text-[11px] text-forest/65">
                            <span>{t("book.deposit")}</span><span>{inr(rec.cost_estimate.deposit_inr)}</span>
                          </div>
                        </div>
                        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-forest/75">
                          <Wallet className="h-3 w-3 text-gold" /> {rec.installment_eligibility.reason}
                        </p>
                      </div>

                      <div className="rounded-xl border border-forest/10 bg-white p-2.5 text-[12px]">
                        <p className="mb-1 flex items-center gap-1 font-bold text-forest">
                          <Scale className="h-3.5 w-3.5" /> {t("ai.equip.rentVsBuy")}
                          <span className="ml-auto rounded bg-gold/25 px-1.5 py-0.5 text-[10px] font-bold text-[#7A4A05]">
                            {t("ai.equip.illustrative")}
                          </span>
                        </p>
                        <div className="space-y-0.5 text-forest/80">
                          <div className="flex justify-between">
                            <span>Purchase ({rec.rent_vs_buy.purchase_price_source === "user_provided" ? "custom" : "illustrative"})</span>
                            <span>{inr(rec.rent_vs_buy.purchase_price_inr)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Ownership / yr</span>
                            <span>{inr(rec.rent_vs_buy.annual_ownership_cost_inr)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Season saving</span>
                            <span className="font-bold text-green-700">{inr(rec.rent_vs_buy.estimated_season_saving_inr)}</span>
                          </div>
                          <div className="flex justify-between text-[11px] text-forest/65">
                            <span>Break-even rentals</span>
                            <span>{rec.rent_vs_buy.break_even_rentals_needed}×</span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[10.5px] leading-snug text-forest/60">
                          {rec.rent_vs_buy.illustrative_notice}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
