const glyph = {
  Tractor: (
    <g>
      <rect x="18" y="34" width="34" height="16" rx="4" fill="currentColor" opacity="0.9" />
      <rect x="34" y="24" width="18" height="14" rx="3" fill="currentColor" opacity="0.75" />
      <rect x="20" y="20" width="5" height="16" rx="2" fill="currentColor" opacity="0.6" />
      <circle cx="30" cy="54" r="10" fill="currentColor" />
      <circle cx="30" cy="54" r="4.5" fill="hsl(210 40% 98%)" />
      <circle cx="54" cy="58" r="6" fill="currentColor" />
      <circle cx="54" cy="58" r="2.5" fill="hsl(210 40% 98%)" />
    </g>
  ),
  Harvester: (
    <g>
      <rect x="20" y="30" width="30" height="20" rx="4" fill="currentColor" opacity="0.9" />
      <rect x="44" y="34" width="10" height="12" rx="2" fill="currentColor" opacity="0.7" />
      <rect x="10" y="48" width="26" height="5" rx="2" fill="currentColor" opacity="0.8" />
      <circle cx="26" cy="56" r="8" fill="currentColor" />
      <circle cx="48" cy="58" r="6" fill="currentColor" />
    </g>
  ),
  Drone: (
    <g>
      <rect x="26" y="34" width="20" height="12" rx="4" fill="currentColor" />
      <rect x="8" y="28" width="18" height="3" rx="1.5" fill="currentColor" opacity="0.8" />
      <rect x="46" y="28" width="18" height="3" rx="1.5" fill="currentColor" opacity="0.8" />
      <rect x="8" y="48" width="18" height="3" rx="1.5" fill="currentColor" opacity="0.8" />
      <rect x="46" y="48" width="18" height="3" rx="1.5" fill="currentColor" opacity="0.8" />
      <ellipse cx="10" cy="26" rx="10" ry="2.5" fill="currentColor" opacity="0.55" />
      <ellipse cx="62" cy="26" rx="10" ry="2.5" fill="currentColor" opacity="0.55" />
      <ellipse cx="10" cy="53" rx="10" ry="2.5" fill="currentColor" opacity="0.55" />
      <ellipse cx="62" cy="53" rx="10" ry="2.5" fill="currentColor" opacity="0.55" />
      <path d="M30 46 L36 58 L42 46" fill="none" stroke="currentColor" strokeWidth="2" />
    </g>
  ),
  "Water Pump": (
    <g>
      <rect x="18" y="38" width="30" height="18" rx="3" fill="currentColor" opacity="0.9" />
      <circle cx="33" cy="47" r="6" fill="hsl(210 40% 98%)" opacity="0.85" />
      <rect x="46" y="30" width="6" height="12" rx="2" fill="currentColor" opacity="0.7" />
      <rect x="44" y="24" width="26" height="6" rx="3" fill="currentColor" opacity="0.6" />
    </g>
  ),
  Sprayer: (
    <g>
      <rect x="20" y="26" width="26" height="24" rx="6" fill="currentColor" opacity="0.9" />
      <rect x="4" y="52" width="56" height="4" rx="2" fill="currentColor" opacity="0.7" />
      <circle cx="33" cy="20" r="3" fill="currentColor" opacity="0.7" />
      <path d="M10 56 l0 6 M24 56 l0 6 M38 56 l0 6 M52 56 l0 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  Implement: (
    <g>
      <rect x="10" y="30" width="44" height="6" rx="3" fill="currentColor" opacity="0.85" />
      <rect x="14" y="38" width="5" height="16" rx="2" fill="currentColor" opacity="0.9" />
      <rect x="26" y="38" width="5" height="20" rx="2" fill="currentColor" opacity="0.9" />
      <rect x="38" y="38" width="5" height="16" rx="2" fill="currentColor" opacity="0.9" />
      <rect x="50" y="38" width="5" height="20" rx="2" fill="currentColor" opacity="0.9" />
      <circle cx="12" cy="24" r="4" fill="currentColor" opacity="0.6" />
      <circle cx="52" cy="24" r="4" fill="currentColor" opacity="0.6" />
    </g>
  ),
};

const keyFor = (type) => {
  if (type === "Drone") return "Drone";
  if (type === "Water Pump") return "Water Pump";
  if (type === "Sprayer") return "Sprayer";
  if (type === "Combine Harvester" || type === "Thresher") return "Harvester";
  if (type === "Tractor" || type === "Power Tiller") return "Tractor";
  return "Implement";
};

export default function MachineArt({ type, className = "" }) {
  const k = keyFor(type);
  return (
    <div className={`relative flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#EAF3E4] via-[#F3F8EE] to-[#DCEBD3] ${className}`}>
      <div className="absolute inset-0 opacity-[0.18] cg-hero-grid" aria-hidden="true" />
      <svg viewBox="0 0 72 72" className="relative h-16 w-16 text-forest" aria-hidden="true">
        {glyph[k]}
      </svg>
      <span className="absolute bottom-1.5 right-2 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-forest">
        {type}
      </span>
    </div>
  );
}