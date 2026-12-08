import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ChevronLeft, Wallet, CircleCheckBig, TriangleAlert, CalendarDays, Loader2 } from "lucide-react";
import MachineArt from "@/components/machines/MachineArt";
import EstimateBreakdown from "@/components/rent/EstimateBreakdown";
import TrustScoreBadgeCard from "@/components/rent/TrustScoreBadgeCard";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { useMachines } from "@/lib/useMachines";
import { createLocalRecord } from "@/lib/localData";
import { calcEstimate, buildInstallments, downPercentFor, MIN_INSTALLMENT_TOTAL, MAX_PENDING_PLANS } from "@/lib/installments";
import { inr, fmtDate, addDays, isoDate } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/book/$machineId")({
  validateSearch: (s) => ({
    acres: Number(s.acres) || 0,
    hours: Number(s.hours) || 0,
    op: Number(s.op ?? 1),
  }),
  head: () => ({ meta: [{ title: "Book a machine — Kisan Sangwari" }] }),
  component: BookMachine,
});

function BookMachine() {
  const { machineId } = useParams({ from: "/book/$machineId" });
  const search = useSearch({ from: "/book/$machineId" });
  const { machines, loading } = useMachines();
  const { t } = useI18n();
  const { persona } = useApp();
  const navigate = useNavigate();

  const machine = machines.find((m) => String(m.id) === String(machineId));
  const [step, setStep] = useState(1);
  const [acres, setAcres] = useState(search.acres || 3);
  const [hours, setHours] = useState(search.hours || 0);
  const [withOperator, setWithOperator] = useState(!!search.op);
  const [date, setDate] = useState("");
  const [village, setVillage] = useState("");
  const [payMode, setPayMode] = useState("full");
  const [planCount, setPlanCount] = useState(3);
  const [planMode, setPlanMode] = useState("harvest");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    setDate(isoDate(addDays(new Date(), 2)));
    setVillage(persona.village);
  }, [persona.village]);

  const est = useMemo(
    () => (machine ? calcEstimate(machine, { acres, hours, withOperator }) : null),
    [machine, acres, hours, withOperator]
  );
  const plan = useMemo(
    () => (est ? buildInstallments(est.rentTotal, planCount, { trust: persona.trust, harvestDate: addDays(new Date(), 120), mode: planMode }) : null),
    [est, planCount, persona.trust, planMode]
  );

  const blocked = persona.pendingPlans >= MAX_PENDING_PLANS;
  const installmentAllowed = !!machine?.installments && !!est && est.rentTotal >= MIN_INSTALLMENT_TOTAL && !blocked;

  useEffect(() => {
    if (!installmentAllowed && payMode === "installments") setPayMode("full");
  }, [installmentAllowed, payMode]);

  if (!machine) {
    if (loading) {
      return (
        <div className="mx-auto max-w-2xl animate-pulse px-3 py-6">
          <div className="h-10 w-2/3 rounded bg-secondary" />
          <div className="mt-3 h-40 rounded-2xl bg-secondary" />
        </div>
      );
    }
    return <div className="px-4 py-16 text-center text-forest">Machine not found.</div>;
  }

  const submit = async () => {
    setSaving(true);
    const code = `BK-CG-${Math.floor(2000 + Math.random() * 900)}`;
    const payload = {
      booking_code: code,
      machine_id: String(machine.id),
      machine_name: machine.name,
      machine_type: machine.type,
      district: machine.districtName,
      village: village || persona.village,
      owner: machine.owner,
      farmer_id: persona.id,
      farmer_name: persona.name,
      work_date: date,
      acres,
      hours,
      with_operator: withOperator,
      pay_mode: payMode,
      total: est.rentTotal,
      deposit: est.deposit,
      paid: payMode === "full" ? est.rentTotal + est.deposit : plan.down + est.deposit,
      status: "requested",
      timeline: [
        { label: "Requested", date: isoDate(new Date()) },
        ...(payMode === "installments" ? [{ label: "Down payment", date: isoDate(new Date()) }] : []),
      ],
    };

    try {
      const booking = createLocalRecord("bookings", payload);
      if (payMode === "installments") {
        createLocalRecord("installment-plans", {
          booking_code: code,
          booking_id: booking?.id,
          machine_name: machine.name,
          farmer_id: persona.id,
          farmer_name: persona.name,
          down: plan.down,
          down_pct: Math.round(downPercentFor(persona.trust) * 100),
          installments: plan.installments,
          harvest_date: plan.harvestDate,
          status: "active",
        });
      }
      setDone({ code });
      toast.success(t("book.success"));
    } catch (error) {
      console.error("Could not save the booking.", error);
      toast.error("Could not save the booking in this browser.");
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-3 py-8 sm:px-5">
        <div className="rounded-2xl border border-forest/12 bg-white p-6 text-center">
          <CircleCheckBig className="mx-auto h-14 w-14 text-forest" />
          <h1 className="mt-2 font-display text-[26px] text-forest">{t("book.success")}</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{t("book.successSub")}</p>
          <div className="mt-3 rounded-xl bg-secondary p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-forest/50">{t("book.bookingId")}</p>
            <p className="font-display text-[22px] text-forest">{done.code}</p>
            <p className="mt-1 text-[12.5px] text-forest/70">{machine.name} • {fmtDate(date)} • {inr(est.rentTotal)}</p>
            {payMode === "installments" && (
              <p className="mt-1 text-[12px] font-bold text-[#7A4A05]">
                {t("book.down")}: {inr(plan.down)} • {planCount} × {inr(plan.installments[0].amount)}
              </p>
            )}
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link to="/bookings" className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-forest text-[14px] font-bold text-[#FDF6E3]">{t("nav.bookings")}</Link>
            <Link to="/rent" className="flex min-h-12 flex-1 items-center justify-center rounded-xl border border-forest/20 text-[14px] font-bold text-forest">{t("nav.rent")}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-3 py-4 sm:px-5">
      <button onClick={() => navigate({ to: "/rent/$machineId", params: { machineId: String(machine.id) } })} className="mb-2 inline-flex min-h-10 items-center gap-1 text-[13px] font-bold text-forest/70">
        <ChevronLeft className="h-4 w-4" /> {t("common.back")}
      </button>
      <h1 className="font-display text-[26px] leading-tight text-forest">{t("book.title")}</h1>

      <div className="mt-3 rounded-2xl border border-forest/12 bg-white p-4">
        <div className="mb-3 flex items-center gap-3">
          <MachineArt type={machine.type} className="h-16 w-20 shrink-0" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-[14px] font-bold text-forest">{machine.name}</p>
            <p className="text-[12px] text-muted-foreground">{machine.owner} • {machine.village}</p>
          </div>
        </div>

        <div className="mb-3 flex gap-1.5">
          {[1, 2, 3].map((s) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full ${step >= s ? "bg-gold" : "bg-secondary"}`} />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <div>
              <label htmlFor="wd" className="mb-1 block text-[12.5px] font-bold text-forest">{t("book.date")}</label>
              <input id="wd" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ac2" className="mb-1 block text-[12.5px] font-bold text-forest">{t("book.land")}</label>
                <input id="ac2" type="number" min="1" max="50" value={acres} onChange={(e) => { setAcres(Number(e.target.value)); setHours(0); }} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
              </div>
              <div>
                <label htmlFor="hr2" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.hours")}</label>
                <input id="hr2" type="number" min="0" max="24" value={hours} onChange={(e) => { setHours(Number(e.target.value)); setAcres(0); }} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
              </div>
            </div>
            <div>
              <label htmlFor="vil" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.village")}</label>
              <input id="vil" value={village} onChange={(e) => setVillage(e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
            </div>
            {machine.operator && (
              <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/15 px-3 text-[13px] font-semibold text-forest">
                <input type="checkbox" checked={withOperator} onChange={(e) => setWithOperator(e.target.checked)} className="h-4 w-4 accent-[#1B431E]" />
                {t("rent.withOp")} (+₹400)
              </label>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2.5">
            <button
              onClick={() => setPayMode("full")}
              className={`w-full rounded-xl border-2 p-3 text-left ${payMode === "full" ? "border-forest bg-forest/[0.04]" : "border-forest/15"}`}
            >
              <p className="text-[14px] font-extrabold text-forest">{t("book.payFull")}</p>
              <p className="text-[12.5px] text-forest/70">{inr(est.rentTotal)} + {inr(est.deposit)} {t("book.deposit")}</p>
            </button>

            <button
              onClick={() => installmentAllowed && setPayMode("installments")}
              disabled={!installmentAllowed}
              className={`w-full rounded-xl border-2 p-3 text-left ${payMode === "installments" ? "border-gold bg-gold/10" : "border-forest/15"} ${!installmentAllowed ? "opacity-60" : ""}`}
            >
              <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest">
                <Wallet className="h-4 w-4 text-gold" /> {t("book.payInst")}
              </p>
              <p className="text-[12.5px] text-forest/70">{t("home.instSub")}</p>
            </button>

            {blocked && (
              <div className="rounded-xl border border-bastar/40 bg-[#FEF2F2] p-3">
                <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#7F1D1D]">
                  <TriangleAlert className="h-4 w-4" /> {t("book.limit")}
                </p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-[#7F1D1D]/85">{t("book.limitMsg")}</p>
              </div>
            )}

            <TrustScoreBadgeCard persona={persona} installmentAmount={est?.rentTotal} />

            {payMode === "installments" && plan && (
              <div className="rounded-xl border border-gold/50 bg-gold/10 p-3">
                <p className="mb-1.5 text-[12.5px] font-extrabold text-[#7A4A05]">{t("book.plans")}</p>
                <div className="mb-2 flex gap-1.5">
                  {[2, 3, 4].map((n) => (
                    <button key={n} onClick={() => setPlanCount(n)} className={`min-h-10 flex-1 rounded-lg border text-[13px] font-bold ${planCount === n ? "border-forest bg-forest text-[#FDF6E3]" : "border-forest/20 text-forest"}`}>
                      {n}
                    </button>
                  ))}
                </div>
                <div className="mb-2 flex gap-1.5">
                  {[["harvest", "Harvest-linked"], ["monthly", "Monthly"]].map(([k, label]) => (
                    <button key={k} onClick={() => setPlanMode(k)} className={`min-h-10 flex-1 rounded-lg border text-[12px] font-bold ${planMode === k ? "border-forest bg-white text-forest" : "border-forest/20 text-forest/70"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 text-[12.5px]">
                  <div className="flex justify-between font-bold text-[#7A4A05]"><span>{t("book.down")} ({Math.round(downPercentFor(persona.trust) * 100)}%)</span><span>{inr(plan.down)}</span></div>
                  {plan.installments.map((r) => (
                    <div key={r.seq} className="flex justify-between text-forest/80">
                      <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{fmtDate(r.dueDate)}</span>
                      <span className="font-semibold">{inr(r.amount)}</span>
                    </div>
                  ))}
                  <p className="pt-1 text-[11px] font-semibold text-forest/60">{t("inst.grace")}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-2">
            <EstimateBreakdown est={est} />
            <div className="rounded-xl bg-secondary p-3 text-[12.5px] text-forest/80">
              <p className="font-bold text-forest">{machine.name}</p>
              <p>{fmtDate(date)} • {acres ? `${acres} ${t("common.acres")}` : `${hours} ${t("common.hours")}`} • {village}</p>
              <p className="mt-1 font-bold text-forest">
                {payMode === "full" ? `${t("book.payFull")}: ${inr(est.rentTotal + est.deposit)}` : `${t("book.payInst")}: ${inr(plan.down)} ${t("book.down").toLowerCase()} + ${planCount} × ${inr(plan.installments[0].amount)}`}
              </p>
            </div>
          </div>
        )}

        <div className="mt-3 flex gap-2">
          {step > 1 && (
            <button onClick={() => setStep(step - 1)} className="min-h-12 flex-1 rounded-xl border border-forest/20 text-[14px] font-bold text-forest">{t("common.back")}</button>
          )}
          {step < 3 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={step === 1 && !date}
              className="min-h-12 flex-[2] rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3] disabled:opacity-50"
            >
              {t("common.next")}
            </button>
          ) : (
            <button onClick={submit} disabled={saving} className="flex min-h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-gold text-[14px] font-extrabold text-forest disabled:opacity-60">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("book.confirm")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}