import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CirclePlus, Compass, Pause, Play, ShieldCheck, Tractor } from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import CgMap from "@/components/map/CgMap";
import { resolveImage } from "@/lib/imageManifest";
import { useI18n } from "@/lib/i18n";

const COLLAGE = [
  { imageId: "hero-tractor", label: "Tractor • Patan, Durg" },
  { imageId: "hero-transplanter", label: "Paddy Transplanter • Kurud" },
  { imageId: "hero-harvester", label: "Combine Harvester • Raipur" },
  { imageId: "hero-drone", label: "Agri-Spray Drone • Arang" },
  { imageId: "hero-dhan-katora", label: "Dhan Katora • Chhattisgarh" },
  { imageId: "hero-van-mitra", label: "Van-Mitra • Bastar" },
];

export default function Hero() {
  const { t, lang } = useI18n();
  const canvasRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => setTick((v) => (v + 1) % COLLAGE.length), 5000);
    return () => clearInterval(id);
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t0 = 0;

    const resize = () => {
      canvas.width = canvas.clientWidth || 1200;
      canvas.height = canvas.clientHeight || 560;
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const cols = 38;
      const rows = 14;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x = (i / (cols - 1)) * w;
          const wave = Math.sin(i * 0.28 + t0) * 16 + Math.cos(j * 0.4 + t0 * 0.7) * 9;
          const y = h * 0.35 + j * (h * 0.045) + wave;
          const gold = (i + j) % 7 === 0;
          ctx.fillStyle = gold ? "rgba(245, 158, 11, 0.42)" : "rgba(74, 222, 128, 0.26)";
          ctx.beginPath();
          ctx.arc(x, y, gold ? 2 : 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!paused && !reduced) {
        t0 += 0.016;
        raf = requestAnimationFrame(draw);
      }
    };
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [paused]);

  const visibleTiles = Array.from({ length: 4 }, (_, i) => COLLAGE[(tick + i) % COLLAGE.length]);

  return (
    <section
      className="relative flex min-h-[560px] items-center overflow-hidden bg-gradient-to-br from-[#071609] via-[#123016] to-[#1B431E] text-[#FDF6E3] lg:h-[580px]"
      aria-label="Kisan Sangwari Hero"
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full opacity-80" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[45%] opacity-[0.09] lg:block" aria-hidden="true">
        <CgMap variant="bg" interactive={false} className="h-full w-full" />
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-[1200px] items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Left text stack: eyebrow pill -> H1 -> 1-sentence subtext -> CTAs -> single trust row */}
        <div className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-gold/50 bg-gold/15 px-3.5 py-1 text-[13px] font-bold text-[#FBD98E]">
            {t("home.greet")}
          </span>

          <h1 className="font-display text-[32px] leading-[1.12] tracking-tight sm:text-[40px] lg:text-[44px]">
            {t("home.title")}
          </h1>

          <p className="max-w-xl text-[15.5px] leading-relaxed text-[#FDF6E3]/85">
            {t("home.sub")}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/rent"
              className="hover-lift inline-flex min-h-12 items-center gap-2 rounded-full bg-gold px-6 text-[15px] font-extrabold text-forest shadow-lg"
            >
              <Tractor className="h-4 w-4" /> {t("home.ctaRent")} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/list-machine"
              className="hover-lift inline-flex min-h-12 items-center gap-2 rounded-full border border-[#FDF6E3]/60 px-5 text-[15px] font-extrabold text-[#FDF6E3] hover:bg-white/10"
            >
              <CirclePlus className="h-4 w-4" /> {t("home.ctaList")}
            </Link>
            <a
              href="#krishi-map"
              className="inline-flex items-center gap-1.5 px-2 py-2 text-[14px] font-bold text-gold underline-offset-4 hover:underline"
            >
              <Compass className="h-4 w-4" /> {t("home.openMap")}
            </a>
          </div>

          <p className="flex items-center gap-1.5 pt-1 text-[13px] font-semibold text-[#FDF6E3]/80">
            <ShieldCheck className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
            Verified owners · Bihan SHGs · KVK partners
          </p>
        </div>

        {/* Right rotating 2x2 real-photo collage + Pause/Play in bottom-right corner */}
        <div className="relative">
          <div className="grid grid-cols-2 gap-3">
            {visibleTiles.map((tile, idx) => {
              const resolved = resolveImage(tile.imageId, lang);
              return (
                <div
                  key={`${tile.imageId}-${idx}`}
                  className="img-zoom relative overflow-hidden rounded-2xl border border-white/20 bg-black/30 shadow-xl transition-opacity duration-500"
                >
                  <SmartImage
                    imageId={tile.imageId}
                    src={resolved.src}
                    alt={resolved.alt || tile.label}
                    itemTitle={tile.label}
                    priority
                    className="aspect-[4/3] w-full"
                  />
                  <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold text-[#FDF6E3] backdrop-blur">
                    {tile.label}
                  </span>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play hero animations" : "Pause hero animations"}
            className="absolute bottom-3 right-3 z-20 grid h-9 w-9 place-items-center rounded-full border border-white/30 bg-black/70 text-white backdrop-blur hover:bg-black/90"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </section>
  );
}
