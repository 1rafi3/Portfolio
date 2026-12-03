import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieJarState = vi.hoisted(() => ({
  values: new Map<string, string>(),
  sessionObj: {
    sessionId: undefined as string | undefined,
    adminUserId: undefined as number | undefined,
    issuedAt: undefined as number | undefined,
    save: vi.fn(async () => undefined),
    destroy: vi.fn(() => {
      cookieJarState.sessionObj.sessionId = undefined;
      cookieJarState.sessionObj.adminUserId = undefined;
      cookieJarState.sessionObj.issuedAt = undefined;
    }),
  },
  isDbConfigured: true,
  fakeDb: {} as Record<string, unknown>,
  authenticateAdminMock: vi.fn(),
  validateAdminSessionMock: vi.fn(),
  revokeAdminSessionMock: vi.fn(async (_db: unknown, _sessionId: string) => undefined),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieJarState.values.get(name);
      return value ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      cookieJarState.values.set(name, value);
    },
  })),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("iron-session", () => ({
  getIronSession: vi.fn(async () => cookieJarState.sessionObj),
}));

vi.mock("@/db", () => ({
  isDatabaseConfigured: () => cookieJarState.isDbConfigured,
  getDb: () => cookieJarState.fakeDb,
}));

vi.mock("@/lib/auth/auth-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/auth-service")>();
  return {
    ...actual,
    authenticateAdmin: (...args: unknown[]) => cookieJarState.authenticateAdminMock(...args),
    validateAdminSession: (...args: unknown[]) => cookieJarState.validateAdminSessionMock(...args),
    revokeAdminSession: (db: unknown, sessionId: string) =>
      cookieJarState.revokeAdminSessionMock(db, sessionId),
  };
});

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";
import { requireAdminSession } from "@/lib/auth/session";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", TEST_SECRET);
  cookieJarState.isDbConfigured = true;
  cookieJarState.values.clear();
  cookieJarState.sessionObj.sessionId = undefined;
  cookieJarState.sessionObj.adminUserId = undefined;
  cookieJarState.sessionObj.issuedAt = undefined;
  cookieJarState.sessionObj.save.mockClear();
  cookieJarState.sessionObj.destroy.mockClear();
  cookieJarState.authenticateAdminMock.mockReset();
  cookieJarState.validateAdminSessionMock.mockReset();
  cookieJarState.revokeAdminSessionMock.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Auth route handlers and server session guard", () => {
  it("POST /api/auth/login rejects cross-origin CSRF and unconfigured auth", async () => {
    const csrfRes = await loginPost(
      new Request("https://portfolio.example.com/api/auth/login", {
        method: "POST",
        headers: {
          host: "portfolio.example.com",
          origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ identifier: "admin", password: "test" }),
      }),
    );
    expect(csrfRes.status).toBe(403);

    const missingOriginRes = await loginPost(
      new Request("https://portfolio.example.com/api/auth/login", {
        method: "POST",
        headers: {
          host: "portfolio.example.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({ identifier: "admin", password: "test" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);

    cookieJarState.isDbConfigured = false;
    const unconfiguredRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ identifier: "admin", password: "test" }),
      }),
    );
    expect(unconfiguredRes.status).toBe(503);
  });

  it("POST /api/auth/login rejects oversized streamed bodies before authentication", async () => {
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: "x".repeat(4 * 1024 + 1),
      }),
    );

    expect(res.status).toBe(413);
    expect(cookieJarState.authenticateAdminMock).not.toHaveBeenCalled();
  });

  it("POST /api/auth/login sets sealed session on success and masks sensitive fields", async () => {
    cookieJarState.authenticateAdminMock.mockResolvedValue({
      ok: true,
      status: 200,
      sessionId: "sess-123",
      issuedAt: 1_750_000_000_000,
      admin: {
        id: 1,
        email: "owner@example.com",
        username: "rafi_admin",
        name: "Rafi",
        role: "owner",
        lastLoginAt: new Date(),
      },
    });

    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ identifier: "rafi_admin", password: "ValidPassword!23" }),
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(cookieJarState.sessionObj.save).toHaveBeenCalledTimes(1);
    expect(cookieJarState.sessionObj.sessionId).toBe("sess-123");

    const json = (await res.json()) as {
      authenticated: boolean;
      admin: Record<string, unknown>;
    };
    expect(json.authenticated).toBe(true);
    expect(json.admin.passwordHash).toBeUndefined();
    expect(json.admin.username).toBe("rafi_admin");
  });

  it("POST /api/auth/login returns 429 Retry-After on rate limiting", async () => {
    cookieJarState.authenticateAdminMock.mockResolvedValue({
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many login attempts.",
      retryAfterSeconds: 420,
    });

    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ identifier: "rafi_admin", password: "bad" }),
      }),
    );

    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("420");
  });

  it("GET /api/auth/session rejects unauthenticated requests and returns safe admin JSON when valid", async () => {
    const unauthRes = await sessionGet();
    expect(unauthRes.status).toBe(401);

    cookieJarState.sessionObj.sessionId = "sess-123";
    cookieJarState.sessionObj.adminUserId = 1;
    cookieJarState.validateAdminSessionMock.mockResolvedValue({
      admin: {
        id: 1,
        email: "owner@example.com",
        username: "rafi_admin",
        name: "Rafi",
        role: "owner",
        sessionId: "sess-123",
        sessionExpiresAt: new Date("2026-12-01T00:00:00.000Z"),
        lastLoginAt: new Date("2026-11-29T00:00:00.000Z"),
      },
    });

    const okRes = await sessionGet();
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { authenticated: boolean; admin: Record<string, unknown> };
    expect(body.authenticated).toBe(true);
    expect(body.admin.passwordHash).toBeUndefined();
    expect(body.admin.email).toBe("owner@example.com");
  });

  it("POST /api/auth/logout enforces CSRF, revokes DB session, and destroys cookie", async () => {
    const csrfRes = await logoutPost(
      new Request("https://portfolio.example.com/api/auth/logout", {
        method: "POST",
        headers: {
          host: "portfolio.example.com",
          origin: "https://evil.example",
        },
      }),
    );
    expect(csrfRes.status).toBe(403);

    cookieJarState.sessionObj.sessionId = "sess-to-revoke";
    cookieJarState.sessionObj.adminUserId = 1;

    const okRes = await logoutPost(
      new Request("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
        },
      }),
    );

    expect(okRes.status).toBe(200);
    expect(cookieJarState.revokeAdminSessionMock).toHaveBeenCalledWith(
      cookieJarState.fakeDb,
      "sess-to-revoke",
    );
    expect(cookieJarState.sessionObj.destroy).toHaveBeenCalledTimes(1);
    expect(NextResponse).toBeDefined();
  });

  it("requireAdminSession redirects unauthenticated users and non-admin roles to /login", async () => {
    await expect(requireAdminSession()).rejects.toThrow("NEXT_REDIRECT:/login");

    cookieJarState.sessionObj.sessionId = "sess-editor";
    cookieJarState.sessionObj.adminUserId = 2;
    cookieJarState.validateAdminSessionMock.mockResolvedValue({
      admin: {
        id: 2,
        email: "editor@example.com",
        username: "editor",
        name: "Editor",
        role: "editor",
        sessionId: "sess-editor",
        sessionExpiresAt: new Date(Date.now() + 60_000),
        lastLoginAt: null,
      },
    });
    await expect(requireAdminSession()).rejects.toThrow("NEXT_REDIRECT:/login");

    cookieJarState.sessionObj.sessionId = "sess-owner";
    cookieJarState.sessionObj.adminUserId = 1;
    cookieJarState.validateAdminSessionMock.mockResolvedValue({
      admin: {
        id: 1,
        email: "owner@example.com",
        username: "rafi_admin",
        name: "Owner",
        role: "owner",
        sessionId: "sess-owner",
        sessionExpiresAt: new Date(Date.now() + 60_000),
        lastLoginAt: null,
      },
    });
    const admin = await requireAdminSession();
    expect(admin.role).toBe("owner");
    expect(admin.username).toBe("rafi_admin");
  });
});
