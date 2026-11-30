import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Cpu, Database, Globe, Layers, ShieldCheck, Sprout } from "lucide-react";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: "About & Architecture — Kisan Sangwari" }] }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:px-6">
      <Link to="/" className="inline-flex items-center gap-1.5 text-[14px] font-bold text-forest hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to Home
      </Link>

      <header>
        <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-bastar">System Architecture</p>
        <h1 className="mt-1 font-display text-[36px] leading-tight text-forest sm:text-[44px]">
          About Kisan Sangwari
        </h1>
        <p className="mt-2 max-w-2xl text-[16px] text-muted-foreground">
          An independent civic-tech farm machinery rental network, harvest-linked installment engine, and multilingual agricultural advisory portal for Chhattisgarh.
        </p>
      </header>

      {/* Architecture Diagram */}
      <div className="rounded-2xl border border-forest/15 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-[20px] font-bold text-forest">
          <Layers className="h-5 w-5 text-gold" /> Platform Architecture
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            { icon: Globe, title: "Frontend (React 19 + Vite)", body: "TanStack Start SSR, Tailwind CSS, D3-geo (Chhattisgarh 33-district SVG map), Web Speech API voice co-pilot, and 3-language i18n (EN | हिंदी | छत्तीसगढ़ी)." },
            { icon: Cpu, title: "Edge Worker & AI Proxy", body: "Cloudflare Workers server functions handle Fasal Doctor AI diagnosis with a seeded offline fallback when no API key is configured." },
            { icon: Database, title: "Local Demo Store & Trust", body: "Browser-local persistence for bookings, 3-plan installment cap, masked KYC state, and printed PDF/QR receipts." },
          ].map((box) => {
            const Icon = box.icon;
            return (
              <div key={box.title} className="rounded-xl border border-forest/10 bg-secondary/50 p-4">
                <Icon className="h-5 w-5 text-forest" />
                <p className="mt-2 text-[15px] font-bold text-forest">{box.title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-forest/75">{box.body}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* AI & Roadmap */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-forest/15 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-[20px] font-bold text-forest">
            <Sprout className="h-5 w-5 text-teal-700" /> AI Usage &amp; Safety
          </h2>
          <ul className="mt-3 space-y-2 text-[14px] text-forest/80">
            <li>• Fasal Doctor AI provides crop disease triage with organic + registered chemical options.</li>
            <li>• Voice Co-Pilot maps Chhattisgarhi &amp; Hindi intent keywords to routes and filters.</li>
            <li>• All AI outputs include KVK verification disclaimers and never auto-submit payments.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-forest/15 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-[20px] font-bold text-forest">
            <ShieldCheck className="h-5 w-5 text-gold" /> Roadmap
          </h2>
          <ul className="mt-3 space-y-2 text-[14px] text-forest/80">
            <li>• Phase 1: DigiLocker / UIDAI &amp; Vahan RC verification adapter.</li>
            <li>• Phase 2: Live UPI Autopay &amp; cooperative society settlement.</li>
            <li>• Phase 3: Real-time IMD block-level weather &amp; IoT tractor telematics.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
