import { useI18n } from "@/lib/i18n";
import { inr } from "@/lib/format";

export default function EstimateBreakdown({ est, showDeposit = true }) {
  const { t } = useI18n();
  if (!est) return null;
  const rows = [
    { k: "book.rentAmt", v: est.base },
    { k: "book.opAmt", v: est.operator },
    { k: "book.fuelAmt", v: est.fuel },
    { k: "book.fee", v: est.fee },
  ];
  return (
    <div className="rounded-xl border border-forest/12 bg-white p-3">
      <p className="mb-1.5 text-[12px] font-extrabold uppercase tracking-wider text-forest/50">{t("book.estimate")}</p>
      <div className="space-y-1 text-[13px]">
        {rows.map((r) => (
          <div key={r.k} className="flex justify-between">
            <span className="text-forest/70">{t(r.k)}</span>
            <span className="font-semibold text-forest">{r.v === 0 ? "—" : inr(r.v)}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-forest/10 pt-1.5 text-[14px]">
          <span className="font-extrabold text-forest">{t("common.total")}</span>
          <span className="font-extrabold text-forest">{inr(est.rentTotal)}</span>
        </div>
        {showDeposit && (
          <div className="flex justify-between text-[12.5px] text-forest/65">
            <span>{t("book.deposit")}</span>
            <span className="font-semibold">{inr(est.deposit)}</span>
          </div>
        )}
      </div>
    </div>
  );
}