import { useEffect, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarRange, Info, Loader2, TrendingUp, TriangleAlert } from "lucide-react";
import { mlApi } from "@/lib/api";
import { PICK } from "@/lib/demoData";
import { inr } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const SERIES_OPTIONS = [
  { id: "maize_keshkal", en: "Maize — Keshkal (Bastar)", hi: "मक्का — केशकाल (बस्तर)", cg: "जोंधरा — केशकाल (बस्तर)" },
  { id: "wheat_bhatapara", en: "Wheat — Bhatapara (Raipur)", hi: "गेहूँ — भाटापारा (रायपुर)", cg: "गहूँ — भाटापारा (रायपुर)" },
  { id: "arhar_munguli", en: "Arhar (Tur) — Munguli (Bilaspur)", hi: "अरहर (तुअर) — मुंगेली (बिलासपुर)", cg: "रहेर (तुअर) — मुंगेली (बिलासपुर)" },
];

export default function MandiPriceForecastPanel() {
  const { lang } = useI18n();
  const [seriesId, setSeriesId] = useState("maize_keshkal");
  const [horizonDays, setHorizonDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadForecast = async (sid = seriesId, h = horizonDays) => {
    setLoading(true);
    setError("");
    try {
      const res = await mlApi.forecastPrice({ series_id: sid, horizon_days: Number(h) });
      setData(res);
    } catch (err) {
      setError(err?.message || "Could not load mandi price forecast.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForecast(seriesId, horizonDays);
  }, [seriesId, horizonDays]);

  const chartData = [];
  if (data) {
    const histTail = (data.history || []).slice(-35);
    histTail.forEach((pt) => {
      chartData.push({
        date: pt.date.slice(5),
        historyPrice: pt.price,
      });
    });
    if (histTail.length > 0 && data.forecast?.length > 0) {
      const lastH = histTail[histTail.length - 1];
      chartData[chartData.length - 1] = {
        ...chartData[chartData.length - 1],
        forecastPrice: lastH.price,
        bandRange: [lastH.price, lastH.price],
      };
    }
    (data.forecast || []).forEach((pt) => {
      chartData.push({
        date: pt.date.slice(5),
        forecastPrice: pt.predicted_price,
        bandRange: [pt.lower_bound, pt.upper_bound],
        lower: pt.lower_bound,
        upper: pt.upper_bound,
      });
    });
  }

  // Next 5 months from last observed month as an honest Seasonal Outlook window (never point forecast)
  const seasonalWindow = (() => {
    if (!data?.seasonal_outlook?.length) return [];
    const lastMonth = Number((data.last_observed_date || "2017-06-01").slice(5, 7)) || 6;
    const byMonth = Object.fromEntries(data.seasonal_outlook.map((m) => [m.month, m]));
    return Array.from({ length: 5 }, (_, i) => {
      const m = ((lastMonth - 1 + i + 1) % 12) + 1;
      return byMonth[m];
    }).filter(Boolean);
  })();

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-forest/15 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#7A4A05]">
              <TrendingUp className="h-3.5 w-3.5" /> Agmarknet Chhattisgarh Time Series
            </span>
            <h2 className="mt-1 font-display text-[20px] text-forest">
              {PICK(lang, "Mandi Price Forecast (7–30 Days) & Seasonal Outlook", "मंडी भाव पूर्वानुमान (7–30 दिन) व मौसमी परिदृश्य", "मंडी भाव अनुमान (7–30 दिन) अउ मौसमी अंदाजा")}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg border border-bastar/30 bg-[#FEF2F2] px-2.5 py-1 text-[11.5px] font-bold text-[#7F1D1D]">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
            {data?.disclaimer || "Indicative forecast, not financial advice"}
          </span>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="price-series" className="mb-1 block text-[12px] font-bold text-forest">
              {PICK(lang, "Crop & Agmarknet Mandi", "फसल एवं मंडी", "फसल अउ मंडी")}
            </label>
            <select
              id="price-series"
              value={seriesId}
              onChange={(e) => setSeriesId(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-forest/15 px-3 text-[13px] font-bold text-forest"
            >
              {SERIES_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {PICK(lang, opt.en, opt.hi, opt.cg)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="price-horizon" className="mb-1 flex justify-between text-[12px] font-bold text-forest">
              <span>{PICK(lang, "Forecast Horizon", "अनुमान अवधि", "कतेक दिन के अनुमान")}</span>
              <span>{horizonDays} days</span>
            </label>
            <input
              id="price-horizon"
              type="range"
              min={7}
              max={30}
              value={horizonDays}
              onChange={(e) => setHorizonDays(Number(e.target.value))}
              className="mt-2 w-full accent-[#1B431E]"
            />
          </div>
        </div>

        {loading && (
          <div className="mt-6 flex items-center justify-center gap-2 py-8 text-[13px] font-semibold text-forest/70">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading Agmarknet forecast...
          </div>
        )}

        {error && !loading && (
          <div className="mt-4 rounded-xl border border-bastar/30 bg-[#FEF2F2] p-3 text-[12.5px] text-[#7F1D1D]">
            {error}
          </div>
        )}

        {data && !loading && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl bg-secondary p-2.5">
                <p className="text-[10.5px] font-bold uppercase text-forest/55">Last Archive Rate</p>
                <p className="text-[17px] font-extrabold text-forest">{inr(data.last_observed_price)}/q</p>
                <p className="text-[10.5px] text-forest/60">{data.last_observed_date}</p>
              </div>
              <div className="rounded-xl bg-secondary p-2.5">
                <p className="text-[10.5px] font-bold uppercase text-forest/55">Day-{data.horizon_days} Indicative</p>
                <p className="text-[17px] font-extrabold text-forest">
                  {inr(data.forecast?.[data.forecast.length - 1]?.predicted_price)}/q
                </p>
                <p className="text-[10.5px] text-forest/60">
                  Band: {inr(data.forecast?.[data.forecast.length - 1]?.lower_bound)}–{inr(data.forecast?.[data.forecast.length - 1]?.upper_bound)}
                </p>
              </div>
              <div className="rounded-xl bg-secondary p-2.5">
                <p className="text-[10.5px] font-bold uppercase text-forest/55">Calendar Coverage</p>
                <p className="text-[17px] font-extrabold text-forest">{data.dataset_coverage?.coverage_pct}%</p>
                <p className="text-[10.5px] text-forest/60">{data.dataset_coverage?.observed_days} observed days</p>
              </div>
              <div className="rounded-xl bg-secondary p-2.5">
                <p className="text-[10.5px] font-bold uppercase text-forest/55">Archive Window</p>
                <p className="text-[13px] font-extrabold text-forest">{data.dataset_coverage?.start_date?.slice(0, 4)}–{data.dataset_coverage?.end_date?.slice(0, 4)}</p>
                <p className="text-[10.5px] text-forest/60">Agmarknet CG backup</p>
              </div>
            </div>

            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
                  <Tooltip
                    formatter={(val, name) => {
                      if (Array.isArray(val)) return [`${inr(val[0])} – ${inr(val[1])}`, "Uncertainty Band"];
                      return [inr(val), name === "historyPrice" ? "Historical Modal ₹/q" : "Forecast ₹/q"];
                    }}
                  />
                  <Area type="monotone" dataKey="bandRange" fill="#F59E0B" fillOpacity={0.22} stroke="none" name="Uncertainty Band" />
                  <Line type="monotone" dataKey="historyPrice" stroke="#1B431E" strokeWidth={2} dot={false} name="Historical Price" />
                  <Line type="monotone" dataKey="forecastPrice" stroke="#D97706" strokeWidth={2.2} strokeDasharray="5 4" dot={false} name="Forecast" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 rounded-xl border border-forest/10 bg-secondary/50 p-3">
              <p className="text-[11.5px] font-extrabold uppercase tracking-wide text-forest/70">
                Chronological Backtest Comparison ({data.crop} — {data.market})
              </p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-forest/15 text-forest/65">
                      <th className="py-1 pr-2">Model</th>
                      <th className="py-1 pr-2">MAE (₹/q)</th>
                      <th className="py-1 pr-2">RMSE (₹/q)</th>
                      <th className="py-1">MAPE (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.model_comparison || []).map((row) => (
                      <tr key={row.model} className="border-b border-forest/10 last:border-0">
                        <td className="py-1 pr-2 font-semibold text-forest">{row.model}</td>
                        <td className="py-1 pr-2">{row.mae}</td>
                        <td className="py-1 pr-2">{row.rmse}</td>
                        <td className="py-1">{row.mape}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {data && !loading && (
        <div className="rounded-2xl border border-forest/15 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-forest/10 px-2.5 py-0.5 text-[11px] font-bold text-forest">
                <CalendarRange className="h-3.5 w-3.5" /> 4–5 Month Seasonal Outlook (Not a Point Forecast)
              </span>
              <h3 className="mt-1 font-display text-[18px] text-forest">
                {PICK(lang, "Historical Seasonal Price Band", "ऐतिहासिक मौसमी भाव परिदृश्य", "मौसम हिसाब ले पुरान भाव दायरा")}
              </h3>
            </div>
          </div>
          <p className="mt-1 flex items-start gap-1.5 text-[12px] text-forest/75">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
            <span>{data.seasonal_outlook_note}</span>
          </p>
          <div className="mt-3 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seasonalWindow}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month_label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
                <Tooltip formatter={(v, n) => [inr(v), n]} />
                <Bar dataKey="median_price" fill="#1B431E" radius={[6, 6, 0, 0]} name="Historical Median (₹/q)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {seasonalWindow.map((m) => (
              <div key={m.month} className="rounded-lg bg-secondary/70 p-2 text-center">
                <p className="text-[11px] font-bold text-forest">{m.month_label}</p>
                <p className="text-[13px] font-extrabold text-forest">{inr(m.median_price)}</p>
                <p className="text-[10px] text-forest/65">IQR {inr(m.p25_price)}–{inr(m.p75_price)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
