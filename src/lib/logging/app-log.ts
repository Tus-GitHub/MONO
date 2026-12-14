import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { normaliseForFingerprint, redact, tidyStack, truncate } from "./redact";

/**
 * Operational log that the admin "Logs" view reads.
 *
 * - Every event is also written to the console (so Vercel Logs keeps working).
 * - The database copy is redacted, de-duplicated by fingerprint (a repeating error is one row
 *   with a rising count) and pruned automatically.
 * - Logging must never break the request: every failure here is swallowed.
 */
export type LogLevel = "INFO" | "WARN" | "ERROR";

export interface LogEventInput {
  level: LogLevel;
  /** Short area name: "auth", "ratelimit", "upload", "places", "server", "email"… */
  source: string;
  message: string;
  error?: unknown;
  /** A route *pattern* such as `/invite/[token]`, never a real URL. */
  route?: string;
}

const RETENTION_DAYS = 30;
const MAX_ROWS = 3000;
const WRITE_GAP_MS = 30_000;
const lastWrite = new Map<string, number>();

function describeError(error: unknown): string | undefined {
  if (error === undefined || error === null) return undefined;
  const head = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const frames = error instanceof Error && error.stack ? tidyStack(error.stack).split("\n").slice(1, 7).join("\n") : "";
  return truncate(redact([head, frames].filter(Boolean).join("\n")), 1500);
}

function dbWritesEnabled(): boolean {
  return process.env.MONO_LOG_DB === "1" || process.env.NODE_ENV !== "test";
}

interface Prepared { level: LogLevel; source: string; message: string; detail?: string; route?: string }

function prepare(input: LogEventInput): Prepared {
  const source = truncate(redact(input.source), 40);
  const message = truncate(redact(input.message), 400);
  const detail = describeError(input.error);
  const route = input.route ? truncate(redact(input.route.split("?")[0]), 200) : undefined;
  const line = `[${source}] ${message}${detail ? ` | ${detail.split("\n")[0]}` : ""}`;
  if (input.level === "ERROR") console.error(line);
  else console.warn(line);
  return { level: input.level, source, message, detail, route };
}

async function persist(entry: Prepared): Promise<void> {
  try {
    if (!dbWritesEnabled()) return;
    const fingerprint = createHash("sha256")
      .update([entry.level, entry.source, entry.route ?? "", normaliseForFingerprint(entry.message)].join("|"))
      .digest("hex");
    const now = Date.now();
    if (now - (lastWrite.get(fingerprint) ?? 0) < WRITE_GAP_MS) return;
    lastWrite.set(fingerprint, now);
    if (lastWrite.size > 500) lastWrite.clear();

    const { prisma } = await import("@/lib/db/prisma");
    await Promise.race([
      prisma.$executeRaw`
        INSERT INTO app_logs ("id", "fingerprint", "level", "source", "message", "detail", "route")
        VALUES (${randomUUID()}, ${fingerprint}, ${entry.level}, ${entry.source}, ${entry.message}, ${entry.detail ?? null}, ${entry.route ?? null})
        ON CONFLICT ("fingerprint") DO UPDATE SET
          "count" = app_logs."count" + 1,
          "lastSeenAt" = now(),
          "detail" = COALESCE(EXCLUDED."detail", app_logs."detail")`,
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
    if (Math.random() < 0.02) {
      await prisma.$executeRaw`DELETE FROM app_logs WHERE "lastSeenAt" < now() - make_interval(days => ${RETENTION_DAYS}::int)`;
      await prisma.$executeRaw`DELETE FROM app_logs WHERE id IN (SELECT id FROM app_logs ORDER BY "lastSeenAt" DESC OFFSET ${MAX_ROWS}::int)`;
    }
  } catch {
    // Logging is best effort; the console line already exists.
  }
}

/** Awaitable form, for code that can wait (instrumentation, workers). */
export async function logEvent(input: LogEventInput): Promise<void> {
  try { await persist(prepare(input)); } catch { /* never break the caller */ }
}

/**
 * Fire-and-forget form for code that cannot await. The console line is printed immediately; the
 * database write uses Next's `after()` when inside a request so it completes after the response.
 */
export function report(input: LogEventInput): void {
  try {
    const entry = prepare(input);
    void import("next/server")
      .then(({ after }) => { try { after(() => persist(entry)); } catch { void persist(entry); } })
      .catch(() => void persist(entry));
  } catch { /* never break the caller */ }
}

export const reportError = (source: string, message: string, error?: unknown, route?: string) =>
  report({ level: "ERROR", source, message, error, route });
export const reportWarn = (source: string, message: string, route?: string) =>
  report({ level: "WARN", source, message, route });
