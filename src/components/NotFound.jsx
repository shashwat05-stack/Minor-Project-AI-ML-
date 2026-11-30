import { Link } from "@tanstack/react-router";

export function NotFound({ children }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-3xl font-extrabold text-forest">404</p>
      <div className="text-sm text-muted-foreground">
        {children || <p>The page you are looking for does not exist.</p>}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => window.history.back()}
          className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
        >
          Go back
        </button>
        <Link
          to="/"
          className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-[#FDF6E3] hover:bg-forest-mid"
        >
          Home
        </Link>
      </div>
    </div>
  );
}
