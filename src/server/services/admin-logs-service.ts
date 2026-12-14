import "server-only";

import { z } from "zod";
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/admin";

const PAGE_SIZE = 25;
const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const querySchema = z.object({
  level: z.enum(["ALL", "ERROR", "WARN", "INFO"]).default("ALL").catch("ALL"),
  source: z.string().trim().max(40).regex(/^[a-z0-9_-]*$/i).default("").catch(""),
  search: z.string().trim().max(80).default("").catch(""),
  page: z.coerce.number().int().min(1).max(10000).default(1).catch(1),
});

export type AdminLogQuery = z.infer<typeof querySchema>;

/** Admin-only, read-only view of the redacted `app_logs` table, newest activity first. */
export async function getAdminLogs(rawParams: Record<string, unknown>) {
  await requireAdmin();
  const query = querySchema.parse({
    level: first(rawParams.level), source: first(rawParams.source), search: first(rawParams.search), page: first(rawParams.page),
  });
  const where: Prisma.AppLogWhereInput = {
    ...(query.level !== "ALL" ? { level: query.level } : {}),
    ...(query.source ? { source: query.source } : {}),
    ...(query.search ? { OR: [
      { message: { contains: query.search, mode: "insensitive" } },
      { detail: { contains: query.search, mode: "insensitive" } },
      { route: { contains: query.search, mode: "insensitive" } },
    ] } : {}),
  };
  const since = new Date(Date.now() - 24 * 60 * 60_000);
  const [total, rows, sources, recent] = await Promise.all([
    prisma.appLog.count({ where }),
    prisma.appLog.findMany({
      where, orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }], skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    }),
    prisma.appLog.findMany({ distinct: ["source"], select: { source: true }, orderBy: { source: "asc" }, take: 50 }),
    prisma.appLog.groupBy({ by: ["level"], where: { lastSeenAt: { gte: since } }, _sum: { count: true } }),
  ]);
  const last24h = (level: string) => recent.find((row) => row.level === level)?._sum.count ?? 0;
  return {
    query, total, rows, page: query.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    sources: sources.map((row) => row.source),
    last24h: { ERROR: last24h("ERROR"), WARN: last24h("WARN") },
  };
}
