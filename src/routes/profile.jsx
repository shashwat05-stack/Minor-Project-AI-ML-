import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart, Bar, XAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { ShieldCheck, ShieldAlert, Wallet, Star, Tractor, Users, TrendingUp, Copy, Check, Wrench, CalendarRange } from "lucide-react";
import FarmerAvatar from "@/components/FarmerAvatar";
import MachineCard from "@/components/machines/MachineCard";
import TrustScoreBadgeCard from "@/components/rent/TrustScoreBadgeCard";
import StatusActionButton from "@/components/ui/StatusActionButton";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { useMachines } from "@/lib/useMachines";
import { mlApi } from "@/lib/api";
import { PERSONAS, OWNER, OWNERS } from "@/lib/demoData";
import { inr } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile & portfolio — Kisan Sangwari" }] }),
  component: Profile,
});

const EARNINGS = [
  { m: "Jun", v: 14200 }, { m: "Jul", v: 19800 }, { m: "Aug", v: 16400 },
  { m: "Sep", v: 24200 }, { m: "Oct", v: 21600 }, { m: "Nov", v: 28400 },
];

const STATUS_LABEL = { available: "owner.avail", booked: "owner.booked", in_use: "owner.inUse", maintenance: "owner.maint", pending: "owner.pending" };

