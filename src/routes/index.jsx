import { Component, Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight, BarChart3, CalendarDays, CloudRain, Globe, Info, Mic, RefreshCw,
  ShieldCheck, Smartphone, Sparkles, Sprout, Stethoscope, Tractor, TrendingUp, Video, Wallet, WifiOff,
} from "lucide-react";
import Hero from "@/components/home/Hero";
import CivicPulse from "@/components/home/CivicPulse";
import MachineCard from "@/components/machines/MachineCard";
import SmartImage from "@/components/ui/SmartImage";
import { resolveImage } from "@/lib/imageManifest";
import { useMachines } from "@/lib/useMachines";
import { useApp } from "@/lib/AppContext";
import { useI18n } from "@/lib/i18n";
import { MAP_DISTRICTS } from "@/lib/cgMapData";
import { PERSONAS, PRODUCTS, PICK } from "@/lib/demoData";
import { mlApi } from "@/lib/api";
import { buildInstallments, calcEstimate, downPercentFor } from "@/lib/installments";
import { fmtDate, inr } from "@/lib/format";

// Retry dynamic import once, then reload once (guarded by sessionStorage) if still stale
function lazyWithRetry(loader) {
  return lazy(() =>
    loader().catch(async () => {
      await new Promise((r) => setTimeout(r, 300));
      try {
        return await loader();
      } catch (err) {
        if (typeof window !== "undefined") {
          const key = "ks_lazy_reloaded";
          if (!window.sessionStorage.getItem(key)) {
            window.sessionStorage.setItem(key, "1");
            window.location.reload();
          }
        }
        throw err;
      }
    })
  );
}

class MapErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, retryKey: 0 };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-[320px] flex-col items-center justify-center gap-3 rounded-[16px] border border-forest/15 bg-[#FAF7EE] p-6 text-center sm:h-[380px]">
          <p className="text-sm font-bold text-forest">Map could not load</p>
          <button
            type="button"
            onClick={() => this.setState((s) => ({ hasError: false, retryKey: s.retryKey + 1 }))}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-forest px-4 text-xs font-bold text-[#FDF6E3]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      );
    }
    return <div key={this.state.retryKey}>{this.props.children}</div>;
  }
}

