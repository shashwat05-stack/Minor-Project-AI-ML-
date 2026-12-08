import { AlertTriangle, Cpu, Loader2, RefreshCw, ServerCrash } from "lucide-react";
import { API_URL } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export function WakeUpAlert({
  title,
  message,
  isNotTrained = false,
  isWaking = false,
  retryAttempt = 0,
  onRetry,
}) {
  const { t } = useI18n();
  const heading =
    title ||
    (isNotTrained ? t("ai.notTrained") : isWaking ? t("ai.waking") : t("ai.unreachable"));

  return (
    <div
      role="alert"
      className={`rounded-2xl border p-4 text-[13px] ${
        isNotTrained || isWaking
          ? "border-amber-300 bg-amber-50 text-amber-950"
          : "border-red-200 bg-red-50 text-red-950"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {isWaking ? (
            <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-amber-700" />
          ) : isNotTrained ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          ) : (
            <ServerCrash className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          )}
          <div>
            <p className="font-extrabold">
              {heading}
              {isWaking && retryAttempt > 0 ? ` (Retry ${retryAttempt}/3)` : ""}
            </p>
            {message && <p className="mt-0.5 text-[12px] opacity-85">{message}</p>}
            {!isNotTrained && (
              <p className="mt-1 text-[11.5px] opacity-75">
                API URL: <code className="rounded bg-black/5 px-1 py-0.5">{API_URL}</code>
                {!isWaking && " • Start local server: uvicorn app.main:app --port 8000"}
              </p>
            )}
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-forest px-3.5 text-[12px] font-bold text-[#FDF6E3] hover:bg-forest-mid"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {t("ai.retry")}
          </button>
        )}
      </div>
    </div>
  );
}

export default function ServerStatusBanner({
  metricsData,
  loading,
  wakingUp,
  retryAttempt = 0,
  error,
  onRetry,
}) {
  const { t } = useI18n();
  const models = metricsData?.models || {};

  if (wakingUp) {
    return (
      <WakeUpAlert
        isWaking
        retryAttempt={retryAttempt}
        message={t("ai.connecting")}
        onRetry={onRetry}
      />
    );
  }

  if (error && error.isSleeping) {
    return (
      <WakeUpAlert
        title={t("ai.unreachable")}
        message={error.message}
        onRetry={onRetry}
      />
    );
  }

  if (error && !error.isSleeping) {
    return (
      <WakeUpAlert
        message={error.message}
        isNotTrained={error.isNotTrained}
        onRetry={onRetry}
      />
    );
  }

  if (loading && !metricsData) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-forest/15 bg-white px-3.5 py-2.5 text-[12px] text-forest">
        <Loader2 className="h-4 w-4 animate-spin text-gold" />
        <span className="font-bold">{t("ai.connecting")}</span>
        <code className="rounded bg-secondary px-1.5 py-0.5 text-[11px]">{API_URL}</code>
      </div>
    );
  }

  const pills = [
    { key: "crop_recommendation", label: t("ai.tab.crop") },
    { key: "disease_detection", label: t("ai.tab.disease") },
    { key: "yield_prediction", label: t("ai.tab.yield") },
    { key: "equipment_recommendation", label: t("ai.tab.equipment") },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-forest/12 bg-white px-3.5 py-2.5 text-[11.5px]">
      <span className="inline-flex items-center gap-1.5 font-bold text-forest">
        <Cpu className="h-4 w-4 text-gold" />
        {loading ? t("common.loading") : "Live ML Status:"}
      </span>
      {pills.map(({ key, label }) => {
        const entry = models[key];
        const status = entry?.status || (loading ? "…" : "NOT_TRAINED");
        let statText = "";
        if (status === "TRAINED" && entry?.metrics) {
          if (entry.metrics.accuracy != null) {
            statText = ` • Acc ${(Number(entry.metrics.accuracy) * 100).toFixed(1)}%`;
          } else if (entry.metrics.r2 != null) {
            statText = ` • MAE ${entry.metrics.mae} • R² ${entry.metrics.r2}`;
          }
        }
        const badgeCls =
          status === "TRAINED"
            ? "bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]"
            : status === "RULE_BASED"
              ? "bg-gold/25 text-[#7A4A05] border-gold/40"
              : "bg-secondary text-forest/70 border-forest/15";
        return (
          <span
            key={key}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${badgeCls}`}
          >
            <span>{label}:</span>
            <strong>
              {status === "TRAINED"
                ? t("ai.trainedLabel")
                : status === "RULE_BASED"
                  ? t("ai.ruleBasedLabel")
                  : status}
            </strong>
            {statText && <span className="opacity-85">{statText}</span>}
          </span>
        );
      })}
    </div>
  );
}
