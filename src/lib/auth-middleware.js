import { createMiddleware } from "@tanstack/react-start";

// Standalone auth middleware: routes read context.user (null on server in demo mode).
export const authMiddleware = createMiddleware({ type: "function" })
  .server(({ next }) => next({ context: {} }));

export const requestMiddleware = createMiddleware({ type: "request" })
  .server(({ next }) => next({ context: {} }));

export const requireUser = createMiddleware({ type: "function" })
  .server(({ next }) => next({ context: { user: null } }));

export const requireUserRoute = createMiddleware({ type: "request" })
  .server(({ next }) => next({ context: { user: null } }));
