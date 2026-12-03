"use client";

import type { MediaEntityType } from "@/db/schema";
import { registerUploadedMediaAssetAction } from "@/lib/cms/actions";
import type {
  IAdminMediaAssetRecord,
  IUploadedMediaPayload,
} from "@/lib/cms/media-service";
import { mediaUploadRequestSchema } from "@/lib/cms/validators";

export interface IBrowserUploadInput {
  file: File;
  resourceType: "image" | "raw";
  alt?: string;
  entityType?: MediaEntityType | null;
  entitySlug?: string | null;
  publicIdHint?: string | null;
}

export type TBrowserUploadResult =
  | { ok: true; asset: IAdminMediaAssetRecord }
  | { ok: false; message: string };

interface IUploadApiResponse {
  ok: boolean;
  code?: string;
  message?: string;
  data?: IUploadedMediaPayload;
}

export function validateClientMediaFile(
  file: File,
  resourceType: IBrowserUploadInput["resourceType"],
  alt = "",
): string | null {
  const parsed = mediaUploadRequestSchema.safeParse({
    fileName: file.name,
    mimeType: file.type,
    fileSizeBytes: file.size,
    resourceType,
    alt,
  });
  if (parsed.success) return null;

  return parsed.error.issues[0]?.message ?? "Selected file is not supported.";
}

export async function uploadFileToCloudinary(
  input: IBrowserUploadInput,
  options?: { skipRegisterInLibrary?: boolean },
): Promise<
  | {
      ok: true;
      uploadedPayload: IUploadedMediaPayload;
      asset?: IAdminMediaAssetRecord;
    }
  | { ok: false; message: string }
> {
  const clientError = validateClientMediaFile(
    input.file,
    input.resourceType,
    input.alt,
  );
  if (clientError) {
    return { ok: false, message: clientError };
  }

  const metadata = {
    fileName: input.file.name,
    mimeType: input.file.type,
    resourceType: input.resourceType,
    entityType: input.entityType ?? null,
    entitySlug: input.entitySlug?.trim() || null,
    publicIdHint: input.publicIdHint?.trim() || null,
    alt: input.alt?.trim() ?? "",
  };

  let uploadResponse: Response;
  try {
    uploadResponse = await fetch("/api/admin/media/upload", {
      method: "POST",
      headers: {
        "Content-Type": input.file.type || "application/octet-stream",
        "X-Media-Metadata": encodeURIComponent(JSON.stringify(metadata)),
      },
      body: input.file,
    });
  } catch {
    return { ok: false, message: "Unable to connect to the media upload service." };
  }

  const uploadJson = (await uploadResponse.json().catch(() => null)) as
    | IUploadApiResponse
    | null;
  if (!uploadResponse.ok || !uploadJson?.ok || !uploadJson.data) {
    return {
      ok: false,
      message: uploadJson?.message || "Media upload failed.",
    };
  }

  const uploadedPayload = uploadJson.data;
  if (options?.skipRegisterInLibrary) {
    return { ok: true, uploadedPayload };
  }

  const regRes = await registerUploadedMediaAssetAction(uploadedPayload);
  if (!regRes.ok) {
    return { ok: false, message: regRes.message };
  }

  return {
    ok: true,
    uploadedPayload,
    asset: regRes.data,
  };
}
