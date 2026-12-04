export default function Logo({ size = 44, showText = true }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Kisan Sangwari logo">
        <rect width="64" height="64" rx="15" fill="#1B431E" />
        <circle cx="32" cy="36" r="22" fill="#235327" />
        <path d="M32 55 C32.5 42 31.5 28 32 13" stroke="#FBBF24" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <ellipse cx="26" cy="20" rx="5.2" ry="2.5" transform="rotate(-38 26 20)" fill="#F59E0B" />
        <ellipse cx="38" cy="17" rx="5.2" ry="2.5" transform="rotate(38 38 17)" fill="#FBBF24" />
        <ellipse cx="26" cy="27" rx="4.9" ry="2.5" transform="rotate(-38 26 27)" fill="#F59E0B" />
        <ellipse cx="38" cy="24" rx="4.9" ry="2.5" transform="rotate(38 38 24)" fill="#FBBF24" />
        <ellipse cx="26" cy="34" rx="4.6" ry="2.5" transform="rotate(-38 26 34)" fill="#F59E0B" />
        <ellipse cx="38" cy="31" rx="4.6" ry="2.5" transform="rotate(38 38 31)" fill="#FBBF24" />
        <ellipse cx="26" cy="41" rx="4.3" ry="2.5" transform="rotate(-38 26 41)" fill="#F59E0B" />
        <ellipse cx="38" cy="38" rx="4.3" ry="2.5" transform="rotate(38 38 38)" fill="#FBBF24" />
        <ellipse cx="32" cy="12.5" rx="2.6" ry="5" fill="#F59E0B" />
        <path d="M32 53 C24 52 18 48 15 42 C23 43 29 46 32 53Z" fill="#6FBF73" />
        <path d="M32 53 C40 52 46 48 49 42 C41 43 35 46 32 53Z" fill="#4E9F55" />
        <path d="M8 57 H56" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" opacity=".9" />
      </svg>
      {showText && (
        <div style={{ lineHeight: 1.1 }}>
          <div style={{ fontFamily: "Georgia, 'Playfair Display', serif", fontWeight: 700, fontSize: size * 0.62, color: "#1B431E" }}>
            Kisan Sangwari
          </div>
          <div style={{ fontFamily: "Arial, sans-serif", fontWeight: 700, fontSize: size * 0.2, letterSpacing: "0.16em", color: "#DC2626" }}>
            APAN GAON, APAN YANTRA
          </div>
        </div>
      )}
    </div>
  );
}
