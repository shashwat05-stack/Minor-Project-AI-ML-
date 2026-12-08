import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, Sparkles, TriangleAlert, Eye, Cpu, Scale } from "lucide-react";
import { PICK } from "@/lib/demoData";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/explainability")({
  head: () => ({ meta: [{ title: "Explainability & Fairness — Kisan Sangwari" }] }),
  component: ExplainabilityPage,
});

const MODULES = [
  {
    nameEn: "1. Crop Recommendation (Random Forest Classifier)",
    nameHi: "1. फसल सुझाव (रैंडम फॉरेस्ट मॉडल)",
    nameCg: "1. फसल सलाह (रैंडम फॉरेस्ट मॉडल)",
    how: "Compares Nitrogen (N), Phosphorus (P), Potassium (K), soil pH, temperature, humidity, and seasonal rainfall against 2,200 labelled crop profiles using global feature importance (rainfall 22.1%, humidity 22.0%, K 17.8%) and SHAP values.",
    cannot: "Cannot know your canal/borewell irrigation schedule, local mandi contract prices, pest outbreak risk, or soil micronutrients (Zinc/Boron).",
    treat: "Use Top-3 suggestions alongside your Soil Health Card and water availability before finalising seed purchases.",
  },
  {
    nameEn: "2. Fasal Doctor Leaf Disease (MobileNetV2 CNN + Grad-CAM)",
    nameHi: "2. पत्ता रोग जांच (MobileNetV2 CNN + Grad-CAM)",
    nameCg: "2. पत्ता रोग जांच (MobileNetV2 CNN + Grad-CAM)",
    how: "Scans 224×224 leaf pixels via ONNX Runtime and produces Grad-CAM heatmaps highlighting leaf spots/blight regions. Defers automatically below 55% confidence.",
    cannot: "Trained on 10 uniform-background PlantVillage lab classes; unseen diseases, nutrient deficiencies, or harsh outdoor shadows can drop real-field accuracy.",
    treat: "Treat as preliminary screening only. Never spray chemical pesticides solely on an app score — verify with your Krishi Vigyan Kendra (KVK) officer.",
  },
  {
    nameEn: "3. Yield Estimation (Gradient Boosting on OGD + NASA POWER)",
    nameHi: "3. उपज अनुमान (ग्रेडिएंट बूस्टिंग मॉडल)",
    nameCg: "3. पैदावार अनुमान (ग्रेडिएंट बूस्टिंग मॉडल)",
    how: "Trained chronologically on 14,088 cleaned Chhattisgarh district records (2000–2017 train, 2017–2020 test) with NASA POWER rainfall & temperature. Driven strongly by Crop (88.2%) and Season (9.3%).",
    cannot: "Cannot capture plot-level seed variety, fertiliser application timing, sudden hailstorms, or canal closures; horticultural crops like Banana carry wide errors.",
    treat: "Always inspect the ± MAE error range and district historical average alongside the headline estimate.",
  },
  {
    nameEn: "4. Mandi Price Forecast & Seasonal Outlook (Agmarknet Time Series)",
    nameHi: "4. मंडी भाव पूर्वानुमान व मौसमी परिदृश्य",
    nameCg: "4. मंडी भाव अनुमान अउ मौसमी अंदाजा",
    how: "Computes stationary short-term price changes (7–30 days) with widening uncertainty bands across Maize (Keshkal), Wheat (Bhatapara), and Arhar (Munguli), plus historical monthly IQR Seasonal Outlooks for 4–5 months.",
    cannot: "Cannot foresee sudden government export bans, MSP revisions, or unseasonal arrivals; archive data ends in June 2017 in the open mirror.",
    treat: "Strictly an indicative forecast, NOT financial or selling advice.",
  },
  {
    nameEn: "5. Installment Trust Score (Synthetic Logistic/GBM + SHAP) & Fairness",
    nameHi: "5. किस्त ट्रस्ट स्कोर (सिंथेटिक सहायक संकेत) व निष्पक्षता",
    nameCg: "5. किश्त ट्रस्ट स्कोर (सहायक संकेत) अउ बराबरी",
    how: "Uses synthetic borrower simulations with SHAP plain-language explanations (on-time ratio, completed bookings, rating, pending plans) strictly as a support indicator alongside the hard max-3 pending plan rule.",
    cannot: "Not trained on real farmer loan defaults; excluded from automatic rejection decisions to avoid unfair credit exclusion.",
    treat: "Never the sole reason to block a farmer — only the transparent max-3 pending plan rule restricts new installment plans.",
  },
  {
    nameEn: "6. Equipment Finder, Demand Baseline, Voice NLP & Admin Anomaly Flags",
    nameHi: "6. यंत्र सुझाव, मांग बेसलाइन, वॉयस NLP और एडमिन समीक्षा",
    nameCg: "6. यंत्र सलाह, मांग, बोली NLP अउ एडमिन जांच",
    how: "Equipment Matcher uses documented rule-based weights (not trained ML). Demand Outlook uses the CG crop calendar baseline. Voice NLP classifies Hindi/Chhattisgarhi phrases via TF-IDF + SVM with keyword fallback. Admin Anomaly Detector runs Isolation Forest + duplicate RC checks.",
    cannot: "Demand and rent-price suggestion rely on small catalog/synthetic baselines rather than years of live platform transactions.",
    treat: "Anomaly alerts are kept strictly private in Admin Review until human KYC verification confirms an issue.",
  },
];

