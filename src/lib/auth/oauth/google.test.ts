import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  accountFind: vi.fn(), accountCreate: vi.fn(), userFindUnique: vi.fn(), userFindOrThrow: vi.fn(), userUpdate: vi.fn(), userCreate: vi.fn(),
  sessions: vi.fn(), resets: vi.fn(), push: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/config/env", () => ({ env: { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret", APP_URL: "https://mono.test" }, googleOAuthConfigured: true }));
vi.mock("@/lib/auth/registration-policy", () => ({ assertEmailCanRegister: async (_tx: unknown, email: string) => ({ email, moderationEmailHash: "hash" }) }));
vi.mock("@/lib/db/serializable", () => ({ serializable: (work: (tx: unknown) => unknown) => work({
  account: { findUnique: mocks.accountFind, create: mocks.accountCreate },
  user: { findUnique: mocks.userFindUnique, findUniqueOrThrow: mocks.userFindOrThrow, update: mocks.userUpdate, create: mocks.userCreate },
  authSession: { updateMany: mocks.sessions }, passwordResetToken: { deleteMany: mocks.resets }, pushSubscription: { deleteMany: mocks.push },
  $queryRaw: async () => [],
}) }));
import { upsertUserFromOAuthProfile } from "./google";

const profile = { provider: "GOOGLE" as never, providerAccountId: "g-1", email: "Owner@Example.test", name: "Owner" };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.accountFind.mockResolvedValue(null);
});

it("destroys the password and sessions of an unverified account when the real mailbox owner links Google", async () => {
  const impostor = { id: "u1", emailVerified: null, deletedAt: null, blockedAt: null, passwordHash: "attacker-hash", tokenVersion: 0 };
  mocks.userFindUnique.mockResolvedValue(impostor);
  mocks.userFindOrThrow.mockResolvedValue(impostor);
  mocks.userUpdate.mockResolvedValue({ ...impostor, emailVerified: new Date(), passwordHash: null, tokenVersion: 1 });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const user = await upsertUserFromOAuthProfile(profile);
  expect(String(warn.mock.calls[0][0])).toContain("[auth] unverified password account claimed");
  warn.mockRestore();
  expect(mocks.userUpdate).toHaveBeenCalledWith({
    where: { id: "u1" },
    data: { emailVerified: expect.any(Date), passwordHash: null, tokenVersion: { increment: 1 } },
  });
  expect(mocks.sessions).toHaveBeenCalledOnce();
  expect(mocks.resets).toHaveBeenCalledWith({ where: { userId: "u1" } });
  expect(mocks.push).toHaveBeenCalledWith({ where: { userId: "u1" } });
  expect(user.tokenVersion).toBe(1);
  expect(mocks.accountCreate).toHaveBeenCalledOnce();
});

it("keeps the password and sessions of an account whose email was already verified", async () => {
  const owner = { id: "u2", emailVerified: new Date(), deletedAt: null, blockedAt: null, passwordHash: "real-hash", tokenVersion: 3 };
  mocks.userFindUnique.mockResolvedValue(owner);
  mocks.userFindOrThrow.mockResolvedValue(owner);
  const user = await upsertUserFromOAuthProfile(profile);
  expect(mocks.userUpdate).not.toHaveBeenCalled();
  expect(mocks.sessions).not.toHaveBeenCalled();
  expect(user.tokenVersion).toBe(3);
});

it("refuses a blocked account before changing anything", async () => {
  const blocked = { id: "u3", emailVerified: null, deletedAt: null, blockedAt: new Date() };
  mocks.userFindUnique.mockResolvedValue(blocked);
  mocks.userFindOrThrow.mockResolvedValue(blocked);
  await expect(upsertUserFromOAuthProfile(profile)).rejects.toThrow("unavailable");
  expect(mocks.userUpdate).not.toHaveBeenCalled();
});
