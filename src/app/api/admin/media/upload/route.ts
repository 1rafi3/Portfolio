import { NextResponse } from "next/server";

import { verifySameOriginRequest } from "@/lib/auth/csrf";
import { requireAdminApiSession } from "@/lib/auth/session";
import { CmsError, toSafeCmsActionError } from "@/lib/cms/errors";
import {
  MAX_MEDIA_UPLOAD_BYTES,
  mediaUploadRequestSchema,
} from "@/lib/cms/validators";
import { uploadMediaFile } from "@/lib/cms/media-service";
import { readBoundedRequestBody } from "@/lib/cms/bounded-request-body";

export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
} as const;

const MAX_METADATA_HEADER_BYTES = 4096;

export async function POST(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json(
      { ok: false, code: "CSRF_REJECTED", message: "Forbidden request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await requireAdminApiSession();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, code: auth.code, message: auth.message },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const encodedMetadata = request.headers.get("x-media-metadata") ?? "";
  if (Buffer.byteLength(encodedMetadata, "utf8") > MAX_METADATA_HEADER_BYTES) {
    return NextResponse.json(
      { ok: false, code: "PAYLOAD_TOO_LARGE", message: "Upload metadata is too large." },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  let metadata: unknown;
  try {
    metadata = JSON.parse(decodeURIComponent(encodedMetadata));
  } catch {
    return NextResponse.json(
      { ok: false, code: "INVALID_REQUEST", message: "Upload metadata is invalid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (
    !contentType ||
    !metadata ||
    typeof metadata !== "object" ||
    Array.isArray(metadata) ||
    !("mimeType" in metadata) ||
    typeof metadata.mimeType !== "string" ||
    metadata.mimeType.toLowerCase() !== contentType
  ) {
    return NextResponse.json(
      { ok: false, code: "VALIDATION_ERROR", message: "Upload MIME type is invalid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const metadataCheck = mediaUploadRequestSchema.safeParse({
      ...metadata,
      fileSizeBytes: 1,
    });
    if (!metadataCheck.success) {
      throw new CmsError(
        "VALIDATION_ERROR",
        "Invalid upload metadata.",
        400,
        metadataCheck.error.flatten().fieldErrors,
      );
    }

    const body = await readBoundedRequestBody(
      request,
      MAX_MEDIA_UPLOAD_BYTES,
      "Upload exceeds the 3 MiB limit.",
    );
    if (body.length === 0) {
      throw new CmsError("VALIDATION_ERROR", "Selected file is empty.", 400);
    }
    const uploaded = await uploadMediaFile(metadataCheck.data, body);
    return NextResponse.json(
      { ok: true, data: uploaded },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    const safe = toSafeCmsActionError(error);
    const status =
      error instanceof CmsError
        ? error.status
        : safe.code === "CLOUDINARY_UNCONFIGURED"
          ? 503
          : 500;
    return NextResponse.json(safe, { status, headers: NO_STORE_HEADERS });
  }
}
