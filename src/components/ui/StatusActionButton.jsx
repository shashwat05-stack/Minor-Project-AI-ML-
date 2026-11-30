import { useState } from "react";
import { Loader2, X } from "lucide-react";
import confetti from "canvas-confetti";

export default function StatusActionButton({
  idleLabel,
  successLabel = "Confirmed ✓",
  errorLabel = "Rejected ✕",
  variant = "primary", // "primary" | "danger" | "gold"
  onAction,
  disabled = false,
  className = "",
}) {
  const [state, setState] = useState("idle"); // "idle" | "loading" | "success" | "error"

  const run = async () => {
    if (disabled || state === "loading") return;
    setState("loading");
    try {
      const ok = await onAction?.();
      if (ok === false) {
        setState("error");
        return;
      }
      setState("success");
      const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!reduced) {
        try {
          confetti({ particleCount: 28, spread: 50, origin: { y: 0.72 } });
        } catch {
          // ignore
        }
      }
    } catch {
      setState("error");
    }
  };

  const baseBg =
    state === "success"
      ? "bg-[#16A34A] text-white"
      : state === "error"
        ? "btn-shake bg-[#DC2626] text-white shadow-[0_0_16px_rgba(220,38,38,0.35)]"
        : variant === "gold"
          ? "bg-gold text-forest"
          : variant === "danger"
            ? "border border-[#DC2626]/30 bg-[#FEF2F2] text-[#DC2626] hover:bg-[#DC2626] hover:text-white"
            : "bg-forest text-[#FDF6E3]";

  return (
    <button
      type="button"
      onClick={run}
      disabled={disabled || state === "loading"}
      className={`hover-lift inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-extrabold transition-all duration-300 disabled:opacity-60 ${baseBg} ${className}`}
    >
      {state === "loading" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {state === "success" && (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 13l4 4L19 7" className="check-draw" />
        </svg>
      )}
      {state === "error" && <X className="h-4 w-4" aria-hidden="true" />}
      <span>{state === "success" ? successLabel : state === "error" ? errorLabel : idleLabel}</span>
    </button>
  );
}
