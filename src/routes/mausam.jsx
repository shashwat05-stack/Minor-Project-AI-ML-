import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  Droplets,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sprout,
  Sun,
  Thermometer,
  Tractor,
  Volume2,
  WifiOff,
  Wind,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SPEECH_LANG, useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { MAP_DISTRICTS } from "@/lib/cgMapData";
import { mlApi } from "@/lib/api";

export const Route = createFileRoute("/mausam")({
  head: () => ({ meta: [{ title: "Mausam & Farm Weather Advisor — Kisan Sangwari" }] }),
  component: Mausam,
});

const FARM_STORAGE_KEY = "ks_my_farm_v1";
const WEATHER_LOCAL_PREFIX = "ks_mausam_cache_";

const CROPS = [
  { id: "paddy", en: "Paddy (Dhan)", hi: "धान", cg: "धान" },
  { id: "wheat", en: "Wheat (Gehun)", hi: "गेहूँ", cg: "गहूँ" },
  { id: "maize", en: "Maize (Makka)", hi: "मक्का", cg: "मकई" },
  { id: "millet", en: "Millets (Kodo/Kutki/Ragi)", hi: "कोदो/कुटकी/रागी", cg: "कोदो-कुटकी-मड़िया" },
];

function WmoIcon({ code, className = "h-5 w-5" }) {
  const c = Number(code || 0);
  if (c >= 95) return <CloudLightning className={`${className} text-amber-600`} />;
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return <CloudRain className={`${className} text-blue-600`} />;
  if (c >= 51 && c <= 57) return <CloudDrizzle className={`${className} text-sky-600`} />;
  if (c === 0) return <Sun className={`${className} text-amber-500`} />;
  return <Cloud className={`${className} text-forest/65`} />;
}

function formatDayShort(isoDate, isToday, lang, todayLabel) {
  if (isToday) return todayLabel;
  try {
    const dt = new Date(`${isoDate}T00:00:00`);
    const loc = lang === "en" ? "en-IN" : "hi-IN";
    return dt.toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "short" });
  } catch {
    return isoDate;
  }
}

function formatTimeShort(isoTs) {
  if (!isoTs) return "—";
  try {
    return new Date(isoTs).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoTs;
  }
}

function loadSavedFarm() {
  if (typeof window === "undefined") return { crop: "paddy", sowingDate: "", areaAcres: 3 };
  try {
    const raw = window.localStorage.getItem(FARM_STORAGE_KEY);
    if (!raw) return { crop: "paddy", sowingDate: "", areaAcres: 3 };
    const parsed = JSON.parse(raw);
    return {
      crop: parsed?.crop || "paddy",
      sowingDate: parsed?.sowingDate || "",
      areaAcres: Number(parsed?.areaAcres) || 3,
    };
  } catch {
    return { crop: "paddy", sowingDate: "", areaAcres: 3 };
  }
}

