/**
 * Per-instance sliding-window limiter. It is the cheap tier for per-user limits and the fallback
 * when the shared PostgreSQL limiter (`durable-limit.ts`) is unreachable.
 */
const HITS = new Map<string, number[]>();
let lastSweep = 0;

function sweep(now: number): void {
  for (const [key, times] of HITS) {
    const live = times.filter((t) => now - t < 3_600_000);
    if (live.length === 0) HITS.delete(key);
    else HITS.set(key, live);
  }
}

export interface RateLimitResult {
  ok: boolean;
  retryAfterSec: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  if (now - lastSweep > 60_000) {
    sweep(now);
    lastSweep = now;
  }
  const times = (HITS.get(key) ?? []).filter((t) => now - t < windowMs);
  if (times.length >= limit) {
    HITS.set(key, times);
    return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - times[0])) / 1000) };
  }
  times.push(now);
  HITS.set(key, times);
  return { ok: true, retryAfterSec: 0 };
}
