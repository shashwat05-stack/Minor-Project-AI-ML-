/* Crisp category flat SVG illustrations in Kisan Sangwari Forest Green & Gold for verified fallback items */

function IllustrationSvg({ kind }) {
  const k = (kind || "").toLowerCase();

  // Fertiliser sack (urea / DAP / SSP / NPK / Zinc)
  if (k.includes("fertil") || k.includes("organic")) {
    return (
      <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
        <rect x="28" y="20" width="64" height="58" rx="10" fill="#1B431E" opacity="0.14" />
        <path d="M36 18 C36 12, 84 12, 84 18 L80 26 L40 26 Z" fill="#F59E0B" />
        <rect x="34" y="24" width="52" height="50" rx="8" fill="#1B431E" />
        <rect x="40" y="34" width="40" height="14" rx="4" fill="#FDF6E3" />
        <rect x="46" y="39" width="28" height="4" rx="2" fill="#1B431E" opacity="0.55" />
        <circle cx="60" cy="60" r="8" fill="#F59E0B" />
        <path d="M60 54 C64 56, 65 62, 60 66 C55 62, 56 56, 60 54 Z" fill="#1B431E" />
      </svg>
    );
  }

  // Seed sack (rice / millet / pulses)
  if (k.includes("seed") || k.includes("mandi")) {
    return (
      <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
        <path d="M44 16 L76 16 L70 25 L50 25 Z" fill="#F59E0B" />
        <path d="M40 26 C32 34, 30 68, 42 74 L78 74 C90 68, 88 34, 80 26 Z" fill="#2D6A31" />
        <path d="M48 26 L72 26" stroke="#FDF6E3" strokeWidth="3" strokeLinecap="round" />
        <path d="M60 36 L60 64 M60 44 L51 39 M60 50 L69 45 M60 56 L51 51" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  // Crop protection bottle / pouch (bio-pesticide / pesticide)
  if (k.includes("pesticide") || k.includes("bio")) {
    return (
      <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
        <rect x="48" y="12" width="24" height="10" rx="3" fill="#F59E0B" />
        <rect x="38" y="24" width="44" height="50" rx="9" fill="#1B431E" />
        <rect x="44" y="34" width="32" height="26" rx="4" fill="#FDF6E3" />
        <path d="M60 39 L69 43 L68 51 C67 55, 63 57, 60 58 C57 57, 53 55, 52 51 L51 43 Z" fill="#2D6A31" />
        <path d="M57 48 L59 51 L64 45" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  // Drone / Sprayer
  if (k.includes("drone")) {
    return (
      <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
        <line x1="26" y1="30" x2="94" y2="30" stroke="#1B431E" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="26" cy="24" rx="16" ry="3.5" fill="#F59E0B" />
        <ellipse cx="94" cy="24" rx="16" ry="3.5" fill="#F59E0B" />
        <rect x="44" y="28" width="32" height="16" rx="6" fill="#1B431E" />
        <rect x="50" y="46" width="20" height="12" rx="4" fill="#2D6A31" />
        <path d="M44 64 L38 74 M60 64 L60 76 M76 64 L82 74" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="3 3" strokeLinecap="round" />
      </svg>
    );
  }

  // Tractor / Transplanter / Harvester / Power Tiller / Rotavator / Cultivator / Implements
  if (
    k.includes("tractor") ||
    k.includes("tiller") ||
    k.includes("rotavator") ||
    k.includes("cultivator") ||
    k.includes("transplanter") ||
    k.includes("harvester") ||
    k.includes("thresher") ||
    k.includes("drill")
  ) {
    return (
      <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
        <rect x="26" y="34" width="44" height="22" rx="5" fill="#1B431E" />
        <rect x="50" y="20" width="22" height="18" rx="4" fill="#2D6A31" />
        <rect x="55" y="23" width="12" height="10" rx="2" fill="#FDF6E3" />
        <rect x="32" y="22" width="4" height="12" rx="2" fill="#1B431E" />
        <circle cx="72" cy="58" r="15" fill="#1B431E" />
        <circle cx="72" cy="58" r="7" fill="#F59E0B" />
        <circle cx="32" cy="63" r="10" fill="#1B431E" />
        <circle cx="32" cy="63" r="4" fill="#F59E0B" />
        <path d="M88 46 L104 46 L100 66 L86 66 Z" fill="#F59E0B" opacity="0.9" />
      </svg>
    );
  }

  // Chaupal rural infrastructure (culvert / road / canal / community)
  if (k.includes("road") || k.includes("canal") || k.includes("power") || k.includes("chaupal")) {
    return (
      <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
        <path d="M14 66 Q60 22 106 66" fill="none" stroke="#1B431E" strokeWidth="5" strokeLinecap="round" />
        <rect x="22" y="56" width="76" height="14" rx="4" fill="#2D6A31" opacity="0.25" />
        <circle cx="60" cy="54" r="12" fill="#1B431E" />
        <circle cx="60" cy="54" r="6" fill="#FAF7EE" />
        <path d="M22 32 Q60 18 98 32" fill="none" stroke="#F59E0B" strokeWidth="3" strokeDasharray="6 4" />
      </svg>
    );
  }

  // Tools / Sprayer / Default Agri Instrument
  return (
    <svg viewBox="0 0 120 88" className="h-20 w-28 shrink-0" aria-hidden="true">
      <circle cx="60" cy="44" r="28" fill="#1B431E" opacity="0.1" />
      <path d="M36 62 L78 22" stroke="#1B431E" strokeWidth="6" strokeLinecap="round" />
      <rect x="70" y="16" width="18" height="12" rx="4" transform="rotate(45 78 22)" fill="#F59E0B" />
      <circle cx="38" cy="60" r="8" fill="#2D6A31" />
    </svg>
  );
}

export default function CategoryIllustration({ category, title, badgeLabel = "Illustration" }) {
  return (
    <div className="flex flex-col items-center justify-center text-center">
      <IllustrationSvg kind={category} />
      {title && (
        <span className="mt-1.5 line-clamp-2 max-w-[92%] text-[11.5px] font-extrabold leading-snug text-forest">
          {title}
        </span>
      )}
      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
        {category && (
          <span className="rounded-full border border-forest/15 bg-white px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-forest/75">
            {category}
          </span>
        )}
        <span className="rounded-full bg-[#F59E0B]/25 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-[#7A4A05]">
          {badgeLabel}
        </span>
      </div>
    </div>
  );
}

