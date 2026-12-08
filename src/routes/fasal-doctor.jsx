import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Video, Volume2, Sparkles, SwitchCamera,
  Mic, Square, TriangleAlert, ArrowRight,
} from "lucide-react";
import DiseaseDetectorPanel from "@/components/ai/DiseaseDetectorPanel";
import { mlApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { speak } from "@/lib/speech";
import { toast } from "sonner";

export const Route = createFileRoute("/fasal-doctor")({
  head: () => ({ meta: [{ title: "Fasal Doctor AI — Kisan Sangwari" }] }),
  component: FasalDoctor,
});

function FasalDoctor() {
  const { t } = useI18n();
  const [tab, setTab] = useState("snap");
  const [diseaseModelEntry, setDiseaseModelEntry] = useState(null);

  useEffect(() => {
    mlApi
      .getModelsMetrics()
      .then((res) => setDiseaseModelEntry(res?.models?.disease_detection || null))
      .catch(() => setDiseaseModelEntry(null));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5">
      <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("doctor.title")}</h1>
      <p className="text-[13px] text-muted-foreground">{t("doctor.sub")}</p>

      <div className="mt-3 flex gap-1.5 rounded-xl bg-secondary p-1">
        {[["snap", `📸 ${t("doctor.snap")}`], ["live", `📹 ${t("doctor.live")} (Demo)`]].map(([id, label]) => (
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

      <div className="mt-3">
        {tab === "snap" ? <DiseaseDetectorPanel modelEntry={diseaseModelEntry} /> : <LiveMode />}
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
    <div className="overflow-hidden rounded-2xl border border-forest/12 bg-[#0E2A12]">
      <div className="flex items-center justify-between bg-gold px-3.5 py-2 text-[12px] font-extrabold text-forest">
        <span>{t("ai.demoVideoBadge")}</span>
      </div>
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
