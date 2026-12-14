import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ exec: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: { $executeRaw: mocks.exec } }));
import { logEvent } from "./app-log";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.exec.mockResolvedValue(1);
  process.env.MONO_LOG_DB = "1";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("writes a redacted, de-duplicating row and prints a console line", async () => {
  const error = new Error("cannot reach person@example.test at 203.0.113.9");
  await logEvent({ level: "ERROR", source: "email", message: "send failed for person@example.test", error, route: "/api/x?token=secret" });
  expect(console.error).toHaveBeenCalledOnce();
  const call = mocks.exec.mock.calls[0];
  const sql = String(call[0].join("?"));
  expect(sql).toContain("ON CONFLICT");
  const values = JSON.stringify(call.slice(1));
  expect(values).not.toMatch(/person@example\.test|203\.0\.113\.9|token=secret/);
  expect(values).toContain("[email]");
  expect(values).toContain("/api/x");
});

it("writes a repeated identical event only once per interval", async () => {
  await logEvent({ level: "WARN", source: "ratelimit", message: "blocked login (retry in 5s)" });
  await logEvent({ level: "WARN", source: "ratelimit", message: "blocked login (retry in 7s)" });
  expect(mocks.exec).toHaveBeenCalledTimes(1);
});

it("never throws when the database is down", async () => {
  mocks.exec.mockRejectedValue(new Error("db down"));
  await expect(logEvent({ level: "ERROR", source: "server", message: "boom" })).resolves.toBeUndefined();
  expect(console.error).toHaveBeenCalled();
});
