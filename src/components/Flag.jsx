export default function Flag({ className = "h-8 w-10" }) {
  return (
    <svg
      viewBox="0 0 60 40"
      className={className}
      role="img"
      aria-label="Waving Indian Tiranga flag"
    >
      {/* Flagpole */}
      <rect x="2" y="2" width="3" height="36" rx="1.5" fill="#78350F" />
      <circle cx="3.5" cy="2.5" r="2.2" fill="#F59E0B" />
      {/* Waving flag cloth */}
      <g className="tiranga-wave">
        <path d="M 5 4 Q 19 1 32 4 T 57 4 L 57 13.5 Q 43 16.5 32 13.5 T 5 13.5 Z" fill="#FF9933" />
        <path d="M 5 13.5 Q 19 10.5 32 13.5 T 57 13.5 L 57 23 Q 43 26 32 23 T 5 23 Z" fill="#FFFFFF" />
        <path d="M 5 23 Q 19 20 32 23 T 57 23 L 57 32.5 Q 43 35.5 32 32.5 T 5 32.5 Z" fill="#138808" />
        {/* Ashoka Chakra */}
        <circle cx="31" cy="18.2" r="3.6" fill="none" stroke="#000080" strokeWidth="0.9" />
        <circle cx="31" cy="18.2" r="0.8" fill="#000080" />
        <path
          d="M 31 14.6 L 31 21.8 M 27.4 18.2 L 34.6 18.2 M 28.5 15.7 L 33.5 20.7 M 33.5 15.7 L 28.5 20.7"
          stroke="#000080"
          strokeWidth="0.55"
        />
      </g>
    </svg>
  );
}
