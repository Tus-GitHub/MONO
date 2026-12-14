import "server-only";

import { headers } from "next/headers";

import { reportWarn } from "@/lib/logging/app-log";
import { consumeDurable } from "./durable-limit";
import { rateLimit, type RateLimitResult } from "./rate-limit-memory";

export { rateLimit, type RateLimitResult };

/**
 * Rate limiting for request handlers.
 *
 * - `checkRateLimit` (per client IP) is backed by PostgreSQL, so the limit holds across every
 *   serverless instance and cold start. It falls back to the in-memory limiter if the database
 *   is unreachable.
 * - `rateLimit` is the cheap per-instance limiter, fine for already-authenticated per-user caps.
 */

/** A per-request identity for a limiter tag: the client IP behind the proxy, plus the tag. */
async function clientKey(tag: string): Promise<string> {
  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip")?.trim() ||
    "unknown";
  return `${tag}:${ip}`;
}

export function retryMessage(retryAfterSec: number): string {
  const wait =
    retryAfterSec > 60
      ? `${Math.ceil(retryAfterSec / 60)} minutes`
      : `${retryAfterSec} seconds`;
  return `Too many attempts. Please try again in about ${wait}.`;
}

/**
 * Check the limiter for the current request. Returns `null` when the call is allowed, or a
 * user-facing message when it should be refused.
 */
export async function checkRateLimit(
  tag: string,
  limit: number,
  windowMs: number,
): Promise<string | null> {
  const result = await consumeDurable(await clientKey(tag), limit, windowMs);
  if (!result.ok) reportWarn("ratelimit", `blocked ${tag} (retry in ${result.retryAfterSec}s)`);
  return result.ok ? null : retryMessage(result.retryAfterSec);
}

export const MINUTE = 60_000;