const KrishiMap2D = lazyWithRetry(() => import("@/components/map/KrishiMap2D"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kisan Sangwari — Rent farm machinery in Chhattisgarh" },
      {
        name: "description",
        content:
          "Rent tractors, harvesters, transplanters and drones from verified owners across Chhattisgarh. Pay per hour or per acre, or in installments after harvest.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const { machines } = useMachines();
  const { district, setDistrict, persona } = useApp();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const [acres, setAcres] = useState(3);
  const [planCount, setPlanCount] = useState(3);
  const [stormAlert, setStormAlert] = useState(false);

  useEffect(() => {
    let cancelled = false;
    mlApi
      .getWeatherForecast({ district: district || "durg", days: 3 })
      .then((res) => {
        if (!cancelled) setStormAlert(Boolean(res?.storm_alert_active));
      })
      .catch(() => {
        if (!cancelled) setStormAlert(false);
      });
    return () => {
      cancelled = true;
    };
  }, [district]);

  const calcMachine = useMemo(() => machines.find((m) => m.installments) || machines[0], [machines]);
  const est = calcMachine ? calcEstimate(calcMachine, { acres }) : null;
  const plan = est ? buildInstallments(est.rentTotal, planCount, { trust: persona.trust }) : null;

  const openDistrict = (id) => {
    setDistrict(id);
    navigate({ to: "/rent" });
  };

  return (
    <div>
      {/* 1. Hero */}
      <Hero />

      {/* 2. Single Clean Stat Band */}
      <section className="border-b border-forest/10 bg-white py-6" aria-label="Platform statistics">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          {[
            [String(machines.length), t("home.machines")],
            [String(MAP_DISTRICTS.length), t("common.district")],
            [String(PERSONAS.length * 540), t("home.farmers")],
            ["12,480", t("home.acres")],
          ].map(([val, lbl]) => (
            <div key={lbl} className="flex items-baseline gap-2.5">
              <span className="font-display text-[32px] leading-none text-forest">{val}</span>
              <span className="text-[13px] font-bold uppercase tracking-wider text-forest/65">{lbl}</span>
            </div>
          ))}
          <span
            title="Computed from local seed database"
            className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[13px] font-semibold text-forest/70"
          >
            <Info className="h-3.5 w-3.5" /> Demo data
          </span>
        </div>
      </section>

      {/* 3. Krishi Map of Chhattisgarh (2D D3-geo interactive map) */}
      <section id="krishi-map" className="border-b border-forest/10 bg-[#FAF7EE]/70 px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-[1200px] space-y-5">
          <div>
            <p className="text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-forest/65">
              {t("home.mapTitle")}
            </p>
            <h2 className="mt-1 font-display text-[30px] leading-tight text-forest sm:text-[36px]">{t("home.bhoomiTitle")}</h2>
            <p className="mt-1 max-w-2xl text-[15px] text-forest/75">{t("home.bhoomiSub")}</p>
          </div>

          <MapErrorBoundary>
            <Suspense fallback={<div className="h-[360px] animate-pulse rounded-2xl bg-forest/10" />}>
              <KrishiMap2D onSelect={openDistrict} />
            </Suspense>
          </MapErrorBoundary>
        </div>
      </section>

      {/* 4. Live Rural Civic Pulse (4 cards) */}
      <div className="bg-white py-4">
        <CivicPulse />
      </div>

      {/* 5. Conditional Emergency Acre-Pooling Alert */}
      {stormAlert && (
        <section className="border-y border-bastar/20 bg-[#FEF2F2] px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[#7F1D1D]">
              <CloudRain className="h-5 w-5 shrink-0 text-bastar" />
              <p className="text-[14px] font-bold">
                {t("home.emergency")}: <span className="font-normal">{t("home.emergencySub")}</span>
              </p>
            </div>
            <Link to="/mausam" className="hover-lift inline-flex min-h-10 items-center gap-1 rounded-lg bg-bastar px-3.5 text-[13px] font-bold text-white">
              {t("home.poolNow")} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      )}

      {/* Cream Grid-Paper Content Strip */}
      <div className="cg-grid-paper py-16">
        <div className="mx-auto max-w-[1200px] space-y-16 px-4 sm:px-6">
          {/* 6. Popular This Season */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-[28px] text-forest sm:text-[32px]">{t("home.seasonal")}</h2>
              <Link to="/rent" className="text-[14px] font-bold text-forest-mid hover:underline">{t("common.viewAll")} →</Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {machines.slice(0, 3).map((m) => (
                <MachineCard key={m.id} machine={m} />
              ))}
            </div>
          </section>

          {/* 7. Kisan Bazaar Preview */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-[28px] text-forest sm:text-[32px]">{t("bazaar.title")}</h2>
              <Link to="/kisan-bazaar" className="text-[14px] font-bold text-forest-mid hover:underline">{t("common.viewAll")} →</Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PRODUCTS.slice(0, 4).map((p) => {
                const title = PICK(lang, p.name, p.hi, p.cg);
                const resolved = resolveImage(p.imageId, lang);
                return (
                  <Link key={p.id} to="/kisan-bazaar" className="hover-lift overflow-hidden rounded-2xl border border-forest/12 bg-white shadow-sm">
                    <div className="img-zoom">
                      <SmartImage imageId={p.imageId} src={resolved.src} alt={resolved.alt || title} itemTitle={title} category={p.category} fallbackLabel={p.category} className="aspect-[4/3] w-full" />
                    </div>
                    <div className="p-3.5">
                      <p className="line-clamp-1 text-[14px] font-bold text-forest">{title}</p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{p.dealer}</p>
                      <p className="mt-1.5 text-[16px] font-extrabold text-forest">{inr(p.price)} <span className="text-[13px] font-normal text-forest/60">/ {p.unit}</span></p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* 8. AI Krishi Intelligence Spotlight + Fasal Doctor AI Strip */}
          <section className="rounded-2xl border border-forest/15 bg-gradient-to-br from-[#133316] to-[#1E4B22] p-5 text-[#FDF6E3] shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-extrabold text-forest">
                  <Sparkles className="h-3.5 w-3.5" /> {t("ai.homeTag")}
                </span>
                <h2 className="mt-1.5 font-display text-[24px] leading-tight sm:text-[28px]">
                  {t("ai.title")}
                </h2>
                <p className="mt-1 max-w-2xl text-[13.5px] text-[#FDF6E3]/80">{t("ai.sub")}</p>
              </div>
              <Link
                to="/ai"
                search={{ tab: "crop" }}
                className="hover-lift inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-gold px-4 text-[13.5px] font-extrabold text-forest"
              >
                {t("ai.homeCta")} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { tab: "crop", icon: Sprout, title: "ai.tab.crop", desc: "ai.crop.sub" },
                { tab: "disease", icon: Stethoscope, title: "ai.tab.disease", desc: "ai.disease.sub" },
                { tab: "yield", icon: BarChart3, title: "ai.tab.yield", desc: "ai.yield.sub" },
                { tab: "equipment", icon: Tractor, title: "ai.tab.equipment", desc: "ai.equip.sub" },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.tab}
                    to="/ai"
                    search={{ tab: card.tab }}
                    className="group rounded-xl border border-white/15 bg-white/10 p-3.5 transition hover:bg-white/15"
                  >
                    <div className="flex items-center gap-2 text-gold font-bold text-[14px]">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{t(card.title)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] text-[#FDF6E3]/80">{t(card.desc)}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-5 shadow-sm sm:flex-row">
            <div className="flex items-center gap-4">
              <SmartImage
                imageId="home-fasal-doctor"
                src={resolveImage("home-fasal-doctor", lang).src}
                alt={resolveImage("home-fasal-doctor", lang).alt || "Fasal Doctor AI crop check"}
                itemTitle="Fasal Doctor AI"
                category="mandi"
                className="aspect-[4/3] w-28 shrink-0 rounded-xl"
              />
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[13px] font-bold text-teal-800">
                  <Video className="h-3.5 w-3.5" /> Fasal Doctor AI
                </span>
                <h3 className="mt-1 text-[20px] font-bold text-forest">{t("doctor.title")}</h3>
                <p className="text-[14px] text-muted-foreground">{t("doctor.sub")}</p>
              </div>
            </div>
            <Link to="/fasal-doctor" className="hover-lift inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-forest px-5 text-[14px] font-extrabold text-[#FDF6E3]">
              {t("doctor.snap")} <ArrowRight className="h-4 w-4" />
            </Link>
          </section>

          {/* 9. How it works + Why Kisan Sangwari + Installments explained (compact 3-card row) */}
          <section className="grid gap-5 lg:grid-cols-3">
            <div className="flex flex-col rounded-2xl border border-forest/12 bg-white p-5 shadow-sm">
              <h2 className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-forest/65">{t("home.how")}</h2>
              <div className="mt-3 space-y-3">
                {[
                  { icon: Tractor, title: "home.h1t", body: "home.h1" },
                  { icon: Wallet, title: "home.h2t", body: "home.h2" },
                  { icon: ShieldCheck, title: "home.h3t", body: "home.h3" },
                ].map((s, i) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.title} className="flex gap-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest text-[12px] font-extrabold text-[#FDF6E3]">
                        {i + 1}
                      </span>
                      <div>
                        <p className="flex items-center gap-1.5 text-[14px] font-bold text-forest">
                          <Icon className="h-4 w-4 text-gold" /> {t(s.title)}
                        </p>
                        <p className="mt-0.5 text-[13px] leading-snug text-forest/70">{t(s.body)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col rounded-2xl border border-forest/12 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-[17px] font-extrabold text-forest">
                <TrendingUp className="h-5 w-5 text-bastar" /> Why Kisan Sangwari
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-forest/80">
                Small and mid-size farmers need machinery only a few days each Kharif and Rabi season, while owners have idle equipment with no trusted way to rent it out.
              </p>
              <ul className="mt-2.5 space-y-1.5 text-[13px] text-forest/80">
                <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />Transparent per-hour and per-acre pricing.</li>
                <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />Harvest-linked installment plans (max 3 active).</li>
                <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />Verified KYC, OTP job start/end, and voice co-pilot.</li>
              </ul>
              <Link to="/rent" className="hover-lift mt-auto flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-forest pt-0 text-[13px] font-extrabold text-[#FDF6E3]">
                {t("home.ctaRent")} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="flex flex-col rounded-2xl border border-forest/12 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-[17px] font-extrabold text-forest">
                <Wallet className="h-5 w-5 text-gold" /> {t("home.instTitle")}
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">{t("home.instSub")}</p>
              <label htmlFor="hp-acres" className="mt-2.5 flex items-center justify-between text-[13px] font-semibold text-forest">
                <span>{t("book.land")}</span>
                <span className="rounded-md bg-secondary px-2 py-0.5">{acres} {t("common.acres")}</span>
              </label>
              <input id="hp-acres" type="range" min="1" max="12" step="1" value={acres} onChange={(e) => setAcres(Number(e.target.value))} className="mt-1 h-8 w-full accent-[#F59E0B]" />
              <div className="mt-1 flex gap-1.5">
                {[2, 3, 4].map((n) => (
                  <button key={n} onClick={() => setPlanCount(n)} className={`min-h-8 flex-1 rounded-lg border text-[12.5px] font-bold ${planCount === n ? "border-forest bg-forest text-[#FDF6E3]" : "border-forest/15 text-forest"}`}>
                    {n}x
                  </button>
                ))}
              </div>
              {est && plan && (
                <div className="mt-2.5 space-y-1 rounded-xl bg-secondary/70 p-2.5 text-[12.5px]">
                  <div className="flex justify-between"><span className="text-forest/70">{t("common.total")}</span><span className="font-extrabold text-forest">{inr(est.rentTotal)}</span></div>
                  <div className="flex justify-between text-[#7A4A05]"><span>{t("book.down")} ({downPercentFor(persona.trust)}%)</span><span className="font-extrabold">{inr(plan.down)}</span></div>
                  <div className="flex justify-between text-[#7A4A05]"><span>{planCount} × {t("inst.title")}</span><span className="font-extrabold">{inr(plan.installments[0].amount)}</span></div>
                  <p className="flex items-center gap-1 pt-0.5 text-[12px] text-forest/65"><CalendarDays className="h-3.5 w-3.5" /> {fmtDate(plan.installments[plan.installments.length - 1].dueDate)}</p>
                </div>
              )}
              <Link to="/rent" className="hover-lift mt-auto flex min-h-10 items-center justify-center gap-1 rounded-xl bg-gold text-[13px] font-extrabold text-forest">
                {t("home.instCta")} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>

          {/* 10. Trust & Safety / Impact Band */}
          <section className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-forest/12 bg-white p-5 shadow-sm">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-bastar">Impact</p>
              <h3 className="mt-1 text-[18px] font-bold text-forest">Solving Idle Machinery</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-forest/75">
                Pooling tractors and transplanters raises seasonal utilisation from ~25% to 62% and saves smallholders up to 35% per season.
              </p>
            </div>

            <div className="rounded-2xl border border-forest/12 bg-white p-5 shadow-sm">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-forest">Trust &amp; Safety</p>
              <h3 className="mt-1 text-[18px] font-bold text-forest">Verified &amp; Protected</h3>
              <ul className="mt-1.5 space-y-1 text-[13px] text-forest/80">
                <li>• Start &amp; completion OTP handshake</li>
                <li>• Masked Aadhaar/PAN KYC verification</li>
                <li>• Deposit refund &amp; 3-plan installment cap</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-forest/12 bg-white p-5 shadow-sm">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-teal-700">Built for Everyone</p>
              <h3 className="mt-1 text-[18px] font-bold text-forest">Accessible by Design</h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[12.5px] font-semibold text-forest">
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1"><Mic className="h-3.5 w-3.5" /> Voice Co-Pilot</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1"><Globe className="h-3.5 w-3.5" /> 3 Languages</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1"><Smartphone className="h-3.5 w-3.5" /> A-/A/A+ Text</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1"><WifiOff className="h-3.5 w-3.5" /> Offline Cache</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
