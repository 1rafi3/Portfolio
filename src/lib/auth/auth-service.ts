import crypto from "crypto";
import { and, eq, gt, isNull, or } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { adminSessions, adminUsers, authRateLimits, type AdminRole } from "@/db/schema";
import {
  consumeRateLimitBucket,
  extractClientIp,
  getRateLimitSalt,
  hashRateLimitKey,
  resetRateLimitBucket,
  type IRateLimitTableSpec,
} from "@/lib/rate-limit";
import { hashPassword, verifyPasswordConstantTime } from "./password";
import {
  ADMIN_ALLOWED_ROLES,
  ADMIN_SESSION_ROTATE_INTERVAL_MS,
  ADMIN_SESSION_TTL_SECONDS,
  type IAdminCookiePayload,
} from "./session-config";
import { bootstrapAdminSchema, loginSchema } from "./validators";

export const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const LOGIN_IP_MAX_ATTEMPTS = 10;
export const LOGIN_IDENTIFIER_MAX_ATTEMPTS = 5;
export const LOGIN_MAX_PAYLOAD_BYTES = 4 * 1024;

const AUTH_RATE_LIMIT_SPEC: IRateLimitTableSpec = {
  table: authRateLimits,
  keyColumn: authRateLimits.bucketKey,
  windowStartColumn: authRateLimits.windowStart,
  attemptCountColumn: authRateLimits.attemptCount,
  updatedAtColumn: authRateLimits.updatedAt,
  keyFieldName: "bucketKey",
};

export interface IAuthenticatedAdmin {
  id: number;
  email: string;
  username: string;
  name: string;
  role: AdminRole;
  sessionId: string;
  sessionExpiresAt: Date;
  lastLoginAt: Date | null;
}

export type TLoginResult =
  | {
      ok: true;
      status: 200;
      sessionId: string;
      issuedAt: number;
      admin: Omit<IAuthenticatedAdmin, "sessionId" | "sessionExpiresAt">;
    }
  | {
      ok: false;
      status: 400;
      code: "VALIDATION_ERROR";
      message: string;
      fieldErrors: Record<string, string[]>;
    }
  | {
      ok: false;
      status: 401;
      code: "INVALID_CREDENTIALS";
      message: string;
    }
  | {
      ok: false;
      status: 429;
      code: "RATE_LIMITED";
      message: string;
      retryAfterSeconds: number;
    };

export interface IBootstrapAdminResult {
  action: "created" | "updated" | "unchanged";
  admin: {
    id: number;
    email: string;
    username: string;
    name: string;
    role: AdminRole;
  };
}

export function isAuthorizedAdminRole(role: string): role is (typeof ADMIN_ALLOWED_ROLES)[number] {
  return (ADMIN_ALLOWED_ROLES as readonly string[]).includes(role);
}

export function hashLoginIpBucketKey(ip: string): string {
  const salt = getRateLimitSalt(["AUTH_SECRET", "CONTACT_RATE_LIMIT_SALT"]);
  return `login-ip:${hashRateLimitKey(ip, salt)}`;
}

export function hashLoginIdentifierBucketKey(identifier: string): string {
  const salt = getRateLimitSalt(["AUTH_SECRET", "CONTACT_RATE_LIMIT_SALT"]);
  return `login-id:${hashRateLimitKey(identifier.trim().toLowerCase(), salt)}`;
}

export function generateSessionId(): string {
  return crypto.randomBytes(32).toString("hex");
}

