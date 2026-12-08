import { useEffect, useState } from "react";
import { Camera, Loader2, PhoneCall, Share2, ShieldAlert, Stethoscope, TriangleAlert, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { WakeUpAlert } from "@/components/ai/ServerStatusBanner";
import { mlApi } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/lib/i18n";
import {
  createThumbnailDataUrl,
  getActiveHistoryUserId,
  savePredictionWithPersistence,
  sha256HexFromFile,
} from "@/lib/predictionHistory";
import { speak, waShare } from "@/lib/speech";

const CROP_HINTS = ["", "Paddy / Rice", "Maize (Corn)", "Potato", "Tomato"];

export default function DiseaseDetectorPanel({ modelEntry, onSavedHistory }) {
  const { t, lang } = useI18n();
  const { persona } = useApp();
  const { user } = useAuth();

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [cropHint, setCropHint] = useState("");
  const [savePhotoOptIn, setSavePhotoOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const handleFile = (picked) => {
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type) || picked.size > 5_000_000) {
      toast.error("Choose a JPG, PNG, or WebP image smaller than 5 MB.");
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
    setResult(null);
    setError(null);
  };

  const analyze = async () => {
    if (!file) {
      toast.error(t("ai.disease.drop"));
      return;
    }
    setBusy(true);
    setWakingUp(false);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("image", file);
      if (cropHint) fd.append("crop_hint", cropHint);

      const data = await mlApi.predictDisease(fd, {
        onWakingUp: () => setWakingUp(true),
      });
      setResult(data);

      const userId = getActiveHistoryUserId(user, persona);
      const imageSha256 = await sha256HexFromFile(file);
      const optionalThumbnail = savePhotoOptIn ? await createThumbnailDataUrl(file) : null;
      await savePredictionWithPersistence(userId, {
        tool: "disease",
        title: `${data.crop_name} — ${data.disease_name} (${Math.round(data.confidence * 100)}%)`,
        inputs: {
          fileName: file.name,
          fileBytes: file.size,
          cropHint: cropHint || "Auto",
        },
        outputs: {
          diagnosis_status: data.diagnosis_status,
          predicted_class: data.predicted_class,
          crop_name: data.crop_name,
          disease_name: data.disease_name,
          confidence: data.confidence,
          top_candidates: data.top_candidates,
          symptoms: data.symptoms,
          prevention_guidance: data.prevention_guidance,
        },
        summary: data.uncertainty_message || (data.prevention_guidance || []).join("; "),
        imageSha256,
        optionalThumbnail,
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
  const lowConf = result?.diagnosis_status === "LOW_CONFIDENCE";

  const listenText = result
    ? `${result.crop_name}, ${result.disease_name}. ${Math.round(result.confidence * 100)}%. ${
        (result.prevention_guidance || []).slice(0, 2).join(". ")
      }`
    : "";

  const shareText = result
    ? `🌿 Kisan Sangwari Disease Check:\nCrop: ${result.crop_name}\nResult: ${
        result.disease_name
      } (${Math.round(result.confidence * 100)}%)\nPrevention: ${(
        result.prevention_guidance || []
      ).join("; ")}`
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
          onRetry={analyze}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-forest/12 bg-white p-4 space-y-3">
          <div>
            <h2 className="font-display text-[19px] text-forest">{t("ai.disease.title")}</h2>
            <p className="text-[12.5px] text-forest/70">{t("ai.disease.sub")}</p>
          </div>

          <label
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition ${
              dragOver ? "border-gold bg-gold/10" : "border-forest/25 bg-secondary/50"
            }`}
          >
            {preview ? (
              <img src={preview} alt="Leaf preview" className="h-44 w-full rounded-lg object-cover" />
            ) : (
              <>
                <Camera className="h-8 w-8 text-forest/45" />
                <span className="text-[12.5px] font-bold text-forest">{t("ai.disease.drop")}</span>
              </>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="hidden"
            />
          </label>

          <div>
            <label className="mb-1 block text-[12px] font-bold text-forest">{t("ai.disease.hint")}</label>
            <select
              value={cropHint}
              onChange={(e) => setCropHint(e.target.value)}
              className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
            >
              {CROP_HINTS.map((c) => (
                <option key={c || "auto"} value={c}>
                  {c || "Auto-detect"}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2 text-[11.5px] font-semibold text-forest/75">
            <input
              type="checkbox"
              checked={savePhotoOptIn}
              onChange={(e) => setSavePhotoOptIn(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#1B431E]"
            />
            <span>{t("ai.disease.optInPhoto")}</span>
          </label>

          <button
            type="button"
            onClick={analyze}
            disabled={busy || !file || notTrained}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold text-[14px] font-extrabold text-forest disabled:opacity-55"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Stethoscope className="h-4 w-4" />}
            {t("ai.disease.analyze")}
          </button>
        </div>

        <div className="rounded-2xl border border-forest/12 bg-white p-4">
          {!result ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-forest/45">
              <Stethoscope className="h-10 w-10" />
              <p className="mt-2 max-w-[28ch] text-[13px]">{t("ai.disease.sub")}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {lowConf && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] font-bold text-amber-950">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t("ai.disease.lowConf")}</span>
                </div>
              )}

              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-forest/50">
                    {result.crop_name}
                  </p>
                  <p className="font-display text-[20px] leading-snug text-forest">
                    {result.disease_name}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-extrabold ${
                    lowConf ? "bg-amber-100 text-amber-900" : "bg-[#DCFCE7] text-[#166534]"
                  }`}
                >
                  {(result.confidence * 100).toFixed(1)}%
                </span>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full rounded-full ${lowConf ? "bg-amber-500" : "bg-forest"}`}
                  style={{ width: `${Math.round(result.confidence * 100)}%` }}
                />
              </div>

              <div>
                <p className="mb-1 text-[11.5px] font-bold uppercase tracking-wider text-forest/55">
                  {t("ai.disease.top3")}
                </p>
                <div className="space-y-1">
                  {(result.top_candidates || []).map((cand) => (
                    <div key={cand.label} className="flex items-center justify-between text-[12px] text-forest/80">
                      <span>{cand.crop_name} — {cand.disease_name}</span>
                      <span className="font-bold">{(cand.confidence * 100).toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-secondary/50 p-3 text-[12.5px]">
                <p className="font-bold text-forest">{t("ai.disease.symptoms")}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-forest/85">
                  {(result.symptoms || []).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>

              <div className="rounded-xl bg-[#EEF7F0] p-3 text-[12.5px]">
                <p className="font-bold text-forest">{t("ai.disease.prevention")}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-forest/85">
                  {(result.prevention_guidance || []).map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              </div>

              <div className="rounded-xl border border-forest/15 bg-white p-2.5 text-[12px] text-forest/85">
                <p className="font-bold text-forest">{t("ai.disease.safety")}</p>
                <p className="mt-0.5">{result.safety_advice}</p>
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
                <button
                  type="button"
                  onClick={() => toast.info(t("ai.disease.expertToast"))}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-forest px-3 text-[12.5px] font-bold text-[#FDF6E3]"
                >
                  <PhoneCall className="h-4 w-4" /> {t("ai.disease.talkExpert")}
                </button>
              </div>

              <p className="flex items-start gap-1.5 rounded-lg bg-[#FEF2F2] p-2 text-[11px] text-[#7F1D1D]">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{result.uncertainty_message} • {result.disclaimer} (v{result.model_version})</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
