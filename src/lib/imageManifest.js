import imageManifest from "@/data/imageManifest.json";

export function resolveImage(imageId, lang = "en") {
  const entry = imageManifest[imageId];
  if (!entry) {
    return { src: null, alt: "", meta: null };
  }
  const alt =
    lang === "cg"
      ? entry.alt?.cg || entry.alt?.hi || entry.alt?.en || ""
      : lang === "hi"
        ? entry.alt?.hi || entry.alt?.en || ""
        : entry.alt?.en || "";
  return { src: entry.file || null, alt, meta: entry };
}

export const ALL_IMAGE_MANIFEST = Object.values(imageManifest);
