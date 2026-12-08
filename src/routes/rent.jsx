import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { Search, SlidersHorizontal, Tractor, Wallet, X } from "lucide-react";
import MachineCard from "@/components/machines/MachineCard";
import SmartEquipmentRecommender from "@/components/rent/SmartEquipmentRecommender";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { useMachines } from "@/lib/useMachines";
import { DISTRICTS, MACHINE_TYPES } from "@/lib/demoData";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/rent")({
  head: () => ({ meta: [{ title: "Rent Equipment — Kisan Sangwari" }] }),
  component: Rent,
});

const SEASON = {
  kharif: ["Paddy Transplanter", "Rotavator"],
  rabi: ["Seed Drill", "Combine Harvester"],
};

function Rent() {
  const { t, lang } = useI18n();
  const { district, setDistrict } = useApp();
  const { machines } = useMachines();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const searchStr = useRouterState({ select: (s) => s.location.searchStr || "" });

  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [maxPrice, setMaxPrice] = useState(2000);
  const [operator, setOperator] = useState("");
  const [fuel, setFuel] = useState("");
  const [instOnly, setInstOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (!searchStr) return;
    const params = new URLSearchParams(searchStr.startsWith("?") ? searchStr : `?${searchStr}`);
    const qpDistrict = params.get("district");
    const qpType = params.get("type");
    if (qpDistrict) setDistrict(qpDistrict);
    if (qpType && MACHINE_TYPES.includes(qpType)) setType(qpType);
  }, [searchStr, setDistrict]);

  const month = new Date().getMonth();
  const season = month >= 5 && month <= 9 ? "kharif" : "rabi";
  const seasonTypes = SEASON[season];

  const list = useMemo(() => {
    return machines.filter((m) => {
      if (district && m.district !== district) return false;
      if (type && m.type !== type) return false;
      if (m.priceHour > maxPrice) return false;
      if (operator === "yes" && !m.operator) return false;
      if (operator === "no" && m.operator) return false;
      if (fuel === "in" && !m.fuelIncluded) return false;
      if (fuel === "ex" && m.fuelIncluded) return false;
      if (instOnly && !m.installments) return false;
      if (q) {
        const hay = `${m.name} ${m.hi} ${m.owner} ${m.village} ${m.type} ${m.districtName}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [machines, district, type, maxPrice, operator, fuel, instOnly, q]);

  const reset = () => {
    setQ(""); setType(""); setMaxPrice(2000); setOperator(""); setFuel(""); setInstOnly(false); setDistrict(null);
  };

  // /rent layout: nested routes render via Outlet; exact /rent renders the marketplace.
  if (pathname !== "/rent") return <Outlet />;

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-5">
      <header className="mb-3">
        <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("rent.title")}</h1>
        <p className="text-[13px] text-muted-foreground">{t("rent.sub")}</p>
      </header>

      <SmartEquipmentRecommender />

      <div className="mb-3 rounded-2xl border border-forest/12 bg-white p-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("common.search")}
              className="min-h-12 w-full rounded-xl border border-forest/15 bg-secondary/60 pl-9 pr-3 text-[14px] text-forest placeholder:text-forest/40 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30"
            />
          </div>
          <button
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            className="flex min-h-12 items-center gap-1.5 rounded-xl border border-forest/15 px-3 text-[13px] font-bold text-forest lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" /> {t("common.filter")}
          </button>
        </div>

        <div className={`mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5 ${showFilters ? "" : "hidden lg:grid"}`}>
          <select
            value={district || ""}
            onChange={(e) => setDistrict(e.target.value || null)}
            aria-label={t("common.district")}
            className="min-h-11 rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
          >
            <option value="">{t("common.allDistricts")}</option>
            {DISTRICTS.map((d) => <option key={d.id} value={d.id}>{lang === "en" ? d.name : d.hi}</option>)}
          </select>

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label={t("rent.type")}
            className="min-h-11 rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
          >
            <option value="">{t("rent.type")} — {t("rent.any")}</option>
            {MACHINE_TYPES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>

          <select
            value={operator}
            onChange={(e) => setOperator(e.target.value)}
            aria-label={t("rent.operator")}
            className="min-h-11 rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
          >
            <option value="">{t("rent.operator")} — {t("rent.any")}</option>
            <option value="yes">{t("rent.withOp")}</option>
            <option value="no">{t("rent.noOp")}</option>
          </select>

          <select
            value={fuel}
            onChange={(e) => setFuel(e.target.value)}
            aria-label={t("rent.fuel")}
            className="min-h-11 rounded-xl border border-forest/15 bg-white px-2.5 text-[13px] font-semibold text-forest"
          >
            <option value="">{t("rent.fuel")} — {t("rent.any")}</option>
            <option value="in">{t("rent.fuelIn")}</option>
            <option value="ex">{t("rent.fuelEx")}</option>
          </select>

          <label className="flex min-h-11 items-center gap-2 rounded-xl border border-forest/15 px-2.5 text-[13px] font-semibold text-forest">
            <input type="checkbox" checked={instOnly} onChange={(e) => setInstOnly(e.target.checked)} className="h-4 w-4 accent-[#1B431E]" />
            <Wallet className="h-4 w-4 text-gold" /> {t("rent.installment")}
          </label>
        </div>

        <div className={`mt-2 ${showFilters ? "" : "hidden lg:block"}`}>
          <label htmlFor="maxp" className="flex items-center justify-between text-[12.5px] font-semibold text-forest">
            {t("rent.price")} <span className="rounded-md bg-secondary px-2 py-0.5">{inr(maxPrice)}</span>
          </label>
          <input id="maxp" type="range" min="200" max="2000" step="50" value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="h-11 w-full accent-[#F59E0B]" />
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-forest px-3 py-1.5 text-[12px] font-bold text-[#FDF6E3]">
          {list.length} {t("rent.results")}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-gold/20 px-3 py-1.5 text-[12px] font-bold text-[#7A4A05]">
          <Tractor className="h-3.5 w-3.5" /> {season === "kharif" ? "Kharif" : "Rabi"}: {seasonTypes.join(", ")}
        </span>
        {(district || type || instOnly || q) && (
          <button onClick={reset} className="flex items-center gap-1 rounded-full border border-forest/20 px-3 py-1.5 text-[12px] font-bold text-forest">
            <X className="h-3.5 w-3.5" /> {t("common.clear")}
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-forest/25 bg-white p-10 text-center">
          <Tractor className="mx-auto h-10 w-10 text-forest/30" />
          <p className="mt-2 text-[14px] font-semibold text-forest">{t("rent.noResults")}</p>
          <button onClick={reset} className="mt-3 min-h-11 rounded-xl bg-forest px-4 text-[13px] font-bold text-[#FDF6E3]">{t("common.clear")}</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => <MachineCard key={m.id} machine={m} />)}
        </div>
      )}
    </div>
  );
}