import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { MapPin, Plus, Share2, Loader2, CircleCheckBig } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/AppContext";
import { CHAUPAL_SEED, DISTRICTS, PICK } from "@/lib/demoData";
import SmartImage from "@/components/ui/SmartImage";
import { resolveImage } from "@/lib/imageManifest";
import { createLocalRecord, readLocalRecords, updateLocalRecord } from "@/lib/localData";
import { waShare } from "@/lib/speech";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/chaupal")({
  head: () => ({ meta: [{ title: "Kisan Chaupal — Kisan Sangwari" }] }),
  component: Chaupal,
});

const CATS = [
  { id: "all", key: "chaupal.all" },
  { id: "canal", key: "chaupal.canal" },
  { id: "power", key: "chaupal.power" },
  { id: "seed", key: "chaupal.seed" },
  { id: "road", key: "chaupal.road" },
];

const STATUS = {
  community: { key: "chaupal.comm", cls: "bg-gold/20 text-[#7A4A05]" },
  progress: { key: "chaupal.prog", cls: "bg-[#DBEAFE] text-[#1E40AF]" },
  resolved: { key: "chaupal.resolved", cls: "bg-[#DCFCE7] text-[#166534]" },
};

const SEEDED = CHAUPAL_SEED.map((c, i) => ({ ...c, id: `seed-${i}` }));

