import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import ModelPerformancePanel from "@/components/ai/ModelPerformancePanel";
import ServerStatusBanner from "@/components/ai/ServerStatusBanner";
import { mlApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/model-performance")({
  head: () => ({ meta: [{ title: "Model Performance — Kisan Sangwari" }] }),
  component: ModelPerformancePage,
});

function ModelPerformancePage() {
  const { t } = useI18n();
  const [metricsData, setMetricsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setWakingUp(false);
    setRetryAttempt(0);
    setError(null);
    try {
      const data = await mlApi.getModelsMetrics({
        onWakingUp: (attempt) => {
          setWakingUp(true);
          setRetryAttempt(attempt);
        },
      });
      setMetricsData(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
      setWakingUp(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5 space-y-4">
      <h1 className="font-display text-[26px] text-forest sm:text-[32px]">{t("ai.perf.title")}</h1>
      <ServerStatusBanner
        metricsData={metricsData}
        loading={loading}
        wakingUp={wakingUp}
        retryAttempt={retryAttempt}
        error={error}
        onRetry={load}
      />
      <ModelPerformancePanel metricsData={metricsData} loading={loading} error={error} />
    </div>
  );
}
