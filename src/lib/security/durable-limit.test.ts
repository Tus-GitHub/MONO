import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn(), exec: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: { $queryRaw: mocks.query, $executeRaw: mocks.exec } }));
import { consumeDurable, peekDurable } from "./durable-limit";

beforeEach(() => { vi.resetAllMocks(); mocks.exec.mockResolvedValue(1); });

it("allows attempts up to the limit and refuses the next one with a retry time", async () => {
  mocks.query.mockResolvedValueOnce([{ count: 3, retry: 42.2 }]);
  expect(await consumeDurable("login:1.2.3.4", 3, 60_000)).toEqual({ ok: true, retryAfterSec: 0 });
  mocks.query.mockResolvedValueOnce([{ count: 4, retry: 42.2 }]);
  expect(await consumeDurable("login:1.2.3.4", 3, 60_000)).toEqual({ ok: false, retryAfterSec: 43 });
});

it("never stores the raw key (no IP or email in the database)", async () => {
  mocks.query.mockResolvedValue([{ count: 1, retry: 10 }]);
  await consumeDurable("login-failures:person@example.test", 5, 60_000);
  const sent = JSON.stringify(mocks.query.mock.calls[0].slice(1));
  expect(sent).not.toContain("person@example.test");
  expect(sent).toMatch(/[0-9a-f]{64}/);
});

it("falls back to the in-memory limiter when the database is unreachable, and says so once", async () => {
  const warn = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.query.mockRejectedValue(new Error("db down"));
  expect((await consumeDurable("fallback-key", 2, 60_000)).ok).toBe(true);
  expect((await consumeDurable("fallback-key", 2, 60_000)).ok).toBe(true);
  expect((await consumeDurable("fallback-key", 2, 60_000)).ok).toBe(false);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0][0])).toContain("[ratelimit] shared limiter unavailable");
  expect(String(warn.mock.calls[0][0])).not.toContain("fallback-key");
  warn.mockRestore();
});

it("peeks without counting and fails open on database errors", async () => {
  mocks.query.mockResolvedValueOnce([{ count: 10, retry: 120 }]);
  expect(await peekDurable("k", 10, 900_000)).toEqual({ ok: false, retryAfterSec: 120 });
  mocks.query.mockResolvedValueOnce([]);
  expect((await peekDurable("k", 10, 900_000)).ok).toBe(true);
  mocks.query.mockRejectedValueOnce(new Error("db down"));
  expect((await peekDurable("k", 10, 900_000)).ok).toBe(true);
});
