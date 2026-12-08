export const API_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code = "ERROR", isSleeping = false, isNotTrained = false, payload = null, url = API_URL } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.isSleeping = isSleeping;
    this.isNotTrained = isNotTrained;
    this.payload = payload;
    this.url = url;
  }
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function apiRequest(
  path,
  { method = "GET", body = null, isFormData = false, timeoutMs = 15000, retries = 3, onWakingUp = null } = {}
) {
  const url = `${API_URL}${path}`;
  const headers = isFormData ? {} : { "Content-Type": "application/json" };
  const reqBody = body == null ? undefined : isFormData ? body : JSON.stringify(body);

  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchWithTimeout(url, { method, headers, body: reqBody }, timeoutMs);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const detail = data?.detail;
        const notTrained =
          res.status === 503 &&
          (data?.status === "NOT_TRAINED" || detail?.status === "NOT_TRAINED");

        if ((res.status === 502 || res.status === 504) && attempt < retries) {
          onWakingUp?.(attempt + 1, retries);
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }

        const msg = notTrained
          ? detail?.message || "This AI model is NOT TRAINED yet."
          : typeof detail === "string"
            ? detail
            : detail?.message || data?.message || `Server error (${res.status})`;

        throw new ApiError(msg, {
          status: res.status,
          code: notTrained ? "NOT_TRAINED" : `HTTP_${res.status}`,
          isNotTrained: notTrained,
          isSleeping: res.status === 502 || res.status === 504,
          payload: data,
          url: API_URL,
        });
      }

      return data;
    } catch (err) {
      if (err instanceof ApiError && !err.isSleeping) {
        throw err;
      }
      lastErr = err;
      const isTransient = err?.name === "AbortError" || err instanceof TypeError || err?.isSleeping;
      if (isTransient && attempt < retries) {
        onWakingUp?.(attempt + 1, retries);
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      if (err instanceof ApiError) throw err;
      throw new ApiError(`AI server unreachable: check the API URL (${API_URL})`, {
        status: 0,
        code: err?.name === "AbortError" ? "TIMEOUT" : "OFFLINE",
        isSleeping: true,
        url: API_URL,
      });
    }
  }
  throw lastErr;
}

export async function apiPost(path, payload, opts = {}) {
  return apiRequest(path, { method: "POST", body: payload, ...opts });
}

export async function apiGet(path, opts = {}) {
  return apiRequest(path, { method: "GET", ...opts });
}

