import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findFirst: vi.fn(), peek: vi.fn(), consume: vi.fn(), verify: vi.fn(), alias: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/config/env", () => ({ env: { APP_URL: "https://mono.test" } }));
vi.mock("@/lib/email", () => ({ sendPasswordResetEmail: vi.fn() }));
vi.mock("@/lib/auth/password", () => ({ hashPassword: vi.fn(), needsRehash: () => false, verifyPassword: mocks.verify }));
vi.mock("@/lib/auth/registration-policy", () => ({ resolveLoginEmail: async (e: string) => e.toLowerCase(), assertEmailCanRegister: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { user: { findFirst: mocks.findFirst } } }));
vi.mock("@/lib/security/durable-limit", () => ({ peekDurable: mocks.peek, consumeDurable: mocks.consume }));
vi.mock("@/lib/security/rate-limit", () => ({ retryMessage: (s: number) => `wait ${s}` }));
import { authenticate } from "./auth-service";

const input = { email: "A@Example.test", password: "x" };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.peek.mockResolvedValue({ ok: true, retryAfterSec: 0 });
  mocks.consume.mockResolvedValue({ ok: true, retryAfterSec: 0 });
});

it("refuses before any password work once the account has too many recent failures", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.peek.mockResolvedValue({ ok: false, retryAfterSec: 300 });
  await expect(authenticate(input as never)).rejects.toThrow("wait 300");
  expect(String(warn.mock.calls[0][0])).toContain("[auth] sign-in refused");
  expect(String(warn.mock.calls[0][0])).not.toContain("example.test");
  warn.mockRestore();
  expect(mocks.findFirst).not.toHaveBeenCalled();
  expect(mocks.verify).not.toHaveBeenCalled();
});

it("counts a failed attempt against the account, including for unknown emails", async () => {
  mocks.findFirst.mockResolvedValue(null);
  mocks.verify.mockResolvedValue(false);
  await expect(authenticate(input as never)).rejects.toThrow("Incorrect email or password.");
  expect(mocks.consume).toHaveBeenCalledWith("login-failures:a@example.test", 10, 900_000);
});

it("does not count a successful sign-in", async () => {
  mocks.findFirst.mockResolvedValue({ id: "u", email: "a@example.test", name: "A", tokenVersion: 0, passwordHash: "h" });
  mocks.verify.mockResolvedValue(true);
  await expect(authenticate(input as never)).resolves.toMatchObject({ id: "u" });
  expect(mocks.consume).not.toHaveBeenCalled();
});
