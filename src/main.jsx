import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter, queryClient } from "./router";
import "@/index.css";

// Recover once if a deployment replaces hashed dynamic import chunks while a tab is open
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    const key = "ks_chunk_reloaded";
    if (!window.sessionStorage.getItem(key)) {
      event.preventDefault();
      window.sessionStorage.setItem(key, "1");
      window.location.reload();
    }
  });
}

const router = getRouter();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
);
