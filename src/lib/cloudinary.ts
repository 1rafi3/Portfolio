import { Readable } from "node:stream";
import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from "cloudinary";

export interface ICloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

export interface ICloudinaryUploadInput {
  source: string;
  publicId: string;
  folder?: string;
  resourceType?: "image" | "raw" | "video" | "auto";
  overwrite?: boolean;
  invalidate?: boolean;
  tags?: string[];
}

export interface ICloudinaryUploadResult {
  publicId: string;
  secureUrl: string;
  resourceType: "image" | "raw" | "video";
  format: string;
  width: number | null;
  height: number | null;
  bytes: number;
}

export interface ICloudinaryTransformOptions {
  width?: number;
  height?: number;
  crop?: "fill" | "fit" | "limit" | "scale";
  quality?: "auto" | number;
  format?: "auto" | "webp" | "avif";
  resourceType?: "image" | "raw" | "video";
}

export interface IMediaReference {
  src: string;
  alt: string;
  width: number;
  height: number;
  publicId?: string;
}

export interface ICloudinaryClient {
  uploader: {
    upload: (file: string, options: UploadApiOptions) => Promise<UploadApiResponse>;
    destroy: (
      publicId: string,
      options?: { resource_type?: "image" | "raw" | "video"; invalidate?: boolean },
    ) => Promise<{ result: string }>;
  };
}

export interface ICloudinaryStreamingClient {
  uploader: Pick<typeof cloudinary.uploader, "upload_stream">;
}

export function getCloudinaryConfig(): ICloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? "";
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? "";
  const folder = process.env.CLOUDINARY_FOLDER?.trim() || "portfolio";

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret, folder };
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryConfig() !== null;
}

export function configureCloudinary(): ICloudinaryConfig {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
    );
  }

  cloudinary.config({
    cloud_name: cfg.cloudName,
    api_key: cfg.apiKey,
    api_secret: cfg.apiSecret,
    secure: true,
  });

  return cfg;
}

export function normalizePublicId(rawPublicId: string): string {
  return rawPublicId
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9/_-]+/g, "-")
    .replace(/\/{2,}/g, "/");
}

export function buildCloudinaryAssetUrl(
  publicId: string,
  cloudName: string,
  options: ICloudinaryTransformOptions = {},
): string {
  const cleanCloudName = encodeURIComponent(cloudName.trim());
  const cleanPublicId = normalizePublicId(publicId);
  const resourceType = options.resourceType ?? "image";

  if (resourceType === "raw") {
    return `https://res.cloudinary.com/${cleanCloudName}/raw/upload/${cleanPublicId}`;
  }

  const transforms: string[] = [];
  transforms.push(`f_${options.format ?? "auto"}`);
  transforms.push(`q_${options.quality ?? "auto"}`);
  if (options.width && options.width > 0) transforms.push(`w_${Math.round(options.width)}`);
  if (options.height && options.height > 0) transforms.push(`h_${Math.round(options.height)}`);
  if (options.crop) transforms.push(`c_${options.crop}`);

  return `https://res.cloudinary.com/${cleanCloudName}/${resourceType}/upload/${transforms.join(",")}/${cleanPublicId}`;
}

export function isCloudinaryUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

export function cloudinaryUrlBelongsToCloud(url: string, cloudName: string): boolean {
  try {
    const parsed = new URL(url);
    const urlCloudName = decodeURIComponent(parsed.pathname.split("/")[1] ?? "");
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      urlCloudName === cloudName.trim()
    );
  } catch {
    return false;
  }
}

export function resolveMediaUrl(
  media: IMediaReference,
  options?: ICloudinaryTransformOptions,
): string {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (media.publicId && cloudName && isCloudinaryUrl(media.src)) {
    return buildCloudinaryAssetUrl(media.publicId, cloudName, options);
  }
  return media.src;
}

function normalizeResourceType(value: string | undefined): "image" | "raw" | "video" {
  if (value === "raw" || value === "video") return value;
  return "image";
}

export async function uploadAssetToCloudinary(
  input: ICloudinaryUploadInput,
  clientOverride?: ICloudinaryClient,
): Promise<ICloudinaryUploadResult> {
  const cfg = clientOverride ? getCloudinaryConfig() : configureCloudinary();
  const folder = normalizePublicId(input.folder ?? cfg?.folder ?? "portfolio");
  const fullPublicId = input.publicId.startsWith(`${folder}/`)
    ? normalizePublicId(input.publicId)
    : `${folder}/${normalizePublicId(input.publicId)}`;

  const client = clientOverride ?? cloudinary;
  const response = await client.uploader.upload(input.source, {
    public_id: fullPublicId,
    resource_type: input.resourceType ?? "image",
    overwrite: input.overwrite ?? true,
    invalidate: input.invalidate ?? true,
    tags: input.tags,
  });

  return {
    publicId: response.public_id,
    secureUrl: response.secure_url,
    resourceType: normalizeResourceType(response.resource_type),
    format: response.format ?? "",
    width: typeof response.width === "number" ? response.width : null,
    height: typeof response.height === "number" ? response.height : null,
    bytes: typeof response.bytes === "number" ? response.bytes : 0,
  };
}

export async function uploadBufferToCloudinary(
  input: {
    buffer: Buffer;
    publicId: string;
    folder: string;
    resourceType: "image" | "raw" | "video";
    allowedFormats: NonNullable<UploadApiOptions["allowed_formats"]>;
  },
  clientOverride?: ICloudinaryStreamingClient,
): Promise<ICloudinaryUploadResult> {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
    );
  }
  if (!clientOverride) configureCloudinary();

  const folder = normalizePublicId(input.folder);
  const publicId = normalizePublicId(input.publicId);
  if (!folder || !publicId) {
    throw new Error("Cloudinary upload requires a valid folder and public ID.");
  }

  const client = clientOverride ?? cloudinary;
  const options: UploadApiOptions = {
    folder,
    public_id: publicId,
    resource_type: input.resourceType,
    overwrite: false,
    invalidate: true,
    allowed_formats: input.allowedFormats,
  };
  const response = await new Promise<UploadApiResponse>((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(options, (error, result) => {
      if (error) {
        reject(error);
      } else if (!result) {
        reject(new Error("Cloudinary completed the upload without an asset response."));
      } else {
        resolve(result);
      }
    });
    Readable.from([input.buffer]).pipe(uploadStream);
  });

  return {
    publicId: response.public_id,
    secureUrl: response.secure_url,
    resourceType: normalizeResourceType(response.resource_type),
    format: response.format ?? "",
    width: typeof response.width === "number" ? response.width : null,
    height: typeof response.height === "number" ? response.height : null,
    bytes: typeof response.bytes === "number" ? response.bytes : 0,
  };
}

export async function deleteAssetFromCloudinary(
  publicId: string,
  resourceType: "image" | "raw" | "video" = "image",
  clientOverride?: ICloudinaryClient,
): Promise<{ result: string }> {
  if (!clientOverride) {
    configureCloudinary();
  }
  const client = clientOverride ?? cloudinary;
  return client.uploader.destroy(normalizePublicId(publicId), {
    resource_type: resourceType,
    invalidate: true,
  });
}
