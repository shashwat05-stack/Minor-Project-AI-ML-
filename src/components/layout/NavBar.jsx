import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  House, Tractor, CirclePlus, ClipboardList, Landmark, Sprout, Users, Video,
  ShoppingBasket, CloudRain, MessageCircle, Menu, X, Info, Sparkles, Activity, Scale,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";

export const NAV = [
  { to: "/", key: "nav.home", icon: House },
  { to: "/rent", key: "nav.rent", icon: Tractor },
  { to: "/ai", key: "nav.ai", icon: Sparkles },
  { to: "/model-performance", key: "ai.tab.performance", icon: Activity },
  { to: "/explainability", key: "nav.explain", icon: Scale },
  { to: "/bookings", key: "nav.bookings", icon: ClipboardList },
  { to: "/kisan-bazaar", key: "nav.bazaar", icon: ShoppingBasket },
  { to: "/fasal-doctor", key: "nav.doctor", icon: Video },
  { to: "/list-machine", key: "nav.list", icon: CirclePlus },
  { to: "/yojana", key: "nav.yojana", icon: Landmark },
  { to: "/mandi", key: "nav.mandi", icon: Sprout },
  { to: "/chaupal", key: "nav.chaupal", icon: Users },
  { to: "/mausam", key: "nav.weather", icon: CloudRain },
  { to: "/chat", key: "nav.chat", icon: MessageCircle },
  { to: "/about", key: "nav.about", icon: Info },
];

const MOBILE = ["/", "/rent", "/ai", "/bookings"];

export default function NavBar() {
  const { t } = useI18n();
  const { persona } = useApp();
  const [more, setMore] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const cleanPath = (p) => (p === "/" ? "/" : p.replace(/\/+$/, ""));
  const isActive = (to) => {
    const cur = cleanPath(pathname);
    const tgt = cleanPath(to);
    return tgt === "/" ? cur === "/" : cur === tgt || cur.startsWith(`${tgt}/`);
  };

  return (
    <>
      <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-40 border-t border-forest/15 bg-white/98 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {NAV.filter((n) => MOBILE.includes(n.to)).map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <Link key={item.to} to={item.to} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-forest" : "text-forest/60"}`}>
                <span className={`relative grid h-7 w-11 place-items-center rounded-full ${active ? "bg-gold/25" : ""}`}>
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  {item.to === "/bookings" && persona.pendingPlans > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 rounded-full bg-gold px-1 text-[9px] font-bold text-forest">
                      {persona.pendingPlans}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate px-0.5">{t(item.key).split(" ")[0]}</span>
              </Link>
            );
          })}
          <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-forest/60">
            <span className="grid h-7 w-11 place-items-center rounded-full"><Menu className="h-[18px] w-[18px]" /></span>
            {t("nav.more")}
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={t("nav.more")}>
          <button className="absolute inset-0 bg-forest/50" onClick={() => setMore(false)} aria-label={t("common.close")} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-8 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl text-forest">{t("nav.more")}</h2>
              <button onClick={() => setMore(false)} className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-forest" aria-label={t("common.close")}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMore(false)}
                    className="flex items-center gap-2 rounded-xl border border-forest/12 bg-secondary/50 px-3 py-2.5 text-[13px] font-bold text-forest"
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0 text-forest" />
                    <span className="truncate">{t(item.key)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
