import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookOpen,
  Camera,
  Check,
  CloudRain,
  Copy,
  Edit3,
  Headphones,
  Landmark,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Sprout,
  Square,
  Stethoscope,
  ThumbsDown,
  ThumbsUp,
  Tractor,
  Trash2,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AssistantRichCards, MarkdownContent } from "@/components/chat/AssistantRichCards";
import HelpSidePanel from "@/components/chat/HelpSidePanel";
import { WakeUpAlert } from "@/components/ai/ServerStatusBanner";
import { mlApi, streamAssistantChat } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { SPEECH_LANG, useI18n } from "@/lib/i18n";
import { readLocalRecords } from "@/lib/localData";
import { getActiveHistoryUserId, readPredictionHistory } from "@/lib/predictionHistory";
import { speak } from "@/lib/speech";
import { toast } from "sonner";

export const Route = createFileRoute("/chat")({
  head: () => ({ meta: [{ title: "Chat & Help — Kisan Sangwari" }] }),
  component: Chat,
});

function buildLatestPredictionsMap(userId) {
  const items = readPredictionHistory(userId);
  const latest = {};
  for (const item of items) {
    if (item?.tool && !latest[item.tool]) {
      latest[item.tool] = {
        title: item.title,
        inputs: item.inputs,
        summary: item.summary,
        createdAt: item.createdAt,
      };
    }
  }
  return Object.keys(latest).length > 0 ? latest : null;
}

