import { createMiddleware } from "@tanstack/react-start";

// No-op error capture — Base44 telemetry removed.
export const errorCaptureFunctionMiddleware = createMiddleware({ type: "function" })
  .server(({ next }) => next());

export const errorCaptureRequestMiddleware = createMiddleware({ type: "request" })
  .server(({ next }) => next());
