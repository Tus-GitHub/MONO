import type { Instrumentation } from "next";

/**
 * Every unhandled server error (Server Components, route handlers, Server Actions, proxy) lands
 * here with the real error object. It is stored redacted in `app_logs` for the admin Logs view.
 * Only the route *pattern* is recorded, never the real URL, so ids and tokens in paths never leak.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logEvent } = await import("@/lib/logging/app-log");
  const err = error instanceof Error ? error : new Error(String(error));
  await logEvent({
    level: "ERROR",
    source: "server",
    message: `${request.method} ${context.routeType} failed: ${err.name}: ${err.message}`,
    error,
    route: context.routePath,
  });
};
