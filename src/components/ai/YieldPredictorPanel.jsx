import { useEffect, useState } from "react";
import { BarChart3, Loader2, Share2, TriangleAlert, Volume2 } from "lucide-react";
import { WakeUpAlert } from "@/components/ai/ServerStatusBanner";
import { mlApi } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/lib/i18n";
import { getActiveHistoryUserId, savePredictionWithPersistence } from "@/lib/predictionHistory";
import { speak, waShare } from "@/lib/speech";

export default function YieldPredictorPanel({ modelEntry, onSavedHistory }) {
  const { t, lang } = useI18n();
  const { district, persona } = useApp();
  const { user } = useAuth();

  const [options, setOptions] = useState({ crops: [], districts: [], seasons: [] });
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [form, setForm] = useState({
    crop: "Rice",
    district: "Raipur",
    season: "Kharif",
    area: "2.5",
    area_unit: "acres",
    rainfall: "1150",
    temperature: "27.5",
  });
  const [busy, setBusy] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const loadOptions = async () => {
    setOptionsLoading(true);
    setError(null);
    try {
      const opts = await mlApi.getYieldOptions({
        onWakingUp: () => setWakingUp(true),
      });
      if (opts.status === "NOT_TRAINED") {
        setOptions({ crops: [], districts: [], seasons: [] });
      } else {
        setOptions({
          crops: opts.crops || [],
          districts: opts.districts || [],
          seasons: opts.seasons || [],
        });
        const distMatch = (opts.districts || []).find(
          (d) => d.toLowerCase() === String(district || persona?.district || "").toLowerCase()
        );
        setForm((prev) => ({
          ...prev,
          crop: opts.crops?.includes(prev.crop) ? prev.crop : opts.crops?.[0] || prev.crop,
          district: distMatch || (opts.districts?.includes(prev.district) ? prev.district : opts.districts?.[0] || prev.district),
          season: opts.seasons?.includes(prev.season) ? prev.season : opts.seasons?.[0] || prev.season,
        }));
      }
    } catch (err) {
      setError(err);
    } finally {
      setOptionsLoading(false);
      setWakingUp(false);
    }
  };

  useEffect(() => {
    loadOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setWakingUp(false);
    setError(null);
    try {
      const payload = {
        crop: form.crop,
        district: form.district,
        season: form.season,
        area: Number(form.area),
        area_unit: form.area_unit,
        rainfall: Number(form.rainfall),
        temperature: Number(form.temperature),
      };
      const data = await mlApi.predictYield(payload, {
        onWakingUp: () => setWakingUp(true),
      });
      setResult(data);

      const userId = getActiveHistoryUserId(user, persona);
      await savePredictionWithPersistence(userId, {
        tool: "yield",
        title: `${data.crop} (${data.district}) — ${data.predicted_yield_tonnes_per_hectare} t/ha`,
        inputs: payload,
        outputs: {
          predicted_yield_tonnes_per_hectare: data.predicted_yield_tonnes_per_hectare,
          estimated_total_production_tonnes: data.estimated_total_production_tonnes,
          typical_yield_range_tonnes_per_hectare: data.typical_yield_range_tonnes_per_hectare,
          historical_comparison: data.historical_comparison,
        },
        summary: `Total: ${data.estimated_total_production_tonnes} t (${data.historical_comparison?.summary || ""})`,
        modelVersion: data.model_version,
      });
      onSavedHistory?.();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
      setWakingUp(false);
    }
  };

  const notTrained = modelEntry && modelEntry.status === "NOT_TRAINED";
  const hist = result?.historical_comparison;
  const maxBar = result
    ? Math.max(
        result.predicted_yield_tonnes_per_hectare,
        result.typical_yield_range_tonnes_per_hectare?.[1] || 0,
        hist?.max_yield_tonnes_per_hectare || 0,
        hist?.mean_yield_tonnes_per_hectare || 0,
        1
      )
    : 1;

  const listenText = result
    ? `${result.crop}, ${result.district}. ${result.predicted_yield_tonnes_per_hectare} tonnes per hectare. Total ${result.estimated_total_production_tonnes} tonnes.`
    : "";

  const shareText = result
    ? `📊 Kisan Sangwari Yield Estimate:\n${result.crop} (${result.district}, ${result.season})\nYield: ${result.predicted_yield_tonnes_per_hectare} t/ha\nTotal: ${result.estimated_total_production_tonnes} tonnes (${result.input_area} ${result.area_unit})`
    : "";

  return (
    <div className="space-y-4">
      {notTrained && (
        <WakeUpAlert isNotTrained message={modelEntry.message || t("ai.notTrained")} />
      )}

      {(wakingUp || error) && (
        <WakeUpAlert
          isNotTrained={Boolean(error?.isNotTrained)}
          message={error?.message}
          onRetry={options.crops.length === 0 ? loadOptions : submit}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={submit} className="rounded-2xl border border-forest/12 bg-white p-4 space-y-3">
          <div>
            <h2 className="font-display text-[19px] text-forest">{t("ai.yield.title")}</h2>
            <p className="text-[12.5px] text-forest/70">{t("ai.yield.sub")}</p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="text-[12px] font-bold text-forest">
              {t("ai.yield.crop")}
              <select
                disabled={optionsLoading || options.crops.length === 0}
                value={form.crop}
                onChange={(e) => set("crop", e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest disabled:opacity-50"
              >
                {options.crops.length === 0 ? (
                  <option value="">{optionsLoading ? t("common.loading") : t("ai.notTrained")}</option>
                ) : (
                  options.crops.map((c) => <option key={c} value={c}>{c}</option>)
                )}
              </select>
            </label>

            <label className="text-[12px] font-bold text-forest">
              {t("ai.yield.district")}
              <select
                disabled={optionsLoading || options.districts.length === 0}
                value={form.district}
                onChange={(e) => set("district", e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest disabled:opacity-50"
              >
                {options.districts.length === 0 ? (
                  <option value="">{optionsLoading ? t("common.loading") : t("ai.notTrained")}</option>
                ) : (
                  options.districts.map((d) => <option key={d} value={d}>{d}</option>)
                )}
              </select>
            </label>

            <label className="text-[12px] font-bold text-forest">
              {t("ai.yield.season")}
              <select
                disabled={optionsLoading || options.seasons.length === 0}
                value={form.season}
                onChange={(e) => set("season", e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest disabled:opacity-50"
              >
                {options.seasons.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>

            <div className="text-[12px] font-bold text-forest">
              <span>{t("ai.yield.area")}</span>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  required
                  min="0.1"
                  max="10000"
                  step="0.1"
                  value={form.area}
                  onChange={(e) => set("area", e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
                />
                <select
                  value={form.area_unit}
                  onChange={(e) => set("area_unit", e.target.value)}
                  className="min-h-10 rounded-xl border border-forest/15 bg-secondary/60 px-2 text-[12px] font-bold text-forest"
                >
                  <option value="acres">{t("ai.yield.acres")}</option>
                  <option value="hectares">{t("ai.yield.hectares")}</option>
                </select>
              </div>
            </div>

            <label className="text-[12px] font-bold text-forest">
              {t("ai.yield.rain")}
              <input
                type="number"
                required
                min="0"
                max="6000"
                step="1"
                value={form.rainfall}
                onChange={(e) => set("rainfall", e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
              />
            </label>

            <label className="text-[12px] font-bold text-forest">
              {t("ai.yield.temp")}
              <input
                type="number"
                required
                min="0"
                max="55"
                step="0.1"
                value={form.temperature}
                onChange={(e) => set("temperature", e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy || notTrained || options.crops.length === 0}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3] disabled:opacity-55"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BarChart3 className="h-4 w-4 text-gold" />}
            {t("ai.yield.submit")}
          </button>
        </form>

        <div className="rounded-2xl border border-forest/12 bg-white p-4">
          {!result ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-forest/45">
              <BarChart3 className="h-10 w-10" />
              <p className="mt-2 max-w-[28ch] text-[13px]">{t("ai.yield.sub")}</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#EEF7F0] p-3">
                  <p className="text-[11px] font-bold uppercase text-forest/65">{t("ai.yield.predYield")}</p>
                  <p className="font-display text-[22px] text-forest">
                    {result.predicted_yield_tonnes_per_hectare} <span className="text-[13px]">t/ha</span>
                  </p>
                  <p className="text-[11px] text-forest/70">
                    {t("ai.yield.range")}: {result.typical_yield_range_tonnes_per_hectare[0]}–{result.typical_yield_range_tonnes_per_hectare[1]} t/ha
                  </p>
                </div>

                <div className="rounded-xl bg-gold/15 p-3">
                  <p className="text-[11px] font-bold uppercase text-[#7A4A05]">{t("ai.yield.totalProd")}</p>
                  <p className="font-display text-[22px] text-forest">
                    {result.estimated_total_production_tonnes} <span className="text-[13px]">tonnes</span>
                  </p>
                  <p className="text-[11px] text-forest/75">
                    {result.area_hectares} ha ({result.input_area} {result.area_unit})
                  </p>
                </div>
              </div>

              {hist && (
                <div className="rounded-xl border border-forest/12 bg-secondary/40 p-3">
                  <p className="mb-2 text-[12px] font-bold text-forest">{t("ai.yield.histChart")}</p>
                  <div className="space-y-2 text-[12px]">
                    {[
                      {
                        label: t("ai.yield.predYield"),
                        val: result.predicted_yield_tonnes_per_hectare,
                        cls: "bg-forest",
                      },
                      hist.mean_yield_tonnes_per_hectare != null && {
                        label: `${t("ai.yield.histMean")} (${hist.scope})`,
                        val: hist.mean_yield_tonnes_per_hectare,
                        cls: "bg-gold",
                      },
                      hist.median_yield_tonnes_per_hectare != null && {
                        label: t("ai.yield.histMedian"),
                        val: hist.median_yield_tonnes_per_hectare,
                        cls: "bg-teal-700",
                      },
                      hist.max_yield_tonnes_per_hectare != null && {
                        label: t("ai.yield.histRange"),
                        val: hist.max_yield_tonnes_per_hectare,
                        textOverride: `${hist.min_yield_tonnes_per_hectare}–${hist.max_yield_tonnes_per_hectare} t/ha`,
                        cls: "bg-forest/35",
                      },
                    ]
                      .filter(Boolean)
                      .map((bar) => (
                        <div key={bar.label}>
                          <div className="flex justify-between font-semibold text-forest">
                            <span>{bar.label}</span>
                            <span>{bar.textOverride || `${bar.val} t/ha`}</span>
                          </div>
                          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white">
                            <div
                              className={`h-full rounded-full ${bar.cls}`}
                              style={{ width: `${Math.min(100, Math.round((bar.val / maxBar) * 100))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                  <p className="mt-2 text-[11.5px] text-forest/80">{hist.summary}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => speak(listenText, lang)}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-forest/20 px-3 text-[12.5px] font-bold text-forest"
                >
                  <Volume2 className="h-4 w-4" /> {t("common.listen")}
                </button>
                <button
                  type="button"
                  onClick={() => waShare(shareText)}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-[12.5px] font-bold text-[#0B3D1F]"
                >
                  <Share2 className="h-4 w-4" /> {t("common.share")}
                </button>
              </div>

              <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-950">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{result.disclaimer} (v{result.model_version})</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
