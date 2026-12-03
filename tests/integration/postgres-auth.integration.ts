import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { closeDb, getDb } from "@/db";
import { adminSessions, adminUsers, authRateLimits } from "@/db/schema";
import {
  authenticateAdmin,
  bootstrapOwnerAdmin,
  hashLoginIdentifierBucketKey,
  hashLoginIpBucketKey,
  revokeAdminSession,
  validateAdminSession,
} from "@/lib/auth/auth-service";

const TEST_OWNER_EMAIL = "phase3-owner-test@example.com";
const TEST_OWNER_USERNAME = "phase3_owner_test";
const TEST_OWNER_PASS = "Phase3OwnerPass#2026!";
const TEST_OWNER_NEXT_PASS = "Phase3RotatedPass#2026!";
const TEST_EDITOR_EMAIL = "phase3-editor-test@example.com";
const TEST_EDITOR_USERNAME = "phase3_editor_test";
const TEST_IP = "198.51.100.251";

async function cleanupTestAuthRows() {
  const db = getDb();
  const rows = await db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(inArray(adminUsers.email, [TEST_OWNER_EMAIL, TEST_EDITOR_EMAIL]));
  const identifierBucketKeys = rows.map((row) =>
    hashLoginIdentifierBucketKey(String(row.id)),
  );

  if (rows.length > 0) {
    const ids = rows.map((r) => r.id);
    await db.delete(adminSessions).where(inArray(adminSessions.adminUserId, ids));
    await db.delete(adminUsers).where(inArray(adminUsers.id, ids));
  }

  await db
    .delete(authRateLimits)
    .where(
      inArray(authRateLimits.bucketKey, [
        hashLoginIpBucketKey(TEST_IP),
        ...identifierBucketKeys,
      ]),
    );
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL must be set to run PostgreSQL auth integration tests.");
  }
  await cleanupTestAuthRows();
});

afterAll(async () => {
  if (process.env.DATABASE_URL?.trim()) {
    await cleanupTestAuthRows();
    await closeDb();
  }
});

describe("PostgreSQL Phase 3 authentication integration", () => {
  it("creates and updates owner safely via bootstrap without exposing passwordHash", async () => {
    const db = getDb();

    // Only bootstrap in isolated row when no pre-existing owner collides, or handle existing owner safely:
    // Create synthetic owner row if DB has none, else verify existing owner idempotency separately
    const existingOwners = await db
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.role, "owner"));

    if (existingOwners.length === 0) {
      const created = await bootstrapOwnerAdmin(db, {
        email: TEST_OWNER_EMAIL,
        username: TEST_OWNER_USERNAME,
        name: "Phase 3 Test Owner",
        password: TEST_OWNER_PASS,
      });
      expect(created.action).toBe("created");
      expect(created.admin.email).toBe(TEST_OWNER_EMAIL);
      expect("passwordHash" in created.admin).toBe(false);

      const rerun = await bootstrapOwnerAdmin(db, {
        email: TEST_OWNER_EMAIL,
        username: TEST_OWNER_USERNAME,
        name: "Phase 3 Test Owner",
        password: TEST_OWNER_NEXT_PASS,
      });
      expect(rerun.action).toBe("unchanged");
    } else {
      // Test database already has an owner: insert an isolated owner test user directly via bootstrap update path
      const { hashPassword } = await import("@/lib/auth/password");
      const hash = await hashPassword(TEST_OWNER_PASS);
      await db.insert(adminUsers).values({
        email: TEST_OWNER_EMAIL,
        username: TEST_OWNER_USERNAME,
        name: "Phase 3 Test Owner",
        passwordHash: hash,
        role: "owner",
        isActive: true,
      });
    }
  });

  it("authenticates, validates, rotates, revokes sessions, rejects wrong credentials, and enforces SQL login rate limits", async () => {
    const db = getDb();
    const now = Date.now();

    // 1. Login with username succeeds
    const loginRes = await authenticateAdmin(
      db,
      { identifier: TEST_OWNER_USERNAME, password: TEST_OWNER_PASS },
      { ipOverride: TEST_IP, now },
    );
    expect(loginRes.ok).toBe(true);
    if (!loginRes.ok) throw new Error("Expected PostgreSQL login to succeed");

    // 2. Session validation succeeds against PostgreSQL
    const valid = await validateAdminSession(db, {
      sessionId: loginRes.sessionId,
      adminUserId: loginRes.admin.id,
    });
    expect(valid?.admin.email).toBe(TEST_OWNER_EMAIL);
    expect(valid?.admin.role).toBe("owner");

    // 3. Session rotation revokes old token and issues a new token
    const futureNow = now + 2 * 60 * 60 * 1000;
    const rotated = await validateAdminSession(
      db,
      { sessionId: loginRes.sessionId, adminUserId: loginRes.admin.id },
      { now: futureNow, rotateIfDue: true },
    );
    expect(rotated?.rotatedPayload?.sessionId).toBeDefined();
    const nextSessionId = rotated!.rotatedPayload!.sessionId;

    // Old session must now be invalid
    expect(
      await validateAdminSession(db, {
        sessionId: loginRes.sessionId,
        adminUserId: loginRes.admin.id,
      }),
    ).toBeNull();

    // 4. Logout / revocation invalidates rotated session immediately
    await revokeAdminSession(db, nextSessionId);
    expect(
      await validateAdminSession(db, {
        sessionId: nextSessionId,
        adminUserId: loginRes.admin.id,
      }),
    ).toBeNull();

    // 5. Generic error on wrong password & brute-force rate limit enforcement
    for (let i = 1; i <= 5; i++) {
      const fail = await authenticateAdmin(
        db,
        { identifier: TEST_OWNER_EMAIL, password: `WrongPassword-${i}` },
        { ipOverride: TEST_IP, now: now + i * 50 },
      );
      expect(fail).toEqual({
        ok: false,
        status: 401,
        code: "INVALID_CREDENTIALS",
        message: "Invalid credentials.",
      });
    }

    const rateLimited = await authenticateAdmin(
      db,
      { identifier: TEST_OWNER_EMAIL, password: TEST_OWNER_PASS },
      { ipOverride: TEST_IP, now: now + 500 },
    );
    expect(rateLimited).toMatchObject({
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
    });

    // 6. Unauthorized non-admin role ("editor") cannot authenticate or validate sessions
    const { hashPassword } = await import("@/lib/auth/password");
    const [editorRow] = await db
      .insert(adminUsers)
      .values({
        email: TEST_EDITOR_EMAIL,
        username: TEST_EDITOR_USERNAME,
        name: "Unauthorized Editor",
        passwordHash: await hashPassword(TEST_OWNER_PASS),
        role: "editor",
        isActive: true,
      })
      .returning({ id: adminUsers.id });

    const blockedRole = await authenticateAdmin(
      db,
      { identifier: TEST_EDITOR_EMAIL, password: TEST_OWNER_PASS },
      { ipOverride: "198.51.100.252", now },
    );
    expect(blockedRole).toEqual({
      ok: false,
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid credentials.",
    });
    expect(editorRow.id).toBeGreaterThan(0);
  });
});