function Mausam() {
  const { t, lang } = useI18n();
  const { district, setDistrict, pushNotification } = useApp();

  const [districtsList, setDistrictsList] = useState(() =>
    MAP_DISTRICTS.map((d) => ({ id: d.id, name: d.name, hi: d.hi, cg: d.hi, zone: d.zone }))
  );
  const [forecastDays, setForecastDays] = useState(8);
  const [myFarm, setMyFarm] = useState(loadSavedFarm);
  const [weatherData, setWeatherData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [offlineLocalAgeMin, setOfflineLocalAgeMin] = useState(null);

  const [expandedRule, setExpandedRule] = useState(null);
  const [explaining, setExplaining] = useState(false);
  const [explanation, setExplanation] = useState(null);

  // Alert subscription form state
  const [rainThresh, setRainThresh] = useState(35);
  const [windThresh, setWindThresh] = useState(35);
  const [tempThresh, setTempThresh] = useState(41);
  const [phone, setPhone] = useState("");
  const [submittingSub, setSubmittingSub] = useState(false);
  const [subResult, setSubResult] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);

  const dId = (district || "durg").toLowerCase();

  useEffect(() => {
    mlApi
      .getWeatherDistricts()
      .then((list) => {
        if (Array.isArray(list) && list.length >= 25) {
          setDistrictsList(list);
        }
      })
      .catch(() => {});
    mlApi
      .getWeatherSubscriptions()
      .then((list) => {
        if (Array.isArray(list)) setSubscriptions(list);
      })
      .catch(() => {});
  }, []);

  const persistFarm = (patch) => {
    setMyFarm((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const fetchForecast = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    setOfflineLocalAgeMin(null);
    setExplanation(null);
    try {
      const data = await mlApi.getWeatherForecast({
        district: dId,
        days: forecastDays,
        crop: myFarm.crop,
        sowingDate: myFarm.sowingDate,
        areaAcres: myFarm.areaAcres,
      });
      setWeatherData(data);
      try {
        window.localStorage.setItem(
          `${WEATHER_LOCAL_PREFIX}${dId}`,
          JSON.stringify({ savedAt: Date.now(), data })
        );
      } catch {
        // ignore storage quota
      }
    } catch (err) {
      let restored = false;
      try {
        const cachedRaw = window.localStorage.getItem(`${WEATHER_LOCAL_PREFIX}${dId}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed?.data) {
            setWeatherData(parsed.data);
            setOfflineLocalAgeMin(Math.max(1, Math.round((Date.now() - parsed.savedAt) / 60000)));
            restored = true;
          }
        }
      } catch {
        // ignore storage read issues
      }
      if (!restored) {
        setFetchError(err?.message || "Weather backend unreachable.");
      }
    } finally {
      setLoading(false);
    }
  }, [dId, forecastDays, myFarm.crop, myFarm.sowingDate, myFarm.areaAcres]);

  useEffect(() => {
    fetchForecast();
  }, [fetchForecast]);

  const speakText = (text) => {
    if (typeof window === "undefined" || !window.speechSynthesis || !text) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[lang] || "hi-IN";
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const handleExplainSimply = async () => {
    if (!weatherData) return;
    setExplaining(true);
    try {
      const payload = {
        district_id: dId,
        lang,
        weather_summary: {
          district_name: weatherData.district.name,
          temp_c: weatherData.current.temp_c,
          humidity_pct: weatherData.current.humidity_pct,
          wind_speed_kmh: weatherData.current.wind_speed_kmh,
          today_rain_mm: weatherData.daily?.[0]?.precip_sum_mm ?? 0,
          today_rain_prob_pct: weatherData.daily?.[0]?.precip_prob_max_pct ?? 0,
          imd_category: weatherData.daily?.[0]?.imd_category?.label_en || "Dry",
          alert: weatherData.alert ? weatherData.alert.title : "None",
          advisories: (weatherData.advisories || []).slice(0, 4).map((a) => ({
            title: a.title,
            status: a.status,
            headline: a.headline,
          })),
          my_farm_stage: weatherData.my_farm?.stage_name,
        },
      };
      const res = await mlApi.explainWeather(payload);
      setExplanation(res);
    } catch {
      setExplanation({
        model_label: t("weather.explainLabel"),
        used_gemini: false,
        summary_text: `${weatherData.district.name}: ${weatherData.current.temp_c}°C, wind ${weatherData.current.wind_speed_kmh} km/h, today rain ${weatherData.daily?.[0]?.precip_sum_mm ?? 0} mm.`,
        grounding_note: "Generated offline strictly from current display numbers.",
      });
    } finally {
      setExplaining(false);
    }
  };

  const handleSubscribe = async (e) => {
    e.preventDefault();
    setSubmittingSub(true);
    try {
      const rec = await mlApi.subscribeWeatherAlert({
        district_id: dId,
        district_name: weatherData?.district?.name || dId,
        rain_mm_threshold: Number(rainThresh),
        wind_kmh_threshold: Number(windThresh),
        temp_max_threshold: Number(tempThresh),
        channel: phone.trim() ? "whatsapp_preview" : "in_app",
        phone: phone.trim() || null,
        lang,
      });
      setSubResult(rec);
      setSubscriptions((prev) => [rec, ...prev.slice(0, 4)]);
      pushNotification?.(
        "Mausam Alert",
        `${rec.district_name}: ${rec.trigger_reason}`,
        "/mausam"
      );
    } catch {
      pushNotification?.("Mausam Alert", t("weather.subSaved"), "/mausam");
    } finally {
      setSubmittingSub(false);
    }
  };

  const chartDailyData = useMemo(() => {
    if (!weatherData?.daily) return [];
    return weatherData.daily.map((d) => ({
      day: d.is_today ? t("weather.today") : d.date.slice(5),
      rainMm: d.precip_sum_mm,
      rainProb: d.precip_prob_max_pct,
      tMax: d.temp_max_c,
      tMin: d.temp_min_c,
    }));
  }, [weatherData, t]);

  const hourlyStrip = useMemo(() => {
    if (!weatherData?.hourly_48h) return [];
    // Sample every 3 hours across next 48 hours -> crisp 16-card timeline
    return weatherData.hourly_48h.filter((_, idx) => idx % 3 === 0);
  }, [weatherData]);

  const sortedDistricts = useMemo(() => {
    return [...districtsList].sort((a, b) => a.name.localeCompare(b.name));
  }, [districtsList]);

  const districtDisplay = (d) => {
    if (!d) return "";
    if (lang === "cg") return d.cg || d.hi || d.name;
    if (lang === "hi") return d.hi || d.name;
    return d.name;
  };

  const imdLabel = (cat) => {
    if (!cat) return "";
    if (lang === "cg") return cat.label_cg || cat.label_hi || cat.label_en;
    if (lang === "hi") return cat.label_hi || cat.label_en;
    return cat.label_en;
  };

  const isOffline = Boolean(weatherData?.is_offline_cache || offlineLocalAgeMin !== null);
  const ageMinutes = offlineLocalAgeMin ?? weatherData?.cache_age_minutes ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-3 py-5 sm:px-5">
      {/* Header & All-33 District Picker */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">
            {t("weather.title")}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">{t("weather.sub")}</p>
          {weatherData && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] font-semibold text-forest/70">
              <span>{weatherData.source}</span>
              <span>•</span>
              <span>
                {t("weather.updated")}: {formatTimeShort(weatherData.cached_at)}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-forest/15 bg-white px-2.5">
            <MapPin className="h-4 w-4 text-forest/65" />
            <select
              aria-label={t("common.district")}
              value={dId}
              onChange={(e) => setDistrict(e.target.value)}
              className="min-h-11 bg-transparent text-[13.5px] font-bold text-forest focus:outline-none"
            >
              {sortedDistricts.map((d) => (
                <option key={d.id} value={d.id}>
                  {districtDisplay(d)} ({d.zone})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={fetchForecast}
            aria-label="Refresh forecast"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-forest/15 bg-white px-3 text-[13px] font-bold text-forest hover:bg-secondary/60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <a
            href="https://mausam.imd.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-forest px-3.5 text-[12.5px] font-extrabold text-[#FDF6E3] hover:opacity-95"
          >
            {t("weather.checkImd")} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </header>

      {/* Offline Cache Warning Banner */}
      {isOffline && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900"
        >
          <span className="flex items-center gap-2 font-bold">
            <WifiOff className="h-4 w-4 shrink-0" />
            {t("weather.offlineBanner")} — Last updated {Math.round(ageMinutes)} min ago, offline
          </span>
        </div>
      )}

      {fetchError && !weatherData && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-[13.5px] text-red-900">
          <p className="font-bold">Weather service offline</p>
          <p className="mt-1">{fetchError}</p>
        </div>
      )}

      {loading && !weatherData && (
        <div className="grid gap-3 md:grid-cols-3">
          <div className="h-44 animate-pulse rounded-2xl bg-forest/10 md:col-span-2" />
          <div className="h-44 animate-pulse rounded-2xl bg-forest/10" />
        </div>
      )}

      {weatherData && (
        <>
          {/* Computed Alert Box — strictly computed from real forecast data, NEVER hardcoded */}
          {weatherData.alert ? (
            <section
              className={`rounded-2xl border p-4 ${
                weatherData.alert.severity === "warning"
                  ? "border-red-300 bg-red-50 text-red-950"
                  : weatherData.alert.severity === "watch"
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-sky-300 bg-sky-50 text-sky-950"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-[15px] font-extrabold">{weatherData.alert.title}</p>
                    <p className="mt-0.5 text-[13px] opacity-90">{weatherData.alert.summary}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {weatherData.alert.storm_alert_active && (
                    <Link
                      to="/rent"
                      search={{ district: dId, type: "Combine Harvester" }}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-bastar px-3 text-[12.5px] font-bold text-white"
                    >
                      <Tractor className="h-4 w-4" /> {t("weather.bookNow")}
                    </Link>
                  )}
                  <a
                    href={weatherData.alert.official_imd_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-current/25 bg-white/80 px-3 text-[12.5px] font-bold"
                  >
                    {t("weather.checkImd")} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </section>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-[13px] text-emerald-950">
              <span className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                {t("weather.noAlert")}
              </span>
              <span className="text-[11.5px] font-semibold text-emerald-800/80">
                IMD Today: {imdLabel(weatherData.daily?.[0]?.imd_category)} ({weatherData.daily?.[0]?.precip_sum_mm ?? 0} mm)
              </span>
            </div>
          )}

          {/* NOW Card + Wind / Field Conditions Card + Explain Simply Button */}
          <section className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl bg-gradient-to-br from-[#133316] to-[#235629] p-5 text-[#FDF6E3] lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11.5px] font-extrabold uppercase tracking-wider text-gold">
                    {t("weather.now")} • {districtDisplay(weatherData.district)}
                  </p>
                  <div className="mt-1.5 flex items-baseline gap-3">
                    <span className="font-display text-[48px] leading-none">
                      {weatherData.current.temp_c}
                      <span className="font-sans text-[28px] font-bold">°C</span>
                    </span>
                    <span className="text-[15px] font-semibold text-[#FDF6E3]/90">
                      {weatherData.current.condition_label}
                    </span>
                  </div>
                  {weatherData.current.apparent_temp_c != null && (
                    <p className="mt-0.5 text-[12px] text-[#FDF6E3]/75">
                      {t("weather.feelsLike")}: {weatherData.current.apparent_temp_c}°C • Today max{" "}
                      {weatherData.daily?.[0]?.temp_max_c}° / min {weatherData.daily?.[0]?.temp_min_c}°
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExplainSimply}
                    disabled={explaining}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gold px-3.5 text-[12.5px] font-extrabold text-forest hover:brightness-95"
                  >
                    {explaining ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {t("weather.explainBtn")}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl bg-white/10 p-2.5">
                  <p className="flex items-center gap-1 text-[11px] text-[#FDF6E3]/75">
                    <Droplets className="h-3.5 w-3.5 text-sky-300" /> {t("weather.humidity")}
                  </p>
                  <p className="mt-0.5 text-[16px] font-extrabold">{weatherData.current.humidity_pct}%</p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <p className="flex items-center gap-1 text-[11px] text-[#FDF6E3]/75">
                    <Wind className="h-3.5 w-3.5 text-emerald-300" /> {t("weather.wind")}
                  </p>
                  <p className="mt-0.5 text-[16px] font-extrabold">
                    {weatherData.current.wind_speed_kmh} km/h
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <p className="flex items-center gap-1 text-[11px] text-[#FDF6E3]/75">
                    <CloudRain className="h-3.5 w-3.5 text-blue-300" /> {t("weather.rain")} ({t("weather.today")})
                  </p>
                  <p className="mt-0.5 text-[16px] font-extrabold">
                    {weatherData.daily?.[0]?.precip_sum_mm ?? 0} mm
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <p className="flex items-center gap-1 text-[11px] text-[#FDF6E3]/75">
                    <Sun className="h-3.5 w-3.5 text-amber-300" /> {t("weather.uvIndex")}
                  </p>
                  <p className="mt-0.5 text-[16px] font-extrabold">
                    {weatherData.current.uv_index ?? weatherData.daily?.[0]?.uv_max ?? "—"}
                  </p>
                </div>
              </div>
            </div>

            {/* Wind & Soil Agronomic Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-forest/15 bg-white p-4">
              <div>
                <p className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wider text-forest/70">
                  <Wind className="h-4 w-4 text-forest" /> {t("weather.windCard")}
                </p>
                <div className="mt-3 space-y-2.5 text-[13px]">
                  <div className="flex items-center justify-between border-b border-forest/10 pb-2">
                    <span className="text-forest/70">{t("weather.gusts")}</span>
                    <strong className="text-forest">{weatherData.current.wind_gusts_kmh} km/h</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-forest/10 pb-2">
                    <span className="text-forest/70">{t("weather.soilMoisture")} (0–7 cm)</span>
                    <strong className="text-forest">
                      {weatherData.current.soil_moisture_m3 != null
                        ? `${weatherData.current.soil_moisture_m3.toFixed(2)} m³/m³`
                        : "—"}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-forest/10 pb-2">
                    <span className="text-forest/70">{t("weather.et0")} ({t("weather.today")})</span>
                    <strong className="text-forest">
                      {weatherData.daily?.[0]?.et0_sum_mm != null
                        ? `${weatherData.daily[0].et0_sum_mm} mm`
                        : "—"}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-forest/70">IMD Class</span>
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11.5px] font-extrabold text-forest">
                      {imdLabel(weatherData.daily?.[0]?.imd_category)}
                    </span>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[11px] text-forest/55">
                Lat {weatherData.district.latitude}, Lon {weatherData.district.longitude}
              </p>
            </div>
          </section>

          {/* Language Model Summary Box (when triggered) */}
          {explanation && (
            <section className="rounded-2xl border border-gold/50 bg-[#FFFDF7] p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-gold" />
                  <span className="text-[13px] font-extrabold text-forest">
                    {explanation.model_label || t("weather.explainLabel")}
                  </span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-bold text-forest/70">
                    {explanation.used_gemini ? "Gemini Flash" : "Grounded Template"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => speakText(explanation.summary_text)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-forest px-3 text-[12px] font-bold text-[#FDF6E3]"
                >
                  <Volume2 className="h-4 w-4" /> {t("weather.listen")}
                </button>
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-forest">{explanation.summary_text}</p>
              <p className="mt-1 text-[11px] text-forest/60">{explanation.grounding_note}</p>
            </section>
          )}

          {/* 48-Hour Hourly Strip */}
          <section className="rounded-2xl border border-forest/15 bg-white p-4">
            <h2 className="text-[15px] font-extrabold text-forest">{t("weather.hourlyTitle")}</h2>
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-2">
              {hourlyStrip.map((h) => (
                <div
                  key={h.time}
                  className="flex min-w-[96px] shrink-0 flex-col items-center rounded-xl border border-forest/10 bg-secondary/45 p-2.5 text-center"
                >
                  <span className="text-[11px] font-bold text-forest/70">
                    {h.time.slice(5, 10)} {h.hour_label}
                  </span>
                  <WmoIcon code={h.weather_code} className="my-1.5 h-5 w-5" />
                  <span className="text-[14px] font-extrabold text-forest">{h.temp_c}°</span>
                  <span className="text-[10.5px] font-semibold text-blue-700">
                    {h.precip_mm} mm ({h.precip_prob_pct}%)
                  </span>
                  <span className="text-[10px] text-forest/65">{h.wind_speed_kmh} km/h</span>
                </div>
              ))}
            </div>
          </section>

          {/* Rainfall + Temp Charts */}
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-forest/15 bg-white p-4">
              <h3 className="text-[14px] font-extrabold text-forest">{t("weather.rainChart")}</h3>
              <div className="mt-2 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartDailyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar yAxisId="left" dataKey="rainMm" name="Rain (mm)" fill="#1B431E" radius={[4, 4, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="rainProb"
                      name="Chance (%)"
                      stroke="#D97706"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-white p-4">
              <h3 className="text-[14px] font-extrabold text-forest">{t("weather.tempChart")}</h3>
              <div className="mt-2 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartDailyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="tMax"
                      name="Max (°C)"
                      stroke="#B45309"
                      fill="#FEF3C7"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="tMin"
                      name="Min (°C)"
                      stroke="#0369A1"
                      fill="#E0F2FE"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Daily Forecast (Today + next 7 days OR up to 16 days, NO duplicated "Now" row) */}
          <section className="rounded-2xl border border-forest/15 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-extrabold text-forest">
                {forecastDays >= 16 ? t("weather.forecast16") : t("weather.forecast")}
              </h2>
              <div className="inline-flex rounded-xl border border-forest/15 bg-secondary/50 p-1">
                <button
                  type="button"
                  onClick={() => setForecastDays(8)}
                  className={`min-h-9 rounded-lg px-3 text-[12px] font-bold transition ${
                    forecastDays === 8 ? "bg-forest text-[#FDF6E3]" : "text-forest"
                  }`}
                >
                  {t("weather.toggle7")}
                </button>
                <button
                  type="button"
                  onClick={() => setForecastDays(16)}
                  className={`min-h-9 rounded-lg px-3 text-[12px] font-bold transition ${
                    forecastDays === 16 ? "bg-forest text-[#FDF6E3]" : "text-forest"
                  }`}
                >
                  {t("weather.toggle16")}
                </button>
              </div>
            </div>

            <div className="mt-3 divide-y divide-forest/10">
              {weatherData.daily.map((d) => (
                <div
                  key={d.date}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                >
                  <div className="flex min-w-[140px] items-center gap-2">
                    <WmoIcon code={d.weather_code} className="h-5 w-5 shrink-0" />
                    <div>
                      <p className="font-bold text-forest">
                        {formatDayShort(d.date, d.is_today, lang, t("weather.today"))}
                      </p>
                      <p className="text-[11px] text-forest/65">{d.condition_label}</p>
                    </div>
                  </div>

                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-forest">
                    {imdLabel(d.imd_category)}
                  </span>

                  <span className="flex items-center gap-1 font-semibold text-blue-700">
                    <Droplets className="h-3.5 w-3.5" />
                    {d.precip_sum_mm} mm ({d.precip_prob_max_pct}%)
                  </span>

                  <span className="text-[12px] text-forest/75">
                    <Wind className="mr-1 inline h-3.5 w-3.5" />
                    {d.wind_max_kmh} km/h
                  </span>

                  <span className="font-extrabold text-forest">
                    {d.temp_min_c}° / {d.temp_max_c}°C
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Transparent Rule-Based Advisories */}
          <section className="rounded-2xl border border-forest/15 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sprout className="h-5 w-5 text-forest" />
                <h2 className="text-[16px] font-extrabold text-forest">{t("weather.advTitle")}</h2>
              </div>
              <span className="rounded-full bg-gold/25 px-3 py-0.5 text-[11px] font-extrabold text-[#7A4A05]">
                {t("weather.ruleLabel")}
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {weatherData.advisories.map((adv) => {
                const badgeClass =
                  adv.status === "good"
                    ? "bg-emerald-100 text-emerald-900 border-emerald-200"
                    : adv.status === "caution"
                      ? "bg-amber-100 text-amber-900 border-amber-200"
                      : "bg-red-100 text-red-900 border-red-200";
                const isOpen = expandedRule === adv.key;
                return (
                  <article
                    key={adv.key}
                    className="flex flex-col justify-between rounded-xl border border-forest/12 bg-secondary/35 p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13.5px] font-extrabold text-forest">{adv.title}</h3>
                        <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${badgeClass}`}>
                          {adv.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] font-bold text-forest">{adv.headline}</p>
                      <p className="mt-1 text-[12px] leading-snug text-forest/80">{adv.reason}</p>
                      {adv.disclaimer && (
                        <p className="mt-1.5 flex items-start gap-1 rounded-lg bg-amber-50 p-1.5 text-[11px] font-semibold text-amber-900">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          {t("weather.riskNotDiagnosis")}
                        </p>
                      )}
                    </div>

                    <div className="mt-2 pt-2 border-t border-forest/10">
                      <button
                        type="button"
                        onClick={() => setExpandedRule(isOpen ? null : adv.key)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-forest/70 hover:text-forest"
                      >
                        <Info className="h-3.5 w-3.5" /> {t("weather.ruleLabel")} threshold
                      </button>
                      {isOpen && (
                        <p className="mt-1 text-[11px] leading-snug text-forest/70">{adv.threshold_basis}</p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* My Farm Settings + Crop Stage Calendar + Rental Marketplace Bridge */}
          <section className="rounded-2xl border border-forest/15 bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-forest" />
                <h2 className="text-[16px] font-extrabold text-forest">{t("weather.myFarmTitle")}</h2>
              </div>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-forest/75">
                {t("weather.ruleLabel")} • IGKV / ICAR
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-[12.5px] font-bold text-forest">
                {t("weather.crop")}
                <select
                  value={myFarm.crop}
                  onChange={(e) => persistFarm({ crop: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold text-forest"
                >
                  {CROPS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === "cg" ? c.cg : lang === "hi" ? c.hi : c.en}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[12.5px] font-bold text-forest">
                {t("weather.sowingDate")}
                <input
                  type="date"
                  value={myFarm.sowingDate}
                  onChange={(e) => persistFarm({ sowingDate: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold text-forest"
                />
              </label>

              <label className="text-[12.5px] font-bold text-forest">
                {t("weather.areaAcres")}
                <input
                  type="number"
                  min="0.5"
                  max="200"
                  step="0.5"
                  value={myFarm.areaAcres}
                  onChange={(e) => persistFarm({ areaAcres: Number(e.target.value) || 1 })}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold text-forest"
                />
              </label>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-forest/12 bg-secondary/35 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase text-forest/65">{t("weather.stage")}</span>
                  {weatherData.my_farm.days_after_sowing != null && (
                    <span className="rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-bold text-[#FDF6E3]">
                      {weatherData.my_farm.days_after_sowing} DAS
                    </span>
                  )}
                </div>
                <p className="text-[15px] font-extrabold text-forest">
                  {lang === "cg"
                    ? weatherData.my_farm.stage_cg
                    : lang === "hi"
                      ? weatherData.my_farm.stage_hi
                      : weatherData.my_farm.stage_name}
                </p>
                <p className="text-[12px] font-semibold text-forest/75">
                  {t("weather.weeklyTasks")}:
                </p>
                <ul className="space-y-1 text-[12.5px] text-forest/85">
                  {weatherData.my_farm.weekly_tasks.map((task, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                      <span>{task}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-forest/12 bg-secondary/35 p-3.5 space-y-2.5">
                <p className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-forest">
                  <Tractor className="h-4 w-4 text-bastar" /> {t("weather.rentalTitle")}
                </p>
                <div className="space-y-2">
                  {weatherData.my_farm.rental_recommendations.map((rec) => (
                    <div
                      key={rec.machine_type}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-forest/10 bg-white p-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-extrabold text-forest">{rec.machine_type}</p>
                        <p className="text-[11.5px] text-forest/75">{rec.reason}</p>
                        <p className="mt-0.5 text-[11px] font-bold text-emerald-800">
                          {t("weather.bestDays")}: {rec.best_dates.join(", ")}
                        </p>
                      </div>
                      <Link
                        to="/rent"
                        search={{ district: dId, type: rec.machine_type }}
                        className="inline-flex min-h-9 shrink-0 items-center rounded-lg bg-forest px-3 text-[12px] font-bold text-[#FDF6E3]"
                      >
                        {t("weather.bookNow")} →
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Continuous Next 5 Months Seasonal Rainfall Outlook */}
          <section className="rounded-2xl border border-forest/15 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[20px] text-forest">{t("weather.seasonal")}</h2>
                <p className="text-[12px] text-forest/70">{t("weather.seasonalNote")}</p>
              </div>
              <span className="rounded-full bg-gold/25 px-3 py-1 text-[11px] font-extrabold text-[#7A4A05]">
                {t("weather.seasonalIndicative")}
              </span>
            </div>

            <div className="rounded-xl border border-forest/10 bg-secondary/45 p-3 text-[12px] text-forest/85 space-y-1">
              <p>
                <strong>Model:</strong> {weatherData.seasonal_outlook.model_name} •{" "}
                <strong>Status:</strong> {weatherData.seasonal_outlook.status} •{" "}
                <strong>Test split:</strong> {weatherData.seasonal_outlook.test_years}
              </p>
              <p>{weatherData.seasonal_outlook.honest_score_note}</p>
            </div>

            <div className="grid gap-3 md:grid-cols-5">
              {weatherData.seasonal_outlook.months.map((m) => (
                <article
                  key={`${m.year}-${m.month_index}`}
                  className="flex flex-col justify-between rounded-xl border border-forest/12 bg-secondary/25 p-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[13.5px] font-extrabold text-forest">{m.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          m.tercile === "above"
                            ? "bg-emerald-100 text-emerald-900"
                            : m.tercile === "below"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-sky-100 text-sky-900"
                        }`}
                      >
                        {m.tercile}
                      </span>
                    </div>
                    <p className="mt-1 text-[18px] font-extrabold text-forest">{m.predicted_mm} mm</p>
                    <p className="text-[11px] text-forest/65">
                      Normal: {m.climatology_mm} mm • {m.temp_range_c}
                    </p>

                    {/* Tercile probability stacked bar */}
                    <div className="mt-2">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-forest/10">
                        <div
                          style={{ width: `${m.tercile_probs.below}%` }}
                          className="bg-amber-500"
                          title={`Below: ${m.tercile_probs.below}%`}
                        />
                        <div
                          style={{ width: `${m.tercile_probs.normal}%` }}
                          className="bg-sky-600"
                          title={`Normal: ${m.tercile_probs.normal}%`}
                        />
                        <div
                          style={{ width: `${m.tercile_probs.above}%` }}
                          className="bg-emerald-700"
                          title={`Above: ${m.tercile_probs.above}%`}
                        />
                      </div>
                      <div className="mt-1 flex justify-between text-[10px] text-forest/65">
                        <span>{t("weather.below")} {Math.round(m.tercile_probs.below)}%</span>
                        <span>{t("weather.normal")} {Math.round(m.tercile_probs.normal)}%</span>
                        <span>{t("weather.above")} {Math.round(m.tercile_probs.above)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 border-t border-forest/10 pt-2 text-[11px]">
                    <p className="font-semibold text-forest/85">{m.agronomic_focus}</p>
                    <p className="mt-0.5 font-bold text-bastar">{m.recommended_machine}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Alert Subscription Form + Custom Thresholds + WhatsApp Preview */}
          <section className="rounded-2xl border border-forest/15 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-forest" />
              <h2 className="text-[15.5px] font-extrabold text-forest">{t("weather.subTitle")}</h2>
            </div>

            <form onSubmit={handleSubscribe} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-[12px] font-bold text-forest">
                {t("weather.rainThresh")}
                <input
                  type="number"
                  min="1"
                  max="300"
                  value={rainThresh}
                  onChange={(e) => setRainThresh(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold"
                />
              </label>

              <label className="text-[12px] font-bold text-forest">
                {t("weather.windThresh")}
                <input
                  type="number"
                  min="10"
                  max="120"
                  value={windThresh}
                  onChange={(e) => setWindThresh(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold"
                />
              </label>

              <label className="text-[12px] font-bold text-forest">
                <Thermometer className="mr-1 inline h-3.5 w-3.5" />
                {t("weather.tempThresh")}
                <input
                  type="number"
                  min="30"
                  max="50"
                  value={tempThresh}
                  onChange={(e) => setTempThresh(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold"
                />
              </label>

              <label className="text-[12px] font-bold text-forest">
                {t("weather.phone")}
                <input
                  type="tel"
                  placeholder="98261..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-forest/15 bg-secondary/40 px-3 text-[13px] font-semibold"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={submittingSub}
                  className="min-h-11 w-full rounded-xl bg-forest px-4 text-[13px] font-extrabold text-[#FDF6E3] hover:opacity-95"
                >
                  {submittingSub ? "..." : t("weather.subBtn")}
                </button>
              </div>
            </form>

            {subResult && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest/15 bg-secondary/50 p-3 text-[12.5px]">
                <div>
                  <p className="font-bold text-forest">
                    {t("weather.subSaved")}: {subResult.district_name} — {subResult.trigger_reason}
                  </p>
                </div>
                <a
                  href={subResult.whatsapp_preview_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#25D366] px-3 text-[12px] font-extrabold text-forest"
                >
                  {t("weather.waPreview")} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            {subscriptions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1 text-[11.5px]">
                {subscriptions.slice(0, 3).map((s) => (
                  <span
                    key={s.id}
                    className="rounded-full border border-forest/15 bg-secondary/40 px-2.5 py-1 font-semibold text-forest"
                  >
                    {s.district_name}: ≥{s.rain_mm_threshold}mm / ≥{s.wind_kmh_threshold}km/h
                  </span>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
