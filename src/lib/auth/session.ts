import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getIronSession } from "iron-session";

import { getDb, isDatabaseConfigured } from "@/db";
import {
  isAuthorizedAdminRole,
  revokeAdminSession,
  validateAdminSession,
  type IAuthenticatedAdmin,
} from "./auth-service";
import {
  getSessionOptions,
  isAuthSecretConfigured,
  type IAdminCookiePayload,
} from "./session-config";

export type TAdminApiAuthResult =
  | { ok: true; admin: IAuthenticatedAdmin }
  | { ok: false; status: 401 | 403 | 503; code: string; message: string };

export async function getAuthenticatedAdmin(options?: {
  rotateIfDue?: boolean;
}): Promise<IAuthenticatedAdmin | null> {
  if (!isDatabaseConfigured() || !isAuthSecretConfigured()) {
    return null;
  }

  try {
    const cookieStore = await cookies();
    const session = await getIronSession<IAdminCookiePayload>(
      cookieStore,
      getSessionOptions(),
    );

    if (!session.sessionId || typeof session.adminUserId !== "number") {
      return null;
    }

    const result = await validateAdminSession(getDb(), session, {
      rotateIfDue: options?.rotateIfDue ?? false,
    });

    if (!result) {
      return null;
    }

    if (result.rotatedPayload && options?.rotateIfDue) {
      session.sessionId = result.rotatedPayload.sessionId;
      session.adminUserId = result.rotatedPayload.adminUserId;
      session.issuedAt = result.rotatedPayload.issuedAt;
      await session.save();
    }

    return result.admin;
  } catch {
    return null;
  }
}

export async function requireAdminSession(): Promise<IAuthenticatedAdmin> {
  const admin = await getAuthenticatedAdmin();
  if (!admin || !isAuthorizedAdminRole(admin.role)) {
    redirect("/login");
  }
  return admin;
}

export async function requireAdminApiSession(options?: {
  rotateIfDue?: boolean;
}): Promise<TAdminApiAuthResult> {
  if (!isDatabaseConfigured() || !isAuthSecretConfigured()) {
    return {
      ok: false,
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication service is not configured.",
    };
  }

  const cookieStore = await cookies();
  const session = await getIronSession<IAdminCookiePayload>(
    cookieStore,
    getSessionOptions(),
  );

  if (!session.sessionId || typeof session.adminUserId !== "number") {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    };
  }

  const result = await validateAdminSession(getDb(), session, {
    rotateIfDue: options?.rotateIfDue ?? false,
  });

  if (!result) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Session invalid or expired.",
    };
  }

  if (!isAuthorizedAdminRole(result.admin.role)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Insufficient permissions.",
    };
  }

  if (result.rotatedPayload && options?.rotateIfDue) {
    session.sessionId = result.rotatedPayload.sessionId;
    session.adminUserId = result.rotatedPayload.adminUserId;
    session.issuedAt = result.rotatedPayload.issuedAt;
    await session.save();
  }

  return { ok: true, admin: result.admin };
}

export async function setAdminCookieSession(payload: {
  sessionId: string;
  adminUserId: number;
  issuedAt: number;
}): Promise<void> {
  const cookieStore = await cookies();
  const session = await getIronSession<IAdminCookiePayload>(
    cookieStore,
    getSessionOptions(),
  );
  session.sessionId = payload.sessionId;
  session.adminUserId = payload.adminUserId;
  session.issuedAt = payload.issuedAt;
  await session.save();
}

export async function clearAdminSession(): Promise<void> {
  if (!isAuthSecretConfigured()) {
    return;
  }

  const cookieStore = await cookies();
  const session = await getIronSession<IAdminCookiePayload>(
    cookieStore,
    getSessionOptions(),
  );

  const sessionId = session.sessionId;
  if (sessionId && isDatabaseConfigured()) {
    await revokeAdminSession(getDb(), sessionId);
  }

  session.destroy();
}
