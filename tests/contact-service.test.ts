import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TPortfolioDatabase } from "@/db";
import {
  contactDuplicateLimits,
  contactMessages,
  contactRateLimits,
  profileSettings,
} from "@/db/schema";
import {
  CONTACT_RATE_LIMIT_MAX_ATTEMPTS,
  extractClientIp,
  hashClientIp,
  hashMessageContent,
  submitContactMessage,
} from "@/lib/contact-service";

interface IStoredMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  ipHash: string;
  contentHash: string;
  createdAt: Date;
}

interface IRateBucket {
  ipHash: string;
  windowStart: Date;
  attemptCount: number;
}

function createFakeContactDb() {
  const rateMap = new Map<string, IRateBucket>();
  const duplicateMap = new Map<string, Date>();
  const messages: IStoredMessage[] = [];
  let nextId = 1;
  let currentWindowMs = 15 * 60 * 1000;
  let contactFormEnabled = true;

  let activeContentHash = "";
  let activeCutoff = new Date(0);

  const dbStub = {
    setWindowMs(ms: number) {
      currentWindowMs = ms;
    },
    setContactFormEnabled(enabled: boolean) {
      contactFormEnabled = enabled;
    },
    messages,
    insert(table: unknown) {
      return {
        values(vals: Record<string, unknown>) {
          if (table === contactRateLimits) {
            return {
              onConflictDoUpdate() {
                return {
                  async returning() {
                    const ipHash = String(vals.ipHash);
                    const nowDate = vals.windowStart as Date;
                    const existing = rateMap.get(ipHash);

                    if (
                      !existing ||
                      nowDate.getTime() - existing.windowStart.getTime() >= currentWindowMs
                    ) {
                      const nextBucket: IRateBucket = {
                        ipHash,
                        windowStart: nowDate,
                        attemptCount: 1,
                      };
                      rateMap.set(ipHash, nextBucket);
                      return [
                        {
                          windowStart: nextBucket.windowStart,
                          attemptCount: nextBucket.attemptCount,
                        },
                      ];
                    }

                    existing.attemptCount += 1;
                    return [
                      {
                        windowStart: existing.windowStart,
                        attemptCount: existing.attemptCount,
                      },
                    ];
                  },
                };
              },
            };
          }

          if (table === contactDuplicateLimits) {
            return {
              onConflictDoUpdate() {
                return {
                  async returning() {
                    const duplicateHash = String(vals.duplicateHash);
                    const windowStart = vals.windowStart as Date;
                    const existingWindowStart = duplicateMap.get(duplicateHash);

                    if (
                      !existingWindowStart ||
                      windowStart.getTime() - existingWindowStart.getTime() >= currentWindowMs
                    ) {
                      duplicateMap.set(duplicateHash, windowStart);
                      return [{ duplicateHash }];
                    }

                    return [];
                  },
                };
              },
            };
          }

          if (table === contactMessages) {
            return {
              async returning() {
                const record: IStoredMessage = {
                  id: nextId++,
                  name: String(vals.name),
                  email: String(vals.email),
                  subject: String(vals.subject),
                  message: String(vals.message),
                  ipHash: String(vals.ipHash),
                  contentHash: String(vals.contentHash),
                  createdAt: vals.createdAt as Date,
                };
                messages.push(record);
                return [{ id: record.id, createdAt: record.createdAt }];
              },
            };
          }

          throw new Error("Unexpected table insert");
        },
      };
    },
    select() {
      return {
        from(table: unknown) {
          if (table === profileSettings) {
            return {
              where() {
                return {
                  async limit() {
                    return [{ contactFormEnabled }];
                  },
                };
              },
            };
          }

          if (table !== contactMessages) {
            throw new Error("Unexpected table select");
          }
          return {
            where() {
              return {
                async limit() {
                  return messages
                    .filter(
                      (m) => m.contentHash === activeContentHash && m.createdAt > activeCutoff,
                    )
                    .slice(0, 1)
                    .map((m) => ({ id: m.id }));
                },
              };
            },
          };
        },
      };
    },
    delete() {
      return {
        async where() {},
      };
    },
  };

  return {
    db: dbStub as unknown as TPortfolioDatabase,
    messages,
    setContactFormEnabled(enabled: boolean) {
      dbStub.setContactFormEnabled(enabled);
    },
    primeDuplicateCheck(email: string, subject: string, message: string, nowMs: number, windowMs: number) {
      activeContentHash = hashMessageContent(email, subject, message);
      activeCutoff = new Date(nowMs - windowMs);
    },
    setWindowMs(ms: number) {
      dbStub.setWindowMs(ms);
    },
  };
}

