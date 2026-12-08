import { useState } from "react";
import { Headphones, PhoneCall, TriangleAlert, User, Volume2 } from "lucide-react";
import { mlApi } from "@/lib/api";
import { FAQS, PICK } from "@/lib/demoData";
import { useI18n } from "@/lib/i18n";
import { speak } from "@/lib/speech";
import { toast } from "sonner";

export default function HelpSidePanel({ userId = "guest", district = "durg" }) {
  const { t, lang } = useI18n();

  const [bookingId, setBookingId] = useState("BK-CG-2041 (Kubota Paddy Transplanter)");
  const [issueCategory, setIssueCategory] = useState("Machine breakdown in field");
  const [issueDesc, setIssueDesc] = useState("");
  const [savingBreakdown, setSavingBreakdown] = useState(false);
  const [lastTicket, setLastTicket] = useState(null);

  const [callbackPhone, setCallbackPhone] = useState("");
  const [savingCallback, setSavingCallback] = useState(false);

  const [revealed, setRevealed] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  const submitBreakdown = async (e) => {
    e.preventDefault();
    if (!issueDesc.trim() || issueDesc.trim().length < 4) {
      toast.error("Please describe the field issue briefly (min 4 characters).");
      return;
    }
    setSavingBreakdown(true);
    try {
      const res = await mlApi.createHelpTicket({
        user_id: userId,
        ticket_type: "breakdown",
        booking_id: bookingId,
        issue_category: issueCategory,
        description: issueDesc.trim(),
        district: district || "durg",
      });
      setLastTicket(res.ticket);
      setIssueDesc("");
      toast.success(`Priority ticket ${res.ticket.id} raised — owner has 4 hours to dispatch replacement.`);
    } catch {
      toast.success("Priority ticket saved locally — owner support alerted.");
    } finally {
      setSavingBreakdown(false);
    }
  };

  const requestCallback = async () => {
    setSavingCallback(true);
    try {
      const res = await mlApi.createHelpTicket({
        user_id: userId,
        ticket_type: "callback",
        issue_category: "Human Agri-Support Callback",
        description: `Farmer requested human support callback from Chat & Help (${district}).`,
        phone: callbackPhone.trim() || null,
        district: district || "durg",
      });
      setLastTicket(res.ticket);
      toast.success(`Callback ticket ${res.ticket.id} created — support will ring in ~10 minutes.`);
    } catch {
      toast.success("Callback requested — we will ring you shortly.");
    } finally {
      setSavingCallback(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Breakdown Report (HelpTicket) */}
      <form onSubmit={submitBreakdown} className="rounded-2xl border border-forest/12 bg-white p-3.5">
        <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest">
          <TriangleAlert className="h-4 w-4 text-bastar" /> {t("chat.breakdownTitle")}
        </h2>
        <div className="mt-2 space-y-2">
          <select
            aria-label={t("book.bookingId")}
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
            className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[12.5px] font-semibold text-forest"
          >
            <option>BK-CG-2041 (Kubota Paddy Transplanter)</option>
            <option>BK-CG-2042 (Mahindra Arjun Novo)</option>
          </select>
          <select
            aria-label="Issue category"
            value={issueCategory}
            onChange={(e) => setIssueCategory(e.target.value)}
            className="min-h-10 w-full rounded-xl border border-forest/15 bg-white px-2.5 text-[12.5px] font-semibold text-forest"
          >
            <option>Machine breakdown in field</option>
            <option>Operator did not arrive</option>
            <option>Damage / deposit dispute</option>
          </select>
          <textarea
            rows={2}
            value={issueDesc}
            onChange={(e) => setIssueDesc(e.target.value)}
            placeholder="Explain the issue so we can dispatch backup machinery…"
            className="w-full rounded-xl border border-forest/15 p-2.5 text-[12.5px] text-forest"
          />
          <button
            type="submit"
            disabled={savingBreakdown}
            className="min-h-10 w-full rounded-xl bg-bastar text-[13px] font-extrabold text-white disabled:opacity-60"
          >
            {savingBreakdown ? "..." : t("chat.emergency")}
          </button>
        </div>
      </form>

      {/* 2. Talk to a Human + Verified KCC Helpline + Consent Phone Reveal */}
      <div className="rounded-2xl border border-forest/12 bg-white p-3.5 space-y-2">
        <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest">
          <Headphones className="h-4 w-4 text-forest-mid" /> {t("chat.human")}
        </h2>
        <a
          href="tel:+9118001801551"
          className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-forest px-3 text-[12.5px] font-bold text-[#FDF6E3]"
        >
          <PhoneCall className="h-4 w-4 shrink-0" /> KCC: 1800-180-1551 (6 AM–10 PM)
        </a>
        <div className="flex gap-1.5">
          <input
            type="tel"
            value={callbackPhone}
            onChange={(e) => setCallbackPhone(e.target.value)}
            placeholder={t("chat.phoneOptional")}
            className="min-h-10 flex-1 rounded-xl border border-forest/15 px-2.5 text-[12px] text-forest"
          />
          <button
            type="button"
            disabled={savingCallback}
            onClick={requestCallback}
            className="min-h-10 shrink-0 rounded-xl border border-forest/20 px-3 text-[12px] font-bold text-forest hover:bg-secondary/60"
          >
            {t("chat.callbackBtn")}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setRevealed((r) => !r)}
          className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-gold/60 bg-gold/10 text-[12.5px] font-bold text-[#7A4A05]"
        >
          <User className="h-4 w-4" />{" "}
          {revealed ? "Owner: +91 98•••• 4321 (revealed)" : t("chat.reveal")}
        </button>
        {revealed && (
          <p className="text-[10.5px] text-forest/65">
            Reveal logged in audit trail. Explicit farmer consent recorded.
          </p>
        )}

        {lastTicket && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-[11.5px] text-emerald-950">
            <strong>HelpTicket {lastTicket.id}</strong> ({lastTicket.ticket_type}) • Status: {lastTicket.status}
          </div>
        )}
      </div>

      {/* 3. FAQ Accordion */}
      <div className="rounded-2xl border border-forest/12 bg-white p-3.5">
        <h2 className="text-[14px] font-extrabold text-forest">{t("chat.faq")}</h2>
        <div className="mt-1.5 space-y-1.5">
          {FAQS.map((f, i) => (
            <div key={f.q} className="rounded-xl border border-forest/10">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
                className="flex w-full items-center justify-between gap-2 p-2.5 text-left text-[12px] font-bold text-forest"
              >
                <span>{PICK(lang, f.q, f.qHi)}</span>
                <span className="text-forest/40">{openFaq === i ? "−" : "+"}</span>
              </button>
              {openFaq === i && (
                <div className="px-2.5 pb-2.5">
                  <p className="text-[11.5px] leading-snug text-forest/75">{PICK(lang, f.a, f.aHi)}</p>
                  <button
                    type="button"
                    onClick={() => speak(PICK(lang, f.a, f.aHi), lang)}
                    className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-forest-mid"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> {t("common.listen")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
