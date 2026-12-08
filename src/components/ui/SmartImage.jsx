import { useState } from "react";
import CategoryIllustration from "@/components/ui/CategoryIllustration";

export default function SmartImage({
  imageId = "",
  src,
  alt,
  className = "aspect-[4/3] w-full",
  fallbackLabel = "",
  itemTitle = "",
  category = "",
  priority = false,
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const displayName = itemTitle || alt || fallbackLabel;
  const displayCat = category || fallbackLabel || "Kisan Sangwari";

  if (!src || errored) {
    return (
      <div
        data-image-id={imageId || undefined}
        data-placeholder="true"
        data-fallback="illustration"
        data-load-failed={errored ? "true" : undefined}
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#FAF7EE] via-[#F2F6EC] to-[#E6EFE0] px-3 py-3 text-center border-b border-forest/10 ${className}`}
        role="img"
        aria-label={alt || displayName}
      >
        <CategoryIllustration category={displayCat} title={displayName} badgeLabel="Illustration" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#E6EFE2] ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#DDE8D8] to-[#ECF3E8]" aria-hidden="true" />
      )}
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        className={`h-full w-full object-cover transition duration-300 ${loaded ? "opacity-100 blur-0" : "opacity-0 blur-sm"}`}
      />
    </div>
  );
}
