import { useState } from "react";
import { AlertTriangle, BookCheck, Cpu, Database, Layers, ShieldAlert } from "lucide-react";
import { API_URL } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

function ConfusionMatrixHeatmap({ cm }) {
  const [hoverCell, setHoverCell] = useState(null);
  if (!cm?.labels?.length || !cm?.matrix?.length) return null;

  const labels = cm.labels;
  const matrix = cm.matrix;
  const maxVal = Math.max(1, ...matrix.flat());
  const shortLabel = (lbl) => lbl.split("___").pop().replace(/_/g, " ");

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-forest/12 bg-white p-3">
        <table className="border-collapse text-[10.5px]">
          <thead>
            <tr>
              <th className="p-1 text-left font-bold text-forest/60">True \ Pred</th>
              {labels.map((lbl, idx) => (
                <th
                  key={lbl}
                  title={lbl}
                  className="max-w-[70px] truncate px-1 py-1 text-center font-bold text-forest"
                >
                  {shortLabel(lbl).slice(0, 9)}
                  <span className="sr-only">{idx}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row, rIdx) => (
              <tr key={labels[rIdx]}>
                <td
                  title={labels[rIdx]}
                  className="max-w-[110px] truncate pr-2 py-0.5 font-bold text-forest"
                >
                  {shortLabel(labels[rIdx])}
                </td>
                {row.map((val, cIdx) => {
                  const intensity = val / maxVal;
                  const bg =
                    rIdx === cIdx
                      ? `rgba(27, 67, 30, ${0.14 + intensity * 0.82})`
                      : val > 0
                        ? `rgba(217, 119, 6, ${0.18 + intensity * 0.65})`
                        : "#f8faf8";
                  const textColor = rIdx === cIdx && intensity > 0.45 ? "#FDF6E3" : "#1B431E";
                  return (
                    <td
                      key={`${rIdx}-${cIdx}`}
                      onMouseEnter={() =>
                        setHoverCell({
                          trueLbl: labels[rIdx],
                          predLbl: labels[cIdx],
                          count: val,
                        })
                      }
                      style={{ backgroundColor: bg, color: textColor }}
                      className="h-7 w-9 border border-white text-center font-bold transition"
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hoverCell && (
        <p className="text-[11.5px] text-forest/75">
          True: <strong>{hoverCell.trueLbl}</strong> → Predicted: <strong>{hoverCell.predLbl}</strong>{" "}
          (count: <strong>{hoverCell.count}</strong>)
        </p>
      )}
    </div>
  );
}

function ModelCardBox({ card }) {
  const { t } = useI18n();
  if (!card) return null;
  return (
    <div className="rounded-xl border border-forest/15 bg-secondary/35 p-3.5 space-y-2 text-[12px]">
      <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-forest">
        <BookCheck className="h-4 w-4 text-gold" /> {t("ai.perf.modelCard")}
      </p>
      <div>
        <span className="font-bold text-forest">{t("ai.perf.intendedUse")}: </span>
        <span className="text-forest/85">{card.intended_use}</span>
      </div>
      <div>
        <span className="font-bold text-forest">{t("ai.perf.trainingData")}: </span>
        <span className="text-forest/85">{card.training_data}</span>
      </div>
      {card.known_limitations?.length > 0 && (
        <div>
          <p className="font-bold text-forest">{t("ai.perf.limitations")}:</p>
          <ul className="list-disc pl-4 text-forest/80 space-y-0.5">
            {card.known_limitations.map((lim, i) => <li key={i}>{lim}</li>)}
          </ul>
        </div>
      )}
      {card.ethical_notes?.length > 0 && (
        <div>
          <p className="font-bold text-forest">{t("ai.perf.ethical")}:</p>
          <ul className="list-disc pl-4 text-forest/80 space-y-0.5">
            {card.ethical_notes.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

const OFFLINE_MODEL_PLACEHOLDERS = {
  crop_recommendation: {
    display_name: "Crop Recommendation Classifier",
    algorithm: "RandomForestClassifier (scikit-learn)",
    train_cmd: "python backend/training/train_crop_model.py",
    dataset_note: "Crop_recommendation.csv (2,200 rows, 22 crops, NPK + weather)",
  },
  disease_detection: {
    display_name: "Crop Disease Image Classifier",
    algorithm: "MobileNetV2 (ONNX Runtime)",
    train_cmd: "python backend/training/train_disease_model.py",
    dataset_note: "PlantVillage Rice / Potato / Tomato leaf classes",
  },
  yield_prediction: {
    display_name: "Crop Yield Prediction Model",
    algorithm: "GradientBoostingRegressor (log-yield)",
    train_cmd: "python backend/training/train_yield_model.py",
    dataset_note: "OGD India Chhattisgarh district yield + NASA POWER weather",
  },
  equipment_recommendation: {
    display_name: "Smart Equipment Recommendation Engine",
    algorithm: "Rule-based transparent weighted scoring (not a trained model)",
    train_cmd: "backend/app/services/equipment_recommender.py",
    dataset_note: "Live catalog src/data/machines.json + soil/operation rules",
  },
};

export default function ModelPerformancePanel({ metricsData, loading, error }) {
  const { t } = useI18n();

  if (loading && !metricsData) {
    return (
      <div className="rounded-2xl border border-forest/12 bg-white p-8 text-center text-[13px] text-forest/65">
        {t("common.loading")}
      </div>
    );
  }

  const models = metricsData?.models || {};
  const orderedKeys = [
    "crop_recommendation",
    "disease_detection",
    "yield_prediction",
    "equipment_recommendation",
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-forest/12 bg-white p-4">
        <h2 className="font-display text-[21px] text-forest">{t("ai.perf.title")}</h2>
        <p className="mt-0.5 text-[12.5px] text-forest/70">{t("ai.perf.sub")}</p>
      </div>

      {orderedKeys.map((key) => {
        const fallback = OFFLINE_MODEL_PLACEHOLDERS[key];
        const entry = models[key];
        if (!entry) {
          return (
            <article key={key} className="rounded-2xl border border-forest/15 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-forest/10 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-[20px] text-forest">{fallback.display_name}</h3>
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold text-red-900">
                      {error ? "OFFLINE — NOT LOADED" : "NOT TRAINED"}
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-forest/80">
                    <Cpu className="h-3.5 w-3.5 text-gold" /> {fallback.algorithm}
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] text-amber-950">
                <p className="font-bold">
                  {error
                    ? `Live metrics could not be loaded from ${API_URL}/api/models/metrics.`
                    : "NOT TRAINED — metrics.json was not found on the server."}
                </p>
                <p className="mt-1 text-[11.5px]">
                  Dataset / source: {fallback.dataset_note} • Train / inspect via:{" "}
                  <code className="rounded bg-black/5 px-1.5 py-0.5">{fallback.train_cmd}</code>
                </p>
              </div>
            </article>
          );
        }

        const isTrained = entry.status === "TRAINED";
        const isRuleBased = entry.status === "RULE_BASED";
        const isNotTrained = entry.status === "NOT_TRAINED";
        const m = entry.metrics || {};
        const ds = entry.dataset || {};
        const sc = entry.sample_counts || {};
        const totalSamples =
          sc.total ??
          (sc.train != null || sc.val != null || sc.test != null
            ? (sc.train || 0) + (sc.val || 0) + (sc.test || 0)
            : null);

        const perClassRows = m.per_class
          ? Object.entries(m.per_class).map(([label, vals]) => ({
              label,
              ...vals,
            }))
          : entry.per_crop_errors
            ? Object.entries(entry.per_crop_errors).map(([label, vals]) => ({
                label,
                ...vals,
              }))
            : [];

        const plotUrls = (entry.available_plots || []).map((fname) => ({
          fname,
          url: `${API_URL}/api/models/${encodeURIComponent(key)}/plots/${encodeURIComponent(fname)}`,
        }));

        return (
          <article key={key} className="rounded-2xl border border-forest/15 bg-white p-4 space-y-4">
            {/* Header & Metadata */}
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-forest/10 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-[20px] text-forest">{entry.display_name}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                      isTrained
                        ? "bg-[#DCFCE7] text-[#166534]"
                        : isRuleBased
                          ? "bg-gold/25 text-[#7A4A05]"
                          : "bg-red-100 text-red-900"
                    }`}
                  >
                    {entry.status}
                  </span>
                </div>
                {entry.algorithm && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-forest/80">
                    <Cpu className="h-3.5 w-3.5 text-gold" /> {entry.algorithm}
                    {entry.model_version ? ` • v${entry.model_version}` : ""}
                    {entry.training_date ? ` • Trained: ${entry.training_date.slice(0, 10)}` : ""}
                  </p>
                )}
              </div>

              {totalSamples != null && (
                <div className="flex flex-wrap gap-1.5 text-[11.5px] font-bold text-forest">
                  <span className="rounded-lg bg-secondary px-2.5 py-1">Total: {totalSamples}</span>
                  {sc.train != null && <span className="rounded-lg bg-secondary px-2.5 py-1">Train: {sc.train}</span>}
                  {sc.val != null && sc.val > 0 && <span className="rounded-lg bg-secondary px-2.5 py-1">Val: {sc.val}</span>}
                  {sc.test != null && <span className="rounded-lg bg-secondary px-2.5 py-1">Test: {sc.test}</span>}
                </div>
              )}
            </div>

            {isNotTrained && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] font-bold text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>NOT TRAINED — {entry.message || t("ai.notTrained")}</span>
              </div>
            )}

            {isRuleBased && (
              <div className="flex items-start gap-2 rounded-xl border border-gold/40 bg-gold/10 p-3 text-[12.5px] text-[#5C3A04]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{entry.message}</span>
              </div>
            )}

            {/* Dataset Info */}
            {(ds.name || ds.source) && (
              <div className="rounded-xl bg-secondary/45 p-3 text-[12px] text-forest">
                <p className="flex items-center gap-1.5 font-bold">
                  <Database className="h-3.5 w-3.5 text-forest" /> Dataset: {ds.name}
                </p>
                <p className="mt-0.5 text-forest/75">Source: {ds.source}</p>
                {ds.split_strategy && <p className="mt-0.5 text-forest/75">Split: {ds.split_strategy}</p>}
              </div>
            )}

            {/* Key Evaluation Metrics */}
            {isTrained && entry.task_type === "classification" || (isTrained && m.accuracy != null) ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  ["Test Accuracy", `${(Number(m.accuracy) * 100).toFixed(2)}%`],
                  ["Macro Precision", `${(Number(m.precision_macro) * 100).toFixed(2)}%`],
                  ["Macro Recall", `${(Number(m.recall_macro) * 100).toFixed(2)}%`],
                  ["Macro F1", `${(Number(m.f1_macro) * 100).toFixed(2)}%`],
                ].map(([lbl, val]) => (
                  <div key={lbl} className="rounded-xl border border-forest/12 bg-[#F7FAF7] p-3">
                    <p className="text-[11px] font-bold uppercase text-forest/60">{lbl}</p>
                    <p className="font-display text-[22px] text-forest">{val}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {isTrained && m.mae != null && (
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  ["Held-Out MAE", `${m.mae} t/ha`],
                  ["Held-Out RMSE", `${m.rmse} t/ha`],
                  ["Held-Out R²", `${m.r2}`],
                ].map(([lbl, val]) => (
                  <div key={lbl} className="rounded-xl border border-forest/12 bg-[#F7FAF7] p-3">
                    <p className="text-[11px] font-bold uppercase text-forest/60">{lbl}</p>
                    <p className="font-display text-[22px] text-forest">{val}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Model Comparison Table */}
            {entry.comparison_table?.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-extrabold text-forest">
                  <Layers className="h-4 w-4 text-gold" /> {t("ai.perf.comparison")}
                </p>
                <div className="overflow-x-auto rounded-xl border border-forest/12">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-secondary/70 font-bold text-forest">
                      <tr>
                        {Object.keys(entry.comparison_table[0]).map((col) => (
                          <th key={col} className="px-3 py-2 capitalize">
                            {col.replace(/_/g, " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/10">
                      {entry.comparison_table.map((row, idx) => (
                        <tr key={idx} className="hover:bg-secondary/25">
                          {Object.values(row).map((v, j) => (
                            <td key={j} className="px-3 py-1.5 font-medium text-forest">
                              {v == null ? "—" : String(v)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ONNX / TFLite Export Comparison + Field Robustness for Disease CNN */}
            {entry.export_comparison?.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="overflow-x-auto rounded-xl border border-forest/12 p-3">
                  <p className="mb-1.5 text-[12.5px] font-extrabold text-forest">Format Export Benchmark</p>
                  <table className="w-full text-left text-[12px]">
                    <thead className="text-forest/70 border-b border-forest/10">
                      <tr><th className="py-1">Format</th><th>Size (MB)</th><th>Test Acc</th></tr>
                    </thead>
                    <tbody>
                      {entry.export_comparison.map((ex) => (
                        <tr key={ex.format} className="border-b border-forest/5">
                          <td className="py-1 font-semibold text-forest">{ex.format}</td>
                          <td>{ex.size_mb}</td>
                          <td>{(Number(ex.test_accuracy) * 100).toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {entry.field_robustness && (
                  <div className="rounded-xl border border-forest/12 bg-secondary/35 p-3 text-[12px]">
                    <p className="font-extrabold text-forest">Field Photo Robustness Benchmark</p>
                    <p className="mt-1 font-bold text-forest/80">Status: {entry.field_robustness.status}</p>
                    <p className="mt-0.5 text-forest/75">{entry.field_robustness.note}</p>
                  </div>
                )}
              </div>
            )}

            {/* Confusion Matrix Heatmap */}
            {entry.confusion_matrix && (
              <div>
                <p className="mb-1.5 text-[12.5px] font-extrabold text-forest">{t("ai.perf.confMatrix")}</p>
                <ConfusionMatrixHeatmap cm={entry.confusion_matrix} />
              </div>
            )}

            {/* Per-Class / Per-Crop Metrics Table */}
            {perClassRows.length > 0 && (
              <details className="rounded-xl border border-forest/12 p-3">
                <summary className="cursor-pointer text-[12.5px] font-extrabold text-forest">
                  {t("ai.perf.perClass")} ({perClassRows.length} entries)
                </summary>
                <div className="mt-2 max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-[11.5px]">
                    <thead className="sticky top-0 bg-secondary font-bold text-forest">
                      <tr>
                        <th className="px-2 py-1.5">Class / Crop</th>
                        {Object.keys(perClassRows[0])
                          .filter((k) => k !== "label")
                          .map((col) => (
                            <th key={col} className="px-2 py-1.5 capitalize">{col.replace(/_/g, " ")}</th>
                          ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/10">
                      {perClassRows.map((r) => (
                        <tr key={r.label}>
                          <td className="px-2 py-1 font-semibold text-forest">{r.label}</td>
                          {Object.entries(r)
                            .filter(([k]) => k !== "label")
                            .map(([k, val]) => (
                              <td key={k} className="px-2 py-1">{val == null ? "—" : String(val)}</td>
                            ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}

            {/* Real Saved Evaluation Plots & Grad-CAM */}
            {plotUrls.length > 0 && (
              <div>
                <p className="mb-2 text-[12.5px] font-extrabold text-forest">{t("ai.perf.plots")}</p>
                <div className="grid gap-3 md:grid-cols-2">
                  {plotUrls.map((p) => (
                    <figure key={p.fname} className="overflow-hidden rounded-xl border border-forest/12 bg-secondary/20 p-2">
                      <img
                        src={p.url}
                        alt={`${entry.display_name} — ${p.fname}`}
                        loading="lazy"
                        className="w-full rounded-lg bg-white object-contain"
                      />
                      <figcaption className="mt-1 text-center text-[11px] font-semibold text-forest/70">
                        {p.fname.replace(/_/g, " ").replace(".png", "")}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}

            {/* Honest Model Card */}
            <ModelCardBox card={entry.model_card} />
          </article>
        );
      })}

      {metricsData?.extras && Object.keys(metricsData.extras).length > 0 && (
        <section className="rounded-2xl border border-forest/15 bg-white p-4 space-y-3">
          <div>
            <h3 className="font-display text-[19px] text-forest">Extended Decision-Support &amp; Marketplace Modules</h3>
            <p className="text-[12px] text-forest/70">
              Empirical benchmarks, baselines, and synthetic-labelled evaluations loaded live from GET /api/models/metrics.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {Object.entries(metricsData.extras).map(([key, ex]) => {
              const exPlots = (ex.available_plots || []).map((fname) => ({
                fname,
                url: `${API_URL}/api/models/${key}/plots/${fname}`,
              }));
              return (
                <div key={key} className="rounded-xl border border-forest/12 bg-secondary/35 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13.5px] font-extrabold text-forest">{ex.display_name || key}</p>
                    <span className="rounded-full bg-gold/25 px-2 py-0.5 text-[10px] font-extrabold text-[#7A4A05]">
                      {ex.is_synthetic || ex.is_synthetic_augmented ? "SYNTHETIC" : ex.status || "TRAINED"}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-forest/75">{ex.algorithm}</p>
                  {ex.metrics && (
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {Object.entries(ex.metrics)
                        .filter(([, v]) => typeof v === "number" || typeof v === "string")
                        .slice(0, 6)
                        .map(([mk, mv]) => (
                          <div key={mk} className="rounded-lg bg-white px-2 py-1 border border-forest/10">
                            <span className="uppercase text-forest/55">{mk.replace(/_/g, " ")}: </span>
                            <strong className="text-forest">{String(mv)}</strong>
                          </div>
                        ))}
                    </div>
                  )}
                  {exPlots.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {exPlots.slice(0, 2).map((p) => (
                        <img
                          key={p.fname}
                          src={p.url}
                          alt={`${ex.display_name} — ${p.fname}`}
                          loading="lazy"
                          className="w-full rounded-lg border border-forest/10 bg-white object-contain"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
