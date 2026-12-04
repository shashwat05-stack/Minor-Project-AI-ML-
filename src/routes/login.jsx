import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Phone, ShieldCheck, Mic, ArrowRight, UserCheck, CheckCircle2 } from "lucide-react";
import Logo from "@/components/Logo";
import SloganTicker from "@/components/layout/SloganTicker";
import { useAuth } from "@/lib/AuthContext";
import { LANGS, useI18n } from "@/lib/i18n";
import { DISTRICTS } from "@/lib/demoData";
import { speak } from "@/lib/speech";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Login & KYC — Kisan Sangwari" }] }),
  component: LoginRoute,
});

function LoginRoute() {
  const { login, logout } = useAuth();
  const { lang, setLang } = useI18n();
  const navigate = useNavigate();

  const [step, setStep] = useState("phone"); // "phone" | "otp" | "profile" | "kyc"
  const [phone, setPhone] = useState("9876543210");
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [role, setRole] = useState("farmer");
  const [name, setName] = useState("Tomanlal Sahu");
  const [village, setVillage] = useState("Patan");
  const [district, setDistrict] = useState("durg");
  const [land, setLand] = useState("4");
  const [aadhaar, setAadhaar] = useState("XXXX-XXXX-1234");
  const [pan, setPan] = useState("ABCDE1234F");
  const [kycStatus, setKycStatus] = useState("Not submitted");
  const [error, setError] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = (e) => {
    e.preventDefault();
    setError("");
    if (phone.replace(/\D/g, "").length !== 10) {
      setError(lang === "en" ? "Enter a valid 10-digit mobile number." : "कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।");
      return;
    }
    setStep("otp");
    setCooldown(30);
    toast.success("Demo OTP sent: 123456");
  };

  const verifyOtp = (e) => {
    e.preventDefault();
    setError("");
    if (otp !== "123456") {
      setError(lang === "en" ? "Invalid OTP. Use demo OTP 123456." : "गलत OTP। डेमो OTP 123456 दर्ज करें।");
      return;
    }
    setStep("profile");
  };

  const finishProfile = (e) => {
    e.preventDefault();
    login(`${phone}@kisan.local`);
    setStep("kyc");
  };

  const submitKyc = (e) => {
    e.preventDefault();
    setKycStatus("Verified");
    toast.success("KYC Verified! Welcome to Kisan Sangwari.");
    setTimeout(() => navigate({ to: "/" }), 700);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#235327] via-[#1B431E] to-[#0E2A12] text-[#FDF6E3]">
      <SloganTicker />
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 lg:flex-row lg:items-center lg:py-14">
        <div className="flex-1 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Logo showText={false} size={36} />
              <div>
                <p className="font-display text-2xl leading-none">Kisan Sangwari</p>
                <p className="text-[11px] font-bold uppercase tracking-widest text-gold">Apan Gaon, Apan Yantra</p>
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-full border border-gold/40 bg-white/10 p-1">
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${lang === l.code ? "bg-gold text-forest" : "text-[#FDF6E3]"}`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <h1 className="font-display text-3xl leading-tight sm:text-4xl">
            {lang === "en" ? "Chhattisgarh's own farm machinery network" : "छत्तीसगढ़ के किसान मन के अपन कृषि यंत्र नेटवर्क"}
          </h1>
          <p className="text-sm text-[#FDF6E3]/80">
            Rent tractors, harvesters &amp; drones per hour or acre, pay in harvest installments, and check Fasal Doctor AI.
          </p>

          <button
            type="button"
            onClick={() => speak("जय जोहार! किसान संगवारी म आपका स्वागत हे। अपन मोबाइल नंबर डाल के लॉगिन करव।", lang)}
            className="hover-lift inline-flex items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-4 py-2 text-xs font-bold text-gold"
          >
            <Mic className="h-4 w-4" /> बोल के मदद लेव (Voice Assist)
          </button>
        </div>

        <div className="w-full max-w-md rounded-2xl border border-gold/30 bg-white p-6 text-forest shadow-2xl">
          {error && <div className="mb-3 rounded-lg bg-[#FEE2E2] p-2.5 text-xs font-semibold text-[#991B1B]">{error}</div>}

          {step === "phone" && (
            <form onSubmit={sendOtp} className="space-y-4">
              <h2 className="font-display text-2xl text-forest">Sign in with Mobile</h2>
              <div>
                <label className="text-xs font-bold text-forest/70">Mobile Number (+91)</label>
                <div className="relative mt-1">
                  <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/45" />
                  <input
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    className="min-h-12 w-full rounded-xl border border-forest/20 pl-10 pr-3 text-base font-bold"
                    required
                  />
                </div>
              </div>
              <button type="submit" className="hover-lift flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-extrabold text-[#FDF6E3]">
                Send OTP <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => { logout(); navigate({ to: "/" }); }}
                className="w-full rounded-xl border border-forest/20 py-2.5 text-xs font-bold text-forest/80 hover:bg-secondary"
              >
                Continue as Guest (browse only)
              </button>
            </form>
          )}

          {step === "otp" && (
            <form onSubmit={verifyOtp} className="space-y-4">
              <h2 className="font-display text-2xl text-forest">Enter 6-Digit OTP</h2>
              <p className="text-xs text-forest/65">Sent to +91 {phone} • Demo OTP: <b>123456</b></p>
              <input
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="min-h-12 w-full rounded-xl border border-forest/20 text-center font-mono text-xl font-extrabold tracking-[0.4em]"
                autoFocus
                required
              />
              <button type="submit" className="hover-lift flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold text-sm font-extrabold text-forest">
                Verify &amp; Continue <ArrowRight className="h-4 w-4" />
              </button>
              <div className="flex justify-between text-xs text-forest/65">
                <button type="button" onClick={() => setStep("phone")} className="underline">Change number</button>
                <span>{cooldown > 0 ? `Resend in ${cooldown}s` : <button type="button" onClick={() => setCooldown(30)} className="font-bold text-forest underline">Resend OTP</button>}</span>
              </div>
            </form>
          )}

          {step === "profile" && (
            <form onSubmit={finishProfile} className="space-y-3">
              <h2 className="font-display text-2xl text-forest">Your Role &amp; Farm</h2>
              <div className="grid grid-cols-3 gap-1.5">
                {[["farmer", "Farmer"], ["owner", "Owner"], ["both", "Both"]].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRole(id)}
                    className={`min-h-10 rounded-xl border text-xs font-bold ${role === id ? "border-forest bg-forest text-[#FDF6E3]" : "border-forest/15 text-forest"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="min-h-11 w-full rounded-xl border border-forest/20 px-3 text-sm font-semibold" required />
              <div className="grid grid-cols-2 gap-2">
                <input value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Village" className="min-h-11 rounded-xl border border-forest/20 px-3 text-sm" required />
                <select value={district} onChange={(e) => setDistrict(e.target.value)} className="min-h-11 rounded-xl border border-forest/20 px-2 text-sm">
                  {DISTRICTS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <input value={land} onChange={(e) => setLand(e.target.value)} placeholder="Land holding (acres)" className="min-h-11 w-full rounded-xl border border-forest/20 px-3 text-sm" />
              <button type="submit" className="hover-lift flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-extrabold text-[#FDF6E3]">
                <UserCheck className="h-4 w-4" /> Save &amp; Proceed to KYC
              </button>
            </form>
          )}

          {step === "kyc" && (
            <form onSubmit={submitKyc} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl text-forest">KYC Verification</h2>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${kycStatus === "Verified" ? "bg-[#DCFCE7] text-[#166534]" : "bg-gold/20 text-[#7A4A05]"}`}>
                  {kycStatus}
                </span>
              </div>
              <p className="text-xs text-forest/65">Aadhaar is stored masked only (demo mode).</p>
              <input value={aadhaar} onChange={(e) => setAadhaar(e.target.value)} placeholder="Aadhaar (XXXX-XXXX-1234)" className="min-h-11 w-full rounded-xl border border-forest/20 px-3 font-mono text-sm" required />
              <input value={pan} onChange={(e) => setPan(e.target.value)} placeholder="PAN Card (ABCDE1234F)" className="min-h-11 w-full rounded-xl border border-forest/20 px-3 font-mono text-sm" />
              <button type="submit" className="hover-lift flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] text-sm font-extrabold text-white">
                <ShieldCheck className="h-4 w-4" /> Verify KYC &amp; Enter App
              </button>
              <button type="button" onClick={() => navigate({ to: "/" })} className="flex w-full items-center justify-center gap-1 py-1 text-xs font-bold text-forest/70 underline">
                <CheckCircle2 className="h-3.5 w-3.5" /> Skip for now (browse)
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
