import crypto from "crypto";
import { and, eq, gt, lte } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import {
  contactDuplicateLimits,
  contactMessages,
  contactRateLimits,
  profileSettings,
} from "@/db/schema";
import {
  consumeRateLimitBucket,
  extractClientIp,
  getRateLimitSalt,
  hashRateLimitKey,
  type IRateLimitTableSpec,
} from "@/lib/rate-limit";
import { contactApiPayloadSchema } from "@/lib/validators";

export { extractClientIp };

export const CONTACT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const CONTACT_RATE_LIMIT_MAX_ATTEMPTS = 5;
export const CONTACT_DUPLICATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const CONTACT_MIN_SUBMIT_TIME_MS = 1200;
export const CONTACT_MAX_FUTURE_DRIFT_MS = 5000;
export const CONTACT_MAX_PAYLOAD_BYTES = 32 * 1024;

const CONTACT_RATE_LIMIT_SPEC: IRateLimitTableSpec = {
  table: contactRateLimits,
  keyColumn: contactRateLimits.ipHash,
  windowStartColumn: contactRateLimits.windowStart,
  attemptCountColumn: contactRateLimits.attemptCount,
  updatedAtColumn: contactRateLimits.updatedAt,
  keyFieldName: "ipHash",
};

export interface IContactSubmissionOptions {
  headers?: Headers;
  ipOverride?: string;
  now?: number;
  rateLimitWindowMs?: number;
  rateLimitMaxAttempts?: number;
  duplicateWindowMs?: number;
  minSubmitTimeMs?: number;
}

export type TContactSubmissionResult =
  | {
      ok: true;
      status: 201;
      id: number;
      createdAt: string;
      message: string;
    }
  | {
      ok: false;
      status: 400;
      code: "VALIDATION_ERROR" | "SPAM_DETECTED";
      message: string;
      fieldErrors?: Record<string, string[]>;
    }
  | {
      ok: false;
      status: 409;
      code: "DUPLICATE_SUBMISSION";
      message: string;
    }
  | {
      ok: false;
      status: 429;
      code: "RATE_LIMITED";
      message: string;
      retryAfterSeconds: number;
    }
  | {
      ok: false;
      status: 503;
      code: "CONTACT_UNAVAILABLE";
      message: string;
    };

export function hashClientIp(ip: string): string {
  const salt = getRateLimitSalt(["CONTACT_RATE_LIMIT_SALT", "AUTH_SECRET"]);
  return hashRateLimitKey(ip, salt);
}