export async function authenticateAdmin(
  db: TPortfolioDatabase,
  rawBody: unknown,
  options: {
    headers?: Headers;
    ipOverride?: string;
    now?: number;
    windowMs?: number;
    ipMaxAttempts?: number;
    identifierMaxAttempts?: number;
  } = {},
): Promise<TLoginResult> {
  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Please enter both your email/username and password.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { identifier, password } = parsed.data;
  const nowMs = options.now ?? Date.now();
  const nowDate = new Date(nowMs);
  const windowMs = options.windowMs ?? LOGIN_RATE_LIMIT_WINDOW_MS;
  const ipMaxAttempts = options.ipMaxAttempts ?? LOGIN_IP_MAX_ATTEMPTS;
  const idMaxAttempts = options.identifierMaxAttempts ?? LOGIN_IDENTIFIER_MAX_ATTEMPTS;

  const clientIp = extractClientIp(options.headers, options.ipOverride);
  const ipBucketKey = hashLoginIpBucketKey(clientIp);
  const ipRate = await consumeRateLimitBucket(db, AUTH_RATE_LIMIT_SPEC, ipBucketKey, {
    windowMs,
    maxAttempts: ipMaxAttempts,
    nowMs,
  });

  if (!ipRate.allowed) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many login attempts. Please wait and try again later.",
      retryAfterSeconds: Math.max(ipRate.retryAfterSeconds, 1),
    };
  }

  const [user] = await db
    .select({
      id: adminUsers.id,
      email: adminUsers.email,
      username: adminUsers.username,
      name: adminUsers.name,
      passwordHash: adminUsers.passwordHash,
      role: adminUsers.role,
      isActive: adminUsers.isActive,
      lastLoginAt: adminUsers.lastLoginAt,
    })
    .from(adminUsers)
    .where(or(eq(adminUsers.email, identifier), eq(adminUsers.username, identifier)))
    .limit(1);

  const idBucketKey = user
    ? hashLoginIdentifierBucketKey(String(user.id))
    : undefined;
  const idRate = idBucketKey
    ? await consumeRateLimitBucket(db, AUTH_RATE_LIMIT_SPEC, idBucketKey, {
        windowMs,
        maxAttempts: idMaxAttempts,
        nowMs,
      })
    : undefined;

  if (idRate && !idRate.allowed) {
    await verifyPasswordConstantTime(null, password);
    return {
      ok: false,
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid credentials.",
    };
  }

  const passwordValid = await verifyPasswordConstantTime(user?.passwordHash, password);

  if (!user || !passwordValid || !user.isActive || !isAuthorizedAdminRole(user.role)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid credentials.",
    };
  }

  const sessionId = generateSessionId();
  const expiresAt = new Date(nowMs + ADMIN_SESSION_TTL_SECONDS * 1000);
  const salt = getRateLimitSalt(["AUTH_SECRET", "CONTACT_RATE_LIMIT_SALT"]);
  const ipHash = hashRateLimitKey(clientIp, salt);
  const userAgent = options.headers?.get("user-agent")?.slice(0, 255) ?? null;

  await Promise.all([
    db.insert(adminSessions).values({
      id: sessionId,
      adminUserId: user.id,
      expiresAt,
      lastRotatedAt: nowDate,
      ipHash,
      userAgent,
      createdAt: nowDate,
    }),
    db
      .update(adminUsers)
      .set({ lastLoginAt: nowDate, updatedAt: nowDate })
      .where(eq(adminUsers.id, user.id)),
    idBucketKey
      ? resetRateLimitBucket(db, AUTH_RATE_LIMIT_SPEC, idBucketKey)
      : Promise.resolve(),
  ]);

  return {
    ok: true,
    status: 200,
    sessionId,
    issuedAt: nowMs,
    admin: {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      role: user.role,
      lastLoginAt: nowDate,
    },
  };
}

