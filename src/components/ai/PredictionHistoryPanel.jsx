import { useEffect, useState } from "react";
import { Eye, Fingerprint, History, Loader2, Share2, Trash2, Volume2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { fmtDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import {
  clearPredictionHistory,
  deleteHistoryEntry,
  fetchUserHistory,
  getActiveHistoryUserId,
} from "@/lib/predictionHistory";
import { speak, waShare } from "@/lib/speech";

const TOOL_LABELS = {
  crop: "ai.tab.crop",
  disease: "ai.tab.disease",
  yield: "ai.tab.yield",
  equipment: "ai.tab.equipment",
};

export default function PredictionHistoryPanel({ refreshNonce = 0 }) {
  const { t, lang } = useI18n();
  const { persona } = useApp();
  const { user } = useAuth();

  const [filterTool, setFilterTool] = useState("all");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [remoteSynced, setRemoteSynced] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  const userId = getActiveHistoryUserId(user, persona);

  const reload = async () => {
    setLoading(true);
    const { items: loaded, remoteAvailable } = await fetchUserHistory(userId, filterTool);
    setItems(loaded);
    setRemoteSynced(remoteAvailable);
    setLoading(false);
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, filterTool, refreshNonce]);

  const handleDeleteOne = async (itemId) => {
    await deleteHistoryEntry(userId, itemId);
    if (selectedItem?.id === itemId) setSelectedItem(null);
    reload();
  };

  const handleClearAll = async () => {
    for (const item of items) {
      await deleteHistoryEntry(userId, item.id);
    }
    clearPredictionHistory(userId);
    setSelectedItem(null);
    reload();
  };

  return (
    <div className="rounded-2xl border border-forest/12 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-[19px] text-forest">{t("ai.history.title")}</h2>
          <p className="text-[12.5px] text-forest/70">
            {t("ai.history.sub")} ({user?.email || persona?.name}) •{" "}
            <span className="font-semibold text-forest">
              {remoteSynced ? "SQLite DB + Browser Sync" : "Browser Local Storage"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterTool}
            onChange={(e) => setFilterTool(e.target.value)}
            aria-label={t("ai.history.all")}
            className="min-h-10 rounded-xl border border-forest/15 bg-white px-2.5 text-[12.5px] font-semibold text-forest"
          >
            <option value="all">{t("ai.history.all")}</option>
            {Object.entries(TOOL_LABELS).map(([k, key]) => (
              <option key={k} value={k}>{t(key)}</option>
            ))}
          </select>

          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-red-200 px-3 text-[12px] font-bold text-red-800 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> {t("ai.history.clear")}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 p-8 text-[13px] text-forest/65">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-forest/20 bg-secondary/40 p-8 text-center text-forest/55">
          <History className="mx-auto h-9 w-9" />
          <p className="mt-2 text-[13px] font-semibold">{t("ai.history.empty")}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const text = `${item.title}. ${item.summary || ""}`;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-forest/12 bg-secondary/25 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-[10.5px] font-bold text-forest">
                        {t(TOOL_LABELS[item.tool] || "ai.title")}
                      </span>
                      {item.modelVersion && (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold text-forest/70 border border-forest/10">
                          v{item.modelVersion}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[15px] font-extrabold text-forest">{item.title}</p>
                  </div>
                  <span className="text-[11.5px] text-forest/60">{fmtDate(item.createdAt)}</span>
                </div>

                {item.summary && (
                  <p className="mt-1 text-[12.5px] text-forest/80">{item.summary}</p>
                )}

                {item.imageSha256 && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-mono text-forest/65">
                    <Fingerprint className="h-3.5 w-3.5 text-forest" />
                    SHA-256: {item.imageSha256.slice(0, 16)}…
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-forest px-3 text-[11.5px] font-bold text-[#FDF6E3]"
                  >
                    <Eye className="h-3.5 w-3.5" /> {t("ai.history.open")}
                  </button>
                  <button
                    type="button"
                    onClick={() => speak(text, lang)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-forest/20 bg-white px-2.5 text-[11.5px] font-bold text-forest"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> {t("common.listen")}
                  </button>
                  <button
                    type="button"
                    onClick={() => waShare(`🌾 Kisan Sangwari:\n${text}`)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#25D366] px-2.5 text-[11.5px] font-bold text-[#0B3D1F]"
                  >
                    <Share2 className="h-3.5 w-3.5" /> {t("common.share")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(item.id)}
                    aria-label={t("ai.history.delete")}
                    className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-[11.5px] font-bold text-red-800 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> {t("ai.history.delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(selectedItem)} onOpenChange={(o) => !o && setSelectedItem(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          {selectedItem && (
            <>
              <DialogTitle className="font-display text-xl text-forest">
                {selectedItem.title}
              </DialogTitle>
              <div className="space-y-3 text-[12.5px] text-forest">
                <p className="text-forest/70">
                  {t(TOOL_LABELS[selectedItem.tool] || "ai.title")} •{" "}
                  {fmtDate(selectedItem.createdAt)} • v{selectedItem.modelVersion || "unknown"}
                </p>

                {selectedItem.optionalThumbnail && (
                  <img
                    src={selectedItem.optionalThumbnail}
                    alt="Opted-in leaf thumbnail"
                    className="h-36 w-full rounded-xl object-cover border border-forest/15"
                  />
                )}

                {selectedItem.imageSha256 && (
                  <div className="rounded-lg bg-secondary/50 p-2 font-mono text-[11px] break-all">
                    Image SHA-256: {selectedItem.imageSha256}
                  </div>
                )}

                <div>
                  <p className="font-bold">Inputs</p>
                  <pre className="mt-1 overflow-x-auto rounded-xl bg-secondary/60 p-2.5 text-[11px]">
                    {JSON.stringify(selectedItem.inputs || {}, null, 2)}
                  </pre>
                </div>

                {selectedItem.outputs && Object.keys(selectedItem.outputs).length > 0 && (
                  <div>
                    <p className="font-bold">Saved Outputs</p>
                    <pre className="mt-1 overflow-x-auto rounded-xl bg-secondary/60 p-2.5 text-[11px]">
                      {JSON.stringify(selectedItem.outputs, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
