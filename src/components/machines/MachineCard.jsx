import { Link } from "@tanstack/react-router";
import { MapPin, Star, ShieldCheck, Wallet, Leaf } from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import { resolveImage } from "@/lib/imageManifest";
import { useI18n } from "@/lib/i18n";
import { inr } from "@/lib/format";

export default function MachineCard({ machine, compact = false }) {
  const { t, lang } = useI18n();
  const title = lang === "cg" ? (machine.cg || machine.hi || machine.name) : lang === "hi" ? (machine.hi || machine.name) : machine.name;
  const resolved = machine.imageId ? resolveImage(machine.imageId, lang) : { src: machine.photo_url || machine.image || null, alt: title };
  const imgSrc = machine.photo_url || resolved.src;
  const imgAlt = resolved.alt || title;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-forest/12 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-md">
      <div className="relative">
        <div className="img-zoom">
          <SmartImage
            imageId={machine.imageId}
            src={imgSrc}
            alt={imgAlt}
            itemTitle={title}
            category={machine.type}
            fallbackLabel={machine.type}
            className={compact ? "aspect-[4/3] w-full" : "aspect-[4/3] w-full"}
          />
        </div>
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {machine.ownerVerified && (
            <span className="flex items-center gap-1 rounded-full bg-forest px-2 py-1 text-[10px] font-bold text-[#FDF6E3] shadow">
              <ShieldCheck className="h-3 w-3" /> {t("common.verified")}
            </span>
          )}
          {machine.subsidy && (
            <span className="flex items-center gap-1 rounded-full bg-gold px-2 py-1 text-[10px] font-bold text-forest shadow">
              <Leaf className="h-3 w-3" /> SMAM
            </span>
          )}
        </div>
        <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-forest shadow-sm">
          {machine.type}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-center justify-between text-[11px] font-semibold text-forest/60">
          <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{machine.districtName} • {machine.village}</span>
          <span className="flex items-center gap-1 text-forest"><Star className="h-3 w-3 fill-gold text-gold" />{machine.rating}</span>
        </div>

        <h3 className="line-clamp-2 min-h-[2.5rem] text-[15px] font-bold leading-snug text-forest">{title}</h3>
        <p className="line-clamp-1 text-[12px] text-muted-foreground">{machine.owner}</p>

        {/* Footer pinned with uniform reserved slot height so price + Rent Now align on every card */}
        <div className="mt-auto space-y-1.5 pt-2">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[17px] font-extrabold leading-none text-forest">
                {inr(machine.priceAcre)}<span className="text-[11px] font-semibold text-forest/60">{t("common.perAcre")}</span>
              </p>
              <p className="text-[11px] font-medium text-forest/60">
                {inr(machine.priceHour)}{t("common.perHour")} • {machine.rateType || "sample rate"}
              </p>
            </div>
            <Link
              to="/rent/$machineId"
              params={{ machineId: String(machine.id) }}
              className="hover-lift min-h-10 rounded-xl bg-forest px-3 py-2 text-[13px] font-bold text-[#FDF6E3] transition hover:bg-forest-mid"
            >
              {t("common.bookNow")}
            </Link>
          </div>

          <div className="min-h-7 flex items-center">
            {machine.installments ? (
              <p className="flex w-full items-center gap-1 rounded-lg bg-gold/15 px-2 py-1 text-[11px] font-bold text-[#7A4A05]">
                <Wallet className="h-3 w-3 shrink-0" /> {t("rent.installment")}
              </p>
            ) : (
              <p className="flex w-full items-center rounded-lg bg-secondary/50 px-2 py-1 text-[11px] font-medium text-forest/60">
                Pay on booking / UPI
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
