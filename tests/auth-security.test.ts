import { NextRequest } from "next/server";
import { sealData, unsealData } from "iron-session";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TPortfolioDatabase } from "@/db";
import { adminSessions, adminUsers, authRateLimits, type AdminRole } from "@/db/schema";
import { middleware } from "@/middleware";
import {
  authenticateAdmin,
  isAuthorizedAdminRole,
  LOGIN_IDENTIFIER_MAX_ATTEMPTS,
  revokeAdminSession,
  validateAdminSession,
} from "@/lib/auth/auth-service";
import { verifySameOriginRequest } from "@/lib/auth/csrf";
import { getRateLimitSalt } from "@/lib/rate-limit";
import {
  hashPassword,
  verifyPassword,
  verifyPasswordConstantTime,
} from "@/lib/auth/password";
import {
  ADMIN_SESSION_COOKIE_NAME,
  getSessionOptions,
  isAuthSecretConfigured,
  type IAdminCookiePayload,
} from "@/lib/auth/session-config";

const TEST_AUTH_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
const PREV_AUTH_SECRET = "fedcba9876543210fedcba9876543210fedcba9876543210";

interface IStoredAdminUser {
  id: number;
  email: string;
  username: string;
  name: string;
  passwordHash: string;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt: Date | null;
  updatedAt: Date;
}

interface IStoredAdminSession {
  id: string;
  adminUserId: number;
  expiresAt: Date;
  lastRotatedAt: Date;
  revokedAt: Date | null;
  ipHash: string;
  userAgent: string | null;
  createdAt: Date;
}

interface IStoredRateBucket {
  bucketKey: string;
  windowStart: Date;
  attemptCount: number;
}