function readSavedFarm() {
  try {
    const raw = window.localStorage.getItem("ks_my_farm_v1");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function Chat() {
  const { t, lang } = useI18n();
  const { persona, district, role } = useApp();
  const { user, isAuthenticated } = useAuth();
  const userId = getActiveHistoryUserId(user, persona);
  const activeDistrict = (district || persona?.district || "durg").toLowerCase();

  // Layout panels
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showHelpPanel, setShowHelpPanel] = useState(true);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileHelpSheet, setMobileHelpSheet] = useState(false);

  // Conversation state
  const [conversations, setConversations] = useState([]);
  const [convSearch, setConvSearch] = useState("");
  const [activeConvId, setActiveConvId] = useState(null);
  const [editingConvId, setEditingConvId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");

  // Messages & composer state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [chatError, setChatError] = useState(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [attachedFile, setAttachedFile] = useState(null);
  const [attachedPreview, setAttachedPreview] = useState("");

  const abortRef = useRef(null);
  const recRef = useRef(null);
  const fileInputRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort?.();
      recRef.current?.stop?.();
      if (attachedPreview) URL.revokeObjectURL(attachedPreview);
    };
  }, [attachedPreview]);

  const loadConversations = useCallback(
    async (q = "") => {
      if (!isAuthenticated || userId === "guest") {
        setConversations([]);
        return;
      }
      try {
        const res = await mlApi.listConversations(userId, q);
        setConversations(res?.conversations || []);
      } catch {
        // offline fallback
      }
    },
    [isAuthenticated, userId]
  );

  useEffect(() => {
    loadConversations(convSearch);
  }, [loadConversations, convSearch]);

  const openConversation = async (convId) => {
    setMobileLeftOpen(false);
    try {
      const res = await mlApi.getConversation(convId, userId);
      const c = res?.conversation;
      if (!c) return;
      setActiveConvId(c.id);
      setMessages(
        (c.messages || []).map((m) => ({
          id: m.id,
          from: m.role === "user" ? "me" : "bot",
          text: m.content,
          toolCards: m.tool_cards || [],
          citations: m.citations || [],
          followups: m.followups || [],
          feedback: m.feedback || null,
        }))
      );
      setChatError(null);
    } catch {
      toast.error("Could not load conversation.");
    }
  };

  const startNewChat = () => {
    abortRef.current?.abort?.();
    setActiveConvId(null);
    setMessages([]);
    setChatError(null);
    setLastFailedPrompt("");
    setMobileLeftOpen(false);
  };

  const handleRenameSubmit = async (convId) => {
    if (!editingTitle.trim()) {
      setEditingConvId(null);
      return;
    }
    try {
      await mlApi.renameConversation(convId, userId, editingTitle.trim());
      await loadConversations(convSearch);
    } catch {
      toast.error("Could not rename chat.");
    } finally {
      setEditingConvId(null);
    }
  };

  const handleDeleteConv = async (convId) => {
    try {
      await mlApi.deleteConversation(convId, userId);
      if (activeConvId === convId) startNewChat();
      await loadConversations(convSearch);
    } catch {
      toast.error("Could not delete chat.");
    }
  };

  const handleFilePicked = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (attachedPreview) URL.revokeObjectURL(attachedPreview);
    setAttachedFile(file);
    setAttachedPreview(URL.createObjectURL(file));
  };

  const clearAttachment = () => {
    if (attachedPreview) URL.revokeObjectURL(attachedPreview);
    setAttachedFile(null);
    setAttachedPreview("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const stopGenerating = () => {
    abortRef.current?.abort?.();
    setBusy(false);
    setStatusLabel("");
  };

  const sendMessage = async (textOverride, { isRetry = false, regenerate = false } = {}) => {
    if (busy) return;
    const rawText = (textOverride ?? input).trim();

    // 1. Leaf photo multimodal path (hits real ONNX disease model + Gemini explanation)
    if (attachedFile && !regenerate) {
      const promptText = rawText || "Check this crop leaf photo for disease symptoms and safety precautions.";
      const localPreview = attachedPreview;
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, from: "me", text: promptText, imageUrl: localPreview },
      ]);
      const fileToSend = attachedFile;
      setInput("");
      setAttachedFile(null);
      setAttachedPreview("");
      if (fileInputRef.current) fileInputRef.current.value = "";

      setBusy(true);
      setStatusLabel("Running real leaf disease vision model…");
      setChatError(null);
      try {
        const fd = new FormData();
        fd.append("image", fileToSend);
        fd.append("question", promptText);
        fd.append("language", "auto");
        fd.append("user_id", userId);
        fd.append("is_authenticated", String(Boolean(isAuthenticated)));
        if (activeConvId) fd.append("conversation_id", activeConvId);
        fd.append("district", activeDistrict);

        const res = await mlApi.analyzeLeafInChat(fd);
        if (res.conversation_id) setActiveConvId(res.conversation_id);
        setMessages((prev) => [
          ...prev,
          {
            id: res.message_id || `b-${Date.now()}`,
            from: "bot",
            text: res.reply,
            toolCards: res.tool_cards || [],
            citations: res.citations || [],
            followups: res.followups || [],
            safetyNotice: res.safety_notice,
            provider: res.llm_provider,
            language: res.language,
          },
        ]);
        if (autoSpeak && res.reply) speak(res.reply, res.language || lang);
        loadConversations(convSearch);
      } catch (err) {
        setChatError(err);
      } finally {
        setBusy(false);
        setStatusLabel("");
      }
      return;
    }

    if (!rawText) return;
    setChatError(null);
    setLastFailedPrompt(rawText);

    const botMsgId = `bot-${Date.now()}`;
    let historyBase = messages;
    if (regenerate && messages.length >= 2) {
      historyBase = messages.slice(0, -1);
      setMessages([
        ...historyBase,
        { id: botMsgId, from: "bot", text: "", toolCards: [], citations: [], followups: [] },
      ]);
    } else if (!isRetry) {
      const userMsg = { id: `me-${Date.now()}`, from: "me", text: rawText };
      historyBase = [...messages, userMsg];
      setMessages([
        ...historyBase,
        { id: botMsgId, from: "bot", text: "", toolCards: [], citations: [], followups: [] },
      ]);
      setInput("");
    } else {
      setMessages((prev) => [
        ...prev,
        { id: botMsgId, from: "bot", text: "", toolCards: [], citations: [], followups: [] },
      ]);
    }

    setBusy(true);
    setStatusLabel("Connecting…");
    const controller = new AbortController();
    abortRef.current = controller;

    let savedBookings = [];
    let savedPlans = [];
    if (isAuthenticated) {
      try {
        savedBookings = readLocalRecords("bookings").filter((b) => !b.farmer_id || b.farmer_id === persona.id);
        savedPlans = readLocalRecords("installment-plans").filter((p) => !p.farmer_id || p.farmer_id === persona.id);
      } catch {
        // ignore local read issues
      }
    }

    const historyTurns = historyBase
      .slice(-10)
      .filter((m) => m.text)
      .map((m) => ({
        role: m.from === "me" ? "user" : "assistant",
        content: String(m.text).slice(0, 1200),
      }));

    let accumulatedText = "";
    let resolvedLang = lang;
    try {
      await streamAssistantChat(
        {
          message: rawText.slice(0, 1000),
          user_id: userId,
          is_authenticated: Boolean(isAuthenticated),
          conversation_id: activeConvId,
          language: "auto",
          history: historyTurns,
          latest_predictions: buildLatestPredictionsMap(userId),
          user_context: {
            district: activeDistrict,
            role,
            trust: persona?.trust ?? 75,
            saved_farm: readSavedFarm(),
            bookings: savedBookings.slice(0, 5),
            installments: savedPlans.slice(0, 5),
          },
        },
        {
          signal: controller.signal,
          onStatus: (ev) => setStatusLabel(ev?.message || "Thinking…"),
          onCards: (ev) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId
                  ? { ...m, toolCards: ev?.tool_cards || [], citations: ev?.citations || [] }
                  : m
              )
            );
          },
          onDelta: (ev) => {
            accumulatedText += ev?.text || "";
            setMessages((prev) =>
              prev.map((m) => (m.id === botMsgId ? { ...m, text: accumulatedText } : m))
            );
          },
          onDone: (ev) => {
            resolvedLang = ev?.language || lang;
            if (ev?.conversation_id) setActiveConvId(ev.conversation_id);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId
                  ? {
                      ...m,
                      id: ev?.message_id || botMsgId,
                      followups: ev?.followups || [],
                      safetyNotice: ev?.safety_notice,
                      provider: ev?.llm_provider,
                      language: resolvedLang,
                    }
                  : m
              )
            );
            setLastFailedPrompt("");
            if (autoSpeak && accumulatedText) speak(accumulatedText, resolvedLang);
            loadConversations(convSearch);
          },
        }
      );
    } catch (err) {
      if (err?.name !== "AbortError") {
        setChatError(err);
        setMessages((prev) => prev.filter((m) => !(m.id === botMsgId && !m.text)));
      }
    } finally {
      setBusy(false);
      setStatusLabel("");
    }
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.from === "me");
    if (lastUser?.text) sendMessage(lastUser.text, { regenerate: true });
  };

  const handleCopy = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.text || "");
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error("Copy failed.");
    }
  };

  const handleFeedback = async (msg, val) => {
    const next = msg.feedback === val ? null : val;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, feedback: next } : m)));
    if (isAuthenticated && msg.id && !String(msg.id).startsWith("bot-")) {
      try {
        await mlApi.rateAssistantMessage(msg.id, userId, next);
      } catch {
        // non-blocking
      }
    }
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recRef.current?.stop?.();
      setListening(false);
      return;
    }
    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      toast.error("Speech recognition unavailable in this browser.");
      return;
    }
    const rec = new SR();
    rec.lang = SPEECH_LANG[lang] || "hi-IN";
    rec.interimResults = true;
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      setInput(transcript);
      if (e.results[e.results.length - 1].isFinal) {
        setListening(false);
        if (transcript.trim()) sendMessage(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
      toast.error(t("voice.noUnderstand"));
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const quickStartCards = useMemo(
    () => [
      {
        id: "rent",
        icon: Tractor,
        title: t("chat.qs.rent"),
        sub: t("chat.qs.rentSub"),
        prompt: lang === "hi" ? "मेरे जिले में किराए के लिए ट्रैक्टर और हार्वेस्टर दिखाएं" : lang === "cg" ? "मोर जिला म किराया बर ट्रैक्टर अउ हार्वेस्टर दिखाव" : `Show available tractors & harvesters in ${activeDistrict}`,
      },
      {
        id: "mandi",
        icon: TrendingUp,
        title: t("chat.qs.mandi"),
        sub: t("chat.qs.mandiSub"),
        prompt: lang === "hi" ? "धान और कोदो के मंडी भाव व MSP बताएं" : lang === "cg" ? "धान अउ कोदो के मंडी भाव बताव" : "Check current Dhan and Kodo mandi rates vs MSP",
      },
      {
        id: "weather",
        icon: CloudRain,
        title: t("chat.qs.weather"),
        sub: t("chat.qs.weatherSub"),
        prompt: lang === "hi" ? "आज मौसम और छिड़काव सलाह बताएं" : lang === "cg" ? "आज मौसम अउ छिड़काव सलाह बताव" : `Give weather advice and spray window for ${activeDistrict}`,
      },
      {
        id: "scheme",
        icon: Landmark,
        title: t("chat.qs.scheme"),
        sub: t("chat.qs.schemeSub"),
        prompt: lang === "hi" ? "SMAM ट्रैक्टर सब्सिडी और कृषक उन्नति योजना की पात्रता बताएं" : lang === "cg" ? "SMAM ट्रैक्टर सब्सिडी अउ कृषक उन्नति योजना बताव" : "Check my eligibility for SMAM subsidy & Krishak Unnati scheme",
      },
      {
        id: "crop",
        icon: Sprout,
        title: t("chat.qs.crop"),
        sub: t("chat.qs.cropSub"),
        prompt: lang === "hi" ? "खरीफ फसल सुझाव मॉडल चलाएं" : lang === "cg" ? "मोर खेत बर फसल सुझाव बताव" : "Recommend top crops using our trained crop ML model",
      },
      {
        id: "leaf",
        icon: Stethoscope,
        title: t("chat.qs.leaf"),
        sub: t("chat.qs.leafSub"),
        isPhotoAction: true,
      },
    ],
    [t, lang, activeDistrict]
  );

  const lastBotIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].from === "bot") return i;
    }
    return -1;
  }, [messages]);

  const SidebarInner = () => (
    <div className="flex h-full flex-col gap-2.5 p-3">
      <button
        type="button"
        onClick={startNewChat}
        className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-forest px-3 text-[13px] font-extrabold text-[#FDF6E3] hover:opacity-95"
      >
        <MessageSquarePlus className="h-4 w-4" /> {t("ai.chat.clear")}
      </button>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-forest/45" />
        <input
          value={convSearch}
          onChange={(e) => setConvSearch(e.target.value)}
          placeholder={t("chat.searchChats")}
          className="min-h-9 w-full rounded-lg border border-forest/15 bg-secondary/40 pl-8 pr-2.5 text-[12px] text-forest"
        />
      </div>

      {!isAuthenticated ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11.5px] text-amber-950 space-y-1.5">
          <p>{t("chat.guestNotice")}</p>
          <Link to="/login" className="inline-block font-extrabold text-forest underline">
            Login →
          </Link>
        </div>
      ) : (
        <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
          <p className="px-1 text-[10.5px] font-extrabold uppercase tracking-wider text-forest/55">
            {t("chat.historyTitle")}
          </p>
          {conversations.length === 0 ? (
            <p className="px-1 text-[12px] text-forest/55">No saved conversations yet.</p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 text-[12.5px] ${
                  activeConvId === c.id ? "bg-forest/10 font-bold text-forest" : "hover:bg-secondary/60 text-forest/80"
                }`}
              >
                {editingConvId === c.id ? (
                  <input
                    autoFocus
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onBlur={() => handleRenameSubmit(c.id)}
                    onKeyDown={(e) => e.key === "Enter" && handleRenameSubmit(c.id)}
                    className="flex-1 rounded border border-forest/30 bg-white px-1.5 py-0.5 text-[12px]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => openConversation(c.id)}
                    className="min-w-0 flex-1 truncate text-left"
                    title={c.title}
                  >
                    {c.title}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Rename conversation"
                  onClick={() => {
                    setEditingConvId(c.id);
                    setEditingTitle(c.title);
                  }}
                  className="rounded p-1 text-forest/50 hover:text-forest"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  onClick={() => handleDeleteConv(c.id)}
                  className="rounded p-1 text-forest/50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto flex h-[calc(100vh-125px)] min-h-[620px] max-w-[1440px] flex-col overflow-hidden bg-[#FAF7EE]/40 md:px-3 md:py-2">
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-none border border-forest/12 bg-white md:rounded-2xl shadow-xs">
        {/* LEFT COLLAPSIBLE HISTORY SIDEBAR (Desktop) */}
        {showLeftSidebar && (
          <aside className="hidden w-64 shrink-0 border-r border-forest/12 bg-[#FAF7EE]/60 lg:block">
            <SidebarInner />
          </aside>
        )}

        {/* CENTER FULL-HEIGHT AI ASSISTANT PANE */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Assistant Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-forest/10 bg-forest px-3 py-2 text-[#FDF6E3]">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                aria-label="Toggle conversations sidebar"
                onClick={() => {
                  if (window.innerWidth < 1024) setMobileLeftOpen(true);
                  else setShowLeftSidebar((s) => !s);
                }}
                className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20"
              >
                {showLeftSidebar ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
              </button>
              <Sparkles className="h-4 w-4 shrink-0 text-gold" />
              <div className="min-w-0">
                <h1 className="text-[14px] font-extrabold leading-tight">{t("ai.chat.header")}</h1>
                <p className="text-[11px] opacity-80">
                  {activeDistrict} • {role} • {t("chat.aiDisclaimer")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                aria-pressed={autoSpeak}
                className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-bold transition ${
                  autoSpeak ? "bg-gold text-forest" : "bg-white/15 text-[#FDF6E3]"
                }`}
              >
                {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{t("chat.autoSpeak")}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 1024) setMobileHelpSheet(true);
                  else setShowHelpPanel((s) => !s);
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-white/15 px-2.5 text-[11.5px] font-bold hover:bg-white/25"
              >
                <Headphones className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("chat.helpPanel")}</span>
                <span className="hidden lg:inline">
                  {showHelpPanel ? <PanelRightClose className="inline h-3.5 w-3.5 ml-0.5" /> : <PanelRightOpen className="inline h-3.5 w-3.5 ml-0.5" />}
                </span>
              </button>
            </div>
          </div>

          {/* Scrollable Message Thread OR Empty Greeting + 6 Quick-Start Cards */}
          <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex max-w-3xl flex-col items-center justify-center py-4 text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1 text-[11.5px] font-extrabold text-[#7A4A05]">
                  <Sparkles className="h-3.5 w-3.5" /> Kisan Sangwari AI
                </span>
                <h2 className="mt-2 font-display text-[26px] leading-tight text-forest sm:text-[32px]">
                  {t("chat.title")}
                </h2>
                <p className="mt-1.5 max-w-xl text-[13.5px] text-forest/75">{t("ai.chat.welcome")}</p>

                <div className="mt-5 grid w-full gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-left">
                  {quickStartCards.map((qc) => {
                    const Icon = qc.icon;
                    return (
                      <button
                        key={qc.id}
                        type="button"
                        onClick={() => {
                          if (qc.isPhotoAction) fileInputRef.current?.click();
                          else sendMessage(qc.prompt);
                        }}
                        className="group rounded-2xl border border-forest/12 bg-secondary/35 p-3.5 transition hover:border-gold hover:bg-white shadow-2xs"
                      >
                        <div className="flex items-center gap-2 text-forest">
                          <span className="grid h-8 w-8 place-items-center rounded-xl bg-forest/10 text-forest group-hover:bg-gold group-hover:text-forest">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="text-[13.5px] font-extrabold">{qc.title}</span>
                        </div>
                        <p className="mt-1.5 text-[11.5px] leading-snug text-forest/70">{qc.sub}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-4">
                {messages.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className={`flex flex-col ${m.from === "me" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 ${
                        m.from === "me"
                          ? "bg-forest text-[#FDF6E3]"
                          : "w-full border border-forest/12 bg-secondary/40 text-forest"
                      }`}
                    >
                      {m.imageUrl && (
                        <img
                          src={m.imageUrl}
                          alt="Uploaded crop leaf"
                          className="mb-2 max-h-40 rounded-xl border border-white/25 object-cover"
                        />
                      )}

                      {m.from === "me" ? (
                        <p className="whitespace-pre-line text-[13.5px]">{m.text}</p>
                      ) : m.text ? (
                        <MarkdownContent text={m.text} />
                      ) : (
                        <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-forest/70">
                          <Loader2 className="h-4 w-4 animate-spin" /> {statusLabel || "Generating…"}
                        </span>
                      )}

                      {m.from === "bot" && <AssistantRichCards cards={m.toolCards} lang={m.language || lang} />}

                      {m.from === "bot" && m.citations?.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1 border-t border-forest/10 pt-2 text-[10.5px]">
                          <span className="inline-flex items-center gap-1 font-bold text-forest/70">
                            <BookOpen className="h-3 w-3" /> {t("ai.chat.sources")}:
                          </span>
                          {m.citations.map((c, ci) => (
                            <span
                              key={ci}
                              className="rounded-full border border-forest/15 bg-white px-2 py-0.5 font-semibold text-forest"
                            >
                              Source: {c.source_file} ({c.section})
                            </span>
                          ))}
                        </div>
                      )}

                      {m.from === "bot" && m.safetyNotice && (
                        <p className="mt-1.5 text-[10.5px] font-semibold text-[#7A4A05]">{m.safetyNotice}</p>
                      )}

                      {m.from === "bot" && m.text && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-forest/10 pt-2">
                          <button
                            type="button"
                            onClick={() => speak(m.text, m.language || lang)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-forest/15 bg-white px-2 text-[11px] font-bold text-forest hover:border-gold"
                          >
                            <Volume2 className="h-3.5 w-3.5" /> {t("common.listen")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(m)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-forest/15 bg-white px-2 text-[11px] font-bold text-forest hover:border-gold"
                          >
                            {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                            {copiedId === m.id ? t("chat.copied") : t("chat.copy")}
                          </button>
                          {idx === lastBotIndex && !busy && (
                            <button
                              type="button"
                              onClick={handleRegenerate}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-forest/15 bg-white px-2 text-[11px] font-bold text-forest hover:border-gold"
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> {t("chat.regenerate")}
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Thumbs up"
                            onClick={() => handleFeedback(m, "up")}
                            className={`grid h-8 w-8 place-items-center rounded-lg border ${
                              m.feedback === "up" ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-forest/15 bg-white text-forest/65"
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Thumbs down"
                            onClick={() => handleFeedback(m, "down")}
                            className={`grid h-8 w-8 place-items-center rounded-lg border ${
                              m.feedback === "down" ? "border-red-400 bg-red-50 text-red-800" : "border-forest/15 bg-white text-forest/65"
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 3 Suggested Follow-up Chips */}
                    {idx === lastBotIndex && !busy && m.followups?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.followups.slice(0, 3).map((fq) => (
                          <button
                            key={fq}
                            type="button"
                            onClick={() => sendMessage(fq)}
                            className="rounded-full border border-forest/15 bg-white px-3 py-1 text-[11.5px] font-semibold text-forest hover:border-gold hover:bg-gold/10"
                          >
                            {fq}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
            )}

            {chatError && (
              <div className="mx-auto max-w-3xl">
                <WakeUpAlert
                  isNotTrained={Boolean(chatError?.isNotTrained)}
                  message={chatError?.message}
                  onRetry={lastFailedPrompt ? () => sendMessage(lastFailedPrompt, { isRetry: true }) : undefined}
                />
              </div>
            )}
          </div>

          {/* Sticky Composer Bar */}
          <div className="border-t border-forest/12 bg-white px-3 py-2.5 sm:px-5">
            <div className="mx-auto max-w-3xl space-y-2">
              {attachedPreview && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-forest/15 bg-secondary/50 p-1.5 pr-2.5">
                  <img src={attachedPreview} alt="Attached leaf" className="h-10 w-10 rounded-lg object-cover" />
                  <span className="text-[12px] font-bold text-forest">{attachedFile?.name}</span>
                  <button type="button" onClick={clearAttachment} aria-label="Remove attachment" className="rounded p-1 hover:bg-forest/10">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-end gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={handleFilePicked}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t("chat.attachLeaf")}
                  title={t("chat.attachLeaf")}
                  className="grid h-12 w-11 shrink-0 place-items-center rounded-xl border border-forest/15 bg-secondary/40 text-forest hover:border-gold"
                >
                  <Camera className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-label={t("voice.label")}
                  className={`grid h-12 w-11 shrink-0 place-items-center rounded-xl border transition ${
                    listening ? "border-bastar bg-bastar text-white" : "border-forest/15 bg-secondary/40 text-forest hover:border-gold"
                  }`}
                >
                  {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                <input
                  value={input}
                  maxLength={1000}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                  placeholder={t("chat.placeholder")}
                  className="min-h-12 flex-1 rounded-xl border border-forest/15 bg-secondary/20 px-3 text-[13.5px] text-forest placeholder:text-forest/45 focus:border-gold focus:outline-none"
                />

                {busy ? (
                  <button
                    type="button"
                    onClick={stopGenerating}
                    aria-label={t("chat.stop")}
                    title={t("chat.stop")}
                    className="inline-flex h-12 shrink-0 items-center gap-1 rounded-xl bg-bastar px-3 text-[12px] font-bold text-white"
                  >
                    <Square className="h-4 w-4" />
                    <span className="hidden sm:inline">{t("chat.stop")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!input.trim() && !attachedFile}
                    onClick={() => sendMessage()}
                    aria-label={t("chat.send")}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-forest text-[#FDF6E3] disabled:opacity-45"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                )}
              </div>

              <p className="text-center text-[10.5px] text-forest/60">
                {t("chat.aiDisclaimer")} • Kisan Call Centre: <strong>1800-180-1551</strong>
              </p>
            </div>
          </div>
        </main>

        {/* RIGHT COLLAPSIBLE HELP PANEL (Desktop) */}
        {showHelpPanel && (
          <aside className="hidden w-[340px] shrink-0 overflow-y-auto border-l border-forest/12 bg-[#FAF7EE]/60 p-3 pb-20 lg:block">
            <HelpSidePanel userId={userId} district={activeDistrict} />
          </aside>
        )}
      </div>

      {/* MOBILE LEFT CONVERSATIONS DRAWER */}
      {mobileLeftOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-72 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-forest/10 px-3 py-2.5">
              <span className="text-[13.5px] font-extrabold text-forest">{t("chat.historyTitle")}</span>
              <button type="button" onClick={() => setMobileLeftOpen(false)} aria-label="Close" className="rounded-lg p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[calc(100%-48px)]">
              <SidebarInner />
            </div>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileLeftOpen(false)} />
        </div>
      )}

      {/* MOBILE BOTTOM SHEET FOR BREAKDOWN, HUMAN HELP & FAQ */}
      {mobileHelpSheet && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/45 lg:hidden">
          <div className="max-h-[85vh] overflow-y-auto rounded-t-3xl bg-[#FAF7EE] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-forest">
                <Headphones className="h-4 w-4 text-forest" /> {t("chat.helpPanel")}
              </span>
              <button
                type="button"
                onClick={() => setMobileHelpSheet(false)}
                aria-label="Close help sheet"
                className="rounded-full bg-white p-1.5 shadow-xs"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <HelpSidePanel userId={userId} district={activeDistrict} />
          </div>
        </div>
      )}
    </div>
  );
}
