import { useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { mlApi } from "@/lib/api";

export default function TrustScoreBadgeCard({ persona, installmentAmount = 3500, season = "Kharif" }) {
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!persona) return;
    let cancelled = false;
    setLoading(true);
    const derivedRatio = persona.overdue > 0 ? 0.62 : Math.min(0.98, (persona.trust || 78) / 100);
    const derivedCompleted = persona.trust >= 85 ? 8 : persona.trust >= 70 ? 5 : 2;
    mlApi
      .scoreTrust({
        on_time_payment_ratio: Number(derivedRatio.toFixed(2)),
        completed_bookings: derivedCompleted,
        farmer_rating: Number(Math.min(5.0, 3.6 + (persona.trust || 75) / 80).toFixed(1)),
        land_size_acres: Number(persona.land || 4),
        season,
        installment_amount_inr: Math.max(1000, Number(installmentAmount) || 3500),
        pending_plans: Number(persona.pendingPlans || 0),
        past_overdue_count: Number(persona.overdue || 0),
      })
      .then((data) => {
        if (!cancelled) setRes(data);
      })
      .catch(() => {
        if (!cancelled) setRes(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [persona, installmentAmount, season]);

  if (loading && !res) {
    return (
      <div className="rounded-xl border border-forest/15 bg-secondary/40 p-3 text-[12px] text-forest/70">
        Computing advisory Trust Score (Synthetic SHAP signal)…
      </div>
    );
  }
  if (!res) return null;

  return (
    <div className="rounded-xl border border-forest/15 bg-secondary/45 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {res.hard_rule_blocked ? (
            <ShieldAlert className="h-4 w-4 text-[#991B1B]" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-forest" />
          )}
          <span className="text-[12.5px] font-extrabold text-forest">
            Advisory Trust Score: {res.trust_score}/100 ({res.risk_band})
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-gold/25 px-2 py-0.5 text-[10px] font-extrabold text-[#7A4A05]">
          <Sparkles className="h-3 w-3" /> SYNTHETIC • SUPPORT ONLY
        </span>
      </div>

      <p className="mt-1 text-[11.5px] text-forest/80">{res.hard_rule_message}</p>

      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {(res.top_reasons || []).map((r) => (
          <div key={r.feature} className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-forest/10">
            <span className={`font-bold ${r.direction === "helps" ? "text-[#166534]" : "text-[#991B1B]"}`}>
              {r.direction === "helps" ? "▲ Helps" : "▼ Caution"} • {r.label}
            </span>
            <p className="text-forest/70">{r.explanation}</p>
          </div>
        ))}
      </div>

      <p className="mt-2 text-[10.5px] text-forest/60">
        {res.disclaimer} Suggested down-payment guide: {res.recommended_down_percent}%.
      </p>
    </div>
  );
}
