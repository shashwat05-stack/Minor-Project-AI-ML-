import { SLOGANS } from "@/lib/demoData";
import { useI18n } from "@/lib/i18n";
import { Wheat } from "lucide-react";

export default function SloganTicker() {
  const { lang } = useI18n();
  const list = SLOGANS[lang] || SLOGANS.en;
  const strip = [...list, ...list];

  return (
    <div className="marquee-wrap relative flex h-[26px] items-center overflow-hidden border-b border-gold/25 bg-[#153718] text-[13px] text-[#FBD98E]">
      <div className="marquee-track flex items-center" style={{ animationDuration: "40s" }} aria-label="Slogans">
        {strip.map((s, i) => (
          <span key={i} className="flex items-center gap-2 px-5 font-medium tracking-wide">
            <Wheat className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
            {s}
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#153718] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#153718] to-transparent" />
    </div>
  );
}
