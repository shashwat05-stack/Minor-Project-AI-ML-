import machinesData from "@/data/machines.json";
import { resolveImage } from "@/lib/imageManifest";

export const MACHINE_SEED = machinesData.map((m) => {
  const resolved = resolveImage(m.imageId, "en");
  return {
    ...m,
    image: resolved.src,
    gallery: resolved.src ? [resolved.src] : [],
  };
});
