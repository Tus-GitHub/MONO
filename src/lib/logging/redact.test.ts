import { expect, it } from "vitest";
import { normaliseForFingerprint, redact, tidyStack, truncate } from "./redact";

it("removes emails, IP addresses, links, bearer tokens and long ids", () => {
  const out = redact("failed for person@example.test from 203.0.113.9 via https://x.test/reset?token=abcdefghijklmnopqrstuvwx using Bearer abc.def-ghi and user cm1x2y3z4a5b6c7d8e9f0g1h2 on postgresql://u:p@host/db");
  expect(out).not.toMatch(/person@example\.test|203\.0\.113\.9|token=|abc\.def|cm1x2y3z4a5b6c7d8e9f0g1h2|u:p@host/);
  expect(out).toContain("[email]");
  expect(out).toContain("[ip]");
  expect(out).toContain("[url]");
  expect(out).toContain("Bearer [token]");
});

it("keeps ordinary diagnostic text readable", () => {
  expect(redact("PrismaClientKnownRequestError: relation rate_limits does not exist")).toBe("PrismaClientKnownRequestError: relation rate_limits does not exist");
});

it("treats messages that differ only by numbers as one event", () => {
  expect(normaliseForFingerprint("blocked login (retry in 43s)")).toBe(normaliseForFingerprint("blocked login (retry in 9s)"));
});

it("shortens stack paths and truncates long text", () => {
  expect(tidyStack("at fn (/var/task/src/app/x.ts:1:2)")).toBe("at fn (src/app/x.ts:1:2)");
  expect(truncate("abcdef", 4)).toBe("abc…");
});
