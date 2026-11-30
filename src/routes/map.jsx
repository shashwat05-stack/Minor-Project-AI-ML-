import { Navigate, createFileRoute, redirect } from "@tanstack/react-router";

// Redirect legacy /map links directly to the Home map section
export const Route = createFileRoute("/map")({
  beforeLoad: () => {
    throw redirect({ to: "/", hash: "krishi-map" });
  },
  component: () => <Navigate to="/" hash="krishi-map" replace />,
});
