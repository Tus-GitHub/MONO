-- Operational log for the admin "Logs" view. Rows are deduplicated by "fingerprint" (same
-- level + source + route + message shape), so a repeating error is one row with a rising
-- "count" instead of thousands of rows. Messages are redacted before they are stored: no
-- emails, IPs, tokens, ids or connection strings.
CREATE TABLE "app_logs" (
  "id" TEXT PRIMARY KEY,
  "fingerprint" TEXT NOT NULL,
  "level" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "detail" TEXT,
  "route" TEXT,
  "count" INTEGER NOT NULL DEFAULT 1,
  "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("level" IN ('INFO', 'WARN', 'ERROR')),
  CHECK ("count" > 0)
);
CREATE UNIQUE INDEX "app_logs_fingerprint_key" ON "app_logs"("fingerprint");
CREATE INDEX "app_logs_lastSeenAt_idx" ON "app_logs"("lastSeenAt");
CREATE INDEX "app_logs_level_lastSeenAt_idx" ON "app_logs"("level", "lastSeenAt");
CREATE INDEX "app_logs_source_lastSeenAt_idx" ON "app_logs"("source", "lastSeenAt");
