import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MapPin, Wallet, CalendarDays, CircleCheck, CircleDot, Loader2, Receipt } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { readLocalRecords, updateLocalRecord } from "@/lib/localData";
import { inr, fmtDate, isoDate } from "@/lib/format";
import { nextDue, totalAmount, paidAmount, planStatus } from "@/lib/installments";
import PrintedReceipt from "@/components/receipt/PrintedReceipt";
import StatusActionButton from "@/components/ui/StatusActionButton";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/bookings")({
  head: () => ({ meta: [{ title: "Bookings — Kisan Sangwari" }] }),
  component: Bookings,
});

const TABS = [
  { id: "upcoming", label: "Upcoming" },
  { id: "ongoing", label: "Ongoing" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "installments", label: "Installments due" },
];

const STATUS_STYLE = {
  requested: "bg-gold/20 text-[#7A4A05]",
  accepted: "bg-forest/10 text-forest",
  in_progress: "bg-forest text-[#FDF6E3]",
  completed: "bg-[#DCFCE7] text-[#166534]",
  cancelled: "bg-[#FEE2E2] text-[#991B1B]",
};

function Bookings() {
  const { t } = useI18n();
  const { persona } = useApp();
  const [tab, setTab] = useState("upcoming");
  const [bookings, setBookings] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(null);

  useEffect(() => {
    setLoading(true);
    try {
      setBookings(readLocalRecords("bookings").filter((booking) => !booking.farmer_id || booking.farmer_id === persona.id));
      setPlans(readLocalRecords("installment-plans").filter((plan) => !plan.farmer_id || plan.farmer_id === persona.id));
    } catch (error) {
      console.error("Could not load saved bookings.", error);
      toast.error("Saved bookings could not be loaded from this browser.");
    } finally {
      setLoading(false);
    }
  }, [persona.id]);

  const byTab = useMemo(() => {
    if (tab === "installments") return [];
    if (tab === "ongoing") return bookings.filter((b) => b.status === "in_progress" || b.status === "accepted");
    if (tab === "upcoming") return bookings.filter((b) => b.status === "requested");
    return bookings.filter((b) => b.status === tab);
  }, [bookings, tab]);

  const payInstallment = async (plan) => {
    const due = nextDue(plan);
    if (!due) return;
    setPaying(plan.id);
    const rows = plan.installments.map((r) => (r.seq === due.seq ? { ...r, status: "paid", paid_on: isoDate(new Date()) } : r));
    const status = rows.every((r) => r.status === "paid") ? "completed" : "active";
    try {
      updateLocalRecord("installment-plans", plan.id, { installments: rows, status });
      setPlans((p) => p.map((x) => (x.id === plan.id ? { ...x, installments: rows, status } : x)));
      toast.success(`${inr(due.amount)} paid for ${plan.machine_name}`);
    } catch (error) {
      console.error("Could not record installment payment.", error);
      toast.error("Payment could not be recorded in this browser.");
    } finally {
      setPaying(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-3 py-4 sm:px-5">
      <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("nav.bookings")}</h1>
      <p className="text-[13px] text-muted-foreground">Switch between your rentals and the installments on them.</p>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((x) => (
          <button
            key={x.id}
            onClick={() => setTab(x.id)}
            aria-pressed={tab === x.id}
            className={`min-h-11 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold ${tab === x.id ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 bg-white text-forest"}`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-6 flex items-center gap-2 text-[13px] text-forest/60"><Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}</div>
      )}

      {!loading && tab === "installments" && (
        <div className="mt-3 space-y-2.5">
          {plans.length === 0 && <Empty text="No active installment plans." />}
          {plans.map((plan) => {
            const st = planStatus(plan);
            const due = nextDue(plan);
            const pct = Math.round((paidAmount(plan) / Math.max(1, totalAmount(plan))) * 100);
            return (
              <div key={plan.id} className="rounded-2xl border border-forest/12 bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-forest/50">{plan.booking_code}</p>
                    <p className="text-[14.5px] font-extrabold leading-snug text-forest">{plan.machine_name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[12px] text-forest/60">
                      <Wallet className="h-3.5 w-3.5" /> {t("book.down")} {inr(plan.down)} • {plan.installments?.length} × {inr(plan.installments?.[0]?.amount || 0)}
                    </p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-[10.5px] font-bold ${st === "overdue" ? "bg-[#FEE2E2] text-[#991B1B]" : st === "completed" ? "bg-[#DCFCE7] text-[#166534]" : "bg-gold/20 text-[#7A4A05]"}`}>
                    {st === "overdue" ? t("inst.overdue") : st === "completed" ? t("inst.paid") : t("inst.progress")}
                  </span>
                </div>

                <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-forest" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[11.5px] font-semibold text-forest/60">
                  <span>{t("inst.paid")}: {inr(paidAmount(plan))}</span>
                  <span>{t("inst.remaining")}: {inr(totalAmount(plan) - paidAmount(plan))}</span>
                </div>

                {due && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/70 p-2.5">
                    <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-forest">
                      <CalendarDays className="h-4 w-4" /> {t("inst.nextDue")}: {fmtDate(due.dueDate)} • {inr(due.amount)}
                    </p>
                    <StatusActionButton
                      idleLabel={t("inst.payNow")}
                      successLabel={t("inst.paid") + " ✓"}
                      variant="gold"
                      disabled={paying === plan.id}
                      onAction={() => payInstallment(plan)}
                    />
                  </div>
                )}

                <div className="mt-2 space-y-1">
                  {plan.installments?.map((r) => (
                    <div key={r.seq} className="flex items-center justify-between text-[12px]">
                      <span className="flex items-center gap-1.5 text-forest/70">
                        {r.status === "paid" ? <CircleCheck className="h-3.5 w-3.5 text-[#166534]" /> : <CircleDot className="h-3.5 w-3.5 text-forest/40" />}
                        {fmtDate(r.dueDate)}
                      </span>
                      <span className={`font-bold ${r.status === "paid" ? "text-[#166534]" : "text-forest"}`}>{inr(r.amount)}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-forest/50">{t("inst.grace")}</p>
              </div>
            );
          })}
        </div>
      )}

      {!loading && tab !== "installments" && (
        <div className="mt-3 space-y-2.5">
          {byTab.length === 0 && <Empty text="Nothing here yet." />}
          {byTab.map((b) => (
            <div key={b.id} className="rounded-2xl border border-forest/12 bg-white p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-forest/50">{b.booking_code}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${STATUS_STYLE[b.status] || "bg-secondary text-forest"}`}>{b.status}</span>
                <span className="flex items-center gap-1 text-[11.5px] font-semibold text-forest/60"><MapPin className="h-3 w-3" />{b.district}</span>
              </div>
              <p className="mt-1 text-[14.5px] font-extrabold text-forest">{b.machine_name}</p>
              <p className="text-[12px] text-forest/65">
                {b.owner} • {fmtDate(b.work_date)} • {b.acres ? `${b.acres} ${t("common.acres")}` : `${b.hours} ${t("common.hours")}`} • {b.village}
              </p>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-[17px] font-extrabold leading-none text-forest">{inr(b.total)}</p>
                  <p className="text-[11px] text-forest/60">{b.pay_mode === "installments" ? t("book.payInst") : t("book.payFull")} • {t("inst.paid")} {inr(b.paid)}</p>
                </div>
                <Dialog>
                  <DialogTrigger asChild>
                    <button className="flex min-h-10 items-center gap-1.5 rounded-lg border border-forest/20 px-3 text-[12.5px] font-bold text-forest">
                      <Receipt className="h-4 w-4" /> {t("inst.receipt")}
                    </button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto border-none bg-transparent p-0 shadow-none">
                    <DialogTitle className="sr-only">{b.booking_code}</DialogTitle>
                    <PrintedReceipt
                      code={b.booking_code}
                      date={b.work_date}
                      farmerName={b.farmer_name || persona.name}
                      location={`${b.village}, ${b.district}`}
                      ownerName={b.owner}
                      itemTitle={b.machine_name}
                      payMode={b.pay_mode === "installments" ? "Installment Plan (UPI)" : "UPI Full"}
                      items={[
                        { label: `${b.machine_name} (${b.acres ? `${b.acres} acres` : `${b.hours} hrs`})`, amount: b.total },
                      ]}
                      total={b.total}
                      paid={b.paid}
                      deposit={b.deposit}
                    />
                  </DialogContent>
                </Dialog>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(b.timeline || []).map((s, i) => (
                  <span key={i} className="rounded-full bg-secondary px-2 py-1 text-[10.5px] font-semibold text-forest/70">{s.label}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-2xl border border-forest/12 bg-white p-3.5 text-center">
        <p className="text-[12.5px] text-forest/70">{t("chat.emergency")}?</p>
        <Link to="/chat" className="mt-1 inline-flex min-h-11 items-center rounded-xl bg-bastar px-4 text-[13px] font-bold text-white">{t("chat.title")}</Link>
      </div>
    </div>
  );
}

function Empty({ text }) {
  return <div className="rounded-2xl border border-dashed border-forest/25 bg-white p-8 text-center text-[13px] text-forest/60">{text}</div>;
}