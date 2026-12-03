import crypto from "crypto";
import { eq, lte, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import type { TPortfolioDatabase } from "@/db";

export interface IRateLimitConsumeResult {
  allowed: boolean;
  attemptCount: number;
  retryAfterSeconds: number;
}

export interface IRateLimitTableSpec {
  table: PgTable;
  keyColumn: PgColumn;
  windowStartColumn: PgColumn;
  attemptCountColumn: PgColumn;
  updatedAtColumn: PgColumn;
  keyFieldName: "ipHash" | "bucketKey";
}

export function extractClientIp(headers?: Headers, ipOverride?: string): string {
  if (ipOverride?.trim()) return ipOverride.trim();
  if (!headers) return "unknown";

  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  return "unknown";
}

export function getRateLimitSalt(envKeys: string[]): string {
  for (const key of envKeys) {
    const val = process.env[key]?.trim();
    if (val) return val;
  }
  throw new Error("A rate-limit HMAC secret is not configured.");
}

export function hashRateLimitKey(rawValue: string, salt: string): string {
  return crypto.createHmac("sha256", salt).update(rawValue).digest("hex");
}

export async function consumeRateLimitBucket(
  db: TPortfolioDatabase,
  spec: IRateLimitTableSpec,
  keyValue: string,
  options: {
    windowMs: number;
    maxAttempts: number;
    nowMs?: number;
  },
): Promise<IRateLimitConsumeResult> {
  const nowMs = options.nowMs ?? Date.now();
  const nowDate = new Date(nowMs);
  const expiredThreshold = new Date(nowMs - options.windowMs);

  const insertPayload =
    spec.keyFieldName === "ipHash"
      ? { ipHash: keyValue, windowStart: nowDate, attemptCount: 1, updatedAt: nowDate }
      : { bucketKey: keyValue, windowStart: nowDate, attemptCount: 1, updatedAt: nowDate };

  await db.delete(spec.table).where(lte(spec.windowStartColumn, expiredThreshold));

  const [rateRow] = await db
    .insert(spec.table)
    .values(insertPayload)
    .onConflictDoUpdate({
      target: spec.keyColumn,
      set: {
        attemptCount: sql<number>`CASE WHEN ${spec.windowStartColumn} <= ${expiredThreshold} THEN 1 ELSE ${spec.attemptCountColumn} + 1 END`,
        windowStart: sql<Date>`CASE WHEN ${spec.windowStartColumn} <= ${expiredThreshold} THEN ${nowDate} ELSE ${spec.windowStartColumn} END`,
        updatedAt: nowDate,
      },
    })
    .returning({
      windowStart: spec.windowStartColumn,
      attemptCount: spec.attemptCountColumn,
    });

  const attemptCount = Number(rateRow?.attemptCount ?? 1);
  if (rateRow && attemptCount > options.maxAttempts) {
    const windowStartDate = rateRow.windowStart instanceof Date
      ? rateRow.windowStart
      : new Date(String(rateRow.windowStart));
    const windowEndsMs = windowStartDate.getTime() + options.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((windowEndsMs - nowMs) / 1000));
    return {
      allowed: false,
      attemptCount,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    attemptCount,
    retryAfterSeconds: 0,
  };
}

export async function resetRateLimitBucket(
  db: TPortfolioDatabase,
  spec: IRateLimitTableSpec,
  keyValue: string,
): Promise<void> {
  await db.delete(spec.table).where(eq(spec.keyColumn, keyValue));
}
