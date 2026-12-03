import { NextResponse } from "next/server";

import { getDb, isDatabaseConfigured } from "@/db";
import {
  CONTACT_MAX_PAYLOAD_BYTES,
  submitContactMessage,
} from "@/lib/contact-service";
import { CmsError } from "@/lib/cms/errors";
import { readBoundedRequestBody } from "@/lib/cms/bounded-request-body";

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return NextResponse.json(
      {
        code: "UNSUPPORTED_MEDIA_TYPE",
        message: "Content-Type must be application/json.",
      },
      { status: 415 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        code: "DATABASE_UNAVAILABLE",
        message: "Contact service is not configured yet. Please reach out via email directly.",
      },
      { status: 503 },
    );
  }

  let body: Buffer;
  try {
    body = await readBoundedRequestBody(
      request,
      CONTACT_MAX_PAYLOAD_BYTES,
      "Request body exceeds allowed size.",
    );
  } catch (error) {
    if (error instanceof CmsError && error.status === 413) {
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { code: "INVALID_REQUEST", message: "Unable to read request body." },
      { status: 400 },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  try {
    const result = await submitContactMessage(getDb(), parsedBody, {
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
            headers: { "Retry-After": String(result.retryAfterSeconds) },
          },
        );
      }

      return NextResponse.json(
        {
          code: result.code,
          message: result.message,
          ...("fieldErrors" in result && result.fieldErrors
            ? { fieldErrors: result.fieldErrors }
            : {}),
        },
        { status: result.status },
      );
    }

    return NextResponse.json(
      {
        id: result.id,
        createdAt: result.createdAt,
        message: result.message,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("Contact form persistence error:", err);
    return NextResponse.json(
      { code: "INTERNAL_ERROR", message: "Internal server error" },
      { status: 500 },
    );
  }
}
