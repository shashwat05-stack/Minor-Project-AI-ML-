import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Mic, X, Volume2, Loader2, Sparkles } from "lucide-react";
import { useI18n, SPEECH_LANG } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { DISTRICTS } from "@/lib/demoData";
import { mlApi } from "@/lib/api";

const ROUTES = [
  { to: "/ai", search: { tab: "crop" }, keys: ["फसल सुझाव", "फसल सलाह", "crop recommend", "crop advice", "crop suggestion"], labelKey: "ai.tab.crop" },
  { to: "/ai", search: { tab: "disease" }, keys: ["रोग जांच", "रोग जाँच", "रोग", "disease check", "disease detection"], labelKey: "ai.tab.disease" },
  { to: "/ai", search: { tab: "yield" }, keys: ["उपज अनुमान", "उपज", "पैदावार", "yield", "harvest estimate"], labelKey: "ai.tab.yield" },
  { to: "/ai", search: { tab: "equipment" }, keys: ["मशीन सुझाव", "मशीन सलाह", "equipment finder", "machine advice"], labelKey: "ai.tab.equipment" },
  { to: "/ai", search: { tab: "history" }, keys: ["पिछले परिणाम", "पुरान जांच", "prediction history", "गियान", "इंटेलिजेंस"], labelKey: "nav.ai" },
  { to: "/mandi", keys: ["मंडी", "भाव", "mandi", "rate", "दाम"], labelKey: "nav.mandi" },
  { to: "/yojana", keys: ["योजना", "सरकारी", "सब्सिडी", "scheme", "subsidy"], labelKey: "nav.yojana" },
  { to: "/chaupal", keys: ["चौपाल", "गोठ", "समस्या", "chaupal", "issue"], labelKey: "nav.chaupal" },
  { to: "/fasal-doctor", keys: ["फसल", "डॉक्टर", "पत्ता", "कीड़ा", "रोग", "doctor", "leaf"], labelKey: "nav.doctor" },
  { to: "/kisan-bazaar", keys: ["किसान बाज़ार", "किसान बजार", "किसान बाजार", "बाज़ार", "खाद", "बीज", "यूरिया", "दवा", "fertiliser", "urea", "seed", "bazaar"], labelKey: "nav.bazaar" },
  { to: "/mausam", keys: ["मौसम", "बारिश", "weather", "rain"], labelKey: "nav.weather" },
  { to: "/bookings", keys: ["बुकिंग", "किश्त", "booking", "installment"], labelKey: "nav.bookings" },
  { to: "/list-machine", keys: ["यंत्र जोड़", "लिस्ट", "list", "add machine"], labelKey: "nav.list" },
  { to: "/rent", keys: ["ट्रैक्टर", "यंत्र", "मशीन", "किराया", "भाड़ा", "tractor", "rent", "machine"], labelKey: "nav.rent" },
];

