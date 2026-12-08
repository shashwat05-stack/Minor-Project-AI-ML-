import { mlApi } from "@/lib/api";
import { readLocalValue, writeLocalValue } from "@/lib/localData";

const STORAGE_KEY = "ai-prediction-history";
const MAX_HISTORY_ITEMS = 50;

export function getActiveHistoryUserId(user, persona) {
  if (user?.email) return String(user.email).toLowerCase();
  if (user?.id) return String(user.id);
  return String(persona?.id || "guest");
}

export async function sha256HexFromFile(file) {
  if (!file || typeof crypto === "undefined" || !crypto.subtle) return null;
  try {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export async function createThumbnailDataUrl(file, maxWidth = 220) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        try {
          const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.65));
        } catch {
          resolve(null);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

export function readPredictionHistory(userId) {
  try {
    const items = readLocalValue(STORAGE_KEY, []);
    if (!Array.isArray(items)) return [];
    return items.filter((item) => item?.userId === userId);
  } catch {
    return [];
  }
}

export function savePredictionHistory(userId, entry) {
  try {
    const all = readLocalValue(STORAGE_KEY, []);
    const list = Array.isArray(all) ? all : [];
    const nextItem = {
      id: entry.id || `pred-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId,
      tool: entry.tool || entry.tool_type,
      modelVersion: entry.modelVersion || entry.model_version || "unknown",
      createdAt: entry.createdAt || entry.created_at || new Date().toISOString(),
      ...entry,
    };
    const updated = [nextItem, ...list].slice(0, MAX_HISTORY_ITEMS * 3);
    writeLocalValue(STORAGE_KEY, updated);
    return nextItem;
  } catch {
    return null;
  }
}

export async function savePredictionWithPersistence(userId, entry) {
  let remoteRecord = null;
  try {
    remoteRecord = await mlApi.createHistory({
      user_id: userId,
      tool_type: entry.tool,
      title: entry.title,
      inputs: entry.inputs || {},
      outputs: entry.outputs || {},
      summary: entry.summary || "",
      image_sha256: entry.imageSha256 || null,
      model_version: String(entry.modelVersion || "unknown"),
    });
  } catch {
    // Backend may be offline in preview; keep clean local record without throwing
  }

  return savePredictionHistory(userId, {
    ...entry,
    id: remoteRecord?.id || undefined,
    createdAt: remoteRecord?.created_at || undefined,
  });
}

export async function fetchUserHistory(userId, toolType = "all") {
  const localItems = readPredictionHistory(userId);
  let remoteItems = [];
  let remoteAvailable = false;
  try {
    const res = await mlApi.listHistory(userId, toolType);
    remoteAvailable = true;
    remoteItems = (res.items || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      tool: r.tool_type,
      title: r.title,
      inputs: r.inputs,
      outputs: r.outputs,
      summary: r.summary,
      imageSha256: r.image_sha256,
      modelVersion: r.model_version,
      createdAt: r.created_at,
      persistedInDb: true,
    }));
  } catch {
    remoteAvailable = false;
  }

  // Merge remote DB rows with local entries (preserving local opted-in thumbnail if ID matches)
  const localById = new Map(localItems.map((it) => [it.id, it]));
  const merged = [];
  const seen = new Set();

  for (const r of remoteItems) {
    const localMatch = localById.get(r.id);
    merged.push({
      ...r,
      optionalThumbnail: localMatch?.optionalThumbnail || null,
    });
    seen.add(r.id);
  }
  for (const l of localItems) {
    if (!seen.has(l.id)) {
      if (toolType === "all" || l.tool === toolType) {
        merged.push(l);
      }
    }
  }
  merged.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { items: merged, remoteAvailable };
}

export async function deleteHistoryEntry(userId, itemId) {
  try {
    await mlApi.deleteHistoryItem(itemId, userId);
  } catch {
    // Ignore if item existed only locally
  }
  try {
    const all = readLocalValue(STORAGE_KEY, []);
    const list = Array.isArray(all) ? all : [];
    writeLocalValue(
      STORAGE_KEY,
      list.filter((it) => !(it?.userId === userId && String(it?.id) === String(itemId)))
    );
  } catch {
    // ignore
  }
}

export function clearPredictionHistory(userId) {
  try {
    const all = readLocalValue(STORAGE_KEY, []);
    const list = Array.isArray(all) ? all : [];
    const remaining = list.filter((item) => item?.userId !== userId);
    writeLocalValue(STORAGE_KEY, remaining);
    return true;
  } catch {
    return false;
  }
}