export async function validateAdminSession(
  db: TPortfolioDatabase,
  cookiePayload: IAdminCookiePayload,
  options: {
    now?: number;
    rotateIfDue?: boolean;
    headers?: Headers;
  } = {},
): Promise<{
  admin: IAuthenticatedAdmin;
  rotatedPayload?: { sessionId: string; adminUserId: number; issuedAt: number };
} | null> {
  if (!cookiePayload.sessionId || typeof cookiePayload.adminUserId !== "number") {
    return null;
  }

  const nowMs = options.now ?? Date.now();
  const nowDate = new Date(nowMs);

  const [record] = await db
    .select({
      sessionId: adminSessions.id,
      sessionUserId: adminSessions.adminUserId,
      expiresAt: adminSessions.expiresAt,
      lastRotatedAt: adminSessions.lastRotatedAt,
      ipHash: adminSessions.ipHash,
      userAgent: adminSessions.userAgent,
      userId: adminUsers.id,
      email: adminUsers.email,
      username: adminUsers.username,
      name: adminUsers.name,
      role: adminUsers.role,
      isActive: adminUsers.isActive,
      lastLoginAt: adminUsers.lastLoginAt,
    })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminSessions.adminUserId, adminUsers.id))
    .where(
      and(
        eq(adminSessions.id, cookiePayload.sessionId),
        eq(adminSessions.adminUserId, cookiePayload.adminUserId),
        isNull(adminSessions.revokedAt),
        gt(adminSessions.expiresAt, nowDate),
      ),
    )
    .limit(1);

  if (!record || !record.isActive || !isAuthorizedAdminRole(record.role)) {
    return null;
  }

  const baseAdmin: IAuthenticatedAdmin = {
    id: record.userId,
    email: record.email,
    username: record.username,
    name: record.name,
    role: record.role,
    sessionId: record.sessionId,
    sessionExpiresAt: record.expiresAt,
    lastLoginAt: record.lastLoginAt,
  };

  if (
    options.rotateIfDue &&
    nowMs - new Date(record.lastRotatedAt).getTime() >= ADMIN_SESSION_ROTATE_INTERVAL_MS
  ) {
    const newSessionId = generateSessionId();
    const newExpiresAt = new Date(nowMs + ADMIN_SESSION_TTL_SECONDS * 1000);
    const userAgent =
      options.headers?.get("user-agent")?.slice(0, 255) ?? record.userAgent ?? null;

    const [rotationClaim] = await db
      .update(adminSessions)
      .set({ revokedAt: nowDate })
      .where(
        and(
          eq(adminSessions.id, record.sessionId),
          eq(adminSessions.lastRotatedAt, record.lastRotatedAt),
          isNull(adminSessions.revokedAt),
        ),
      )
      .returning({ sessionId: adminSessions.id });

    if (!rotationClaim) {
      return null;
    }

    await db.insert(adminSessions).values({
      id: newSessionId,
      adminUserId: record.userId,
      expiresAt: newExpiresAt,
      lastRotatedAt: nowDate,
      ipHash: record.ipHash,
      userAgent,
      createdAt: nowDate,
    });

    return {
      admin: {
        ...baseAdmin,
        sessionId: newSessionId,
        sessionExpiresAt: newExpiresAt,
      },
      rotatedPayload: {
        sessionId: newSessionId,
        adminUserId: record.userId,
        issuedAt: nowMs,
      },
    };
  }

  return { admin: baseAdmin };
}

export async function revokeAdminSession(
  db: TPortfolioDatabase,
  sessionId: string,
): Promise<void> {
  if (!sessionId) return;
  await db
    .update(adminSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt)));
}

export async function bootstrapOwnerAdmin(
  db: TPortfolioDatabase,
  rawInput: unknown,
  options: { resetPassword?: boolean } = {},
): Promise<IBootstrapAdminResult> {
  const input = bootstrapAdminSchema.parse(rawInput);

  const [existing] = await db
    .select({
      id: adminUsers.id,
      email: adminUsers.email,
      username: adminUsers.username,
      name: adminUsers.name,
      role: adminUsers.role,
    })
    .from(adminUsers)
    .where(
      or(
        eq(adminUsers.email, input.email),
        eq(adminUsers.username, input.username),
        eq(adminUsers.role, "owner"),
      ),
    )
    .limit(1);

  if (existing) {
    if (!options.resetPassword) {
      return {
        action: "unchanged",
        admin: existing,
      };
    }

    const nextHash = await hashPassword(input.password);
    const now = new Date();
    const [updated] = await db
      .update(adminUsers)
      .set({
        email: input.email,
        username: input.username,
        name: input.name,
        passwordHash: nextHash,
        isActive: true,
        updatedAt: now,
      })
      .where(eq(adminUsers.id, existing.id))
      .returning({
        id: adminUsers.id,
        email: adminUsers.email,
        username: adminUsers.username,
        name: adminUsers.name,
        role: adminUsers.role,
      });

    // Invalidate all existing sessions whenever owner password is reset
    await db
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(and(eq(adminSessions.adminUserId, existing.id), isNull(adminSessions.revokedAt)));

    return {
      action: "updated",
      admin: updated,
    };
  }

  const passwordHash = await hashPassword(input.password);
  const [created] = await db
    .insert(adminUsers)
    .values({
      email: input.email,
      username: input.username,
      name: input.name,
      passwordHash,
      role: "owner",
      isActive: true,
    })
    .returning({
      id: adminUsers.id,
      email: adminUsers.email,
      username: adminUsers.username,
      name: adminUsers.name,
      role: adminUsers.role,
    });

  return {
    action: "created",
    admin: created,
  };
}
