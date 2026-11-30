import { useState } from "react";
import { Tractor } from "lucide-react";

export default function SmartImage({ src, alt, className = "h-40 w-full", fallbackLabel = "" }) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#EAF3E4] via-[#F3F8EE] to-[#DCEBD3] text-forest/60 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Tractor className="h-9 w-9 text-forest/50" aria-hidden="true" />
        {fallbackLabel && (
          <span className="mt-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-forest">
            {fallbackLabel}
          </span>
        )}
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
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        className={`h-full w-full object-cover transition duration-300 ${loaded ? "opacity-100 blur-0" : "opacity-0 blur-sm"}`}
      />
    </div>
  );
}