function createFakeAuthDb(seedUsers: IStoredAdminUser[]) {
  const users = [...seedUsers];
  const sessions: IStoredAdminSession[] = [];
  const rateBuckets = new Map<string, IStoredRateBucket>();
  const windowMs = 15 * 60 * 1000;

  let lookupIdentifier = "";
  let sessionLookup: { sessionId: string; adminUserId: number } | null = null;
  let lastDeletedBucketKey = "";
  let allowRotationClaim = true;

  const dbStub = {
    users,
    sessions,
    rateBuckets,
    insert(table: unknown) {
      return {
        values(vals: Record<string, unknown>) {
          if (table === authRateLimits) {
            return {
              onConflictDoUpdate() {
                return {
                  async returning() {
                    const key = String(vals.bucketKey);
                    const nowDate = vals.windowStart as Date;
                    const existing = rateBuckets.get(key);
                    if (!existing || nowDate.getTime() - existing.windowStart.getTime() >= windowMs) {
                      const next: IStoredRateBucket = {
                        bucketKey: key,
                        windowStart: nowDate,
                        attemptCount: 1,
                      };
                      rateBuckets.set(key, next);
                      return [{ windowStart: next.windowStart, attemptCount: next.attemptCount }];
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

          if (table === adminSessions) {
            sessions.push({
              id: String(vals.id),
              adminUserId: Number(vals.adminUserId),
              expiresAt: vals.expiresAt as Date,
              lastRotatedAt: vals.lastRotatedAt as Date,
              revokedAt: null,
              ipHash: String(vals.ipHash),
              userAgent: (vals.userAgent as string | null) ?? null,
              createdAt: vals.createdAt as Date,
            });
            return Promise.resolve();
          }

          throw new Error("Unexpected insert table");
        },
      };
    },
    select(fields?: Record<string, unknown>) {
      return {
        from(table: unknown) {
          if (table === adminUsers) {
            return {
              where() {
                return {
                  async limit() {
                    const found = users.find(
                      (u) => u.email === lookupIdentifier || u.username === lookupIdentifier,
                    );
                    return found ? [found] : [];
                  },
                };
              },
            };
          }

          if (table === adminSessions && fields) {
            return {
              innerJoin() {
                return {
                  where() {
                    return {
                      async limit() {
                        if (!sessionLookup) return [];
                        const sess = sessions.find(
                          (s) =>
                            s.id === sessionLookup?.sessionId &&
                            s.adminUserId === sessionLookup?.adminUserId &&
                            s.revokedAt === null &&
                            s.expiresAt.getTime() > Date.now(),
                        );
                        if (!sess) return [];
                        const usr = users.find((u) => u.id === sess.adminUserId);
                        if (!usr) return [];
                        return [
                          {
                            sessionId: sess.id,
                            sessionUserId: sess.adminUserId,
                            expiresAt: sess.expiresAt,
                            lastRotatedAt: sess.lastRotatedAt,
                            ipHash: sess.ipHash,
                            userAgent: sess.userAgent,
                            userId: usr.id,
                            email: usr.email,
                            username: usr.username,
                            name: usr.name,
                            role: usr.role,
                            isActive: usr.isActive,
                            lastLoginAt: usr.lastLoginAt,
                          },
                        ];
                      },
                    };
                  },
                };
              },
            };
          }

          throw new Error("Unexpected select table");
        },
      };
    },
    update(table: unknown) {
      return {
        set(vals: Record<string, unknown>) {
          return {
            where() {
              if (table === adminUsers && vals.lastLoginAt) {
                const usr = users.find(
                  (u) => u.email === lookupIdentifier || u.username === lookupIdentifier,
                );
                if (usr) {
                  usr.lastLoginAt = vals.lastLoginAt as Date;
                }
              }
              if (table === adminSessions && vals.revokedAt) {
                const targetId = sessionLookup?.sessionId;
                const sess = sessions.find((s) => s.id === targetId && s.revokedAt === null);
                if (sess && allowRotationClaim) {
                  sess.revokedAt = vals.revokedAt as Date;
                }
                return {
                  async returning() {
                    return sess && allowRotationClaim
                      ? [{ sessionId: sess.id }]
                      : [];
                  },
                };
              }
              return Promise.resolve();
            },
          };
        },
      };
    },
    delete(table: unknown) {
      return {
        async where() {
          if (table === authRateLimits && lastDeletedBucketKey) {
            rateBuckets.delete(lastDeletedBucketKey);
          }
        },
      };
    },
  };

  return {
    db: dbStub as unknown as TPortfolioDatabase,
    sessions,
    rateBuckets,
    setIdentifier(id: string) {
      lookupIdentifier = id.trim().toLowerCase();
    },
    setSessionLookup(sessionId: string, adminUserId: number) {
      sessionLookup = { sessionId, adminUserId };
    },
    setDeletedBucketKey(key: string) {
      lastDeletedBucketKey = key;
    },
    setRotationClaimAllowed(allowed: boolean) {
      allowRotationClaim = allowed;
    },
  };
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", TEST_AUTH_SECRET);
  vi.unstubAllEnvs();
  vi.stubEnv("AUTH_SECRET", TEST_AUTH_SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Argon2id password hashing and verification", () => {
  it("hashes with Argon2id, uses random salts, and verifies correctly", async () => {
    const hash1 = await hashPassword("StrongOwnerPass!2026");
    const hash2 = await hashPassword("StrongOwnerPass!2026");

    expect(hash1.startsWith("$argon2id$")).toBe(true);
    expect(hash1).not.toBe(hash2);

    expect(await verifyPassword(hash1, "StrongOwnerPass!2026")).toBe(true);
    expect(await verifyPassword(hash1, "WrongPassword123!")).toBe(false);
    expect(await verifyPassword("corrupted-hash", "StrongOwnerPass!2026")).toBe(false);
    expect(await verifyPasswordConstantTime(null, "probe-password")).toBe(false);
  });
});

describe("Session config, cookie sealing, and CSRF checks", () => {
  it("enforces secret length, sets HttpOnly/SameSite/Secure options, and supports rotation", async () => {
    expect(isAuthSecretConfigured()).toBe(true);

    vi.stubEnv("AUTH_SECRET", "too-short");
    expect(isAuthSecretConfigured()).toBe(false);
    expect(() => getSessionOptions()).toThrow(/AUTH_SECRET/);

    vi.stubEnv("AUTH_SECRET", TEST_AUTH_SECRET);
    vi.stubEnv("AUTH_SECRET_PREVIOUS", PREV_AUTH_SECRET);
    vi.stubEnv("NODE_ENV", "production");

    const opts = getSessionOptions();
    expect(opts.cookieName).toBe(ADMIN_SESSION_COOKIE_NAME);
    expect(opts.cookieOptions?.httpOnly).toBe(true);
    expect(opts.cookieOptions?.sameSite).toBe("lax");
    expect(opts.cookieOptions?.secure).toBe(true);

    // Seal with previous secret and verify new config still unseals it
    const oldSeal = await sealData(
      { sessionId: "sess-1", adminUserId: 1, issuedAt: Date.now() },
      { password: PREV_AUTH_SECRET, ttl: 3600 },
    );
    const unsealed = await unsealData<IAdminCookiePayload>(oldSeal, {
      password: opts.password,
      ttl: 3600,
    });
    expect(unsealed.sessionId).toBe("sess-1");

    // Tampered seal must fail cleanly without throwing
    const tampered = oldSeal.slice(0, -4) + "AAAA";
    const rejected = await unsealData<IAdminCookiePayload>(tampered, {
      password: opts.password,
      ttl: 3600,
    });
    expect(rejected.sessionId).toBeUndefined();
  });

  it("blocks cross-site CSRF origins while allowing same-origin requests", () => {
    const sameOriginReq = new Request("https://portfolio.example.com/api/auth/login", {
      method: "POST",
      headers: {
        host: "portfolio.example.com",
        origin: "https://portfolio.example.com",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(verifySameOriginRequest(sameOriginReq)).toEqual({ ok: true });

    const crossSiteReq = new Request("https://portfolio.example.com/api/auth/logout", {
      method: "POST",
      headers: {
        host: "portfolio.example.com",
        origin: "https://attacker.example",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(verifySameOriginRequest(crossSiteReq).ok).toBe(false);

    const nullOriginReq = new Request("https://portfolio.example.com/api/auth/logout", {
      method: "POST",
      headers: {
        host: "portfolio.example.com",
        origin: "null",
      },
    });
    expect(verifySameOriginRequest(nullOriginReq).ok).toBe(false);

    const missingOriginReq = new Request("https://portfolio.example.com/api/auth/logout", {
      method: "POST",
      headers: { host: "portfolio.example.com" },
    });
    expect(verifySameOriginRequest(missingOriginReq).ok).toBe(false);
  });

  it("requires a configured secret for rate-limit HMAC keys", () => {
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("CONTACT_RATE_LIMIT_SALT", "");
    expect(() => getRateLimitSalt(["CONTACT_RATE_LIMIT_SALT", "AUTH_SECRET"])).toThrow(
      /HMAC secret is not configured/,
    );

    vi.stubEnv("CONTACT_RATE_LIMIT_SALT", "test-contact-salt");
    expect(getRateLimitSalt(["CONTACT_RATE_LIMIT_SALT", "AUTH_SECRET"])).toBe(
      "test-contact-salt",
    );
  });
});

describe("Auth service: login, rate limiting, authorization, rotation, and revocation", () => {
  it("authenticates by email or username, hides passwordHash, and rejects invalid credentials generically", async () => {
    const passwordHash = await hashPassword("CorrectHorseBatteryStaple!99");
    const fake = createFakeAuthDb([
      {
        id: 1,
        email: "owner@example.com",
        username: "rafi_admin",
        name: "Rafi Owner",
        passwordHash,
        role: "owner",
        isActive: true,
        lastLoginAt: null,
        updatedAt: new Date(),
      },
    ]);

    // Login success via email (uppercase input normalized cleanly)
    fake.setIdentifier("owner@example.com");
    const emailSuccess = await authenticateAdmin(
      fake.db,
      { identifier: "OWNER@example.com", password: "CorrectHorseBatteryStaple!99" },
      { ipOverride: "203.0.113.10" },
    );
    expect(emailSuccess.ok).toBe(true);
    if (!emailSuccess.ok) throw new Error("Expected login success");
    expect(emailSuccess.admin.username).toBe("rafi_admin");
    expect("passwordHash" in emailSuccess.admin).toBe(false);
    expect(fake.sessions).toHaveLength(1);

    // Login success via username
    fake.setIdentifier("rafi_admin");
    const usernameSuccess = await authenticateAdmin(
      fake.db,
      { identifier: "rafi_admin", password: "CorrectHorseBatteryStaple!99" },
      { ipOverride: "203.0.113.10" },
    );
    expect(usernameSuccess.ok).toBe(true);

    // Wrong password vs unknown account MUST produce the exact same generic message
    fake.setIdentifier("owner@example.com");
    const wrongPassword = await authenticateAdmin(
      fake.db,
      { identifier: "owner@example.com", password: "WrongPassword123!" },
      { ipOverride: "203.0.113.11" },
    );
    fake.setIdentifier("nonexistent@example.com");
    const unknownUser = await authenticateAdmin(
      fake.db,
      { identifier: "nonexistent@example.com", password: "WrongPassword123!" },
      { ipOverride: "203.0.113.12" },
    );
    expect(wrongPassword).toEqual({
      ok: false,
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid credentials.",
    });
    expect(unknownUser).toEqual(wrongPassword);
  });

  it("enforces brute-force login rate limits", async () => {
    const passwordHash = await hashPassword("StrongPass#2026");
    const fake = createFakeAuthDb([
      {
        id: 1,
        email: "owner@example.com",
        username: "rafi_admin",
        name: "Rafi Owner",
        passwordHash,
        role: "owner",
        isActive: true,
        lastLoginAt: null,
        updatedAt: new Date(),
      },
    ]);

    fake.setIdentifier("owner@example.com");
    const now = 1_750_000_000_000;

    for (let i = 1; i <= LOGIN_IDENTIFIER_MAX_ATTEMPTS; i++) {
      const attempt = await authenticateAdmin(
        fake.db,
        { identifier: "owner@example.com", password: `bad-guess-${i}` },
        { ipOverride: `198.51.100.${i}`, now: now + i * 100 },
      );
      expect(attempt).toMatchObject({ ok: false, status: 401 });
    }
    expect(
      Array.from(fake.rateBuckets.keys()).filter((key) => key.startsWith("login-id:")),
    ).toHaveLength(1);

    // Attempt #6 against the same account must be blocked even with the real password.
    const blocked = await authenticateAdmin(
      fake.db,
      { identifier: "owner@example.com", password: "StrongPass#2026" },
      { ipOverride: "198.51.100.99", now: now + 2000 },
    );
    expect(blocked).toEqual({
      ok: false,
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid credentials.",
    });
  });

  it("does not persist attacker-controlled identifier buckets for unknown accounts", async () => {
    const fake = createFakeAuthDb([]);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      fake.setIdentifier(`unknown-${attempt}@example.com`);
      await authenticateAdmin(
        fake.db,
        {
          identifier: `unknown-${attempt}@example.com`,
          password: "InvalidPassword!123",
        },
        { ipOverride: `203.0.113.${attempt + 1}` },
      );
    }

    expect(
      Array.from(fake.rateBuckets.keys()).filter((key) => key.startsWith("login-id:")),
    ).toHaveLength(0);
  });

  it("validates sessions, enforces admin role authorization, rotates session IDs, and revokes on logout", async () => {
    const now = Date.now();
    const fake = createFakeAuthDb([
      {
        id: 1,
        email: "owner@example.com",
        username: "rafi_admin",
        name: "Rafi Owner",
        passwordHash: "$argon2id$stub",
        role: "owner",
        isActive: true,
        lastLoginAt: new Date(now),
        updatedAt: new Date(now),
      },
      {
        id: 2,
        email: "editor@example.com",
        username: "editor_only",
        name: "Limited Editor",
        passwordHash: "$argon2id$stub",
        role: "editor",
        isActive: true,
        lastLoginAt: null,
        updatedAt: new Date(now),
      },
    ]);

    fake.sessions.push(
      {
        id: "active-owner-session",
        adminUserId: 1,
        expiresAt: new Date(now + 24 * 3600 * 1000),
        lastRotatedAt: new Date(now - 2 * 3600 * 1000), // older than 1h rotation interval
        revokedAt: null,
        ipHash: "ip-hash",
        userAgent: "vitest",
        createdAt: new Date(now - 2 * 3600 * 1000),
      },
      {
        id: "editor-session",
        adminUserId: 2,
        expiresAt: new Date(now + 24 * 3600 * 1000),
        lastRotatedAt: new Date(now),
        revokedAt: null,
        ipHash: "ip-hash",
        userAgent: "vitest",
        createdAt: new Date(now),
      },
    );

    expect(isAuthorizedAdminRole("owner")).toBe(true);
    expect(isAuthorizedAdminRole("admin")).toBe(true);
    expect(isAuthorizedAdminRole("editor")).toBe(false);

    // Non-admin role must be rejected
    fake.setSessionLookup("editor-session", 2);
    expect(
      await validateAdminSession(fake.db, { sessionId: "editor-session", adminUserId: 2 }, { now }),
    ).toBeNull();

    // Valid session due for rotation produces new sessionId and revokes old session
    fake.setSessionLookup("active-owner-session", 1);
    const validated = await validateAdminSession(
      fake.db,
      { sessionId: "active-owner-session", adminUserId: 1 },
      { now, rotateIfDue: true },
    );
    expect(validated).not.toBeNull();
    expect(validated?.rotatedPayload?.sessionId).toBeDefined();
    expect(validated?.rotatedPayload?.sessionId).not.toBe("active-owner-session");

    // Old session ID must be revoked after rotation
    fake.setSessionLookup("active-owner-session", 1);
    expect(
      await validateAdminSession(fake.db, { sessionId: "active-owner-session", adminUserId: 1 }, { now }),
    ).toBeNull();

    // Explicit logout revokes the rotated session immediately
    const newSessionId = validated!.rotatedPayload!.sessionId;
    fake.setSessionLookup(newSessionId, 1);
    await revokeAdminSession(fake.db, newSessionId);
    expect(
      await validateAdminSession(fake.db, { sessionId: newSessionId, adminUserId: 1 }, { now }),
    ).toBeNull();
  });

  it("does not issue a second session when a concurrent rotation already claimed the old one", async () => {
    const now = Date.now();
    const fake = createFakeAuthDb([
      {
        id: 1,
        email: "owner@example.com",
        username: "owner",
        name: "Owner",
        passwordHash: "$argon2id$stub",
        role: "owner",
        isActive: true,
        lastLoginAt: null,
        updatedAt: new Date(now),
      },
    ]);
    fake.sessions.push({
      id: "rotation-race-session",
      adminUserId: 1,
      expiresAt: new Date(now + 60_000),
      lastRotatedAt: new Date(now - 2 * 60 * 60 * 1000),
      revokedAt: null,
      ipHash: "ip-hash",
      userAgent: null,
      createdAt: new Date(now - 2 * 60 * 60 * 1000),
    });
    fake.setSessionLookup("rotation-race-session", 1);
    fake.setRotationClaimAllowed(false);

    const result = await validateAdminSession(
      fake.db,
      { sessionId: "rotation-race-session", adminUserId: 1 },
      { now, rotateIfDue: true },
    );

    expect(result).toBeNull();
    expect(fake.sessions).toHaveLength(1);
  });
});

describe("Middleware protected route gating and security headers", () => {
  it("redirects unauthenticated /dashboard requests to /login and sets noindex + X-Frame-Options", async () => {
    const req = new NextRequest("http://localhost:3000/dashboard");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
  });

  it("blocks unauthenticated /api/admin requests with 401 and tampered /dashboard cookies", async () => {
    const apiReq = new NextRequest("http://localhost:3000/api/admin/projects");
    const apiRes = await middleware(apiReq);
    expect(apiRes.status).toBe(401);

    const tamperedReq = new NextRequest("http://localhost:3000/dashboard/settings", {
      headers: {
        cookie: `${ADMIN_SESSION_COOKIE_NAME}=tampered-invalid-seal`,
      },
    });
    const tamperedRes = await middleware(tamperedReq);
    expect(tamperedRes.status).toBe(307);
    expect(tamperedRes.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("allows /dashboard requests with a valid sealed session cookie to proceed to server DB validation", async () => {
    const sealed = await sealData(
      { sessionId: "valid-sess-id", adminUserId: 1, issuedAt: Date.now() },
      { password: TEST_AUTH_SECRET, ttl: 3600 },
    );

    const req = new NextRequest("http://localhost:3000/dashboard", {
      headers: {
        cookie: `${ADMIN_SESSION_COOKIE_NAME}=${sealed}`,
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
});
