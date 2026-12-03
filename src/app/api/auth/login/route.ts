import { NextResponse } from "next/server";

import { getDb, isDatabaseConfigured } from "@/db";
import { authenticateAdmin, LOGIN_MAX_PAYLOAD_BYTES } from "@/lib/auth/auth-service";
import { verifySameOriginRequest } from "@/lib/auth/csrf";
import { setAdminCookieSession } from "@/lib/auth/session";
import { isAuthSecretConfigured } from "@/lib/auth/session-config";
import { readBoundedRequestBody } from "@/lib/cms/bounded-request-body";
import { CmsError } from "@/lib/cms/errors";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
} as const;

export async function POST(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json(
      { code: "CSRF_REJECTED", message: "Forbidden request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (!isDatabaseConfigured() || !isAuthSecretConfigured()) {
    return NextResponse.json(
      {
        code: "AUTH_UNAVAILABLE",
        message: "Authentication service is not configured yet.",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  let requestBody: Buffer;
  try {
    requestBody = await readBoundedRequestBody(
      request,
      LOGIN_MAX_PAYLOAD_BYTES,
      "Request body exceeds allowed size.",
    );
  } catch (error) {
    if (error instanceof CmsError) {
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      { code: "INVALID_REQUEST", message: "Unable to read request body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(requestBody.toString("utf8"));
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const result = await authenticateAdmin(getDb(), parsedBody, {
      headers: request.headers,
    });

    if (!result.ok) {
      if (result.code === "RATE_LIMITED") {
        return NextResponse.json(
          {
            code: result.code,
            message: result.message,
            retryAfterSeconds: result.retryAfterSeconds,
          },
          {
            status: 429,
            headers: {
              ...NO_STORE_HEADERS,
              "Retry-After": String(result.retryAfterSeconds),
            },
          },
        );
      }

      return NextResponse.json(
        {
          code: result.code,
          message: result.message,
          ...("fieldErrors" in result ? { fieldErrors: result.fieldErrors } : {}),
        },
        { status: result.status, headers: NO_STORE_HEADERS },
      );
    }

    await setAdminCookieSession({
      sessionId: result.sessionId,
      adminUserId: result.admin.id,
      issuedAt: result.issuedAt,
    });

    return NextResponse.json(
      {
        authenticated: true,
        admin: {
          id: result.admin.id,
          email: result.admin.email,
          username: result.admin.username,
          name: result.admin.name,
          role: result.admin.role,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("Admin login error:", err instanceof Error ? err.message : "Unexpected error");
    return NextResponse.json(
      { code: "INTERNAL_ERROR", message: "Authentication failed." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