export const mlApi = {
  getHealth: (opts) => apiGet("/api/health", { timeoutMs: 8000, retries: 1, ...opts }),
  getModelsMetrics: (opts) => apiGet("/api/models/metrics", { timeoutMs: 10000, retries: 1, ...opts }),
  recommendCrop: (payload, opts) => apiPost("/api/crop/recommend", payload, opts),
  getCropWeatherDefaults: (district, opts) =>
    apiGet(`/api/crop/weather-defaults?district=${encodeURIComponent(district)}`, opts),
  predictDisease: (formData, opts) =>
    apiRequest("/api/disease/predict", {
      method: "POST",
      body: formData,
      isFormData: true,
      timeoutMs: 25000,
      retries: 1,
      ...opts,
    }),
  getYieldOptions: (opts) => apiGet("/api/yield/options", opts),
  predictYield: (payload, opts) => apiPost("/api/yield/predict", payload, opts),
  recommendEquipment: (payload, opts) => apiPost("/api/equipment/recommend", payload, opts),
  assistantChat: (payload, opts) => apiPost("/api/assistant/chat", payload, { timeoutMs: 22000, ...opts }),
  clearAssistantHistory: (userId, opts) =>
    apiRequest(`/api/assistant/history/${encodeURIComponent(userId)}`, { method: "DELETE", ...opts }),
  listHistory: (userId, toolType = null, opts = {}) => {
    const qs = new URLSearchParams({ user_id: userId });
    if (toolType && toolType !== "all") qs.set("tool_type", toolType);
    return apiGet(`/api/history?${qs.toString()}`, opts);
  },
  createHistory: (payload, opts = {}) => apiPost("/api/history", payload, opts),
  deleteHistoryItem: (itemId, userId, opts = {}) =>
    apiRequest(`/api/history/${encodeURIComponent(itemId)}?user_id=${encodeURIComponent(userId)}`, {
      method: "DELETE",
      ...opts,
    }),
  getPriceSeries: (opts) => apiGet("/api/price/series", opts),
  forecastPrice: (payload, opts) => apiPost("/api/price/forecast", payload, opts),
  scoreTrust: (payload, opts) => apiPost("/api/trust/score", payload, opts),
  getDemandOutlook: (district = "Durg", month = null, opts = {}) => {
    const qs = new URLSearchParams({ district });
    if (month) qs.set("month", month);
    return apiGet(`/api/demand/outlook?${qs.toString()}`, opts);
  },
  classifyVoiceIntent: (text, opts = {}) => apiPost("/api/voice/intent", { text }, { timeoutMs: 4500, retries: 0, ...opts }),
  auditAdminAnomalies: (listings, opts = {}) => apiPost("/api/admin/anomalies", { listings }, opts),
  suggestRentPrice: (payload, opts = {}) => apiPost("/api/equipment/suggest-price", payload, opts),
  getWeatherDistricts: (opts = {}) => apiGet("/api/weather/districts", opts),
  getWeatherForecast: ({ district = "durg", days = 8, crop = "paddy", sowingDate = "", areaAcres = 2 } = {}, opts = {}) => {
    const qs = new URLSearchParams({ district, days: String(days), crop, area_acres: String(areaAcres) });
    if (sowingDate) qs.set("sowing_date", sowingDate);
    return apiGet(`/api/weather/forecast?${qs.toString()}`, { timeoutMs: 12000, retries: 1, ...opts });
  },
  explainWeather: (payload, opts = {}) => apiPost("/api/weather/explain", payload, { timeoutMs: 14000, retries: 1, ...opts }),
  subscribeWeatherAlert: (payload, opts = {}) => apiPost("/api/weather/subscribe", payload, opts),
  getWeatherSubscriptions: (opts = {}) => apiGet("/api/weather/subscriptions", opts),
  listConversations: (userId, q = "", opts = {}) => {
    const qs = new URLSearchParams({ user_id: userId });
    if (q) qs.set("q", q);
    return apiGet(`/api/assistant/conversations?${qs.toString()}`, opts);
  },
  getConversation: (convId, userId, opts = {}) =>
    apiGet(`/api/assistant/conversations/${encodeURIComponent(convId)}?user_id=${encodeURIComponent(userId)}`, opts),
  createConversation: (payload, opts = {}) => apiPost("/api/assistant/conversations", payload, opts),
  renameConversation: (convId, userId, title, opts = {}) =>
    apiRequest(`/api/assistant/conversations/${encodeURIComponent(convId)}`, {
      method: "PATCH",
      body: { user_id: userId, title },
      ...opts,
    }),
  deleteConversation: (convId, userId, opts = {}) =>
    apiRequest(`/api/assistant/conversations/${encodeURIComponent(convId)}?user_id=${encodeURIComponent(userId)}`, {
      method: "DELETE",
      ...opts,
    }),
  rateAssistantMessage: (msgId, userId, feedback, opts = {}) =>
    apiPost(`/api/assistant/messages/${encodeURIComponent(msgId)}/feedback`, { user_id: userId, feedback }, opts),
  createHelpTicket: (payload, opts = {}) => apiPost("/api/assistant/tickets", payload, opts),
  listHelpTickets: (userId, opts = {}) =>
    apiGet(`/api/assistant/tickets?user_id=${encodeURIComponent(userId)}`, opts),
  analyzeLeafInChat: (formData, opts = {}) =>
    apiRequest("/api/assistant/analyze-leaf", {
      method: "POST",
      body: formData,
      isFormData: true,
      timeoutMs: 25000,
      retries: 1,
      ...opts,
    }),
};

export async function streamAssistantChat(
  payload,
  { signal, onStatus, onCards, onDelta, onDone } = {}
) {
  const res = await fetch(`${API_URL}/api/assistant/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.detail?.message || errBody?.detail || `Assistant stream error (${res.status})`;
    throw new ApiError(msg, { status: res.status, code: `HTTP_${res.status}`, payload: errBody, url: API_URL });
  }
  const reader = res.body?.getReader();
  if (!reader) throw new Error("Streaming unsupported in this browser.");
  const decoder = new TextDecoder("utf-8");
  let buf = "";

  const dispatchBlock = (rawBlock) => {
    const lines = rawBlock.split(/\r?\n/);
    let ev = "message";
    const dataLines = [];
    for (const line of lines) {
      if (line.startsWith("event:")) ev = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    const parsed = JSON.parse(dataLines.join("\n"));
    if (ev === "tool_status") onStatus?.(parsed);
    else if (ev === "cards") onCards?.(parsed);
    else if (ev === "delta") onDelta?.(parsed);
    else if (ev === "done") onDone?.(parsed);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split(/\r?\n\r?\n/);
    buf = parts.pop() || "";
    for (const block of parts) {
      if (block.trim()) dispatchBlock(block);
    }
  }
  if (buf.trim()) dispatchBlock(buf);
}