beforeEach(() => {
  vi.stubEnv("CONTACT_RATE_LIMIT_SALT", "test-contact-rate-limit-salt");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("contact-service helpers", () => {
  it("extracts client IP respecting override and proxy headers", () => {
    const h = new Headers({
      "x-forwarded-for": "203.0.113.10, 10.0.0.1",
      "x-real-ip": "198.51.100.2",
    });

    expect(extractClientIp(h)).toBe("203.0.113.10");
    expect(extractClientIp(h, "192.0.2.55")).toBe("192.0.2.55");
    expect(extractClientIp(new Headers({ "cf-connecting-ip": "198.51.100.77" }))).toBe(
      "198.51.100.77",
    );
    expect(extractClientIp(undefined)).toBe("unknown");
  });

  it("produces deterministic IP and canonical message content hashes", () => {
    expect(hashClientIp("203.0.113.10")).toBe(hashClientIp("203.0.113.10"));
    expect(hashClientIp("203.0.113.10")).not.toBe(hashClientIp("203.0.113.11"));

    expect(
      hashMessageContent("  Alice@Example.COM ", "Hello World", "Line one   line   two"),
    ).toBe(hashMessageContent("alice@example.com", "hello world", "line one line two"));
  });
});

describe("submitContactMessage", () => {
  const baseTime = 1_750_000_000_000;

  it("rejects invalid payloads with VALIDATION_ERROR", async () => {
    const fake = createFakeContactDb();
    const res = await submitContactMessage(fake.db, {
      name: "A",
      email: "invalid",
      subject: "Hi",
      message: "short",
    });

    expect(res.ok).toBe(false);
    if (!res.ok && res.code === "VALIDATION_ERROR") {
      expect(res.status).toBe(400);
      expect(res.fieldErrors?.email).toBeDefined();
    } else {
      throw new Error("Expected VALIDATION_ERROR");
    }
  });

  it("blocks honeypot submissions and instant bot submissions with SPAM_DETECTED", async () => {
    const fake = createFakeContactDb();

    const honeypotRes = await submitContactMessage(
      fake.db,
      {
        name: "Bot Name",
        email: "bot@example.com",
        subject: "Automated message",
        message: "This should trigger the hidden website honeypot field.",
        website: "https://spam-link.example",
        formStartedAt: baseTime - 5000,
      },
      { now: baseTime },
    );
    expect(honeypotRes).toMatchObject({ ok: false, status: 400, code: "SPAM_DETECTED" });

    const fastRes = await submitContactMessage(
      fake.db,
      {
        name: "Speedy Bot",
        email: "bot2@example.com",
        subject: "Fast post",
        message: "Submitted way faster than humanly possible.",
        formStartedAt: baseTime - 200,
      },
      { now: baseTime },
    );
    expect(fastRes).toMatchObject({ ok: false, status: 400, code: "SPAM_DETECTED" });
  });

  it("persists valid submission, detects duplicates, and enforces rate limits", async () => {
    const fake = createFakeContactDb();
    const payload = {
      name: "Rafi Tester",
      email: "tester@example.com",
      subject: "Full-stack opportunity",
      message: "We would like to discuss a Next.js and PostgreSQL engineering project.",
      formStartedAt: baseTime - 5000,
    };

    const first = await submitContactMessage(fake.db, payload, {
      ipOverride: "203.0.113.5",
      now: baseTime,
    });
    expect(first).toMatchObject({ ok: true, status: 201, id: 1 });
    expect(fake.messages).toHaveLength(1);

    // Duplicate message check within duplicate window
    fake.primeDuplicateCheck(payload.email, payload.subject, payload.message, baseTime + 1000, 15 * 60 * 1000);
    const dup = await submitContactMessage(fake.db, payload, {
      ipOverride: "203.0.113.5",
      now: baseTime + 1000,
    });
    expect(dup).toMatchObject({ ok: false, status: 409, code: "DUPLICATE_SUBMISSION" });

    // Submit distinct subjects until hitting rate limit (dup took attempt #2, send 3 more -> total 5)
    for (let i = 3; i <= CONTACT_RATE_LIMIT_MAX_ATTEMPTS; i++) {
      const nextPayload = { ...payload, subject: `Distinct inquiry ${i}` };
      fake.primeDuplicateCheck(
        nextPayload.email,
        nextPayload.subject,
        nextPayload.message,
        baseTime + i * 1000,
        15 * 60 * 1000,
      );
      const okRes = await submitContactMessage(fake.db, nextPayload, {
        ipOverride: "203.0.113.5",
        now: baseTime + i * 1000,
      });
      expect(okRes.ok).toBe(true);
    }

    // Attempt #6 must be rate limited with 429 + retryAfterSeconds
    const overLimitPayload = { ...payload, subject: "Sixth message over limit" };
    fake.primeDuplicateCheck(
      overLimitPayload.email,
      overLimitPayload.subject,
      overLimitPayload.message,
      baseTime + 10_000,
      15 * 60 * 1000,
    );
    const limited = await submitContactMessage(fake.db, overLimitPayload, {
      ipOverride: "203.0.113.5",
      now: baseTime + 10_000,
    });
    expect(limited.ok).toBe(false);
    if (!limited.ok && limited.code === "RATE_LIMITED") {
      expect(limited.status).toBe(429);
      expect(limited.retryAfterSeconds).toBeGreaterThan(0);
    } else {
      throw new Error("Expected RATE_LIMITED");
    }

    // After window expiration, rate limit resets cleanly
    const afterWindowMs = baseTime + 16 * 60 * 1000;
    const resetPayload = {
      ...payload,
      subject: "Message after window reset",
      formStartedAt: afterWindowMs - 4000,
    };
    fake.primeDuplicateCheck(
      resetPayload.email,
      resetPayload.subject,
      resetPayload.message,
      afterWindowMs,
      15 * 60 * 1000,
    );
    const afterReset = await submitContactMessage(fake.db, resetPayload, {
      ipOverride: "203.0.113.5",
      now: afterWindowMs,
    });
    expect(afterReset).toMatchObject({ ok: true, status: 201 });
  });

  it("rejects submissions when the contact form is disabled", async () => {
    const fake = createFakeContactDb();
    fake.setContactFormEnabled(false);

    const result = await submitContactMessage(
      fake.db,
      {
        name: "Rafi Tester",
        email: "tester@example.com",
        subject: "Contact request",
        message: "Please contact me about a project.",
      },
      { now: baseTime },
    );

    expect(result).toMatchObject({
      ok: false,
      status: 503,
      code: "CONTACT_UNAVAILABLE",
    });
    expect(fake.messages).toHaveLength(0);
  });

  it("atomically suppresses concurrent identical submissions", async () => {
    const fake = createFakeContactDb();
    const payload = {
      name: "Rafi Tester",
      email: "tester@example.com",
      subject: "Concurrent inquiry",
      message: "This identical submission should only be stored once.",
    };

    const results = await Promise.all([
      submitContactMessage(fake.db, payload, {
        ipOverride: "203.0.113.10",
        now: baseTime,
      }),
      submitContactMessage(fake.db, payload, {
        ipOverride: "203.0.113.11",
        now: baseTime,
      }),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results.filter((result) => !result.ok && result.code === "DUPLICATE_SUBMISSION"),
    ).toHaveLength(1);
    expect(fake.messages).toHaveLength(1);
  });
});
