import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), count: vi.fn(), many: vi.fn(), group: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { appLog: { count: mocks.count, findMany: mocks.many, groupBy: mocks.group } } }));
import { getAdminLogs } from "./admin-logs-service";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue({ id: "admin" });
  mocks.count.mockResolvedValue(60);
  mocks.many.mockResolvedValue([]);
  mocks.group.mockResolvedValue([{ level: "ERROR", _sum: { count: 4 } }]);
});

it("requires an admin before reading anything", async () => {
  mocks.admin.mockRejectedValue(new Error("not admin"));
  await expect(getAdminLogs({})).rejects.toThrow("not admin");
  expect(mocks.many).not.toHaveBeenCalled();
});

it("filters by level, area and text, and pages 25 at a time", async () => {
  const data = await getAdminLogs({ level: "ERROR", source: "auth", search: "throttled", page: "2" });
  const args = mocks.many.mock.calls[0][0];
  expect(args.where.level).toBe("ERROR");
  expect(args.where.source).toBe("auth");
  expect(args.where.OR).toHaveLength(3);
  expect(args.skip).toBe(25);
  expect(args.take).toBe(25);
  expect(data.pages).toBe(3);
  expect(data.last24h).toEqual({ ERROR: 4, WARN: 0 });
});

it("ignores malformed filters instead of failing", async () => {
  await getAdminLogs({ level: "DROP", source: "a;b", page: "-5" });
  const args = mocks.many.mock.calls[0][0];
  expect(args.where.level).toBeUndefined();
  expect(args.where.source).toBeUndefined();
  expect(args.skip).toBe(0);
});
