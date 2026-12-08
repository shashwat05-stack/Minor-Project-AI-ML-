import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Image as ImageIcon, ShieldCheck } from "lucide-react";
import { ALL_IMAGE_MANIFEST } from "@/lib/imageManifest";
import { MANDI_META } from "@/lib/demoData";

export const Route = createFileRoute("/credits")({
  head: () => ({ meta: [{ title: "Image & Data Credits — Kisan Sangwari" }] }),
  component: CreditsPage,
});

function CreditsPage() {
  const realImages = ALL_IMAGE_MANIFEST.filter((item) => Boolean(item.file));
  const placeholders = ALL_IMAGE_MANIFEST.filter((item) => !item.file);

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5 space-y-4">
      <header className="rounded-2xl border border-forest/15 bg-white p-5">
        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-extrabold text-forest">
          <ImageIcon className="h-3.5 w-3.5" /> Attribution &amp; Data Sources
        </span>
        <h1 className="mt-1 font-display text-[26px] text-forest sm:text-[32px]">
          Image Credits &amp; Verified Sources
        </h1>
        <p className="mt-1 text-[13px] text-forest/75">
          Every card photo in Kisan Sangwari is a verified local WebP asset stored in <code className="rounded bg-secondary px-1 py-0.5">/public/images/**</code> and tracked in <code className="rounded bg-secondary px-1 py-0.5">imageManifest.json</code>.
          Items without a verified photograph are tracked in <code className="rounded bg-secondary px-1 py-0.5">needs_user_photo.json</code> ({placeholders.length} items) and display an honest neutral placeholder.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-forest/70">
          <ShieldCheck className="h-4 w-4 text-forest" />
          MSP Data Source: {MANDI_META.mspSource} (as of {MANDI_META.asOf}) • Brand names belong to their owners; this is an independent demo, not endorsed by any brand.
        </p>
      </header>

      <section className="rounded-2xl border border-forest/15 bg-white p-4">
        <h2 className="font-display text-[19px] text-forest">Verified Real Photographs ({realImages.length})</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-forest/15 bg-secondary/60 font-bold text-forest">
                <th className="px-2.5 py-2">Item ID</th>
                <th className="px-2.5 py-2">Section</th>
                <th className="px-2.5 py-2">Local WebP</th>
                <th className="px-2.5 py-2">Author</th>
                <th className="px-2.5 py-2">Licence</th>
                <th className="px-2.5 py-2">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest/10">
              {realImages.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-2.5 py-1.5 font-mono text-[11px] font-bold text-forest">{entry.id}</td>
                  <td className="px-2.5 py-1.5 capitalize">{entry.section}</td>
                  <td className="px-2.5 py-1.5 font-mono text-[11px] text-forest/75">{entry.file}</td>
                  <td className="px-2.5 py-1.5">{entry.author || "—"}</td>
                  <td className="px-2.5 py-1.5">{entry.license || "—"}</td>
                  <td className="px-2.5 py-1.5">
                    {entry.sourceUrl?.startsWith("http") ? (
                      <a href={entry.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-forest-mid hover:underline">
                        Wikimedia <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-forest/65">{entry.sourceUrl || "Repo"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-forest/15 bg-white p-4">
        <h2 className="font-display text-[19px] text-forest">Neutral Placeholders Pending Custom Photos ({placeholders.length})</h2>
        <p className="mt-0.5 text-[12px] text-forest/70">
          These items currently show a clean neutral category card because no non-contradictory verified photo was available.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {placeholders.map((p) => (
            <div key={p.id} className="rounded-xl border border-forest/10 bg-secondary/45 p-2.5 text-[11.5px]">
              <p className="font-mono font-bold text-forest">{p.id} ({p.section})</p>
              <p className="font-semibold text-forest/85">{p.alt?.en}</p>
              <p className="text-[11px] text-forest/60">{p.placeholderReason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