export default function VoiceWidget() {
  const { t, lang } = useI18n();
  const { setDistrict } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [nlpNote, setNlpNote] = useState("");
  const [typedQuery, setTypedQuery] = useState("");
  const [typing, setTyping] = useState(false);
  const recRef = useRef(null);

  const speak = (text) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[lang] || "hi-IN";
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  useEffect(() => () => {
    recRef.current?.stop?.();
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  }, []);

  const runIntent = async (text) => {
    const q = (text || "").toLowerCase();
    setNlpNote("");
    let target = null;
    let detectedDistrictId = null;
    let detectedDistrictName = null;

    try {
      const nlp = await mlApi.classifyVoiceIntent(text);
      if (nlp?.route) {
        target = {
          to: nlp.route,
          ...(nlp.search_tab ? { search: { tab: nlp.search_tab } } : {}),
          labelKey: nlp.label_key || "nav.rent",
        };
        detectedDistrictId = nlp.detected_district_id;
        detectedDistrictName = nlp.detected_district_name;
        setNlpNote(
          nlp.used_fallback
            ? `Keyword fallback • ${nlp.intent}`
            : `TF-IDF NLP • ${nlp.intent} (${Math.round((nlp.confidence || 0) * 100)}%)`
        );
      }
    } catch {
      // Offline fallback to local substring rules
      setNlpNote("Offline keyword fallback");
    }

    if (!target) {
      const found = DISTRICTS.find(
        (d) => q.includes(d.name.toLowerCase()) || q.includes(d.hi) || q.includes(d.id)
      );
      const route = ROUTES.find((r) => r.keys.some((k) => q.includes(k)));
      if (!route && !found) {
        setReply(t("voice.noUnderstand"));
        speak(t("voice.noUnderstand"));
        return;
      }
      if (found) {
        detectedDistrictId = found.id;
        detectedDistrictName = found.name;
      }
      target = route || ROUTES[ROUTES.length - 1];
    }

    if (detectedDistrictId) setDistrict(detectedDistrictId);
    let label = t(target.labelKey) + (detectedDistrictName ? ` • ${detectedDistrictName}` : "");
    if (target.to === "/mausam") {
      try {
        const w = await mlApi.getWeatherForecast({ district: detectedDistrictId || "durg", days: 3 });
        const today = w?.daily?.[0];
        const dName = lang === "en" ? w?.district?.name : w?.district?.hi;
        if (w?.current && today) {
          const msg =
            lang === "hi"
              ? `${dName} में अभी ${w.current.temp_c}°C है, आज संभावित बारिश ${today.precip_sum_mm} mm (${today.imd_category?.label_hi || ""})।`
              : lang === "cg"
                ? `${dName} म अभी ${w.current.temp_c}°C हवय, आज बरसा ${today.precip_sum_mm} mm (${today.imd_category?.label_cg || ""})।`
                : `${w.district.name}: ${w.current.temp_c}°C now, today rain ${today.precip_sum_mm} mm (${today.imd_category?.label_en || ""}).`;
          label = msg;
        }
      } catch {
        // Navigate directly even if offline
      }
    }
    setReply(target.to === "/mausam" ? label : t("voice.opened", { x: label }));
    speak(label);
    setTimeout(() => {
      setOpen(false);
      navigate({ to: target.to, ...(target.search ? { search: target.search } : {}) });
    }, 900);
  };

  const start = () => {
    setReply("");
    setHeard("");
    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      setListening(true);
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        setListening(false);
        setHeard(t("voice.r1"));
        runIntent(t("voice.r1"));
      }, 1200);
      return;
    }
    const rec = new SR();
    rec.lang = SPEECH_LANG[lang];
    rec.interimResults = true;
    rec.onresult = (e) => {
      const text = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      setHeard(text);
      if (e.results[e.results.length - 1].isFinal) {
        setListening(false);
        runIntent(text);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setReply(t("voice.noUnderstand"));
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t("voice.label")}
        className="voice-ring fixed bottom-[76px] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-forest bg-gold text-forest shadow-xl transition hover:scale-105 active:scale-95 md:bottom-6 md:right-6 md:h-16 md:w-16"
      >
        <Mic className="h-6 w-6 md:h-7 md:w-7" />
      </button>

      {open && (
        <div className="fixed inset-x-3 bottom-[140px] z-40 rounded-2xl border border-forest/15 bg-white p-3.5 shadow-2xl md:inset-x-auto md:bottom-28 md:right-6 md:w-[380px]">
          <div className="mb-2 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-bold text-forest">
              <Sparkles className="h-4 w-4 text-gold" /> {t("voice.ask")}
            </p>
            <button onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-secondary" aria-label={t("common.close")}>
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-2 min-h-[56px] rounded-xl bg-secondary p-2.5 text-sm text-forest">
            {heard ? <p className="font-semibold">“{heard}”</p> : <p className="text-forest/60">{t("voice.listening")}</p>}
            {reply && <p className="mt-1 text-[13px] font-medium text-forest-mid">{reply}</p>}
            {nlpNote && <p className="mt-1 text-[10.5px] font-bold uppercase tracking-wide text-forest/60">{nlpNote}</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typedQuery.trim()) return;
              setHeard(typedQuery.trim());
              runIntent(typedQuery.trim());
            }}
            className="mb-2 flex gap-1.5"
          >
            <input
              type="text"
              value={typedQuery}
              onChange={(e) => setTypedQuery(e.target.value)}
              placeholder="हिंदी / छत्तीसगढ़ी / English कमांड लिखें..."
              aria-label="Type voice command"
              className="min-h-9 flex-1 rounded-lg border border-forest/20 px-2.5 text-[12px] text-forest"
            />
            <button type="submit" className="rounded-lg bg-gold px-2.5 text-[12px] font-bold text-forest">
              Go
            </button>
          </form>

          <div className="mb-2 flex flex-wrap gap-1.5">
            {["voice.aiCrop", "voice.aiDisease", "voice.aiYield", "voice.aiEquip", "voice.r1", "voice.r2", "voice.r3"].map((k) => (
              <button
                key={k}
                onClick={() => { setHeard(t(k)); runIntent(t(k)); }}
                className="rounded-full border border-forest/15 bg-white px-2.5 py-1.5 text-[12px] font-medium text-forest hover:border-gold hover:bg-gold/10"
              >
                {t(k)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={start}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-forest text-sm font-bold text-[#FDF6E3] hover:bg-forest-mid"
            >
              {listening || typing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              {listening ? t("voice.listening") : t("voice.label")}
            </button>
            {reply && (
              <button onClick={() => speak(reply)} aria-label={t("voice.replay")} className="grid h-11 w-11 place-items-center rounded-xl border border-forest/20 text-forest">
                <Volume2 className="h-5 w-5" />
              </button>
            )}
          </div>
          {listening && (
            <div className="voice-wave mt-2 flex h-6 items-end justify-center gap-1 text-gold">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} style={{ animationDelay: `${i * 0.09}s` }} />)}
            </div>
          )}
        </div>
      )}
    </>
  );
}