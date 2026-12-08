import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { MapPin, Volume2, Share2, TrendingUp, TrendingDown, Minus, Plus, TriangleAlert } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { DISTRICTS, MANDI_RATES, FOREST_RATES, LEASE_RATES, MANDI_META, PICK } from "@/lib/demoData";
import MandiPriceForecastPanel from "@/components/mandi/MandiPriceForecastPanel";
import SmartImage from "@/components/ui/SmartImage";
import { resolveImage } from "@/lib/imageManifest";
import { speak, waShare } from "@/lib/speech";
import { inr } from "@/lib/format";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/mandi")({
  head: () => ({ meta: [{ title: "Van-Mitra & Mandi — Kisan Sangwari" }] }),
  component: Mandi,
});

function Trend({ dir }) {
  if (dir > 0) return <span className="flex items-center gap-0.5 text-[11px] font-bold text-[#166534]"><TrendingUp className="h-3.5 w-3.5" /> +{dir}%</span>;
  if (dir < 0) return <span className="flex items-center gap-0.5 text-[11px] font-bold text-[#991B1B]"><TrendingDown className="h-3.5 w-3.5" /> {dir}%</span>;
  return <span className="flex items-center gap-0.5 text-[11px] font-bold text-forest/50"><Minus className="h-3.5 w-3.5" /> flat</span>;
}

