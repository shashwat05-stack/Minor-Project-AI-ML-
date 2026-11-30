import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Video, Camera, Volume2, Share2, Loader2, Sparkles, SwitchCamera,
  Mic, Square, TriangleAlert, Stethoscope, ArrowRight, ShoppingBasket,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { speak, waShare } from "@/lib/speech";
import { diagnoseCrop } from "@/lib/server-fns";
import { createLocalRecord } from "@/lib/localData";
import { toast } from "sonner";

export const Route = createFileRoute("/fasal-doctor")({
  head: () => ({ meta: [{ title: "Fasal Doctor AI — Kisan Sangwari" }] }),
  component: FasalDoctor,
});

const CROPS = [
  { id: "Paddy", label: "धान / Paddy" },
  { id: "Millet", label: "कोदो-कुटकी / Millet" },
  { id: "Maize", label: "मक्का / Maize" },
  { id: "Vegetables", label: "सब्जी / Vegetables" },
];

const SEV = { low: "doctor.low", medium: "doctor.med", high: "doctor.high" };
const SEV_CLS = { low: "bg-[#DCFCE7] text-[#166534]", medium: "bg-gold/25 text-[#7A4A05]", high: "bg-[#FEE2E2] text-[#991B1B]" };

function FasalDoctor() {
  const { t } = useI18n();
  const [tab, setTab] = useState("snap");
  return (
    <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5">
      <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("doctor.title")}</h1>
      <p className="text-[13px] text-muted-foreground">{t("doctor.sub")}</p>

      <div className="mt-3 flex gap-1.5 rounded-xl bg-secondary p-1">
        {[["live", `📹 ${t("doctor.live")}`], ["snap", `📸 ${t("doctor.snap")}`]].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`min-h-11 flex-1 rounded-lg px-2 text-[12.5px] font-bold ${tab === id ? "bg-forest text-[#FDF6E3]" : "text-forest"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "snap" ? <SnapMode /> : <LiveMode />}
    </div>
  );
}

function SnapMode() {
  const { t, lang } = useI18n();
  const diagnose = useServerFn(diagnoseCrop);
  const [preview, setPreview] = useState("");
  const [imageData, setImageData] = useState("");
  const [imageMimeType, setImageMimeType] = useState("");
  const [crop, setCrop] = useState("Paddy");
  const [acres, setAcres] = useState("2");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setImageData("");
    setImageMimeType("");
    setResult(null);
    setBusy(true);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5_000_000) {
        throw new Error("Choose a JPG, PNG, or WebP image smaller than 5 MB.");
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("The image could not be read."));
        reader.readAsDataURL(file);
      });
      setImageData(String(dataUrl).split(",")[1]);
      setImageMimeType(file.type);
    } catch (error) {
      toast.error(error.message || "The photo could not be prepared for analysis.");
    } finally {
      setBusy(false);
    }
  };

  const analyze = async () => {
    setBusy(true);
    try {
      const res = await diagnose({
        data: {
          crop,
          acres: Number(acres),
          imageData: imageData || undefined,
          imageMimeType: imageMimeType || undefined,
        },
      });
      setResult(res);
      try {
        createLocalRecord("diagnoses", {
          crop, acres, disease: res.disease, severity: res.severity,
          confidence: res.confidence, dosage: res.dosage, remedy: res.remedy,
        });
      } catch (error) {
        console.error("Could not save the crop diagnosis locally.", error);
        toast.error("Diagnosis finished, but it could not be saved in this browser.");
      }
    } catch (error) {
      console.error("Gemini crop diagnosis failed.", error);
      toast.error(error.message || "The AI check failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const prescription = result
    ? `${result.disease}. ${t("doctor.dosage")}: ${result.dosage}. ${t("doctor.remedy")}: ${result.remedy}.`
    : "";

  return (
    <div className="mt-3 grid gap-3.5 lg:grid-cols-2">
      <div className="rounded-2xl border border-forest/12 bg-white p-4">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-forest/25 bg-secondary/50 p-6 text-center">
          {preview ? (
            <img src={preview} alt="Crop preview" className="h-36 w-full rounded-lg object-cover" />
          ) : (
            <>
              <Camera className="h-8 w-8 text-forest/40" />
              <span className="text-[13px] font-bold text-forest">{t("doctor.upload")}</span>
              <span className="text-[11.5px] text-muted-foreground">Image is sent to Gemini for analysis and not stored by this demo</span>
            </>
          )}
          <input type="file" accept="image/*" capture="environment" onChange={pick} className="hidden" />
        </label>

        <div className="mt-3">
          <p className="mb-1 text-[12px] font-bold text-forest">{t("doctor.crop")}</p>
          <div className="flex flex-wrap gap-1.5">
            {CROPS.map((c) => (
              <button key={c.id} onClick={() => setCrop(c.id)} aria-pressed={crop === c.id} className={`min-h-10 rounded-full px-3 text-[12px] font-bold ${crop === c.id ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 text-forest"}`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <p className="mb-1 text-[12px] font-bold text-forest">{t("doctor.land")} ({t("common.acres")})</p>
          <div className="flex gap-1.5">
            {["1", "2", "5"].map((a) => (
              <button key={a} onClick={() => setAcres(a)} aria-pressed={acres === a} className={`min-h-11 flex-1 rounded-lg border text-[13px] font-bold ${acres === a ? "border-forest bg-forest text-[#FDF6E3]" : "border-forest/15 text-forest"}`}>
                {a}
              </button>
            ))}
          </div>
        </div>

        <button onClick={analyze} disabled={busy} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold text-[14px] font-extrabold text-forest disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {t("doctor.analyze")}
        </button>
      </div>

      <div className="rounded-2xl border border-forest/12 bg-white p-4">
        {!result ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-forest/45">
            <Stethoscope className="h-10 w-10" />
            <p className="mt-2 max-w-[24ch] text-[12.5px]">Your Krishi Prescription Card appears here.</p>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-forest/45">{t("doctor.diag")}</p>
                <p className="text-[16px] font-extrabold leading-snug text-forest">{result.disease}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-1 text-[10.5px] font-bold ${SEV_CLS[result.severity] || SEV_CLS.medium}`}>
                {t(SEV[result.severity] || "doctor.med")}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-forest/50">
              {Math.round((result.confidence || 0.8) * 100)}% {t("doctor.conf")} • {result.acres} {t("common.acres")} • {result.crop}
              {result.simulated ? " • demo prescription" : ""}
            </p>

            <div className="mt-2.5 rounded-xl bg-gold/12 p-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A4A05]">{t("doctor.dosage")}</p>
              <p className="text-[13px] font-semibold text-[#5C3A04]">{result.dosage}</p>
            </div>
            <div className="mt-2 rounded-xl bg-secondary p-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-forest/50">{t("doctor.remedy")}</p>
              <p className="text-[13px] text-forest">{result.remedy}</p>
              <p className="mt-1 text-[12px] text-forest/70">Chemical: {result.chemical}</p>
              <p className="text-[12px] text-forest/70">Organic: {result.organic}</p>
              {result.safety && <p className="mt-1 text-[11px] font-semibold text-bastar">{result.safety}</p>}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              <button onClick={() => speak(prescription, lang)} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-forest/20 px-3 text-[12.5px] font-bold text-forest">
                <Volume2 className="h-4 w-4" /> {t("common.listen")}
              </button>
              <button onClick={() => waShare(`🌾 ${result.crop} — ${result.disease}\n${result.dosage}\n${result.remedy}`)} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-[12.5px] font-bold text-[#0B3D1F]">
                <Share2 className="h-4 w-4" /> {t("common.share")}
              </button>
              <Link to="/kisan-bazaar" className="flex min-h-11 items-center gap-1.5 rounded-xl bg-forest px-3 text-[12.5px] font-bold text-[#FDF6E3]">
                <ShoppingBasket className="h-4 w-4" /> {t("doctor.buy")}
              </Link>
            </div>
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-[#FEF2F2] p-2 text-[11px] leading-snug text-[#7F1D1D]">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t("doctor.disclaimer")}
            </p>
            <button onClick={() => toast.success("An agriculture officer will call you within 30 minutes")} className="mt-2 min-h-11 w-full rounded-xl border border-forest/20 text-[12.5px] font-bold text-forest">
              {t("doctor.talk")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const CAPTIONS = [
  "पत्ती के किनारे पीले पड़ रहे हैं — यह झुलसा रोग का शुरुआती लक्षण है।",
  "नीचे की पत्तियों पर भूरे धब्बे हैं, 2 एकड़ में फैल सकता है।",
  "यूरिया 25 किग्रा प्रति एकड़, सिंचाई के 2 दिन बाद डालव।",
  "अभी कॉपर ऑक्सीक्लोराइड का छिड़काव करव, शाम के समय।",
];

function LiveMode() {
  const { t, lang } = useI18n();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");
  const [, setIdx] = useState(0);

  useEffect(() => {
    if (!on) return undefined;
    const timer = setInterval(() => {
      setIdx((i) => {
        const next = (i + 1) % CAPTIONS.length;
        setCaption(CAPTIONS[next]);
        return next;
      });
    }, 4200);
    setCaption(CAPTIONS[0]);
    return () => clearInterval(timer);
  }, [on]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
  }, []);

  const start = async () => {
    setError("");
    setOn(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: true });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setError("Camera or microphone permission was denied. The guided demo is running instead.");
    }
  };

  const stop = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setOn(false);
    setCaption("");
  };

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-forest/12 bg-[#0E2A12]">
      <div className="relative aspect-[4/5] w-full sm:aspect-video">
        <video ref={videoRef} autoPlay muted playsInline className={`h-full w-full object-cover ${on ? "" : "hidden"}`} />
        {!on && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-[#FDF6E3]">
            <Video className="h-10 w-10 text-gold" />
            <p className="text-[14px] font-bold">{t("doctor.live")}</p>
            <p className="max-w-[34ch] text-[12px] opacity-75">{t("doctor.liveOn")}</p>
            <button onClick={start} className="mt-2 flex min-h-12 items-center gap-2 rounded-full bg-gold px-5 text-[13.5px] font-extrabold text-forest">
              <Video className="h-4 w-4" /> {t("doctor.start")}
            </button>
          </div>
        )}

        {on && (
          <>
            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-bastar" /> {t("doctor.liveOn")}
            </div>
            <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/65 p-2.5 text-[12.5px] leading-snug text-white">
              {caption}
            </div>
            <div className="absolute inset-x-0 bottom-20 flex items-center justify-center gap-2">
              <button onClick={() => toast("Camera flipped")} aria-label={t("doctor.flip")} className="grid h-11 w-11 place-items-center rounded-full bg-white/20 text-white">
                <SwitchCamera className="h-5 w-5" />
              </button>
              <button onClick={() => setMuted((m) => !m)} aria-label={t("doctor.mute")} className={`grid h-11 w-11 place-items-center rounded-full ${muted ? "bg-gold text-forest" : "bg-white/20 text-white"}`}>
                <Mic className="h-5 w-5" />
              </button>
              <button onClick={stop} aria-label={t("doctor.end")} className="grid h-12 w-12 place-items-center rounded-full bg-bastar text-white">
                <Square className="h-5 w-5" />
              </button>
            </div>
          </>
        )}
      </div>

      {error && <p className="flex items-start gap-1.5 bg-[#FEF2F2] p-3 text-[11.5px] text-[#7F1D1D]"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}</p>}

      <div className="bg-white p-3">
        <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-forest/60">
          <Sparkles className="h-3.5 w-3.5 text-gold" /> Live captions are spoken in {lang === "en" ? "Hindi" : "your language"}
          <button onClick={() => speak(caption || CAPTIONS[0], lang)} className="ml-auto flex items-center gap-1 rounded-lg border border-forest/20 px-2 py-1 text-[11px] font-bold text-forest">
            <Volume2 className="h-3.5 w-3.5" /> {t("common.listen")}
          </button>
        </p>
        <p className="mt-1.5 flex items-center gap-1 text-[11px] text-forest/50">
          <ArrowRight className="h-3 w-3" /> {t("doctor.disclaimer")}
        </p>
      </div>
    </div>
  );
}