export function hashMessageContent(email: string, subject: string, message: string): string {
  const canonical = `${email.trim().toLowerCase()}\0${subject.trim().toLowerCase()}\0${message
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()}`;
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function submitContactMessage(
  db: TPortfolioDatabase,
  rawBody: unknown,
  options: IContactSubmissionOptions = {},
): Promise<TContactSubmissionResult> {
  const parsed = contactApiPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    const flattened = parsed.error.flatten();
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Please check your input fields and try again.",
      fieldErrors: flattened.fieldErrors,
    };
  }

  const { name, email, subject, message, website, formStartedAt } = parsed.data;
  const nowMs = options.now ?? Date.now();
  const minSubmitTimeMs = options.minSubmitTimeMs ?? CONTACT_MIN_SUBMIT_TIME_MS;

  // 1. Honeypot trap
  if (website && website.trim().length > 0) {
    return {
      ok: false,
      status: 400,
      code: "SPAM_DETECTED",
      message: "Submission rejected.",
    };
  }

  // 2. Minimum form fill duration trap (rejects instant automated POST bots)
  if (formStartedAt !== undefined) {
    const elapsedMs = nowMs - formStartedAt;
    if (elapsedMs < minSubmitTimeMs || elapsedMs < -CONTACT_MAX_FUTURE_DRIFT_MS) {
      return {
        ok: false,
        status: 400,
        code: "SPAM_DETECTED",
        message: "Submission submitted too quickly. Please review your message and try again.",
      };
    }
  }

  const [profile] = await db
    .select({ contactFormEnabled: profileSettings.contactFormEnabled })
    .from(profileSettings)
    .where(eq(profileSettings.key, "default"))
    .limit(1);

  if (!profile?.contactFormEnabled) {
    return {
      ok: false,
      status: 503,
      code: "CONTACT_UNAVAILABLE",
      message: "The contact form is currently unavailable.",
    };
  }

  const windowMs = options.rateLimitWindowMs ?? CONTACT_RATE_LIMIT_WINDOW_MS;
  const maxAttempts = options.rateLimitMaxAttempts ?? CONTACT_RATE_LIMIT_MAX_ATTEMPTS;
  const duplicateWindowMs = options.duplicateWindowMs ?? CONTACT_DUPLICATE_WINDOW_MS;

  const clientIp = extractClientIp(options.headers, options.ipOverride);
  const ipHash = hashClientIp(clientIp);
  const nowDate = new Date(nowMs);

  // 3. Atomic persistent DB rate limiting via shared rate-limit service
  const rateResult = await consumeRateLimitBucket(db, CONTACT_RATE_LIMIT_SPEC, ipHash, {
    windowMs,
    maxAttempts,
    nowMs,
  });

  if (!rateResult.allowed) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many messages sent recently. Please try again later.",
      retryAfterSeconds: rateResult.retryAfterSeconds,
    };
  }

  // 4. Check existing submissions, then atomically claim this content's duplicate window.
  const contentHash = hashMessageContent(email, subject, message);
  const duplicateCutoff = new Date(nowMs - duplicateWindowMs);
  await db
    .delete(contactDuplicateLimits)
    .where(lte(contactDuplicateLimits.windowStart, duplicateCutoff));
  const existingDuplicate = await db
    .select({ id: contactMessages.id })
    .from(contactMessages)
    .where(
      and(
        eq(contactMessages.contentHash, contentHash),
        gt(contactMessages.createdAt, duplicateCutoff),
      ),
    )
    .limit(1);

  if (existingDuplicate.length > 0) {
    return {
      ok: false,
      status: 409,
      code: "DUPLICATE_SUBMISSION",
      message: "You have already sent this message recently.",
    };
  }

  const duplicateHash = hashClientIp(`contact-duplicate:${contentHash}`);
  const [duplicateClaim] = await db
    .insert(contactDuplicateLimits)
    .values({ duplicateHash, windowStart: nowDate })
    .onConflictDoUpdate({
      target: contactDuplicateLimits.duplicateHash,
      set: { windowStart: nowDate },
      setWhere: lte(contactDuplicateLimits.windowStart, duplicateCutoff),
    })
    .returning({ duplicateHash: contactDuplicateLimits.duplicateHash });

  if (!duplicateClaim) {
    return {
      ok: false,
      status: 409,
      code: "DUPLICATE_SUBMISSION",
      message: "You have already sent this message recently.",
    };
  }

  // 5. Persist contact message safely
  const rawUserAgent = options.headers?.get("user-agent") ?? null;
  const userAgent = rawUserAgent ? rawUserAgent.slice(0, 255) : null;

  let saved: { id: number; createdAt: Date } | undefined;
  try {
    [saved] = await db
      .insert(contactMessages)
      .values({
        name,
        email,
        subject,
        message,
        status: "unread",
        ipHash,
        contentHash,
        userAgent,
        createdAt: nowDate,
      })
      .returning({
        id: contactMessages.id,
        createdAt: contactMessages.createdAt,
      });
  } catch (error) {
    await db
      .delete(contactDuplicateLimits)
      .where(eq(contactDuplicateLimits.duplicateHash, duplicateHash));
    throw error;
  }

  if (!saved) {
    await db
      .delete(contactDuplicateLimits)
      .where(eq(contactDuplicateLimits.duplicateHash, duplicateHash));
    throw new Error("Failed to persist contact message in database.");
  }

  return {
    ok: true,
    status: 201,
    id: saved.id,
    createdAt: saved.createdAt.toISOString(),
    message: "Message received successfully",
  };
}
