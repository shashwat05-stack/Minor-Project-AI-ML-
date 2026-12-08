import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import Header from "./Header";
import NavBar from "./NavBar";
import SloganTicker from "./SloganTicker";
import VoiceWidget from "./VoiceWidget";
import Logo from "@/components/Logo";
import { useI18n } from "@/lib/i18n";

export default function AppLayout() {
  const { t, setLang } = useI18n();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/login") {
    return (
      <div className="min-h-screen bg-background">
        <Outlet />
        <VoiceWidget />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-background">
      <Header />
      <SloganTicker />
      <NavBar />

      <main id="main-content" className="flex-1 pb-24 md:pb-0">
        <Outlet />
      </main>

      <footer className="border-t border-forest/12 bg-white text-forest/80">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-10 text-[13px] sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div>
            <Logo size={36} />
            <p className="mt-2 leading-relaxed text-muted-foreground">
              Independent civic-tech farm machinery rental &amp; rural advisory platform for Chhattisgarh.
            </p>
            <p className="mt-2 font-semibold text-forest">Helpline: 1800-123-456 (Demo)</p>
          </div>
          <div>
            <p className="mb-2 font-extrabold uppercase tracking-wider text-forest/60">Services</p>
            <ul className="space-y-1.5">
              <li><Link to="/rent" className="hover:underline">{t("nav.rent")}</Link></li>
              <li><Link to="/list-machine" className="hover:underline">{t("nav.list")}</Link></li>
              <li><Link to="/kisan-bazaar" className="hover:underline">{t("nav.bazaar")}</Link></li>
              <li><Link to="/fasal-doctor" className="hover:underline">{t("nav.doctor")}</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-2 font-extrabold uppercase tracking-wider text-forest/60">Help &amp; Legal</p>
            <ul className="space-y-1.5">
              <li><Link to="/about" className="hover:underline">About &amp; Architecture</Link></li>
              <li><Link to="/credits" className="hover:underline">Image credits</Link></li>
              <li><Link to="/explainability" className="hover:underline">AI Fairness &amp; Guide</Link></li>
              <li><Link to="/chat" className="hover:underline">{t("nav.chat")}</Link></li>
              <li><Link to="/login" className="hover:underline">Privacy &amp; KYC Policy</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-2 font-extrabold uppercase tracking-wider text-forest/60">Languages</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setLang("en")} className="rounded-lg border border-forest/15 px-2.5 py-1 font-bold hover:bg-secondary">EN</button>
              <button type="button" onClick={() => setLang("hi")} className="rounded-lg border border-forest/15 px-2.5 py-1 font-bold hover:bg-secondary">हिंदी</button>
              <button type="button" onClick={() => setLang("cg")} className="rounded-lg border border-forest/15 px-2.5 py-1 font-bold hover:bg-secondary">छत्तीसगढ़ी</button>
            </div>
            <p className="mt-3 text-[12px] text-muted-foreground">
              {t("common.sample")}
            </p>
          </div>
        </div>
        <div className="border-t border-forest/10 px-4 py-3 text-center text-[12px] text-muted-foreground space-y-1">
          <p>© 2026 Kisan Sangwari • Independent civic-tech project, not affiliated with any government body.</p>
          <p>Brand names belong to their owners; this is an independent demo, not endorsed by any brand.</p>
        </div>
      </footer>

      <VoiceWidget />
    </div>
  );
}
