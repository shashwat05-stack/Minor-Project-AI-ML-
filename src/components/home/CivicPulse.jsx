import { Link } from "@tanstack/react-router";
import { Landmark, Sprout, Users, Video, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { CHAUPAL_SEED, MANDI_RATES, SCHEMES } from "@/lib/demoData";
import { inr } from "@/lib/format";

export default function CivicPulse() {
  const { t } = useI18n();
  const topRate = MANDI_RATES[0];

  const cards = [
    {
      to: "/yojana",
      icon: Landmark,
      value: String(SCHEMES.length),
      title: t("yojana.title"),
      sub: `${SCHEMES.length} live schemes`,
      topBorder: "border-t-[#1B431E]",
      chip: "bg-[#E8F5E9] text-[#1B431E]",
    },
    {
      to: "/mandi",
      icon: Sprout,
      value: inr(topRate.local),
      title: t("mandi.title"),
      sub: `${topRate.crop} / ${t("mandi.q")}`,
      topBorder: "border-t-[#F59E0B]",
      chip: "bg-[#FEF3C7] text-[#92400E]",
    },
    {
      to: "/chaupal",
      icon: Users,
      value: String(CHAUPAL_SEED.length),
      title: t("chaupal.title"),
      sub: "Active village alerts",
      topBorder: "border-t-[#DC2626]",
      chip: "bg-[#FEE2E2] text-[#991B1B]",
    },
    {
      to: "/fasal-doctor",
      icon: Video,
      value: "AI",
      title: "Fasal Doctor AI · Snap & diagnose",
      sub: t("doctor.live"),
      topBorder: "border-t-[#0D9488]",
      chip: "bg-[#CCFBF1] text-[#0F766E]",
    },
  ];

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-forest/65">
            Live Rural Civic Pulse
          </p>
        </div>
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-forest/65">
          <span className="h-2 w-2 rounded-full bg-bastar" /> Updated 2h ago
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.to}
              to={c.to}
              className={`hover-lift group flex flex-col justify-between rounded-[12px] border border-forest/15 border-t-4 bg-white p-5 shadow-sm ${c.topBorder}`}
            >
              <div className="flex items-center justify-between">
                <span className={`grid h-10 w-10 place-items-center rounded-xl ${c.chip}`}>
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-forest/45 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <p className="text-[28px] font-extrabold leading-none text-forest">{c.value}</p>
                <p className="mt-1.5 text-[15px] font-bold leading-snug text-forest">{c.title}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{c.sub}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