function Mandi() {
  const { t, lang } = useI18n();
  const { district, setDistrict } = useApp();
  const [tab, setTab] = useState("rates");
  const zone = DISTRICTS.find((d) => d.id === district)?.zone || "plains";
  const districtLabel = district ? DISTRICTS.find((d) => d.id === district)?.name : t("common.allDistricts");

  const readAll = (text) => {
    if (!speak(text, lang)) toast.error("Your browser cannot read aloud");
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5">
      <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("mandi.title")}</h1>
      <p className="text-[13px] text-muted-foreground">{t("mandi.sub")}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-forest/12 bg-white p-3">
        <MapPin className="h-4 w-4 text-forest-mid" />
        <select
          value={district || ""}
          onChange={(e) => setDistrict(e.target.value || null)}
          aria-label={t("common.district")}
          className="min-h-11 rounded-xl border border-forest/15 px-2.5 text-[13px] font-bold text-forest"
        >
          <option value="">{t("common.allDistricts")}</option>
          {DISTRICTS.map((d) => <option key={d.id} value={d.id}>{lang === "en" ? d.name : d.hi}</option>)}
        </select>
        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11.5px] font-bold text-forest">{t(`mandi.${zone}`)}</span>
        <span className="text-[11.5px] text-forest/55">{districtLabel}</span>
        <ReportDialog />
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {[["rates", t("mandi.rates")], ["forecast", PICK(lang, "AI Price Forecast", "AI भाव अनुमान", "AI भाव अनुमान")], ["forest", t("mandi.forest")], ["lease", t("mandi.lease")]].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`min-h-11 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold ${tab === id ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 bg-white text-forest"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "forecast" && (
        <div className="mt-3">
          <MandiPriceForecastPanel />
        </div>
      )}

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {tab === "rates" && MANDI_RATES.map((r) => {
          const title = PICK(lang, r.crop, r.hi, r.cg);
          const resolved = resolveImage(r.imageId, lang);
          const mspText = r.msp != null ? `${t("mandi.msp")} (${r.mspSeason || "KMS"}): ${inr(r.msp)}` : (r.mspNote || "No MSP");
          return (
            <article key={r.id} className="flex flex-col overflow-hidden rounded-2xl border border-forest/12 bg-white transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-md">
              <div className="img-zoom">
                <SmartImage
                  imageId={r.imageId}
                  src={resolved.src}
                  alt={resolved.alt || title}
                  itemTitle={title}
                  category="mandi"
                  fallbackLabel={r.crop}
                  className="aspect-[4/3] w-full"
                />
              </div>
              <div className="flex flex-1 flex-col p-3.5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[14px] font-extrabold text-forest">{title}</p>
                    <p className="text-[11px] text-forest/50">{t("mandi.q")} • sample local rate</p>
                  </div>
                  <Trend dir={r.trend} />
                </div>
                <p className="mt-1.5 text-[22px] font-extrabold leading-none text-forest">{inr(r.local)}</p>
                <p className="mt-0.5 text-[11.5px] font-semibold text-forest/65">{mspText}</p>
                <p className="mt-1 text-[11px] font-semibold text-[#166534]">Verified by {r.reports} farmers (demo)</p>
                <div className="mt-auto pt-1">
                  <CardActions onListen={() => readAll(`${title}, ${r.local} rupees per quintal. ${r.msp != null ? `MSP ${r.msp}` : "No official MSP"}`)} share={`🌾 ${title}: ₹${r.local}/${t("mandi.q")} • ${r.msp != null ? `MSP ₹${r.msp}` : "No MSP"}`} />
                </div>
              </div>
            </article>
          );
        })}

        {tab === "forest" && FOREST_RATES.map((r) => {
          const title = PICK(lang, r.crop, r.hi, r.cg);
          const resolved = resolveImage(r.imageId, lang);
          return (
            <article key={r.id} className="flex flex-col overflow-hidden rounded-2xl border border-forest/12 bg-white transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-md">
              <div className="img-zoom">
                <SmartImage
                  imageId={r.imageId}
                  src={resolved.src}
                  alt={resolved.alt || title}
                  itemTitle={title}
                  category="mandi"
                  fallbackLabel={r.crop}
                  className="aspect-[4/3] w-full"
                />
              </div>
              <div className="flex flex-1 flex-col p-3.5">
                <p className="text-[14px] font-extrabold text-forest">{title}</p>
                <p className="mt-1.5 text-[22px] font-extrabold leading-none text-forest">{inr(r.local)}<span className="text-[11px] font-semibold text-forest/55"> / {r.unit}</span></p>
                <p className="mt-1 text-[11px] font-semibold text-[#166534]">Verified by {r.reports} farmers (demo) • sample rate</p>
                <p className="mt-1 rounded-lg bg-secondary px-2 py-1 text-[11px] text-forest/60">Van-Patta (IFR / CFR) holders get collection support rates directly.</p>
                <div className="mt-auto pt-1">
                  <CardActions onListen={() => readAll(`${title}, ${r.local} rupees per ${r.unit}`)} share={`🌿 ${title}: ₹${r.local}/${r.unit}`} />
                </div>
              </div>
            </article>
          );
        })}

        {tab === "lease" && LEASE_RATES.map((r) => (
          <article key={r.id} className="rounded-2xl border border-forest/12 bg-white p-3.5">
            <p className="text-[14px] font-extrabold text-forest">{PICK(lang, r.label, r.hi, r.cg)}</p>
            <p className="mt-1.5 text-[22px] font-extrabold leading-none text-forest">{inr(r.rate)}</p>
            <p className="text-[11.5px] text-forest/55">{r.unit}</p>
            <p className="mt-1 text-[11px] font-semibold text-[#166534]">Verified by {r.reports} farmers (demo)</p>
            <CardActions onListen={() => readAll(`${r.label}, ${r.rate} rupees ${r.unit}`)} share={`🚜 ${r.label}: ₹${r.rate} ${r.unit}`} />
          </article>
        ))}
      </div>
      <p className="mt-4 rounded-xl bg-secondary p-3 text-[11.5px] text-forest/70">
        MSP Source: {MANDI_META.mspSource} (as of {MANDI_META.asOf}). {MANDI_META.localRatesNote}
      </p>
    </div>
  );
}

function CardActions({ onListen, share }) {
  const { t } = useI18n();
  return (
    <div className="mt-2 flex gap-1.5">
      <button onClick={onListen} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-forest/20 text-[12px] font-bold text-forest">
        <Volume2 className="h-4 w-4" /> {t("common.listen")}
      </button>
      <button onClick={() => waShare(share)} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-[#25D366] text-[12px] font-bold text-[#0B3D1F]">
        <Share2 className="h-4 w-4" /> {t("common.share")}
      </button>
    </div>
  );
}

function ReportDialog() {
  const { t, lang } = useI18n();
  const [commodity, setCommodity] = useState(MANDI_RATES[0].crop);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);

  const submit = () => {
    const row = MANDI_RATES.find((r) => r.crop === commodity);
    const v = Number(value);
    if (!v) return;
    const diff = Math.abs(v - row.local) / row.local;
    if (diff > 0.4) {
      toast.error(`${inr(v)} is ${Math.round(diff * 100)}% away from the district median (${inr(row.local)}). Needs two more farmer confirmations.`);
      return;
    }
    toast.success("Rate submitted for verification");
    setOpen(false);
    setValue("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="ml-auto flex min-h-11 items-center gap-1.5 rounded-xl bg-gold px-3 text-[12.5px] font-extrabold text-forest">
          <Plus className="h-4 w-4" /> {t("mandi.report")}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle className="font-display text-xl text-forest">{t("mandi.report")}</DialogTitle>
        <div className="space-y-3">
          <div>
            <label htmlFor="cm" className="mb-1 block text-[12.5px] font-bold text-forest">{t("mandi.crop")}</label>
            <select id="cm" value={commodity} onChange={(e) => setCommodity(e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest">
              {MANDI_RATES.map((r) => <option key={r.id} value={r.crop}>{lang === "en" ? r.crop : r.hi}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rt" className="mb-1 block text-[12.5px] font-bold text-forest">₹ {t("mandi.q")}</label>
            <input id="rt" type="number" value={value} onChange={(e) => setValue(e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
          </div>
          <p className="flex items-start gap-1.5 rounded-lg bg-secondary p-2 text-[11.5px] text-forest/60">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bastar" />
            Rates more than 40% away from the district median are held until two more farmers confirm.
          </p>
          <button onClick={submit} className="min-h-12 w-full rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3]">{t("mandi.submit")}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}