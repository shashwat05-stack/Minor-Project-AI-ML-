import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CloudRain, Droplets, Wind, Volume2, CloudSun, Sun, TriangleAlert, ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { DISTRICTS, getWeather, SEASON_OUTLOOK } from "@/lib/demoData";
import { speak } from "@/lib/speech";
import { fmtDate } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/mausam")({
  head: () => ({ meta: [{ title: "Mausam — Kisan Sangwari" }] }),
  component: Mausam,
});

function Mausam() {
  const { t, lang } = useI18n();
  const { district, setDistrict } = useApp();
  const [showSeason, setShowSeason] = useState(true);

  const dId = district || "durg";
  const weather = useMemo(() => getWeather(dId), [dId]);
  const districtLabel = DISTRICTS.find((d) => d.id === dId)?.name || "Durg";
  const rainSoon = weather.days.slice(0, 2).some((d) => d.rain > 60);

  const readOut = () => {
    const text = `${districtLabel}. Now ${weather.now.temp} degrees, ${weather.now.condition}. Humidity ${weather.now.humidity} percent. Rain chance today ${weather.days[0].rain} percent.`;
    if (!speak(text, lang)) toast.error("Your browser cannot read aloud");
  };

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("weather.title")}</h1>
          <p className="text-[13px] text-muted-foreground">{t("weather.sub")}</p>
        </div>
        <select
          value={dId}
          onChange={(e) => setDistrict(e.target.value)}
          aria-label={t("common.district")}
          className="min-h-11 rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-bold text-forest"
        >
          {DISTRICTS.map((d) => <option key={d.id} value={d.id}>{lang === "en" ? d.name : d.hi}</option>)}
        </select>
      </div>

      {rainSoon && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-bastar/40 bg-[#FEF2F2] p-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-bastar text-white"><TriangleAlert className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-extrabold text-[#7F1D1D]">{t("weather.rain")}</p>
            <p className="text-[12px] text-[#7F1D1D]/80">{t("home.emergencySub")}</p>
          </div>
          <Link to="/rent" className="flex min-h-11 items-center gap-1 rounded-xl bg-bastar px-3 text-[12.5px] font-bold text-white">
            {t("weather.pool")} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.3fr]">
        <div className="rounded-2xl bg-gradient-to-br from-forest to-forest-mid p-4 text-[#FDF6E3]">
          <p className="text-[12px] font-bold uppercase tracking-wider opacity-70">{districtLabel} • {t("weather.now")}</p>
          <div className="mt-1 flex items-end gap-2">
            <CloudSun className="h-9 w-9 text-gold" />
            <p className="font-display text-[46px] leading-none">{weather.now.temp}°</p>
          </div>
          <p className="text-[13px] opacity-85">{weather.now.condition}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/10 p-2">
              <Droplets className="mx-auto h-4 w-4 text-gold" />
              <p className="mt-1 text-[13px] font-bold">{weather.now.humidity}%</p>
              <p className="text-[10px] opacity-70">{t("weather.humidity")}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2">
              <Wind className="mx-auto h-4 w-4 text-gold" />
              <p className="mt-1 text-[13px] font-bold">{weather.now.wind} km/h</p>
              <p className="text-[10px] opacity-70">{t("weather.wind")}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2">
              <CloudRain className="mx-auto h-4 w-4 text-gold" />
              <p className="mt-1 text-[13px] font-bold">{weather.days[0].rain}%</p>
              <p className="text-[10px] opacity-70">{t("weather.chance")}</p>
            </div>
          </div>
          <button onClick={readOut} className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-gold text-[13px] font-extrabold text-forest">
            <Volume2 className="h-4 w-4" /> {t("common.listen")}
          </button>
          <p className="mt-2 text-[10.5px] opacity-60">{t("weather.updated")}: {fmtDate(weather.updated)}</p>
        </div>

        <div className="rounded-2xl border border-forest/12 bg-white p-4">
          <h2 className="text-[14px] font-extrabold text-forest">{t("weather.forecast")}</h2>
          <div className="mt-2 space-y-1.5">
            {weather.days.map((d, i) => (
              <div key={d.date} className="flex items-center gap-2 rounded-lg bg-secondary/60 px-2.5 py-1.5">
                <span className="w-14 shrink-0 text-[11.5px] font-bold text-forest/60">{i === 0 ? t("weather.now") : fmtDate(d.date).slice(0, 6)}</span>
                {d.rain > 60 ? <CloudRain className="h-4 w-4 text-[#1E40AF]" /> : <Sun className="h-4 w-4 text-gold" />}
                <span className="flex-1 text-[12px] text-forest/70">{d.condition}</span>
                <span className="text-[12px] font-bold text-forest">{d.max}° / {d.min}°</span>
                <span className="w-10 text-right text-[11.5px] font-bold text-[#1E40AF]">{d.rain}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-forest/12 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-extrabold text-forest">{t("weather.seasonal")}</h2>
          <button onClick={() => setShowSeason((s) => !s)} className="text-[12px] font-bold text-forest-mid">{showSeason ? "−" : "+"}</button>
        </div>
        <p className="mt-0.5 text-[11.5px] font-semibold text-[#7A4A05]">{t("weather.seasonalNote")}</p>
        {showSeason && (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-forest/45">
                  <th className="py-1.5">Month</th>
                  <th className="py-1.5">Rainfall</th>
                  <th className="py-1.5">Temperature</th>
                  <th className="py-1.5">Crop calendar</th>
                  <th className="py-1.5">Machinery</th>
                </tr>
              </thead>
              <tbody>
                {SEASON_OUTLOOK.map((r) => (
                  <tr key={r.month} className="border-t border-forest/10">
                    <td className="py-1.5 font-bold text-forest">{r.month}</td>
                    <td className={`py-1.5 font-semibold ${r.rainfall === "above" ? "text-[#1E40AF]" : r.rainfall === "below" ? "text-[#991B1B]" : "text-forest/70"}`}>{r.rainfall}</td>
                    <td className="py-1.5 text-forest/70">{r.temp}</td>
                    <td className="py-1.5 text-forest/70">{r.crop}</td>
                    <td className="py-1.5 text-forest/70">{r.machine}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}