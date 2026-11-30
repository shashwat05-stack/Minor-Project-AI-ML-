import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  MessageCircle, Send, Mic, Volume2, TriangleAlert, PhoneCall, Headphones, User,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { FAQS, PICK } from "@/lib/demoData";
import { speak } from "@/lib/speech";
import { toast } from "sonner";

export const Route = createFileRoute("/chat")({
  head: () => ({ meta: [{ title: "Chat & Help — Kisan Sangwari" }] }),
  component: Chat,
});

function Chat() {
  const { t, lang } = useI18n();
  const { persona } = useApp();
  const [messages, setMessages] = useState([
    {
      from: "bot",
      text: "Jai Johar! Welcome to Kisan Sangwari support. Ask about CHC subsidy rates, tractor availability in your district, or booking help.",
    },
  ]);
  const [input, setInput] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  const send = (text) => {
    const q = (text || input).trim();
    if (!q) return;
    setMessages((m) => [...m, { from: "me", text: q }]);
    setInput("");
    const faq = FAQS.find((f) => f.q.toLowerCase().split(" ").some((w) => w.length > 4 && q.toLowerCase().includes(w)));
    setTimeout(() => {
      setMessages((m) => [
        ...m,
        {
          from: "bot",
          text: faq
            ? PICK(lang, faq.a, faq.aHi)
            : "I can help with bookings, installments, diesel policy, KYC and machine availability. Tap a question below, or ask for a human assistant.",
        },
      ]);
    }, 500);
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5">
      <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("chat.title")}</h1>
      <p className="text-[13px] text-muted-foreground">{t("chat.sub")}</p>

      <div className="mt-3 grid gap-3.5 lg:grid-cols-[1.25fr_1fr]">
        <div className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-forest/12 bg-white">
          <div className="flex items-center gap-2 bg-forest px-3 py-2.5 text-[#FDF6E3]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold">Krishi Mitra & Seller Chat</p>
              <p className="truncate text-[11px] opacity-75">Krishi Mitra Helpline • {persona.village}</p>
            </div>
            <button onClick={() => toast(t("chat.voiceSoon"))} aria-label={t("voice.label")} className="grid h-10 w-10 place-items-center rounded-full bg-white/15">
              <Mic className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {messages.map((m, i) => (
              <div key={i} className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-snug ${m.from === "me" ? "ml-auto bg-forest text-[#FDF6E3]" : "bg-secondary text-forest"}`}>
                {m.text}
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {FAQS.slice(0, 3).map((f) => (
                <button key={f.q} onClick={() => send(f.q)} className="rounded-full border border-forest/15 px-2.5 py-1.5 text-[11.5px] font-semibold text-forest hover:border-gold">
                  {f.q.length > 34 ? `${f.q.slice(0, 34)}…` : f.q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-1.5 border-t border-forest/10 p-2.5">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={t("chat.placeholder")}
              className="min-h-12 flex-1 rounded-xl border border-forest/15 px-3 text-[13.5px] text-forest placeholder:text-forest/40"
            />
            <button onClick={() => send()} aria-label={t("chat.send")} className="grid h-12 w-12 place-items-center rounded-xl bg-forest text-[#FDF6E3]">
              <Send className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border border-forest/12 bg-white p-3.5">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><TriangleAlert className="h-4 w-4 text-bastar" /> Report a breakdown</h2>
            <div className="mt-2 space-y-2">
              <select aria-label={t("book.bookingId")} className="min-h-11 w-full rounded-xl border border-forest/15 px-2.5 text-[12.5px] font-semibold text-forest">
                <option>BK-CG-2041 (Kubota Paddy Transplanter)</option>
                <option>BK-CG-2042 (Mahindra Arjun Novo)</option>
              </select>
              <select aria-label="Issue" className="min-h-11 w-full rounded-xl border border-forest/15 px-2.5 text-[12.5px] font-semibold text-forest">
                <option>Machine breakdown in field</option>
                <option>Operator did not arrive</option>
                <option>Damage / deposit dispute</option>
              </select>
              <textarea rows={2} placeholder="Explain the issue so we can dispatch backup machinery…" className="w-full rounded-xl border border-forest/15 p-2.5 text-[12.5px] text-forest" />
              <button onClick={() => toast.success("Priority ticket raised — the owner has 4 hours to arrange a replacement")} className="min-h-11 w-full rounded-xl bg-bastar text-[13px] font-extrabold text-white">
                {t("chat.emergency")}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-3.5">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><Headphones className="h-4 w-4 text-forest-mid" /> {t("chat.human")}</h2>
            <div className="mt-2 flex flex-col gap-1.5">
              <a href="tel:+911800123456" className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-forest text-[13px] font-bold text-[#FDF6E3]">
                <PhoneCall className="h-4 w-4" /> Call tech support
              </a>
              <button onClick={() => toast.success("Callback requested — we will ring you in 10 minutes")} className="min-h-11 rounded-xl border border-forest/20 text-[13px] font-bold text-forest">
                Request a callback
              </button>
              <button
                onClick={() => setRevealed(true)}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-gold/60 bg-gold/10 text-[13px] font-bold text-[#7A4A05]"
              >
                <User className="h-4 w-4" /> {revealed ? "Owner: +91 98•••• 4321 (revealed)" : t("chat.reveal")}
              </button>
              {revealed && <p className="text-[10.5px] text-forest/50">Reveal logged in the audit log. Consent recorded.</p>}
            </div>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-3.5">
            <h2 className="text-[14px] font-extrabold text-forest">{t("chat.faq")}</h2>
            <div className="mt-1.5 space-y-1.5">
              {FAQS.map((f, i) => (
                <div key={f.q} className="rounded-xl border border-forest/10">
                  <button onClick={() => setOpenFaq(openFaq === i ? -1 : i)} className="flex w-full items-center justify-between gap-2 p-2.5 text-left text-[12.5px] font-bold text-forest">
                    {PICK(lang, f.q, f.qHi)}
                    <span className="text-forest/40">{openFaq === i ? "−" : "+"}</span>
                  </button>
                  {openFaq === i && (
                    <div className="px-2.5 pb-2.5">
                      <p className="text-[12px] leading-snug text-forest/75">{PICK(lang, f.a, f.aHi)}</p>
                      <button onClick={() => speak(PICK(lang, f.a, f.aHi), lang)} className="mt-1.5 flex items-center gap-1 text-[11.5px] font-bold text-forest-mid">
                        <Volume2 className="h-3.5 w-3.5" /> {t("common.listen")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-secondary p-3 text-[11.5px] text-forest/60">
        <MessageCircle className="h-3.5 w-3.5" /> Phone numbers stay hidden until you choose to reveal them. Every reveal is logged.
      </p>
    </div>
  );
}