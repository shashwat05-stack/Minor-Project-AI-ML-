import { useState } from "react";
import { CloudRain, Loader2, Share2, Sprout, TriangleAlert, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { WakeUpAlert } from "@/components/ai/ServerStatusBanner";
import { mlApi } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { DISTRICTS } from "@/lib/demoData";
import { useI18n } from "@/lib/i18n";
import { getActiveHistoryUserId, savePredictionWithPersistence } from "@/lib/predictionHistory";
import { speak, waShare } from "@/lib/speech";

export default function CropRecommenderPanel({ modelEntry, onSavedHistory }) {
  const { t, lang } = useI18n();
  const { district, persona } = useApp();
  const { user } = useAuth();

  const [selectedDist, setSelectedDist] = useState(district || "durg");
  const [form, setForm] = useState({
    N: "90",
    P: "42",
    K: "43",
    temperature: "25.0",
    humidity: "80.0",
    ph: "6.5",
    rainfall: "200.0",
  });
  const [weatherNote, setWeatherNote] = useState("");
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const fillWeather = async () => {
    setWeatherBusy(true);
    setError(null);
    try {
      const w = await mlApi.getCropWeatherDefaults(selectedDist, {
        onWakingUp: () => setWakingUp(true),
      });
      setForm((prev) => ({
        ...prev,
        temperature: w.temperature_c != null ? String(w.temperature_c) : prev.temperature,
        humidity: w.humidity_pct != null ? String(w.humidity_pct) : prev.humidity,
      }));
      setWeatherNote(w.note || t("ai.crop.weatherNote"));
      toast.success(`${w.district}: ${w.temperature_c ?? "—"}°C, ${w.humidity_pct ?? "—"}%`);
    } catch (err) {
      setError(err);
    } finally {
      setWeatherBusy(false);
      setWakingUp(false);
    }
  };

  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setWakingUp(false);
    setError(null);
    try {
      const payload = {
        N: Number(form.N),
        P: Number(form.P),
        K: Number(form.K),
        temperature: Number(form.temperature),
        humidity: Number(form.humidity),
        ph: Number(form.ph),
        rainfall: Number(form.rainfall),
      };
      const data = await mlApi.recommendCrop(payload, {
        onWakingUp: () => setWakingUp(true),
      });
      setResult(data);

      const userId = getActiveHistoryUserId(user, persona);
      await savePredictionWithPersistence(userId, {
        tool: "crop",
        title: `${data.recommended_crop} (${Math.round(data.confidence * 100)}%)`,
        inputs: payload,
        outputs: {
          recommended_crop: data.recommended_crop,
          confidence: data.confidence,
          top_candidates: data.top_candidates,
          explanation: data.explanation,
        },
        summary: data.explanation,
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

  const listenText = result
    ? `${result.recommended_crop}, ${Math.round(result.confidence * 100)}%. ${result.explanation}`
    : "";

  const shareText = result
    ? `🌾 Kisan Sangwari Crop Advice:\nTop Crop: ${result.recommended_crop} (${Math.round(
        result.confidence * 100
      )}%)\n${result.explanation}`
    : "";

  const notTrained = modelEntry && modelEntry.status === "NOT_TRAINED";

  return (
    <div className="space-y-4">
      {notTrained && (
        <WakeUpAlert isNotTrained message={modelEntry.message || t("ai.notTrained")} />
      )}

      {(wakingUp || error) && (
        <WakeUpAlert
          isNotTrained={Boolean(error?.isNotTrained)}
          message={error?.message}
          onRetry={submit}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={submit} className="rounded-2xl border border-forest/12 bg-white p-4 space-y-3">
          <div>
            <h2 className="font-display text-[19px] text-forest">{t("ai.crop.title")}</h2>
            <p className="text-[12.5px] text-forest/70">{t("ai.crop.sub")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-forest/12 bg-secondary/50 p-2.5">
            <select
              value={selectedDist}
              onChange={(e) => setSelectedDist(e.target.value)}
              aria-label={t("ai.yield.district")}
              className="min-h-10 flex-1 rounded-lg border border-forest/15 bg-white px-2.5 text-[12.5px] font-semibold text-forest"
            >
              {DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === "en" ? d.name : d.hi}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={fillWeather}
              disabled={weatherBusy}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-forest px-3 text-[12px] font-bold text-[#FDF6E3] disabled:opacity-60"
            >
              {weatherBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CloudRain className="h-3.5 w-3.5 text-gold" />}
              {t("ai.crop.fillWeather")}
            </button>
          </div>
          {weatherNote && <p className="text-[11px] text-forest/65">{weatherNote}</p>}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[
              ["N", t("ai.crop.nitrogen"), "0", "200", "1"],
              ["P", t("ai.crop.phosphorus"), "0", "200", "1"],
              ["K", t("ai.crop.potassium"), "0", "250", "1"],
              ["temperature", t("ai.crop.temp"), "-5", "55", "0.1"],
              ["humidity", t("ai.crop.humidity"), "5", "100", "0.5"],
              ["ph", t("ai.crop.ph"), "3", "10", "0.1"],
            ].map(([field, label, min, max, step]) => (
              <label key={field} className="text-[12px] font-bold text-forest">
                {label}
                <input
                  type="number"
                  required
                  min={min}
                  max={max}
                  step={step}
                  value={form[field]}
                  onChange={(e) => set(field, e.target.value)}
                  className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
                />
              </label>
            ))}
            <label className="col-span-2 text-[12px] font-bold text-forest sm:col-span-3">
              {t("ai.crop.rainfall")}
              <input
                type="number"
                required
                min="0"
                max="3000"
                step="1"
                value={form.rainfall}
                onChange={(e) => set("rainfall", e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy || notTrained}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3] disabled:opacity-55"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sprout className="h-4 w-4 text-gold" />}
            {t("ai.crop.submit")}
          </button>
        </form>

        <div className="rounded-2xl border border-forest/12 bg-white p-4">
          {!result ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-forest/45">
              <Sprout className="h-10 w-10" />
              <p className="mt-2 max-w-[28ch] text-[13px]">{t("ai.crop.sub")}</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-forest/50">
                    {t("ai.crop.top3")}
                  </p>
                  <p className="font-display text-[22px] capitalize text-forest">
                    {result.recommended_crop}
                  </p>
                </div>
                <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[12px] font-extrabold text-[#166534]">
                  {t("ai.crop.confidence")}: {(result.confidence * 100).toFixed(1)}%
                </span>
              </div>

              <div className="space-y-2">
                {(result.top_candidates || []).map((c, idx) => {
                  const pct = Math.round(c.probability * 1000) / 10;
                  return (
                    <div key={c.crop} className="rounded-xl border border-forest/10 bg-secondary/40 p-2.5">
                      <div className="flex justify-between text-[13px] font-bold text-forest">
                        <span className="capitalize">
                          #{idx + 1} {c.crop}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white">
                        <div
                          className="h-full rounded-full bg-forest transition-all"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-secondary/60 p-3 text-[12.5px] text-forest">
                <p className="font-bold">{t("ai.crop.why")}</p>
                <p className="mt-0.5 text-forest/85">{result.explanation}</p>
              </div>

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
                <span>
                  {result.disclaimer} (Model v{result.model_version})
                </span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
