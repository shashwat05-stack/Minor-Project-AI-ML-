import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { Activity, BarChart3, History, Sparkles, Sprout, Stethoscope, Tractor } from "lucide-react";
import CropRecommenderPanel from "@/components/ai/CropRecommenderPanel";
import DiseaseDetectorPanel from "@/components/ai/DiseaseDetectorPanel";
import ModelPerformancePanel from "@/components/ai/ModelPerformancePanel";
import PredictionHistoryPanel from "@/components/ai/PredictionHistoryPanel";
import ServerStatusBanner from "@/components/ai/ServerStatusBanner";
import YieldPredictorPanel from "@/components/ai/YieldPredictorPanel";
import SmartEquipmentRecommender from "@/components/rent/SmartEquipmentRecommender";
import { mlApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const VALID_TABS = ["crop", "disease", "yield", "equipment", "performance", "history"];

export const Route = createFileRoute("/ai")({
  validateSearch: (search) => ({
    tab: VALID_TABS.includes(search?.tab) ? search.tab : "crop",
  }),
  head: () => ({ meta: [{ title: "AI Krishi Intelligence — Kisan Sangwari" }] }),
  component: AiKrishiIntelligencePage,
});

function AiKrishiIntelligencePage() {
  const { t } = useI18n();
  const navigate = useNavigate({ from: Route.fullPath });
  const { tab } = useSearch({ from: "/ai" });

  const [metricsData, setMetricsData] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [statusError, setStatusError] = useState(null);
  const [historyNonce, setHistoryNonce] = useState(0);

  const loadServerStatus = async () => {
    setStatusLoading(true);
    setWakingUp(false);
    setRetryAttempt(0);
    setStatusError(null);
    try {
      const data = await mlApi.getModelsMetrics({
        onWakingUp: (attempt) => {
          setWakingUp(true);
          setRetryAttempt(attempt);
        },
      });
      setMetricsData(data);
    } catch (err) {
      setStatusError(err);
    } finally {
      setStatusLoading(false);
      setWakingUp(false);
    }
  };

  useEffect(() => {
    loadServerStatus();
  }, []);

  const setTab = (nextTab) => {
    navigate({ search: { tab: nextTab } });
  };

  const models = metricsData?.models || {};
  const tabs = [
    { id: "crop", label: t("ai.tab.crop"), icon: Sprout },
    { id: "disease", label: t("ai.tab.disease"), icon: Stethoscope },
    { id: "yield", label: t("ai.tab.yield"), icon: BarChart3 },
    { id: "equipment", label: t("ai.tab.equipment"), icon: Tractor },
    { id: "performance", label: t("ai.tab.performance"), icon: Activity },
    { id: "history", label: t("ai.tab.history"), icon: History },
  ];

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5 space-y-4">
      <header className="rounded-2xl border border-forest/15 bg-gradient-to-r from-[#133316] to-[#235327] p-5 text-[#FDF6E3]">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-gold">
          <Sparkles className="h-4 w-4" />
          <span>{t("ai.homeTag")}</span>
        </div>
        <h1 className="mt-1 font-display text-[26px] leading-tight sm:text-[32px]">
          {t("ai.title")}
        </h1>
        <p className="mt-1 max-w-3xl text-[13px] text-[#FDF6E3]/85">{t("ai.sub")}</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Link to="/explainability" className="rounded-xl border border-[#FDF6E3]/30 px-3 py-1.5 text-[12px] font-bold text-[#FDF6E3] hover:bg-white/10">
            {t("nav.explain")}
          </Link>
        </div>
      </header>

      <ServerStatusBanner
        metricsData={metricsData}
        loading={statusLoading}
        wakingUp={wakingUp}
        retryAttempt={retryAttempt}
        error={statusError}
        onRetry={loadServerStatus}
      />

      <div role="tablist" aria-label={t("ai.title")} className="flex gap-1.5 overflow-x-auto rounded-2xl bg-secondary p-1.5 no-scrollbar">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-[13px] font-bold transition ${
                active
                  ? "bg-forest text-[#FDF6E3] shadow-sm"
                  : "text-forest/75 hover:bg-white/70 hover:text-forest"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === "crop" && (
        <CropRecommenderPanel
          modelEntry={models.crop_recommendation}
          onSavedHistory={() => setHistoryNonce((n) => n + 1)}
        />
      )}

      {tab === "disease" && (
        <DiseaseDetectorPanel
          modelEntry={models.disease_detection}
          onSavedHistory={() => setHistoryNonce((n) => n + 1)}
        />
      )}

      {tab === "yield" && (
        <YieldPredictorPanel
          modelEntry={models.yield_prediction}
          onSavedHistory={() => setHistoryNonce((n) => n + 1)}
        />
      )}

      {tab === "equipment" && (
        <SmartEquipmentRecommender
          defaultOpen={true}
          onSavedHistory={() => setHistoryNonce((n) => n + 1)}
        />
      )}

      {tab === "performance" && (
        <ModelPerformancePanel metricsData={metricsData} loading={statusLoading} error={statusError} />
      )}

      {tab === "history" && <PredictionHistoryPanel refreshNonce={historyNonce} />}
    </div>
  );
}
