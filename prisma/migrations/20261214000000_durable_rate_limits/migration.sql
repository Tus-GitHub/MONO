-- Shared, serverless-safe rate-limit counters. "key" is a SHA-256 of the limiter tag + client/account
-- identity, so no IP address or email is ever stored.
CREATE TABLE "rate_limits" (
  "key" TEXT PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "rate_limits_windowStart_idx" ON "rate_limits"("windowStart");
