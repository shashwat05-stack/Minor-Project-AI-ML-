// Smiling Chhattisgarhi farmer avatar wearing a white-and-red checked gamcha and turban
export default function FarmerAvatar({ name = "Tomanlal", className = "h-10 w-10" }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`shrink-0 rounded-full border border-gold/60 bg-[#FEF3C7] ${className}`}
      role="img"
      aria-label={name}
    >
      {/* Background */}
      <circle cx="32" cy="32" r="32" fill="#E8F5E9" />
      {/* Shoulders / Kurta */}
      <path d="M 10 64 C 12 49 20 45 32 45 C 44 45 52 49 54 64 Z" fill="#FFFFFF" stroke="#1B431E" strokeWidth="1.2" />
      {/* White-and-red checked Gamcha draped on shoulder */}
      <path d="M 15 49 Q 24 58 32 54 Q 40 58 49 49 L 46 64 L 18 64 Z" fill="#DC2626" opacity="0.9" />
      <path d="M 18 52 H 46 M 17 57 H 47 M 23 50 V 64 M 32 52 V 64 M 41 50 V 64" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.85" />
      {/* Face */}
      <circle cx="32" cy="31" r="13" fill="#C68642" />
      {/* Ears */}
      <circle cx="19" cy="32" r="2.6" fill="#B57434" />
      <circle cx="45" cy="32" r="2.6" fill="#B57434" />
      {/* Eyes & friendly smile */}
      <circle cx="27" cy="30" r="1.5" fill="#1F2937" />
      <circle cx="37" cy="30" r="1.5" fill="#1F2937" />
      {/* Mustache */}
      <path d="M 27 35 Q 32 33 37 35" fill="none" stroke="#1F2937" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 28 37 Q 32 40 36 37" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
      {/* Turban (Pagdi) with golden & red accent */}
      <path d="M 17 26 C 17 14 47 14 47 26 C 43 22 21 22 17 26 Z" fill="#F59E0B" />
      <path d="M 18 24 Q 32 18 46 24" fill="none" stroke="#DC2626" strokeWidth="2.5" />
      <path d="M 20 20 Q 32 14 44 20" fill="none" stroke="#FEF3C7" strokeWidth="1.5" />
    </svg>
  );
}
