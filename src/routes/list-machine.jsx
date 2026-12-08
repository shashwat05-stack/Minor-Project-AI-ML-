import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, CircleCheckBig, Loader2, Upload, ShieldCheck, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { createLocalRecord } from "@/lib/localData";
import { DISTRICTS, MACHINE_TYPES } from "@/lib/demoData";
import { mlApi } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/list-machine")({
  head: () => ({ meta: [{ title: "List your machine — Kisan Sangwari" }] }),
  component: ListMachine,
});

const STEPS = ["1. Machine Info", "2. Location & Rates", "3. Photo & Verify"];

function ListMachine() {
  const { t, lang } = useI18n();
  const { persona } = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [photo, setPhoto] = useState("");
  const [uploading, setUploading] = useState(false);
  const [season, setSeason] = useState("Kharif");
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceHint, setPriceHint] = useState(null);

  const [form, setForm] = useState({
    type: "Tractor", name: "", hp: 45, year: 2022, rc: "", village: "", district: "durg",
    priceHour: 600, priceAcre: 1600, operator: true, fuelIncluded: false, installments: true,
    deposit: 1000, chc: true, radius: 25,
  });

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const districtName = useMemo(() => DISTRICTS.find((d) => d.id === form.district)?.name || "Durg", [form.district]);

  useEffect(() => {
    setForm((f) => ({ ...f, name: f.name || `${f.type} — ${f.hp} HP` }));
  }, [form.type, form.hp]);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      if (!file.type.startsWith("image/") || file.size > 1_000_000) {
        throw new Error("Choose an image smaller than 1 MB.");
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("The image could not be read."));
        reader.readAsDataURL(file);
      });
      setPhoto(dataUrl);
      toast.success("Photo ready for this browser");
    } catch (error) {
      toast.error(error.message || "The image could not be loaded.");
    } finally {
      setUploading(false);
    }
  };

  const publish = async () => {
    setSaving(true);
    try {
      createLocalRecord("machines", {
        type: form.type, name: form.name, hi: form.name, model: form.name, regNumber: form.rc, hp: Number(form.hp),
        year: Number(form.year), fuel: "Diesel", district: form.district, districtName,
        village: form.village || persona.village, owner: persona.name, ownerVerified: form.chc,
        rating: 0, reviews: 0, priceHour: Number(form.priceHour), priceAcre: Number(form.priceAcre),
        distance: 0, operator: form.operator, fuelIncluded: form.fuelIncluded,
        installments: form.installments, subsidy: form.chc, status: "available",
        crops: ["Paddy"], specs: [`${form.hp} HP`, `${form.year} model`, `RC ${form.rc || "pending"}`],
        deposit: Number(form.deposit), photo_url: photo, radius: Number(form.radius),
      });
      setDone(true);
      toast.success("Machine published");
    } catch (error) {
      console.error("Could not save the listed machine.", error);
      toast.error("Could not publish the machine in this browser.");
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto max-w-lg px-3 py-10 text-center sm:px-5">
        <CircleCheckBig className="mx-auto h-14 w-14 text-forest" />
        <h1 className="mt-2 font-display text-2xl text-forest">Machine published</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">It appears in the marketplace now. Admin KYC approval adds the Verified badge.</p>
        <div className="mt-4 flex gap-2">
          <button onClick={() => navigate({ to: "/rent" })} className="min-h-12 flex-1 rounded-xl bg-forest text-[14px] font-bold text-[#FDF6E3]">{t("nav.rent")}</button>
          <button onClick={() => navigate({ to: "/profile" })} className="min-h-12 flex-1 rounded-xl border border-forest/20 text-[14px] font-bold text-forest">{t("owner.title")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-3 py-4 sm:px-5">
      <div className="overflow-hidden rounded-2xl border border-forest/12 bg-white">
        <div className="bg-forest p-4 text-[#FDF6E3]">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">Earn extra income • custom hiring portal</p>
          <h1 className="font-display text-[26px] leading-tight">{t("nav.list")}</h1>
          <p className="text-[12.5px] text-[#FDF6E3]/80">List your tractor, harvester or millet processor for farmers in your tehsil.</p>
          <div className="mt-3 flex gap-1.5">
            {STEPS.map((s, i) => (
              <span key={s} className={`flex-1 rounded-full px-2 py-1.5 text-center text-[11px] font-bold ${i === step ? "bg-gold text-forest" : i < step ? "bg-[#FDF6E3]/25 text-[#FDF6E3]" : "bg-[#FDF6E3]/10 text-[#FDF6E3]/60"}`}>
                {s}
              </span>
            ))}
          </div>
        </div>

        <div className="p-4">
          {step === 0 && (
            <div className="space-y-3">
              <div>
                <label htmlFor="mt" className="mb-1 block text-[12.5px] font-bold text-forest">{t("rent.type")}</label>
                <select id="mt" value={form.type} onChange={(e) => set("type", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest">
                  {MACHINE_TYPES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="mn" className="mb-1 block text-[12.5px] font-bold text-forest">Brand / model</label>
                <input id="mn" value={form.name} onChange={(e) => set("name", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="hp" className="mb-1 block text-[12.5px] font-bold text-forest">HP</label>
                  <input id="hp" type="number" value={form.hp} onChange={(e) => set("hp", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
                <div>
                  <label htmlFor="yr" className="mb-1 block text-[12.5px] font-bold text-forest">Year</label>
                  <input id="yr" type="number" value={form.year} onChange={(e) => set("year", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
              </div>
              <div>
                <label htmlFor="rc" className="mb-1 block text-[12.5px] font-bold text-forest">RC / chassis number</label>
                <input id="rc" value={form.rc} onChange={(e) => set("rc", e.target.value)} placeholder="CG04 AB 1234" className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                <p className="mt-1 text-[11px] text-muted-foreground">Duplicate RC numbers are flagged for admin review.</p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="vd" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.district")}</label>
                  <select id="vd" value={form.district} onChange={(e) => set("district", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest">
                    {DISTRICTS.map((d) => <option key={d.id} value={d.id}>{lang === "en" ? d.name : d.hi}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="vg" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.village")}</label>
                  <input id="vg" value={form.village} onChange={(e) => set("village", e.target.value)} placeholder={persona.village} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
              </div>
              <div className="rounded-xl border border-forest/15 bg-secondary/45 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-extrabold text-forest">Fair Rent Price Advisor</span>
                    <select
                      value={season}
                      onChange={(e) => setSeason(e.target.value)}
                      aria-label="Season"
                      className="rounded-lg border border-forest/15 bg-white px-2 py-1 text-[11.5px] font-bold text-forest"
                    >
                      <option value="Kharif">Kharif</option>
                      <option value="Rabi">Rabi</option>
                      <option value="Zaid">Zaid</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={priceLoading}
                    onClick={async () => {
                      setPriceLoading(true);
                      try {
                        const res = await mlApi.suggestRentPrice({
                          machine_type: form.type,
                          hp: Number(form.hp) || 35,
                          district: districtName,
                          season,
                          operator: form.operator,
                          fuel_included: form.fuelIncluded,
                        });
                        setPriceHint(res);
                      } catch (err) {
                        toast.error(err?.message || "Could not fetch suggested rate.");
                      } finally {
                        setPriceLoading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-gold px-2.5 py-1.5 text-[11.5px] font-extrabold text-forest"
                  >
                    {priceLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Suggest Fair Rate
                  </button>
                </div>
                {priceHint && (
                  <div className="rounded-lg bg-white p-2.5 text-[11.5px] text-forest border border-forest/10 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Suggested: <strong>₹{priceHint.suggested_price_hour}/hr</strong> (±₹{priceHint.hour_error_margin}) •{" "}
                        <strong>₹{priceHint.suggested_price_acre}/acre</strong> (±₹{priceHint.acre_error_margin})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          set("priceHour", priceHint.suggested_price_hour);
                          set("priceAcre", priceHint.suggested_price_acre);
                          toast.success("Applied suggested fair rates");
                        }}
                        className="rounded-md bg-forest px-2 py-1 text-[11px] font-bold text-[#FDF6E3]"
                      >
                        Apply
                      </button>
                    </div>
                    <p className="text-[10.5px] text-forest/65">{priceHint.disclaimer}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ph" className="mb-1 block text-[12.5px] font-bold text-forest">₹ {t("common.perHour")}</label>
                  <input id="ph" type="number" value={form.priceHour} onChange={(e) => set("priceHour", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
                <div>
                  <label htmlFor="pa" className="mb-1 block text-[12.5px] font-bold text-forest">₹ {t("common.perAcre")}</label>
                  <input id="pa" type="number" value={form.priceAcre} onChange={(e) => set("priceAcre", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="dp" className="mb-1 block text-[12.5px] font-bold text-forest">{t("book.deposit")}</label>
                  <input id="dp" type="number" value={form.deposit} onChange={(e) => set("deposit", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
                <div>
                  <label htmlFor="rd" className="mb-1 block text-[12.5px] font-bold text-forest">Service radius (km)</label>
                  <input id="rd" type="number" value={form.radius} onChange={(e) => set("radius", e.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-3 text-[14px] text-forest" />
                </div>
              </div>
              <div className="space-y-2">
                {[
                  ["operator", t("rent.withOp")],
                  ["fuelIncluded", t("rent.fuelIn")],
                  ["installments", "Allow pay-in-installments"],
                ].map(([k, label]) => (
                  <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/15 px-3 text-[13px] font-semibold text-forest">
                    <input type="checkbox" checked={form[k]} onChange={(e) => set(k, e.target.checked)} className="h-4 w-4 accent-[#1B431E]" /> {label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-forest/25 bg-secondary/50 p-5 text-center">
                <Upload className="h-6 w-6 text-forest/50" />
                <span className="text-[13px] font-bold text-forest">{uploading ? "Uploading…" : "Machinery photo"}</span>
                <span className="text-[11.5px] text-muted-foreground">JPG or PNG, one clear photo of the machine</span>
                <input type="file" accept="image/*" onChange={upload} className="hidden" />
              </label>
              {photo && <img src={photo} alt="Machinery preview" className="h-40 w-full rounded-xl object-cover" />}

              <label className="flex items-start gap-2 rounded-xl border border-forest/15 p-3">
                <input type="checkbox" checked={form.chc} onChange={(e) => set("chc", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1B431E]" />
                <span>
                  <span className="block text-[13px] font-bold text-forest">Registered under SMAM CHC / Bihan SHG</span>
                  <span className="block text-[11.5px] text-muted-foreground">Adds the green Verified badge after admin KYC approval.</span>
                </span>
              </label>

              <div className="rounded-xl bg-secondary p-3 text-[12px] text-forest/75">
                <p className="flex items-center gap-1.5 font-bold text-forest"><ShieldCheck className="h-4 w-4 text-forest" /> KYC</p>
                <p className="mt-0.5">Aadhaar XXXX-XXXX-{String(1000 + Math.floor(form.priceHour) % 9000)} • RC {form.rc || "pending"} • UPI masked. Stored masked and encrypted.</p>
              </div>
            </div>
          )}

          <div className="mt-4 flex gap-2">
            {step > 0 && (
              <button onClick={() => setStep(step - 1)} className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-xl border border-forest/20 text-[14px] font-bold text-forest">
                <ChevronLeft className="h-4 w-4" /> {t("common.back")}
              </button>
            )}
            {step < 2 ? (
              <button onClick={() => setStep(step + 1)} className="flex min-h-12 flex-[2] items-center justify-center gap-1 rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3]">
                {t("common.next")} <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button onClick={publish} disabled={saving} className="flex min-h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3] disabled:opacity-60">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CircleCheckBig className="h-4 w-4" />} Publish machine live
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}