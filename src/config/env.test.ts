import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A running production server, configured well except for what each test changes. */
function stubProduction(databaseUrl: string) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PHASE", "");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("ALLOW_LOCAL_DATABASE", "");
  vi.stubEnv("DATABASE_URL", databaseUrl);
  vi.stubEnv("AUTH_SECRET", "a".repeat(16) + "Zq8vR2pL6mN0xT4w");
  vi.stubEnv("DATA_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  vi.stubEnv("APP_URL", "https://amor.example.org");
  vi.stubEnv("EMAIL_DRIVER", "console");
  vi.stubEnv("STORAGE_DRIVER", "local");
}

const loadEnv = () => import("./env");
const LOCAL_DB = "postgresql://app:pw@127.0.0.1:5432/amor";

describe("production DATABASE_URL guard", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects a localhost database in production by default", async () => {
    stubProduction(LOCAL_DB);
    await expect(loadEnv()).rejects.toThrow(/DATABASE_URL: points at localhost/);
  });

  it("allows it on a self-hosted server that opts in", async () => {
    stubProduction(LOCAL_DB);
    vi.stubEnv("ALLOW_LOCAL_DATABASE", "true");
    await expect(loadEnv()).resolves.toMatchObject({ env: { ALLOW_LOCAL_DATABASE: true } });
  });

  it("ignores the opt-in on Vercel", async () => {
    stubProduction(LOCAL_DB);
    vi.stubEnv("ALLOW_LOCAL_DATABASE", "true");
    vi.stubEnv("VERCEL", "1");
    await expect(loadEnv()).rejects.toThrow(/points at localhost/);
  });

  it("accepts a remote database without the opt-in", async () => {
    stubProduction("postgresql://app:pw@db.example.org/amor?sslmode=require");
    await expect(loadEnv()).resolves.toBeDefined();
  });
});
