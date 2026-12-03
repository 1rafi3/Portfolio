import type { SessionOptions } from "iron-session";

export const ADMIN_SESSION_COOKIE_NAME = "portfolio_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export const ADMIN_SESSION_ROTATE_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
export const ADMIN_ALLOWED_ROLES = ["owner", "admin"] as const;
export const MIN_AUTH_SECRET_LENGTH = 32;

export interface IAdminCookiePayload {
  sessionId?: string;
  adminUserId?: number;
  issuedAt?: number;
}

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim() ?? "";
  if (secret.length < MIN_AUTH_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET must be set and at least ${MIN_AUTH_SECRET_LENGTH} characters long.`,
    );
  }
  return secret;
}

export function isAuthSecretConfigured(): boolean {
  const secret = process.env.AUTH_SECRET?.trim() ?? "";
  return secret.length >= MIN_AUTH_SECRET_LENGTH;
}

export function shouldUseSecureSessionCookie(): boolean {
  const explicit = process.env.AUTH_COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  return process.env.NODE_ENV === "production";
}

function buildPasswordMap(): string | Record<string, string> {
  const current = getAuthSecret();
  const previous = process.env.AUTH_SECRET_PREVIOUS?.trim();
  if (previous && previous.length >= MIN_AUTH_SECRET_LENGTH && previous !== current) {
    return {
      1: previous,
      2: current,
    };
  }
  return current;
}

export function getSessionOptions(): SessionOptions {
  return {
    cookieName: ADMIN_SESSION_COOKIE_NAME,
    password: buildPasswordMap(),
    ttl: ADMIN_SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureSessionCookie(),
      path: "/",
    },
  };
}
