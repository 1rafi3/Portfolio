import { afterEach, describe, expect, it, vi } from "vitest";

import type { TPortfolioDatabase } from "@/db";
import { authRateLimits } from "@/db/schema";
import { consumeRateLimitBucket, getRateLimitSalt } from "@/lib/rate-limit";

const spec = {
  table: authRateLimits,
  keyColumn: authRateLimits.bucketKey,
  windowStartColumn: authRateLimits.windowStart,
  attemptCountColumn: authRateLimits.attemptCount,
  updatedAtColumn: authRateLimits.updatedAt,
  keyFieldName: "bucketKey" as const,
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("rate-limit storage safety", () => {
  it("prunes expired buckets before creating or incrementing a bucket", async () => {
    const operations: string[] = [];
    const nowMs = 1_800_000_000_000;
    const db = {
      delete(table: unknown) {
        expect(table).toBe(authRateLimits);
        return {
          where(condition: unknown) {
            expect(condition).toBeDefined();
            operations.push("prune");
            return Promise.resolve();
          },
        };
      },
      insert(table: unknown) {
        expect(table).toBe(authRateLimits);
        return {
          values() {
            return {
              onConflictDoUpdate() {
                return {
                  async returning() {
                    operations.push("upsert");
                    return [{ windowStart: new Date(nowMs), attemptCount: 1 }];
                  },
                };
              },
            };
          },
        };
      },
    } as unknown as TPortfolioDatabase;

    const result = await consumeRateLimitBucket(db, spec, "bucket", {
      windowMs: 60_000,
      maxAttempts: 3,
      nowMs,
    });

    expect(result.allowed).toBe(true);
    expect(operations).toEqual(["prune", "upsert"]);
  });

  it("fails closed when no configured HMAC secret is available", () => {
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("CONTACT_RATE_LIMIT_SALT", "");

    expect(() => getRateLimitSalt(["CONTACT_RATE_LIMIT_SALT", "AUTH_SECRET"])).toThrow(
      /HMAC secret is not configured/,
    );
  });
});