function Chaupal() {
  const { t, lang } = useI18n();
  const { persona } = useApp();
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cat, setCat] = useState("all");
  const [voted, setVoted] = useState([]);

  useEffect(() => {
    try {
      const saved = readLocalRecords("chaupal-issues");
      setIssues([...saved, ...SEEDED]);
      setVoted(JSON.parse(window.localStorage.getItem("kisan-sangwari:chaupal-votes") || "[]"));
    } catch (error) {
      console.error("Could not load saved Chaupal issues.", error);
      setIssues(SEEDED);
      toast.error("Saved community issues could not be loaded from this browser.");
    } finally {
      setLoading(false);
    }
  }, []);

  const list = useMemo(() => (cat === "all" ? issues : issues.filter((i) => i.category === cat)), [issues, cat]);

  const upvote = async (issue) => {
    if (voted.includes(issue.id)) {
      toast("You already confirmed this issue");
      return;
    }
    const updatedVotes = [...voted, issue.id];
    try {
      window.localStorage.setItem("kisan-sangwari:chaupal-votes", JSON.stringify(updatedVotes));
      if (!String(issue.id).startsWith("seed-")) {
        updateLocalRecord("chaupal-issues", issue.id, { upvotes: (issue.upvotes || 0) + 1 });
      }
      setVoted(updatedVotes);
      setIssues((all) => all.map((item) => (item.id === issue.id ? { ...item, upvotes: (item.upvotes || 0) + 1 } : item)));
    } catch (error) {
      console.error("Could not save the Chaupal vote.", error);
      toast.error("Your confirmation could not be saved in this browser.");
    }
  };

  const addIssue = async (payload) => {
    try {
      const saved = createLocalRecord("chaupal-issues", {
        ...payload, upvotes: 1, status: "community", reported_by: persona.name,
      });
      setIssues((all) => [saved, ...all]);
      toast.success("Issue posted to the Chaupal");
    } catch (error) {
      console.error("Could not save the Chaupal issue.", error);
      toast.error("The issue could not be saved in this browser.");
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-[26px] leading-tight text-forest sm:text-[32px]">{t("chaupal.title")}</h1>
          <p className="text-[13px] text-muted-foreground">{t("chaupal.sub")}</p>
        </div>
        <PostDialog onPost={addIssue} />
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {CATS.map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            aria-pressed={cat === c.id}
            className={`min-h-11 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold ${cat === c.id ? "bg-forest text-[#FDF6E3]" : "border border-forest/15 bg-white text-forest"}`}
          >
            {t(c.key)}
          </button>
        ))}
      </div>

      {loading && <div className="mt-6 flex items-center gap-2 text-[13px] text-forest/60"><Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}</div>}

      <div className="mt-3 space-y-2.5">
        {!loading && list.length === 0 && (
          <div className="rounded-2xl border border-dashed border-forest/25 bg-white p-8 text-center text-[13px] text-forest/60">No issues in this category yet.</div>
        )}
        {list.map((issue) => {
          const st = STATUS[issue.status] || STATUS.community;
          const resolved = issue.imageId ? resolveImage(issue.imageId, lang) : { src: null, alt: issue.desc };
          const bodyText = PICK(lang, issue.desc, issue.descHi, issue.descCg);
          return (
            <article key={issue.id} className="overflow-hidden rounded-2xl border border-forest/12 bg-white grid sm:grid-cols-[200px_1fr]">
              <div className="img-zoom">
                <SmartImage
                  imageId={issue.imageId}
                  src={resolved.src}
                  alt={resolved.alt || bodyText}
                  itemTitle={`${issue.village} (${issue.district})`}
                  category={issue.category || "chaupal"}
                  fallbackLabel={t(`chaupal.${issue.category}`)}
                  className="aspect-[4/3] h-full w-full"
                />
              </div>
              <div className="p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="flex items-center gap-1 text-[11.5px] font-bold text-forest/60"><MapPin className="h-3 w-3" />{issue.village}, {issue.district}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${st.cls}`}>{t(st.key)}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-semibold text-forest/60">{t(`chaupal.${issue.category}`)}</span>
              </div>
              <p className="mt-1 text-[13.5px] leading-snug text-forest">{bodyText}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  onClick={() => upvote(issue)}
                  className={`flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-bold ${voted.includes(issue.id) ? "bg-forest text-[#FDF6E3]" : "border border-forest/20 text-forest"}`}
                >
                  <CircleCheckBig className="h-4 w-4" /> {t("common.upvote")} ({issue.upvotes})
                </button>
                <button
                  onClick={() => waShare(`📍 ${issue.village}, ${issue.district}\n${bodyText}\n${issue.upvotes} farmers confirmed`)}
                  className="flex min-h-10 items-center gap-1.5 rounded-lg bg-[#25D366] px-3 text-[12.5px] font-bold text-[#0B3D1F]"
                >
                  <Share2 className="h-4 w-4" /> {t("common.share")}
                </button>
              </div>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-3 rounded-xl bg-secondary p-3 text-[11.5px] text-forest/60">
        One confirmation per farmer per issue. Reported issues go to a moderation queue. {lang === "en" ? "" : "हर किसान एक ही समस्या की एक बार पुष्टि कर सकता है।"}
      </p>
    </div>
  );
}

function PostDialog({ onPost }) {
  const { t, lang } = useI18n();
  const { persona } = useApp();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ district: persona.district, village: "", category: "canal", desc: "" });

  const submit = () => {
    if (!form.desc.trim() || !form.village.trim()) {
      toast.error("Add the village and describe the problem");
      return;
    }
    onPost(form);
    setForm({ district: persona.district, village: "", category: "canal", desc: "" });
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="flex min-h-11 items-center gap-1.5 rounded-xl bg-gold px-3 text-[12.5px] font-extrabold text-forest">
          <Plus className="h-4 w-4" /> {t("chaupal.post")}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle className="font-display text-xl text-forest">{t("chaupal.post")}</DialogTitle>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="cd" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.district")}</label>
              <select id="cd" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="min-h-12 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] text-forest">
                {DISTRICTS.map((d) => <option key={d.id} value={d.name}>{lang === "en" ? d.name : d.hi}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="cv" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.village")}</label>
              <input id="cv" value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} className="min-h-12 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] text-forest" />
            </div>
          </div>
          <div>
            <label htmlFor="cc" className="mb-1 block text-[12.5px] font-bold text-forest">{t("common.filter")}</label>
            <select id="cc" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="min-h-12 w-full rounded-xl border border-forest/15 px-2.5 text-[13px] text-forest">
              {CATS.filter((c) => c.id !== "all").map((c) => <option key={c.id} value={c.id}>{t(c.key)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cx" className="mb-1 block text-[12.5px] font-bold text-forest">{t("chaupal.desc")}</label>
            <textarea id="cx" rows={3} value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} className="w-full rounded-xl border border-forest/15 p-2.5 text-[13px] text-forest" />
          </div>
          <button onClick={submit} className="min-h-12 w-full rounded-xl bg-forest text-[14px] font-extrabold text-[#FDF6E3]">{t("common.submit")}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}