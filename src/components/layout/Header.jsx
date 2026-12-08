import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Accessibility, Activity, Bell, ChevronDown, ChevronRight, CirclePlus, CloudRain,
  Globe, House, Info, Landmark, LogIn, LogOut, MessageCircle, Moon, Search,
  ShieldCheck, ShoppingBasket, Sparkles, Sprout, Sun, Tractor, User, Users, Video, ClipboardList,
} from "lucide-react";
import Logo from "@/components/Logo";
import FarmerAvatar from "@/components/FarmerAvatar";
import { LANGS, useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { useAuth } from "@/lib/AuthContext";
import { useMachines } from "@/lib/useMachines";
import { MANDI_RATES, SCHEMES } from "@/lib/demoData";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const PRIMARY_NAV = [
  { to: "/", key: "nav.home", icon: House },
  { to: "/rent", key: "nav.rent", icon: Tractor },
  { to: "/ai", key: "nav.ai", icon: Sparkles },
  { to: "/bookings", key: "nav.bookings", icon: ClipboardList },
  { to: "/fasal-doctor", key: "nav.doctor", icon: Video },
  { to: "/kisan-bazaar", key: "nav.bazaar", icon: ShoppingBasket },
];

const MORE_NAV = [
  { to: "/model-performance", key: "ai.tab.performance", icon: Activity },
  { to: "/list-machine", key: "nav.list", icon: CirclePlus },
  { to: "/yojana", key: "nav.yojana", icon: Landmark },
  { to: "/mandi", key: "nav.mandi", icon: Sprout },
  { to: "/chaupal", key: "nav.chaupal", icon: Users },
  { to: "/mausam", key: "nav.weather", icon: CloudRain },
  { to: "/chat", key: "nav.chat", icon: MessageCircle },
  { to: "/about", key: "nav.about", icon: Info },
];

function LangSwitcher() {
  const { lang, setLang } = useI18n();
  return (
    <div className="flex items-center gap-0.5 rounded-full border border-white/20 bg-white/10 p-0.5" role="group" aria-label="Language">
      <Globe className="ml-1 hidden h-3 w-3 text-white/75 sm:block" aria-hidden="true" />
      {LANGS.map((l) => (
        <button
          key={l.code}
          onClick={() => setLang(l.code)}
          aria-pressed={lang === l.code}
          className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none transition ${
            lang === l.code ? "bg-gold text-forest" : "text-white/90 hover:bg-white/15"
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

export default function Header() {
  const { t } = useI18n();
  const { persona, role, setRole, notifications, markAllRead } = useApp();
  const { isAuthenticated, logout } = useAuth();
  const { machines } = useMachines();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [fontScale, setFontScale] = useState(16);
  const [theme, setTheme] = useState("light");
  const [reduceMotion, setReduceMotion] = useState(false);

  const unread = notifications.filter((n) => n.unread).length;
  const cleanPath = (p) => (p === "/" ? "/" : p.replace(/\/+$/, ""));
  const isActive = (to) => {
    const cur = cleanPath(pathname);
    const tgt = cleanPath(to);
    return tgt === "/" ? cur === "/" : cur === tgt || cur.startsWith(`${tgt}/`);
  };

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontScale}px`;
  }, [fontScale]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("high-contrast", theme === "contrast");
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);

  const q = query.trim().toLowerCase();
  const hits = q
    ? [
        ...machines.filter((m) => m.name.toLowerCase().includes(q) || m.type.toLowerCase().includes(q)).slice(0, 4).map((m) => ({ label: m.name, sub: `${m.districtName} • ${m.type}`, to: `/rent/${m.id}` })),
        ...SCHEMES.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 2).map((s) => ({ label: s.name, sub: "Sarkari Yojana", to: "/yojana" })),
        ...MANDI_RATES.filter((r) => r.crop.toLowerCase().includes(q)).slice(0, 2).map((r) => ({ label: r.crop, sub: `₹${r.local}/q`, to: "/mandi" })),
      ]
    : [];

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-gold focus:px-3 focus:py-1.5 focus:text-xs focus:font-bold focus:text-forest"
      >
        Skip to content
      </a>

      {/* Layer 1: Slim 32px utility bar */}
      <div className="flex min-h-[32px] items-center bg-gradient-to-r from-[#133316] via-[#1B431E] to-[#235327] px-3 py-1 text-[11px] leading-normal text-white/95 sm:px-5">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2">
          <span className="hidden truncate font-semibold tracking-wide lg:inline">
            Kisan Sangwari • Chhattisgarh's Farm Machinery Network
          </span>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center rounded border border-white/20 bg-white/10 leading-none">
              <button type="button" onClick={() => setFontScale(14)} className="px-1.5 py-1 hover:bg-white/15" aria-label="Decrease text size">A-</button>
              <button type="button" onClick={() => setFontScale(16)} className="border-x border-white/15 px-1.5 py-1 font-bold hover:bg-white/15" aria-label="Default text size">A</button>
              <button type="button" onClick={() => setFontScale(18)} className="px-1.5 py-1 hover:bg-white/15" aria-label="Increase text size">A+</button>
            </div>

            <LangSwitcher />

            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="hidden items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 leading-none hover:bg-white/15 sm:inline-flex">
                  <Accessibility className="h-3.5 w-3.5" /> <span className="hidden md:inline">Accessibility</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 space-y-2 p-3 text-xs">
                <p className="font-bold text-forest">Accessibility</p>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>High contrast</span>
                  <input type="checkbox" checked={theme === "contrast"} onChange={(e) => setTheme(e.target.checked ? "contrast" : "light")} />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Reduce motion</span>
                  <input type="checkbox" checked={reduceMotion} onChange={(e) => setReduceMotion(e.target.checked)} />
                </label>
              </PopoverContent>
            </Popover>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="hidden items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 leading-none hover:bg-white/15 sm:inline-flex" aria-label="Theme">
                  {theme === "dark" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                  <span className="hidden md:inline">Theme</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36 text-xs">
                <DropdownMenuItem onClick={() => setTheme("light")}>Light</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme("dark")}>Dark</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme("contrast")}>High Contrast</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Layer 2: Single 64px main bar (Logo + Inline Nav + Actions) */}
      <div className="flex h-16 items-center border-b border-forest/10 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-3 sm:px-5">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span className="sm:hidden">
              <Logo showText={false} size={32} />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo size={34} />
            </span>
          </Link>

          {/* Inline Desktop Navigation */}
          <nav aria-label="Main" className="mx-auto hidden items-center gap-1 md:flex">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`nav-lift flex shrink-0 items-center gap-2 rounded-lg border-b-2 px-2.5 py-2 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                    active
                      ? "border-gold bg-forest/[0.08] font-bold text-forest"
                      : "border-transparent font-medium text-forest/70 hover:bg-secondary/60 hover:text-forest"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{t(item.key)}</span>
                  {item.to === "/bookings" && persona.pendingPlans > 0 && (
                    <span className="rounded-full bg-gold px-1.5 text-[10px] font-bold text-forest">
                      {persona.pendingPlans}
                    </span>
                  )}
                </Link>
              );
            })}

            {/* More dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={`nav-lift flex shrink-0 items-center gap-1 rounded-lg border-b-2 px-2.5 py-2 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                    MORE_NAV.some((item) => isActive(item.to))
                      ? "border-gold bg-forest/[0.08] font-bold text-forest"
                      : "border-transparent font-medium text-forest/70 hover:bg-secondary/60 hover:text-forest"
                  }`}
                >
                  {t("nav.more")} <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {MORE_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.to);
                  return (
                    <DropdownMenuItem key={item.to} asChild>
                      <Link
                        to={item.to}
                        className={`flex items-center gap-2 text-[13px] ${
                          active ? "bg-forest/[0.08] font-bold text-forest" : "font-semibold text-forest/85"
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px] text-forest/75" />
                        <span>{t(item.key)}</span>
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  aria-label={t("common.search")}
                  className="grid h-9 w-9 place-items-center rounded-full border border-forest/15 bg-secondary text-forest hover:bg-white"
                >
                  <Search className="h-[18px] w-[18px]" />
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogTitle className="font-display text-lg text-forest">{t("common.search")}</DialogTitle>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search tractors, schemes, mandi rates…"
                  className="min-h-11 w-full rounded-xl border border-forest/20 px-3 text-sm"
                  autoFocus
                />
                <div className="max-h-60 space-y-1.5 overflow-y-auto">
                  {hits.map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => { setSearchOpen(false); navigate({ to: h.to }); }}
                      className="flex w-full items-center justify-between rounded-xl bg-secondary/70 px-3 py-2 text-left hover:bg-secondary"
                    >
                      <span className="text-xs font-bold text-forest">{h.label}</span>
                      <span className="text-[11px] text-forest/60">{h.sub}</span>
                    </button>
                  ))}
                  {q && hits.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">No matches found.</p>}
                </div>
              </DialogContent>
            </Dialog>

            <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) markAllRead(); }}>
              <PopoverTrigger asChild>
                <button
                  aria-label={t("common.notifications")}
                  className="relative grid h-9 w-9 place-items-center rounded-full border border-forest/15 bg-secondary text-forest hover:bg-white"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bastar px-1 text-[10px] font-bold text-white">
                      {unread}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[300px] p-0">
                <div className="border-b border-border px-4 py-3 text-sm font-bold text-forest">{t("notif.title")}</div>
                <div className="max-h-[300px] overflow-y-auto">
                  {notifications.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground">{t("notif.empty")}</p>}
                  {notifications.map((n) => (
                    <div key={n.id} className="flex gap-2.5 border-b border-border/60 px-4 py-3 last:border-0">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.type === "notice" ? "bg-bastar" : "bg-gold"}`} />
                      <div>
                        <p className="text-[13px] font-semibold leading-snug text-forest">{n.title}</p>
                        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{n.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {!isAuthenticated ? (
              <Link
                to="/login"
                className="hover-lift inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-forest px-3 text-xs font-extrabold text-forest hover:bg-forest hover:text-[#FDF6E3]"
              >
                <LogIn className="h-3.5 w-3.5" /> Login
              </Link>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex h-9 items-center gap-1.5 rounded-full border border-forest/15 bg-secondary pl-1 pr-1 sm:pr-2.5 hover:bg-white">
                    <FarmerAvatar className="h-7 w-7" name={persona.name} />
                    <span className="hidden text-left lg:block">
                      <span className="block text-[12px] font-bold leading-tight text-forest">{persona.name.split(" ")[0]}</span>
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="flex items-center gap-2 text-forest">
                    <ShieldCheck className="h-4 w-4 text-forest" />
                    {t("profile.kyc")}: {t("profile.kycVerified")}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setRole(role === "farmer" ? "owner" : "farmer")}>
                    <User className="mr-2 h-4 w-4" />
                    {role === "farmer" ? t("common.ownerMode") : t("common.farmerMode")}
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/profile">{t("profile.title")}<ChevronRight className="ml-auto h-4 w-4" /></Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/bookings">{t("nav.bookings")}<ChevronRight className="ml-auto h-4 w-4" /></Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={logout} className="text-[#DC2626]">
                    <LogOut className="mr-2 h-4 w-4" /> Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
