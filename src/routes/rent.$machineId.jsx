import { useMemo, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import {
  MapPin, Star, ShieldCheck, CalendarDays, Fuel, Gauge, User, ChevronLeft,
  Wallet, Leaf, PhoneCall, Wrench,
} from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import EstimateBreakdown from "@/components/rent/EstimateBreakdown";
import { useI18n } from "@/lib/i18n";
import { useMachines } from "@/lib/useMachines";
import { calcEstimate } from "@/lib/installments";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/rent/$machineId")({
  head: () => ({ meta: [{ title: "Machine details — Kisan Sangwari" }] }),
  component: MachineDetail,
});

const REVIEWS = [
  { name: "Bhupeshwar Verma", village: "Sankra", stars: 5, text: "Machine reached on time, operator knew paddy transplanting well." },
  { name: "Komal Chandrakar", village: "Selud", stars: 4, text: "Good condition. Diesel bill was exactly as shown in the estimate." },
];

function MachineDetail() {
  const { machineId } = useParams({ from: "/rent/$machineId" });
  const { machines, loading } = useMachines();
  const { t, lang } = useI18n();
  const machine = machines.find((m) => String(m.id) === String(machineId));

  const [acres, setAcres] = useState(3);
  const [hours, setHours] = useState(4);
  const [withOperator, setWithOperator] = useState(true);
  const [mode, setMode] = useState("acres");
  const [activePhoto, setActivePhoto] = useState(0);

  const est = useMemo(
    () => (machine ? calcEstimate(machine, { acres: mode === "acres" ? acres : 0, hours: mode === "hours" ? hours : 0, withOperator }) : null),
    [machine, acres, hours, mode, withOperator]
  );

  if (!machine && loading) {
    return (
      <div className="mx-auto max-w-3xl animate-pulse px-4 py-8">
        <div className="h-56 rounded-2xl bg-secondary" />
        <div className="mt-3 h-6 w-2/3 rounded bg-secondary" />
        <div className="mt-2 h-4 w-1/2 rounded bg-secondary" />
      </div>
    );
  }

  if (!machine) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-forest">Machine not found.</p>
        <Link to="/rent" className="mt-3 inline-block min-h-11 rounded-xl bg-forest px-4 py-3 text-sm font-bold text-[#FDF6E3]">{t("nav.rent")}</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-5">
      <Link to="/rent" className="mb-2 inline-flex min-h-10 items-center gap-1 text-[13px] font-bold text-forest/70 hover:text-forest">
        <ChevronLeft className="h-4 w-4" /> {t("nav.rent")}
      </Link>

      <div className="grid gap-3.5 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-3.5">
          <div className="overflow-hidden rounded-2xl border border-forest/12 bg-white">
            {(() => {
              const photos = machine.gallery?.length ? machine.gallery : [machine.image].filter(Boolean);
              const current = photos[activePhoto] || machine.image;
              const title = lang === "cg" ? (machine.cg || machine.hi || machine.name) : lang === "hi" ? (machine.hi || machine.name) : machine.name;
              return (
                <>
                  <div className="img-zoom">
                    <SmartImage src={current} alt={title} fallbackLabel={machine.type} className="h-56 w-full sm:h-72" />
                  </div>
                  {photos.length > 1 && (
                    <div className="flex gap-2 border-b border-forest/10 bg-secondary/40 p-2">
                      {photos.map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActivePhoto(idx)}
                          className={`overflow-hidden rounded-lg border-2 transition ${activePhoto === idx ? "border-gold" : "border-transparent opacity-75 hover:opacity-100"}`}
                        >
                          <SmartImage src={src} alt={`${title} ${idx + 1}`} className="h-12 w-16" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
            <div className="p-4">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                {machine.ownerVerified && (
                  <span className="flex items-center gap-1 rounded-full bg-forest px-2 py-1 text-[11px] font-bold text-[#FDF6E3]">
                    <ShieldCheck className="h-3 w-3" /> {t("common.verified")}
                  </span>
                )}
                {machine.subsidy && (
                  <span className="flex items-center gap-1 rounded-full bg-gold px-2 py-1 text-[11px] font-bold text-forest">
                    <Leaf className="h-3 w-3" /> {t("rent.subsidy")}
                  </span>
                )}
                {machine.installments && (
                  <span className="flex items-center gap-1 rounded-full bg-gold/20 px-2 py-1 text-[11px] font-bold text-[#7A4A05]">
                    <Wallet className="h-3 w-3" /> {t("rent.installment")}
                  </span>
                )}
              </div>
              <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[30px]">
                {lang === "en" ? machine.name : machine.hi}
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-forest/70">
                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{machine.districtName} • {machine.village} • {machine.distance} {t("common.km")}</span>
                <span className="flex items-center gap-1 font-bold text-forest"><Star className="h-3.5 w-3.5 fill-gold text-gold" />{machine.rating} ({machine.reviews})</span>
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { icon: Gauge, label: `${machine.hp} HP` },
                  { icon: CalendarDays, label: `${machine.year}` },
                  { icon: Fuel, label: machine.fuel },
                  { icon: User, label: machine.operator ? t("rent.withOp") : t("rent.noOp") },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className="rounded-xl bg-secondary p-2.5">
                      <Icon className="mb-1 h-4 w-4 text-forest/60" />
                      <p className="text-[12.5px] font-bold leading-tight text-forest">{s.label}</p>
                    </div>
                  );
                })}
              </div>

              <h2 className="mt-4 text-[14px] font-extrabold text-forest">Specifications</h2>
              <ul className="mt-1 grid gap-1 text-[13px] text-forest/75 sm:grid-cols-2">
                {machine.specs?.map((s) => (
                  <li key={s} className="flex gap-1.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />{s}</li>
                ))}
              </ul>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {machine.crops?.map((c) => (
                  <span key={c} className="rounded-full bg-forest/10 px-2.5 py-1 text-[11.5px] font-bold text-forest">{c}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><User className="h-4 w-4 text-forest-mid" /> Owner</h2>
            <div className="mt-2 flex items-start justify-between gap-3">
              <div>
                <p className="text-[14px] font-bold text-forest">{machine.owner}</p>
                <p className="text-[12px] text-muted-foreground">{machine.village}, {machine.districtName} • {t("owner.util")} 62%</p>
                <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-forest/70">
                  <PhoneCall className="h-3.5 w-3.5" /> Number hidden until you confirm a booking
                </p>
              </div>
              <span className="rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-bold text-forest">6 years • 148 jobs</span>
            </div>
            <div className="mt-2 flex items-start gap-2 rounded-xl bg-secondary p-2.5 text-[12px] text-forest/75">
              <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-bastar" />
              Insurance up to ₹2 lakh. Damage beyond normal wear is deducted from the security deposit after inspection.
            </div>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <h2 className="text-[14px] font-extrabold text-forest">Reviews ({machine.reviews})</h2>
            <div className="mt-2 space-y-2">
              {REVIEWS.map((r) => (
                <div key={r.name} className="rounded-xl border border-forest/10 p-2.5">
                  <p className="flex items-center justify-between text-[13px] font-bold text-forest">
                    {r.name} <span className="flex items-center gap-0.5 text-[12px] text-gold">{Array.from({ length: r.stars }).map((_, i) => <Star key={i} className="h-3 w-3 fill-gold" />)}</span>
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">{r.village}</p>
                  <p className="mt-1 text-[12.5px] text-forest/80">{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3.5 lg:sticky lg:top-[120px] lg:self-start">
          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <div className="mb-2 flex items-baseline justify-between">
              <p className="text-[24px] font-extrabold leading-none text-forest">
                {inr(machine.priceAcre)}<span className="text-[12px] font-semibold text-forest/60">{t("common.perAcre")}</span>
              </p>
              <p className="text-[13px] font-semibold text-forest/60">{inr(machine.priceHour)}{t("common.perHour")}</p>
            </div>

            <div className="mb-2 flex rounded-xl bg-secondary p-1">
              {["acres", "hours"].map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={`min-h-10 flex-1 rounded-lg text-[12.5px] font-bold ${mode === m ? "bg-forest text-[#FDF6E3]" : "text-forest"}`}
                >
                  {m === "acres" ? t("common.acres") : t("common.hours")}
                </button>
              ))}
            </div>

            {mode === "acres" ? (
              <>
                <label htmlFor="ac" className="flex justify-between text-[12.5px] font-semibold text-forest">{t("book.land")}<span>{acres} {t("common.acres")}</span></label>
                <input id="ac" type="range" min="1" max="15" value={acres} onChange={(e) => setAcres(Number(e.target.value))} className="h-11 w-full accent-[#F59E0B]" />
              </>
            ) : (
              <>
                <label htmlFor="hr" className="flex justify-between text-[12.5px] font-semibold text-forest">{t("common.hours")}<span>{hours} {t("common.hours")}</span></label>
                <input id="hr" type="range" min="1" max="12" value={hours} onChange={(e) => setHours(Number(e.target.value))} className="h-11 w-full accent-[#F59E0B]" />
              </>
            )}

            {machine.operator && (
              <label className="mb-2 flex min-h-11 items-center gap-2 rounded-xl border border-forest/15 px-2.5 text-[12.5px] font-semibold text-forest">
                <input type="checkbox" checked={withOperator} onChange={(e) => setWithOperator(e.target.checked)} className="h-4 w-4 accent-[#1B431E]" />
                {t("rent.withOp")} (+₹400)
              </label>
            )}

            <EstimateBreakdown est={est} />

            <Link
              to="/book/$machineId"
              params={{ machineId: String(machine.id) }}
              search={{ acres: mode === "acres" ? acres : 0, hours: mode === "hours" ? hours : 0, op: withOperator ? 1 : 0 }}
              className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-forest text-[15px] font-extrabold text-[#FDF6E3] hover:bg-forest-mid"
            >
              {t("common.bookNow")}
            </Link>
            <p className="mt-1.5 text-center text-[11px] text-muted-foreground">{t("book.instNote")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}