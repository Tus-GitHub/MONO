import "server-only";

import { createHash } from "node:crypto";

import { prisma } from "@/lib/db/prisma";
import { reportError } from "@/lib/logging/app-log";
import { rateLimit, type RateLimitResult } from "./rate-limit-memory";

/**
 * Fixed-window rate limiter backed by PostgreSQL, so every serverless instance shares the same
 * counters. Keys are hashed before storage: no IP address or email is persisted.
 *
 * If the database is unreachable the limiter degrades to the per-instance in-memory limiter
 * rather than blocking sign-in for everyone.
 */
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

interface Row { count: number; retry: number }

let lastWarnAt = 0;
/** Operators need to know the shared limiter is down, but not once per request. */
function warnUnavailable(what: string): void {
  const now = Date.now();
  if (now - lastWarnAt < 60_000) return;
  lastWarnAt = now;
  reportError("ratelimit", `shared limiter unavailable (${what}); ${what === "consume" ? "using the per-instance fallback" : "allowing the attempt"}. Check the rate_limits table and migrations.`);
}

function fallback(key: string, limit: number, windowMs: number): RateLimitResult {
  return rateLimit(key, limit, windowMs);
}

function toResult(row: Row | undefined, limit: number, windowMs: number): RateLimitResult {
  if (!row) return { ok: true, retryAfterSec: 0 };
  const retryAfterSec = Math.max(1, Math.ceil(Number.isFinite(row.retry) ? row.retry : windowMs / 1000));
  return row.count > limit ? { ok: false, retryAfterSec } : { ok: true, retryAfterSec: 0 };
}

/** Count one attempt against `key`; `ok` is false once more than `limit` attempts fall in the window. */
export async function consumeDurable(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const secs = windowMs / 1000;
  try {
    const rows = await prisma.$queryRaw<Row[]>`
      INSERT INTO rate_limits ("key", "count", "windowStart") VALUES (${hashKey(key)}, 1, now())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN rate_limits."windowStart" <= now() - make_interval(secs => ${secs}::double precision)
                       THEN 1 ELSE rate_limits."count" + 1 END,
        "windowStart" = CASE WHEN rate_limits."windowStart" <= now() - make_interval(secs => ${secs}::double precision)
                             THEN now() ELSE rate_limits."windowStart" END
      RETURNING "count", EXTRACT(EPOCH FROM (rate_limits."windowStart" + make_interval(secs => ${secs}::double precision) - now()))::float8 AS retry`;
    if (Math.random() < 0.01) void prisma.$executeRaw`DELETE FROM rate_limits WHERE "windowStart" < now() - interval '1 day'`.catch(() => {});
    return toResult(rows[0], limit, windowMs);
  } catch {
    warnUnavailable("consume");
    return fallback(key, limit, windowMs);
  }
}

/** Read the counter without counting an attempt — used to refuse before expensive work. */
export async function peekDurable(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const secs = windowMs / 1000;
  try {
    const rows = await prisma.$queryRaw<Row[]>`
      SELECT "count", EXTRACT(EPOCH FROM ("windowStart" + make_interval(secs => ${secs}::double precision) - now()))::float8 AS retry
      FROM rate_limits
      WHERE "key" = ${hashKey(key)} AND "windowStart" > now() - make_interval(secs => ${secs}::double precision)`;
    const row = rows[0];
    if (!row) return { ok: true, retryAfterSec: 0 };
    return row.count >= limit
      ? { ok: false, retryAfterSec: Math.max(1, Math.ceil(row.retry)) }
      : { ok: true, retryAfterSec: 0 };
  } catch {
    warnUnavailable("peek");
    return { ok: true, retryAfterSec: 0 };
  }
}
