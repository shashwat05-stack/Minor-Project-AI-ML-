import { useEffect } from "react";
import { ErrorComponent, Link, rootRouteId, useMatch, useRouter } from "@tanstack/react-router";

function isChunkLoadError(error) {
  const msg = String(error?.message || error || "");
  return (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("error loading dynamically imported module")
  );
}

export function DefaultCatchBoundary({ error }) {
  const router = useRouter();
  const isRoot = useMatch({
    strict: false,
    select: (state) => state.id === rootRouteId,
  });

  useEffect(() => {
    if (typeof window !== "undefined" && isChunkLoadError(error)) {
      const key = "ks_route_chunk_reloaded";
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, "1");
        window.location.reload();
      }
    }
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <h2 className="text-xl font-bold text-foreground">Something went wrong</h2>
      <div className="max-w-md text-sm text-muted-foreground">
        <ErrorComponent error={error} />
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (isChunkLoadError(error) ? window.location.reload() : router.invalidate())}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Try again
        </button>
        {isRoot ? (
          <Link
            to="/"
            className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
          >
            Home
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => window.history.back()}
            className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
          >
            Go back
          </button>
        )}
      </div>
    </div>
  );
}
