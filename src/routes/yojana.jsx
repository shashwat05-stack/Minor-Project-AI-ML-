import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Landmark, Volume2, Share2, Copy, ArrowUpRight, Check } from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import { useI18n } from "@/lib/i18n";
import { SCHEMES, PICK } from "@/lib/demoData";
import { resolveImage } from "@/lib/imageManifest";
import { speak, waShare, copyText } from "@/lib/speech";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/yojana")({
  head: () => ({ meta: [{ title: "Sarkari Yojana — Kisan Sangwari" }] }),
  component: Yojana,
});

const FILTERS = [
  { id: "all", key: "yojana.all" },
  { id: "subsidy", key: "yojana.subsidy" },
  { id: "crop", key: "yojana.crop" },
  { id: "women", key: "yojana.women" },
  { id: "solar", key: "yojana.solar" },
];

function Yojana() {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState("all");

  const list = useMemo(
    () => (filter === "all" ? SCHEMES : SCHEMES.filter((s) => s.tags.includes(filter))),
    [filter]
  );

  const readOut = (s) => {
    const text = `${PICK(lang, s.name, s.hi)}. ${PICK(lang, s.summary, s.summaryHi)} ${PICK(lang, s.benefit, s.benefitHi)}`;
    if (!speak(text, lang)) toast.error("Your browser cannot read aloud");
  };

  const share = (s) =>
    waShare(`🌾 ${PICK(lang, s.name, s.hi)}\n${PICK(lang, s.summary, s.summaryHi)}\nBenefit: ${PICK(lang, s.benefit, s.benefitHi)}\n${s.source}`);

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5">
      <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("yojana.title")}</h1>
      <p className="text-[13px] text-muted-foreground">{t("yojana.sub")}</p>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`min-h-11 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold ${filter === f.id ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 bg-white text-forest"}`}
          >
            {t(f.key)}
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {list.map((s) => {
          const title = PICK(lang, s.name, s.hi, s.cg);
          const resolved = resolveImage(s.imageId, lang);
          return (
            <article key={s.id} className="flex flex-col overflow-hidden rounded-2xl border border-forest/12 bg-white transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-md">
              <div className="img-zoom">
                <SmartImage
                  imageId={s.imageId}
                  src={resolved.src}
                  alt={resolved.alt || title}
                  itemTitle={title}
                  category="yojana"
                  fallbackLabel="Sarkari Yojana"
                  className="aspect-[4/3] w-full"
                />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${s.status === "soon" ? "bg-gold/25 text-[#7A4A05]" : "bg-[#DCFCE7] text-[#166534]"}`}>
                    {s.status === "soon" ? t("yojana.closing") : t("yojana.live")} • {s.closes}
                  </span>
                  <span className="text-[10.5px] font-semibold text-forest/55">Last checked: {s.lastChecked || "2026-12-05"}</span>
                </div>
                <h2 className="text-[15px] font-extrabold leading-snug text-forest">{title}</h2>
                <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-forest/70">{PICK(lang, s.summary, s.summaryHi, s.summaryCg)}</p>
                <div className="mt-2 rounded-lg bg-gold/12 p-2 text-[12px] font-bold text-[#7A4A05]">{PICK(lang, s.benefit, s.benefitHi, s.benefitCg)}</div>

                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                  <Dialog>
                    <DialogTrigger asChild>
                      <button className="flex min-h-10 items-center gap-1 rounded-lg bg-forest px-3 text-[12.5px] font-bold text-[#FDF6E3]">
                        {t("yojana.details")} <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
                      <DialogTitle className="font-display text-xl leading-tight text-forest">{title}</DialogTitle>
                      <SchemeDetails scheme={s} />
                    </DialogContent>
                  </Dialog>
                  <a
                    href={s.source}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-10 items-center gap-1 rounded-lg border border-forest/20 px-2.5 text-[11.5px] font-bold text-forest hover:bg-secondary"
                  >
                    Verify on the official portal <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  <button onClick={() => readOut(s)} aria-label={t("common.listen")} className="flex min-h-10 items-center gap-1 rounded-lg border border-forest/20 px-2.5 text-[12.5px] font-bold text-forest">
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button onClick={() => share(s)} aria-label={t("common.share")} className="flex min-h-10 items-center gap-1 rounded-lg border border-forest/20 px-2.5 text-[12.5px] font-bold text-forest">
                    <Share2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-4 rounded-xl bg-secondary p-3 text-[11.5px] text-forest/60">{t("common.sample")}</p>
    </div>
  );
}

function SchemeDetails({ scheme }) {
  const { t, lang } = useI18n();
  const [copied, setCopied] = useState(false);

  const copyList = async () => {
    const ok = await copyText(`${PICK(lang, scheme.name, scheme.hi)}\n\nDocuments:\n- ${scheme.docs.join("\n- ")}`);
    setCopied(ok);
    if (ok) toast.success(t("common.copied"));
  };

  return (
    <div className="space-y-3 text-[13px] text-forest/80">
      <p>{PICK(lang, scheme.summary, scheme.summaryHi)}</p>
      <div className="rounded-lg bg-gold/12 p-2.5 font-bold text-[#7A4A05]">{PICK(lang, scheme.benefit, scheme.benefitHi)}</div>

      <div>
        <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-forest/50">{t("yojana.elig")}</h3>
        <ul className="mt-1 space-y-1">
          {scheme.eligibility.map((e) => <li key={e} className="flex gap-1.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />{e}</li>)}
        </ul>
      </div>

      <div>
        <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-forest/50">{t("yojana.doc")}</h3>
        <ul className="mt-1 space-y-1">
          {scheme.docs.map((d) => <li key={d} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />{d}</li>)}
        </ul>
      </div>

      <div>
        <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-forest/50">{t("yojana.steps")}</h3>
        <ol className="mt-1 space-y-1">
          {scheme.steps.map((s, i) => (
            <li key={s} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-forest text-[10.5px] font-bold text-[#FDF6E3]">{i + 1}</span>{s}</li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
        <button onClick={copyList} className="flex min-h-11 items-center gap-1.5 rounded-lg border border-forest/20 px-3 text-[12.5px] font-bold text-forest">
          <Copy className="h-4 w-4" /> {copied ? t("common.copied") : t("yojana.copy")}
        </button>
        <button onClick={() => waShare(`${PICK(lang, scheme.name, scheme.hi)}\n${scheme.source}`)} className="flex min-h-11 items-center gap-1.5 rounded-lg bg-[#25D366] px-3 text-[12.5px] font-bold text-[#0B3D1F]">
          <Share2 className="h-4 w-4" /> {t("common.share")}
        </button>
        <a href={scheme.source} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1.5 rounded-lg bg-forest px-3 text-[12.5px] font-bold text-[#FDF6E3]">
          {t("yojana.apply")} <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
      <p className="text-[11px] text-forest/45">{t("common.sample")}</p>
    </div>
  );
}