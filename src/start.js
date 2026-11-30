import { createStart } from "@tanstack/react-start";
import { authMiddleware, requestMiddleware } from "@/lib/auth-middleware";
import { errorCaptureFunctionMiddleware, errorCaptureRequestMiddleware } from "@/lib/error-capture";

export const startInstance = createStart(() => ({
  requestMiddleware: [errorCaptureRequestMiddleware, requestMiddleware],
  functionMiddleware: [errorCaptureFunctionMiddleware, authMiddleware],
}));