function ExplainabilityPage() {
  const { lang } = useI18n();

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5 space-y-4">
      <header className="rounded-2xl border border-forest/15 bg-gradient-to-r from-[#133316] to-[#235327] p-5 text-[#FDF6E3]">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-gold">
          <Scale className="h-4 w-4" /> Responsible AI & Transparency
        </div>
        <h1 className="mt-1 font-display text-[26px] leading-tight sm:text-[32px]">
          {PICK(lang, "Model Explainability & Fairness Guide", "एआई मॉडल पारदर्शिता एवं निष्पक्षता गाइड", "एआई मॉडल कैसे काम करथे अउ सीमाएं")}
        </h1>
        <p className="mt-1 max-w-3xl text-[13px] text-[#FDF6E3]/85">
          {PICK(
            lang,
            "How each model reaches decisions, what data limitations it cannot overcome, and how farmers and admins should use these tools safely.",
            "हर मॉडल कैसे निर्णय लेता है, इसकी सीमाएँ क्या हैं, और किसानों व व्यवस्थापकों को परिणाम का उपयोग कैसे करना चाहिए।",
            "हर मॉडल कैसे अंदाजा लगाथे, काकर ले काम करथे अउ किसान भाई मन ला का सावधानी रखना हे।"
          )}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/model-performance" className="rounded-xl bg-gold px-3.5 py-2 text-[12.5px] font-extrabold text-forest">
            View Live Model Metrics & Plots
          </Link>
          <Link to="/ai" className="rounded-xl border border-[#FDF6E3]/30 px-3.5 py-2 text-[12.5px] font-bold text-[#FDF6E3]">
            Open AI Krishi Hub
          </Link>
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-2">
        {MODULES.map((m) => (
          <article key={m.nameEn} className="rounded-2xl border border-forest/15 bg-white p-4 space-y-2.5">
            <h2 className="font-display text-[17px] text-forest">
              {PICK(lang, m.nameEn, m.nameHi, m.nameCg)}
            </h2>
            <div className="rounded-xl bg-secondary/70 p-2.5 text-[12px] text-forest">
              <p className="flex items-center gap-1 font-extrabold text-forest">
                <Cpu className="h-3.5 w-3.5 text-forest-mid" /> How it decides
              </p>
              <p className="mt-0.5 text-forest/80">{m.how}</p>
            </div>
            <div className="rounded-xl border border-bastar/20 bg-[#FEF2F2]/70 p-2.5 text-[12px] text-[#7F1D1D]">
              <p className="flex items-center gap-1 font-extrabold">
                <TriangleAlert className="h-3.5 w-3.5" /> What it CANNOT do
              </p>
              <p className="mt-0.5">{m.cannot}</p>
            </div>
            <div className="rounded-xl border border-forest/15 bg-[#DCFCE7]/50 p-2.5 text-[12px] text-[#14532D]">
              <p className="flex items-center gap-1 font-extrabold">
                <ShieldCheck className="h-3.5 w-3.5" /> How to treat results
              </p>
              <p className="mt-0.5">{m.treat}</p>
            </div>
          </article>
        ))}
      </div>

      <footer className="rounded-2xl border border-forest/15 bg-white p-4 text-[12.5px] text-forest/80 flex items-start gap-2">
        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <p>
          <strong>Fairness Principle:</strong> All synthetic models (Trust Score, Owner Rent Pricing Benchmark) and non-ML baselines
          (Equipment Rule Scoring, Seasonal Demand Matrix) are labelled openly in API outputs and user screens so no statistical score
          disguises itself as verified government data or blocks farmer rights.
        </p>
      </footer>
    </div>
  );
}