function Profile() {
  const { t, lang } = useI18n();
  const { persona, personaId, setPersonaId, role, setRole } = useApp();
  const { machines } = useMachines();
  const [copied, setCopied] = useState(false);
  const [demandMonth, setDemandMonth] = useState("Jun");
  const [demandData, setDemandData] = useState(null);
  const [anomalyReport, setAnomalyReport] = useState(null);

  useEffect(() => {
    if (role !== "owner") return;
    mlApi.getDemandOutlook(persona?.district || "Durg", demandMonth).then(setDemandData).catch(() => setDemandData(null));
  }, [role, persona?.district, demandMonth]);

  useEffect(() => {
    if (role !== "admin" || !machines?.length) return;
    const payload = machines.map((m) => ({
      id: String(m.id),
      name: m.name || m.type,
      type: m.type,
      district: m.districtName || m.district || "Durg",
      hp: Number(m.hp) || 35,
      year: Number(m.year) || 2022,
      priceHour: Number(m.priceHour) || 0,
      priceAcre: Number(m.priceAcre) || 0,
      deposit: Number(m.deposit) || 1000,
      regNumber: m.regNumber || null,
    }));
    mlApi.auditAdminAnomalies(payload).then(setAnomalyReport).catch(() => setAnomalyReport(null));
  }, [role, machines]);

  const owned = useMemo(
    () => machines.filter((m) => m.owner?.includes("Rameshwar") || m.owner?.includes("Maheshwari")).slice(0, 4),
    [machines]
  );
  const saved = machines.slice(0, 3);

  const copy = () => {
    navigator.clipboard?.writeText(`https://kisan-sangwari.app/owner/${OWNER.id}`);
    setCopied(true);
    toast.success("Portfolio link copied");
  };

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5">
      <div className="rounded-2xl border border-forest/12 bg-white p-4">
        <div className="flex flex-wrap items-start gap-3">
          <FarmerAvatar className="h-16 w-16" name={persona.name} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[24px] leading-tight text-forest">{lang === "en" ? persona.name : persona.hi}</h1>
            <p className="text-[12.5px] text-forest/65">{persona.village}, {persona.district} • CG</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className="flex items-center gap-1 rounded-full bg-forest px-2 py-1 text-[10.5px] font-bold text-[#FDF6E3]">
                <ShieldCheck className="h-3 w-3" /> {t("profile.kycVerified")}
              </span>
              <span className="rounded-full bg-secondary px-2 py-1 text-[10.5px] font-bold text-forest">{persona.land} {t("common.acres")}</span>
              <span className="rounded-full bg-secondary px-2 py-1 text-[10.5px] font-bold text-forest">{persona.crops.join(" • ")}</span>
            </div>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-forest to-forest-mid p-3 text-center text-[#FDF6E3]">
            <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{t("profile.trust")}</p>
            <p className="font-display text-[30px] leading-none">{persona.trust}</p>
            <p className="text-[10px] opacity-70">/ 100</p>
          </div>
        </div>

        <div className="mt-3 flex gap-1.5 rounded-xl bg-secondary p-1">
          {[["farmer", t("common.farmerMode")], ["owner", t("common.ownerMode")], ["admin", "Admin Review"]].map(([k, label]) => (
            <button key={k} onClick={() => setRole(k)} aria-pressed={role === k} className={`min-h-11 flex-1 rounded-lg text-[13px] font-bold ${role === k ? "bg-forest text-[#FDF6E3]" : "text-forest"}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-forest/45">Demo farmer:</span>
          {PERSONAS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPersonaId(p.id)}
              aria-pressed={personaId === p.id}
              className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${personaId === p.id ? "bg-gold text-forest" : "border border-forest/15 text-forest/70"}`}
            >
              {p.name.split(" ")[0]} ({p.pendingPlans} pending)
            </button>
          ))}
        </div>
      </div>

      {role === "farmer" && (
        <div className="mt-3 grid gap-3.5 lg:grid-cols-2">
          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><Wallet className="h-4 w-4 text-gold" /> {t("inst.title")}</h2>
            <p className="mt-1 text-[12.5px] text-forest/65">
              {persona.pendingPlans} / 3 pending machine installments. {persona.overdue > 0 ? "One installment is overdue — a Direct Notice has been issued." : "All dues are within the grace period."}
            </p>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-gold" style={{ width: `${(persona.pendingPlans / 3) * 100}%` }} />
            </div>
            <div className="mt-3">
              <TrustScoreBadgeCard persona={persona} installmentAmount={3400} />
            </div>
            <Link to="/bookings" className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-forest text-[13px] font-extrabold text-[#FDF6E3]">{t("inst.active")}</Link>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><Star className="h-4 w-4 text-gold" /> {t("profile.history")}</h2>
            <div className="mt-2 space-y-1.5 text-[12.5px]">
              {[
                ["BK-CG-2041", "Kubota Paddy Transplanter", "Completed", "₹3,400"],
                ["BK-CG-2038", "Mahindra Arjun Novo 605", "Completed", "₹2,100"],
                ["BK-CG-2031", "VST Power Tiller", "Completed", "₹1,100"],
              ].map(([id, name, st, amt]) => (
                <div key={id} className="flex items-center justify-between rounded-lg bg-secondary/70 px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-forest">{name}</p>
                    <p className="text-[10.5px] text-forest/50">{id} • {st}</p>
                  </div>
                  <span className="font-bold text-forest">{amt}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-4 lg:col-span-2">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><Tractor className="h-4 w-4 text-forest-mid" /> {t("profile.saved")}</h2>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
              {saved.map((m) => <MachineCard key={m.id} machine={m} compact />)}
            </div>
          </div>
        </div>
      )}

      {role === "owner" && (
        <div className="mt-3 space-y-3.5">
          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[20px] text-forest">{OWNER.name} — {t("profile.portfolio")}</h2>
                <p className="text-[12.5px] text-forest/65">{OWNER.jobs} jobs • {OWNER.acres} acres served • {OWNER.rating}★ • replies in {OWNER.response}</p>
              </div>
              <button onClick={copy} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-forest/20 px-3 text-[12.5px] font-bold text-forest">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {t("profile.qr")}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                [t("owner.totalEarn"), inr(124600)],
                [t("owner.month"), inr(28400)],
                [t("owner.pendingPay"), inr(9600)],
                [t("owner.util"), "62%"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-secondary p-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wide text-forest/50">{k}</p>
                  <p className="text-[17px] font-extrabold text-forest">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <p className="mb-2 text-[11.5px] font-extrabold uppercase tracking-wider text-forest/60">
                Registered Partner Businesses (Demo Data • Logo Avatars Only)
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {OWNERS.map((biz) => (
                  <div key={biz.id} className="flex items-center gap-2.5 rounded-xl border border-forest/10 bg-secondary/35 p-2.5">
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[13px] font-extrabold text-[#FDF6E3]"
                      style={{ backgroundColor: biz.accent }}
                    >
                      {biz.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-extrabold text-forest">{biz.name}</p>
                      <p className="truncate text-[11px] text-forest/65">
                        {biz.district} • {biz.yearsActive} yrs • {biz.machinesOwned} machines • {biz.rating}★
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3.5 lg:grid-cols-[1.2fr_1fr]">
            <div className="rounded-2xl border border-forest/12 bg-white p-4">
              <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><TrendingUp className="h-4 w-4 text-forest-mid" /> {t("owner.earnings")}</h2>
              <div className="mt-2 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={EARNINGS}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8E0" />
                    <XAxis dataKey="m" tick={{ fontSize: 11, fill: "#4B5563" }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => inr(v)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                    <Bar dataKey="v" fill="#1B431E" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-forest/12 bg-white p-4">
              <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><Wrench className="h-4 w-4 text-bastar" /> {t("owner.board")}</h2>
              <div className="mt-2 space-y-1.5">
                {owned.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-forest/10 px-2.5 py-2">
                    <p className="min-w-0 truncate text-[12.5px] font-semibold text-forest">{m.name}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${m.status === "available" ? "bg-[#DCFCE7] text-[#166534]" : "bg-gold/20 text-[#7A4A05]"}`}>
                      {t(STATUS_LABEL[m.status] || "owner.avail")}
                    </span>
                  </div>
                ))}
              </div>
              <Link to="/list-machine" className="mt-2 flex min-h-11 items-center justify-center rounded-xl bg-gold text-[13px] font-extrabold text-forest">{t("owner.addMachine")}</Link>
            </div>
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest">
                  <CalendarRange className="h-4 w-4 text-forest-mid" /> Seasonal Machine Demand Outlook ({persona.district})
                </h2>
                <p className="text-[11.5px] text-forest/65">
                  {demandData?.insufficient_data_note || "Seasonal Agronomic Calendar Baseline — no ML accuracy claimed."}
                </p>
              </div>
              <select
                value={demandMonth}
                onChange={(e) => setDemandMonth(e.target.value)}
                aria-label="Demand forecast month"
                className="min-h-10 rounded-xl border border-forest/15 px-2.5 text-[12.5px] font-bold text-forest"
              >
                {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            {demandData?.items?.length > 0 && (
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {demandData.items.slice(0, 6).map((item) => (
                  <div key={item.machine_type} className="rounded-xl border border-forest/10 bg-secondary/50 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12.5px] font-extrabold text-forest">{item.machine_type}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.expected_level === "High" ? "bg-[#DCFCE7] text-[#166534]" : item.expected_level === "Medium" ? "bg-gold/25 text-[#7A4A05]" : "bg-secondary text-forest/70"}`}>
                        {item.expected_level} ({item.demand_index}/100)
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-forest/70">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-forest/12 bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-[14px] font-extrabold text-forest"><Users className="h-4 w-4 text-forest-mid" /> {t("owner.incoming")}</h2>
            <div className="mt-2 space-y-1.5">
              {[
                ["BK-CG-2044", "Bhupeshwar Verma", "Sankra", "Paddy Transplanter", "₹3,400", "pending"],
                ["BK-CG-2045", "Komal Chandrakar", "Selud", "Rotavator", "₹2,100", "pending"],
              ].map(([id, farmer, village, machine, amt]) => (
                <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/70 px-2.5 py-2">
                  <div>
                    <p className="text-[12.5px] font-bold text-forest">{machine}</p>
                    <p className="text-[11px] text-forest/60">{farmer} • {village} • {id}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12.5px] font-extrabold text-forest">{amt}</span>
                    <StatusActionButton
                      idleLabel={t("owner.accept")}
                      successLabel={t("owner.accepted")}
                      onAction={() => { toast.success(`Accepted ${id}`); return true; }}
                    />
                    <StatusActionButton
                      idleLabel={t("owner.reject")}
                      errorLabel={t("owner.rejected")}
                      variant="danger"
                      onAction={() => { toast.error(`Rejected ${id}`); return false; }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {role === "admin" && (
        <div className="mt-3 rounded-2xl border border-forest/15 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-bastar/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#7F1D1D]">
                <ShieldAlert className="h-3.5 w-3.5" /> {anomalyReport?.label || "Anomaly Detection (Admin Review Only)"}
              </span>
              <h2 className="mt-1 font-display text-[20px] text-forest">Listing Anomaly & Duplicate RC Scanner</h2>
              <p className="text-[12px] text-forest/70">
                Scanned {anomalyReport?.scanned_count ?? machines.length} active catalog & local listings using Isolation Forest + duplicate RC checks. Hidden from farmer view.
              </p>
            </div>
            <span className="rounded-xl bg-secondary px-3 py-1.5 text-[12px] font-extrabold text-forest">
              Flagged: {anomalyReport?.flagged_count ?? 0}
            </span>
          </div>

          {!anomalyReport ? (
            <p className="text-[12.5px] text-forest/60">Connect backend server to run Isolation Forest anomaly scan.</p>
          ) : anomalyReport.flagged_items.length === 0 ? (
            <p className="rounded-xl bg-[#DCFCE7]/50 p-3 text-[12.5px] font-semibold text-[#166534]">
              No duplicate RC or severe pricing outliers flagged right now.
            </p>
          ) : (
            <div className="space-y-2">
              {anomalyReport.flagged_items.map((item) => (
                <div key={item.id} className="rounded-xl border border-bastar/25 bg-[#FEF2F2]/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-extrabold text-forest">
                      {item.name} ({item.type}) {item.regNumber ? `• RC ${item.regNumber}` : ""}
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase ${item.severity === "high" ? "bg-[#991B1B] text-white" : "bg-gold/30 text-[#7A4A05]"}`}>
                      {item.severity} • IF score {item.anomaly_score}
                    </span>
                  </div>
                  <ul className="mt-1 list-disc pl-5 text-[12px] text-[#7F1D1D]">
                    {item.reasons.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}