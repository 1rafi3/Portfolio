import { randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import {
  educations,
  experiences,
  mediaAssetTombstones,
  mediaAssets,
  profileSettings,
  projects,
  resumeDocuments,
  type IMediaAssetJson,
  type MediaEntityType,
  type MediaResourceType,
} from "@/db/schema";
import {
  uploadBufferToCloudinary,
  cloudinaryUrlBelongsToCloud,
  deleteAssetFromCloudinary,
  getCloudinaryConfig,
  isCloudinaryConfigured,
  isCloudinaryUrl,
  normalizePublicId,
  type ICloudinaryClient,
} from "@/lib/cloudinary";
import { CmsError, getPgErrorCode } from "./errors";
import {
  mediaMetadataUpdateSchema,
  mediaRegisterInputSchema,
  mediaUploadRequestSchema,
} from "./validators";

export interface IMediaReferenceTarget {
  entityType: "project" | "profile" | "education" | "experience" | "resume";
  id: number;
  slug: string;
  label: string;
  field: string;
}

export interface IAdminMediaAssetRecord {
  id: number;
  publicId: string;
  secureUrl: string;
  resourceType: MediaResourceType;
  format: string | null;
  width: number | null;
  height: number | null;
  bytes: number | null;
  alt: string;
  folder: string;
  entityType: MediaEntityType | null;
  entitySlug: string | null;
  originalPath: string | null;
  references: IMediaReferenceTarget[];
  isReferenced: boolean;
  isDeleting: boolean;
  isRetired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IMediaListFilter {
  search?: string;
  resourceType?: "all" | MediaResourceType;
  entityType?: "all" | MediaEntityType | "unassigned";
  projectSlug?: string;
  unreferencedOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface IMediaListResult {
  items: IAdminMediaAssetRecord[];
  total: number;
  filteredTotal: number;
  page: number;
  pageSize: number;
  cloudinaryConfigured: boolean;
  projectOptions: Array<{ slug: string; title: string }>;
  counts: {
    all: number;
    images: number;
    raw: number;
    unreferenced: number;
  };
}

export interface IUploadedMediaPayload {
  publicId: string;
  secureUrl: string;
  resourceType: MediaResourceType;
  format: string;
  width: number | null;
  height: number | null;
  bytes: number;
  alt: string;
  folder: string;
  entityType: MediaEntityType | null;
  entitySlug: string | null;
}

function addRef(
  byPublicId: Map<string, IMediaReferenceTarget[]>,
  byUrl: Map<string, IMediaReferenceTarget[]>,
  publicId: string | null | undefined,
  url: string | null | undefined,
  ref: IMediaReferenceTarget,
): void {
  if (publicId) {
    const existing = byPublicId.get(publicId) ?? [];
    existing.push(ref);
    byPublicId.set(publicId, existing);
  }
  if (url) {
    const existing = byUrl.get(url) ?? [];
    existing.push(ref);
    byUrl.set(url, existing);
  }
}

function getCloudinaryPublicIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "res.cloudinary.com") return null;

    const uploadIndex = parsed.pathname.indexOf("/upload/");
    if (uploadIndex < 0) return null;

    const path = decodeURIComponent(parsed.pathname.slice(uploadIndex + "/upload/".length));
    const segments = path.split("/").filter(Boolean);
    const versionIndex = segments.findIndex((segment) => /^v\d+$/.test(segment));
    if (versionIndex >= 0) {
      segments.splice(0, versionIndex + 1);
    } else {
      while (segments.length > 0) {
        const segment = segments[0];
        if (
          !segment ||
          (!segment.includes(",") &&
            !/^(?:a|b|bg|c|d|e|f|fl|g|h|if|l|o|q|r|s|t|u|w|x|y|z)_[^/]+$/.test(segment))
        ) {
          break;
        }
        segments.shift();
      }
    }

    const lastSegment = segments.at(-1);
    if (!lastSegment) return null;
    segments[segments.length - 1] = lastSegment.replace(
      /\.(?:avif|bmp|gif|heic|heif|ico|jpe?g|pdf|png|svg|tiff?|webp)$/i,
      "",
    );
    return segments.length > 0 ? segments.join("/") : null;
  } catch {
    return null;
  }
}

export async function collectMediaReferencesMap(db: TPortfolioDatabase): Promise<{
  byPublicId: Map<string, IMediaReferenceTarget[]>;
  byUrl: Map<string, IMediaReferenceTarget[]>;
}> {
  const [projectRows, profileRows, educationRows, experienceRows, resumeRows] =
    await Promise.all([
      db
        .select({
          id: projects.id,
          slug: projects.slug,
          title: projects.title,
          thumbnail: projects.thumbnail,
          heroImage: projects.heroImage,
          gallery: projects.gallery,
        })
        .from(projects),
      db
        .select({
          id: profileSettings.id,
          key: profileSettings.key,
          brandName: profileSettings.brandName,
          professionalPhoto: profileSettings.professionalPhoto,
          ogImageUrl: profileSettings.ogImageUrl,
        })
        .from(profileSettings),
      db
        .select({
          id: educations.id,
          slug: educations.slug,
          institution: educations.institution,
          logo: educations.logo,
        })
        .from(educations),
      db
        .select({
          id: experiences.id,
          slug: experiences.slug,
          company: experiences.company,
          companyLogo: experiences.companyLogo,
        })
        .from(experiences),
      db
        .select({
          id: resumeDocuments.id,
          key: resumeDocuments.key,
          fileUrl: resumeDocuments.fileUrl,
          filePublicId: resumeDocuments.filePublicId,
          versions: resumeDocuments.versions,
        })
        .from(resumeDocuments),
    ]);

  const byPublicId = new Map<string, IMediaReferenceTarget[]>();
  const byUrl = new Map<string, IMediaReferenceTarget[]>();

  for (const proj of projectRows) {
    if (proj.thumbnail) {
      addRef(byPublicId, byUrl, proj.thumbnail.publicId, proj.thumbnail.src, {
        entityType: "project",
        id: proj.id,
        slug: proj.slug,
        label: `Project: ${proj.title}`,
        field: "thumbnail",
      });
    }
    if (proj.heroImage) {
      addRef(byPublicId, byUrl, proj.heroImage.publicId, proj.heroImage.src, {
        entityType: "project",
        id: proj.id,
        slug: proj.slug,
        label: `Project: ${proj.title}`,
        field: "heroImage",
      });
    }
    proj.gallery.forEach((item, idx) => {
      addRef(byPublicId, byUrl, item.publicId, item.src, {
        entityType: "project",
        id: proj.id,
        slug: proj.slug,
        label: `Project: ${proj.title}`,
        field: `gallery[${idx}]`,
      });
    });
  }

  for (const prof of profileRows) {
    if (prof.professionalPhoto) {
      addRef(
        byPublicId,
        byUrl,
        prof.professionalPhoto.publicId,
        prof.professionalPhoto.src,
        {
          entityType: "profile",
          id: prof.id,
          slug: prof.key,
          label: `Profile: ${prof.brandName}`,
          field: "professionalPhoto",
        },
      );
    }
    if (prof.ogImageUrl) {
      addRef(
        byPublicId,
        byUrl,
        getCloudinaryPublicIdFromUrl(prof.ogImageUrl),
        prof.ogImageUrl,
        {
          entityType: "profile",
          id: prof.id,
          slug: prof.key,
          label: `Profile: ${prof.brandName}`,
          field: "ogImageUrl",
        },
      );
    }
  }

  for (const edu of educationRows) {
    if (edu.logo) {
      addRef(byPublicId, byUrl, edu.logo.publicId, edu.logo.src, {
        entityType: "education",
        id: edu.id,
        slug: edu.slug,
        label: `Education: ${edu.institution}`,
        field: "logo",
      });
    }
  }

  for (const exp of experienceRows) {
    if (exp.companyLogo) {
      addRef(byPublicId, byUrl, exp.companyLogo.publicId, exp.companyLogo.src, {
        entityType: "experience",
        id: exp.id,
        slug: exp.slug,
        label: `Experience: ${exp.company}`,
        field: "companyLogo",
      });
    }
  }

  for (const res of resumeRows) {
    addRef(byPublicId, byUrl, res.filePublicId, res.fileUrl, {
      entityType: "resume",
      id: res.id,
      slug: res.key,
      label: "Active Resume PDF",
      field: "fileUrl",
    });
    res.versions.forEach((ver, idx) => {
      addRef(byPublicId, byUrl, null, ver.url, {
        entityType: "resume",
        id: res.id,
        slug: res.key,
        label: `Resume Version: ${ver.label}`,
        field: `versions[${idx}]`,
      });
    });
  }

  return { byPublicId, byUrl };
}

function getRefsForAsset(
  asset: typeof mediaAssets.$inferSelect,
  refsMap: {
    byPublicId: Map<string, IMediaReferenceTarget[]>;
    byUrl: Map<string, IMediaReferenceTarget[]>;
  },
): IMediaReferenceTarget[] {
  const combined = new Map<string, IMediaReferenceTarget>();
  for (const ref of refsMap.byPublicId.get(asset.publicId) ?? []) {
    combined.set(`${ref.entityType}:${ref.id}:${ref.field}`, ref);
  }
  for (const ref of refsMap.byUrl.get(asset.secureUrl) ?? []) {
    combined.set(`${ref.entityType}:${ref.id}:${ref.field}`, ref);
  }
  for (const [url, urlRefs] of refsMap.byUrl) {
    if (!cloudinaryUrlReferencesPublicId(url, asset.publicId)) continue;
    for (const ref of urlRefs) {
      combined.set(`${ref.entityType}:${ref.id}:${ref.field}`, ref);
    }
  }
  return Array.from(combined.values());
}

function cloudinaryUrlReferencesPublicId(url: string, publicId: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
      return false;
    }

    const decodedPath = decodeURIComponent(parsed.pathname);
    const withoutExtension = decodedPath.replace(/\.[^/.]+$/, "");
    return withoutExtension.endsWith(`/${publicId}`);
  } catch {
    return false;
  }
}

function mapMediaAsset(
  row: typeof mediaAssets.$inferSelect,
  references: IMediaReferenceTarget[],
  retiredPublicIds: ReadonlySet<string> = new Set(),
): IAdminMediaAssetRecord {
  return {
    id: row.id,
    publicId: row.publicId,
    secureUrl: row.secureUrl,
    resourceType: row.resourceType,
    format: row.format,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    alt: row.alt,
    folder: row.folder,
    entityType: row.entityType,
    entitySlug: row.entitySlug,
    originalPath: row.originalPath,
    references,
    isReferenced: references.length > 0,
    isDeleting: row.isDeleting,
    isRetired: retiredPublicIds.has(row.publicId),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminMediaAssets(
  db: TPortfolioDatabase,
  filter: IMediaListFilter = {},
): Promise<IMediaListResult> {
  const [rows, projectRows, refsMap, tombstoneRows] = await Promise.all([
    db
      .select()
      .from(mediaAssets)
      .orderBy(desc(mediaAssets.updatedAt), desc(mediaAssets.id)),
    db
      .select({ slug: projects.slug, title: projects.title })
      .from(projects),
    collectMediaReferencesMap(db),
    db.select({ publicId: mediaAssetTombstones.publicId }).from(mediaAssetTombstones),
  ]);

  const retiredPublicIds = new Set(tombstoneRows.map((row) => row.publicId));
  const allMapped = rows.map((row) =>
    mapMediaAsset(row, getRefsForAsset(row, refsMap), retiredPublicIds),
  );

  const counts = {
    all: allMapped.length,
    images: allMapped.filter((a) => a.resourceType === "image").length,
    raw: allMapped.filter((a) => a.resourceType === "raw").length,
    unreferenced: allMapped.filter((a) => !a.isReferenced).length,
  };

  const searchTerm = filter.search?.trim().toLowerCase() ?? "";
  const resourceTypeFilter = filter.resourceType ?? "all";
  const entityTypeFilter = filter.entityType ?? "all";
  const projectSlugFilter = filter.projectSlug?.trim().toLowerCase() ?? "";
  const unreferencedOnly = Boolean(filter.unreferencedOnly);

  const filtered = allMapped.filter((item) => {
    if (resourceTypeFilter !== "all" && item.resourceType !== resourceTypeFilter) {
      return false;
    }
    if (entityTypeFilter === "unassigned") {
      if (item.entityType !== null || item.isReferenced) return false;
    } else if (entityTypeFilter !== "all" && item.entityType !== entityTypeFilter) {
      return false;
    }
    if (projectSlugFilter) {
      const matchesMeta =
        item.entityType === "project" && item.entitySlug === projectSlugFilter;
      const matchesRef = item.references.some(
        (ref) => ref.entityType === "project" && ref.slug === projectSlugFilter,
      );
      if (!matchesMeta && !matchesRef) return false;
    }
    if (unreferencedOnly && item.isReferenced) {
      return false;
    }
    if (searchTerm) {
      const haystack = [
        item.publicId,
        item.alt,
        item.folder,
        item.entitySlug ?? "",
        item.originalPath ?? "",
        ...item.references.map((r) => r.label),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchTerm)) return false;
    }
    return true;
  });

  const pageSize = Math.max(1, Math.min(60, filter.pageSize ?? 24));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(1, Math.min(totalPages, filter.page ?? 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total: allMapped.length,
    filteredTotal: filtered.length,
    page,
    pageSize,
    cloudinaryConfigured: isCloudinaryConfigured(),
    projectOptions: projectRows,
    counts,
  };
}

export async function listMediaPickerAssets(
  db: TPortfolioDatabase,
  options?: { resourceType?: MediaResourceType },
): Promise<IAdminMediaAssetRecord[]> {
  const [rows, refsMap, tombstoneRows] = await Promise.all([
    options?.resourceType
      ? db
          .select()
          .from(mediaAssets)
          .where(eq(mediaAssets.resourceType, options.resourceType))
          .orderBy(desc(mediaAssets.updatedAt), desc(mediaAssets.id))
      : db
          .select()
          .from(mediaAssets)
          .orderBy(desc(mediaAssets.updatedAt), desc(mediaAssets.id)),
    collectMediaReferencesMap(db),
    db.select({ publicId: mediaAssetTombstones.publicId }).from(mediaAssetTombstones),
  ]);

  const retiredPublicIds = new Set(tombstoneRows.map((row) => row.publicId));
  return rows.map((row) =>
    mapMediaAsset(row, getRefsForAsset(row, refsMap), retiredPublicIds),
  );
}

export async function uploadMediaFile(
  rawInput: unknown,
  buffer: Buffer,
): Promise<IUploadedMediaPayload> {
  const parsed = mediaUploadRequestSchema.safeParse({
    ...(rawInput && typeof rawInput === "object" ? rawInput : {}),
    fileSizeBytes: buffer.byteLength,
  });
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please select a valid supported image or PDF under the 3 MiB limit.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new CmsError(
      "CLOUDINARY_UNCONFIGURED",
      "Cloudinary credentials are not configured on the server.",
      503,
    );
  }

  const data = parsed.data;
  const subFolder =
    data.entityType === "project" && data.entitySlug
      ? `projects/${data.entitySlug}`
      : data.entityType === "profile"
        ? "profile"
        : data.entityType === "resume"
          ? "resume"
          : "library";

  const targetFolder = normalizePublicId(`${cfg.folder}/${subFolder}`);
  const baseFileName = data.fileName.replace(/\.[^.]+$/, "");
  const cleanHint =
    normalizePublicId(data.publicIdHint || baseFileName).split("/").pop() || "asset";
  const publicId = `${cleanHint}-${randomBytes(4).toString("hex")}`;
  const allowedFormats =
    data.resourceType === "image"
      ? ["jpg", "jpeg", "png", "webp", "avif", "gif"]
      : ["pdf"];

  if (
    data.resourceType === "raw" &&
    !buffer.subarray(0, 1024).includes(Buffer.from("%PDF-", "ascii"))
  ) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "The selected file does not contain a valid PDF signature.",
      400,
    );
  }

  const uploaded = await uploadBufferToCloudinary({
    buffer,
    publicId,
    folder: targetFolder,
    resourceType: data.resourceType,
    allowedFormats,
  });

  if (
    uploaded.resourceType !== data.resourceType ||
    !allowedFormats.includes(uploaded.format.toLowerCase()) ||
    uploaded.bytes > buffer.byteLength
  ) {
    const cleanup = await deleteAssetFromCloudinary(
      uploaded.publicId,
      uploaded.resourceType,
    );
    if (cleanup.result !== "ok" && cleanup.result !== "not found") {
      throw new CmsError(
        "UPLOAD_CLEANUP_FAILED",
        "Cloudinary stored a rejected upload and did not confirm cleanup. Check the Cloudinary Media Library.",
        502,
      );
    }
    throw new CmsError(
      "INVALID_UPLOAD_RESPONSE",
      "Cloudinary returned an asset that does not match the permitted upload type or size.",
      502,
    );
  }

  return {
    ...uploaded,
    alt: data.alt,
    folder: targetFolder,
    entityType: data.entityType,
    entitySlug: data.entitySlug ?? null,
  };
}

function assertExpectedCloudinaryDeliveryUrl(
  secureUrl: string,
  expectedCloudName?: string,
): void {
  const cloudName = expectedCloudName ?? getCloudinaryConfig()?.cloudName;
  if (!cloudName) {
    throw new CmsError(
      "CLOUDINARY_UNCONFIGURED",
      "Cloudinary is not configured on the server to verify uploaded assets.",
      503,
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(secureUrl);
  } catch {
    throw new CmsError("VALIDATION_ERROR", "Invalid asset URL.", 400);
  }

  const expectedPrefix = `/${encodeURIComponent(cloudName)}/`;
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "res.cloudinary.com" ||
    !parsedUrl.pathname.startsWith(expectedPrefix)
  ) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Asset URL must originate from the configured Cloudinary cloud.",
      400,
      { secureUrl: ["Invalid Cloudinary delivery URL for this workspace."] },
    );
  }
}

export async function registerUploadedMediaAsset(
  db: TPortfolioDatabase,
  rawInput: unknown,
  options?: { expectedCloudName?: string },
): Promise<IAdminMediaAssetRecord> {
  const parsed = mediaRegisterInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Invalid media asset metadata.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  assertExpectedCloudinaryDeliveryUrl(data.secureUrl, options?.expectedCloudName);

  const normalizedPubId = normalizePublicId(data.publicId);
  if (!normalizedPubId) {
    throw new CmsError("VALIDATION_ERROR", "Invalid Cloudinary public ID.", 400);
  }

  const [retiredAsset] = await db
    .select({ publicId: mediaAssetTombstones.publicId })
    .from(mediaAssetTombstones)
    .where(eq(mediaAssetTombstones.publicId, normalizedPubId))
    .limit(1);
  if (retiredAsset) {
    throw new CmsError(
      "MEDIA_ASSET_RETIRED",
      "This Cloudinary asset was deleted and cannot be registered again.",
      409,
    );
  }

  const now = new Date();
  const [upserted] = await db
    .insert(mediaAssets)
    .values({
      publicId: normalizedPubId,
      secureUrl: data.secureUrl,
      resourceType: data.resourceType,
      format: data.format,
      width: data.width,
      height: data.height,
      bytes: data.bytes,
      alt: data.alt,
      folder: data.folder,
      entityType: data.entityType,
      entitySlug: data.entitySlug,
      originalPath: data.originalPath,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: mediaAssets.publicId,
      set: {
        secureUrl: data.secureUrl,
        resourceType: data.resourceType,
        format: data.format,
        width: data.width,
        height: data.height,
        bytes: data.bytes,
        alt: data.alt,
        folder: data.folder,
        entityType: data.entityType,
        entitySlug: data.entitySlug,
        originalPath: data.originalPath,
        updatedAt: now,
      },
    })
    .returning();

  const refsMap = await collectMediaReferencesMap(db);
  return mapMediaAsset(upserted, getRefsForAsset(upserted, refsMap));
}

export async function updateMediaAssetMetadata(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<IAdminMediaAssetRecord> {
  const [existing] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Media asset not found.", 404);
  }

  const parsed = mediaMetadataUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review highlighted media metadata fields.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const [updated] = await db
    .update(mediaAssets)
    .set({
      alt: data.alt,
      entityType: data.entityType,
      entitySlug: data.entitySlug,
      updatedAt: new Date(),
    })
    .where(eq(mediaAssets.id, id))
    .returning();

  const refsMap = await collectMediaReferencesMap(db);
  return mapMediaAsset(updated, getRefsForAsset(updated, refsMap));
}

function replaceMediaJsonRef(
  media: IMediaAssetJson | null | undefined,
  oldAsset: typeof mediaAssets.$inferSelect,
  newAsset: typeof mediaAssets.$inferSelect,
): { next: IMediaAssetJson | null; changed: boolean } {
  if (!media) return { next: null, changed: false };
  const matches =
    media.publicId === oldAsset.publicId ||
    media.src === oldAsset.secureUrl ||
    getCloudinaryPublicIdFromUrl(media.src) === oldAsset.publicId;
  if (!matches) return { next: media, changed: false };

  return {
    changed: true,
    next: {
      src: newAsset.secureUrl,
      alt: newAsset.alt || media.alt,
      width: newAsset.width ?? media.width,
      height: newAsset.height ?? media.height,
      publicId: newAsset.publicId,
    },
  };
}

export async function replaceMediaAssetSafely(
  db: TPortfolioDatabase,
  id: number,
  rawNewAssetInput: unknown,
  options?: {
    expectedCloudName?: string;
    cloudinaryClient?: ICloudinaryClient;
  },
): Promise<{
  asset: IAdminMediaAssetRecord;
  updatedEntitiesCount: number;
  remoteOldDeleted: boolean;
  warning?: string;
  affected: {
    projectSlugs: string[];
    touchesProfile: boolean;
    touchesResume: boolean;
    touchesEducation: boolean;
    touchesExperience: boolean;
  };
}> {
  const [oldAsset] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);

  if (!oldAsset) {
    throw new CmsError("NOT_FOUND", "Media asset to replace was not found.", 404);
  }

  const newRecord = await registerUploadedMediaAsset(db, rawNewAssetInput, {
    expectedCloudName: options?.expectedCloudName,
  });

  const [newAssetRow] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, newRecord.id))
    .limit(1);

  const affected = {
    projectSlugs: [] as string[],
    touchesProfile: false,
    touchesResume: false,
    touchesEducation: false,
    touchesExperience: false,
  };
  let updatedEntitiesCount = 0;
  const now = new Date();

  const [projectRows, profileRows, educationRows, experienceRows, resumeRows] =
    await Promise.all([
      db.select().from(projects),
      db.select().from(profileSettings),
      db.select().from(educations),
      db.select().from(experiences),
      db.select().from(resumeDocuments),
    ]);

  for (const proj of projectRows) {
    const thumb = replaceMediaJsonRef(proj.thumbnail, oldAsset, newAssetRow);
    const hero = replaceMediaJsonRef(proj.heroImage, oldAsset, newAssetRow);
    let galleryChanged = false;
    const nextGallery = proj.gallery.map((g) => {
      const replaced = replaceMediaJsonRef(g, oldAsset, newAssetRow);
      if (replaced.changed) galleryChanged = true;
      return replaced.next ?? g;
    });

    if (thumb.changed || hero.changed || galleryChanged) {
      await db
        .update(projects)
        .set({
          thumbnail: thumb.next,
          heroImage: hero.next,
          gallery: nextGallery,
          updatedAt: now,
        })
        .where(eq(projects.id, proj.id));
      affected.projectSlugs.push(proj.slug);
      updatedEntitiesCount += 1;
    }
  }

  for (const prof of profileRows) {
    const photo = replaceMediaJsonRef(prof.professionalPhoto, oldAsset, newAssetRow);
    const ogImageMatches =
      prof.ogImageUrl === oldAsset.secureUrl ||
      getCloudinaryPublicIdFromUrl(prof.ogImageUrl) === oldAsset.publicId;
    if (photo.changed || ogImageMatches) {
      await db
        .update(profileSettings)
        .set({
          ...(photo.changed ? { professionalPhoto: photo.next } : {}),
          ...(ogImageMatches ? { ogImageUrl: newAssetRow.secureUrl } : {}),
          updatedAt: now,
        })
        .where(eq(profileSettings.id, prof.id));
      affected.touchesProfile = true;
      updatedEntitiesCount += 1;
    }
  }

  for (const edu of educationRows) {
    const logo = replaceMediaJsonRef(edu.logo, oldAsset, newAssetRow);
    if (logo.changed) {
      await db
        .update(educations)
        .set({ logo: logo.next, updatedAt: now })
        .where(eq(educations.id, edu.id));
      affected.touchesEducation = true;
      updatedEntitiesCount += 1;
    }
  }

  for (const exp of experienceRows) {
    const logo = replaceMediaJsonRef(exp.companyLogo, oldAsset, newAssetRow);
    if (logo.changed) {
      await db
        .update(experiences)
        .set({ companyLogo: logo.next, updatedAt: now })
        .where(eq(experiences.id, exp.id));
      affected.touchesExperience = true;
      updatedEntitiesCount += 1;
    }
  }

  for (const res of resumeRows) {
    const matchesPrimary =
      res.filePublicId === oldAsset.publicId || res.fileUrl === oldAsset.secureUrl;
    let versionsChanged = false;
    const nextVersions = res.versions.map((ver) => {
      if (
        ver.url === oldAsset.secureUrl ||
        getCloudinaryPublicIdFromUrl(ver.url) === oldAsset.publicId
      ) {
        versionsChanged = true;
        return { ...ver, url: newAssetRow.secureUrl };
      }
      return ver;
    });

    if (matchesPrimary || versionsChanged) {
      await db
        .update(resumeDocuments)
        .set({
          fileUrl: matchesPrimary ? newAssetRow.secureUrl : res.fileUrl,
          filePublicId: matchesPrimary ? newAssetRow.publicId : res.filePublicId,
          versions: nextVersions,
          updatedAt: now,
        })
        .where(eq(resumeDocuments.id, res.id));
      affected.touchesResume = true;
      updatedEntitiesCount += 1;
    }
  }

  let remoteOldDeleted = false;
  let warning: string | undefined;

  if (oldAsset.publicId !== newAssetRow.publicId) {
    const oldAssetIsCloudinary = isCloudinaryUrl(oldAsset.secureUrl);
    const configuredCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const oldAssetBelongsToConfiguredCloud =
      configuredCloudName &&
      cloudinaryUrlBelongsToCloud(oldAsset.secureUrl, configuredCloudName);

    if (oldAssetIsCloudinary && !oldAssetBelongsToConfiguredCloud) {
      warning =
        "New asset is active, but the previous asset belongs to a different or unconfigured Cloudinary account and was not deleted.";
    } else if (oldAssetIsCloudinary && !isCloudinaryConfigured() && !options?.cloudinaryClient) {
      warning =
        "New asset is active, but Cloudinary is not configured to delete the previous file.";
    } else {
      const [claimedOldAsset] = await db
        .update(mediaAssets)
        .set({ isDeleting: true, updatedAt: new Date() })
        .where(and(eq(mediaAssets.id, oldAsset.id), eq(mediaAssets.isDeleting, false)))
        .returning({ id: mediaAssets.id });
      if (!claimedOldAsset) {
        throw new CmsError(
          "MEDIA_DELETE_IN_PROGRESS",
          "The previous media asset is already being deleted. Refresh and retry.",
          409,
        );
      }

      const finalOldRefs = getRefsForAsset(oldAsset, await collectMediaReferencesMap(db));
      if (finalOldRefs.length > 0) {
        await db
          .update(mediaAssets)
          .set({ isDeleting: false, updatedAt: new Date() })
          .where(eq(mediaAssets.id, oldAsset.id));
        throw new CmsError(
          "MEDIA_IN_USE",
          "The previous asset was referenced during replacement and was not deleted.",
          409,
        );
      }

      let remoteDeletionConfirmed = !oldAssetIsCloudinary;
      try {
        if (oldAssetIsCloudinary) {
          await db
            .insert(mediaAssetTombstones)
            .values({
              publicId: oldAsset.publicId,
              secureUrl: oldAsset.secureUrl,
            })
            .onConflictDoNothing();

          const destroyRes = await deleteAssetFromCloudinary(
            oldAsset.publicId,
            oldAsset.resourceType,
            options?.cloudinaryClient,
          );
          if (destroyRes.result !== "ok" && destroyRes.result !== "not found") {
            warning =
              "New asset is active, but Cloudinary did not confirm deletion of the previous file; its media record was retained for retry.";
          } else {
            remoteOldDeleted = destroyRes.result === "ok";
            remoteDeletionConfirmed = true;
          }
        }
      } catch {
        warning =
          "New asset is active, but deletion of the previous remote Cloudinary file could not be confirmed; its media record was retained for retry.";
      }

      if (remoteDeletionConfirmed) {
        await db
          .delete(mediaAssets)
          .where(and(eq(mediaAssets.id, oldAsset.id), eq(mediaAssets.isDeleting, true)));
      } else {
        await db
          .update(mediaAssets)
          .set({ isDeleting: false, updatedAt: new Date() })
          .where(eq(mediaAssets.id, oldAsset.id));
      }
    }
  }

  const finalRefsMap = await collectMediaReferencesMap(db);
  return {
    asset: mapMediaAsset(newAssetRow, getRefsForAsset(newAssetRow, finalRefsMap)),
    updatedEntitiesCount,
    remoteOldDeleted,
    ...(warning ? { warning } : {}),
    affected,
  };
}

export async function deleteMediaAssetSafely(
  db: TPortfolioDatabase,
  id: number,
  options?: {
    cloudinaryClient?: ICloudinaryClient;
    detachMetadataOnly?: boolean;
  },
): Promise<{
  deletedId: number;
  deletedPublicId: string;
  remoteDeleted: boolean;
}> {
  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);

  if (!asset) {
    throw new CmsError("NOT_FOUND", "Media asset not found.", 404);
  }

  const isRemoteCloudinaryAsset = isCloudinaryUrl(asset.secureUrl) && !options?.detachMetadataOnly;
  const configuredCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (isRemoteCloudinaryAsset && !configuredCloudName) {
    throw new CmsError(
      "CLOUDINARY_UNCONFIGURED",
      "Cloudinary cloud name is not configured, so the remote asset cannot be verified safely.",
      503,
    );
  }
  if (
    isRemoteCloudinaryAsset &&
    configuredCloudName &&
    !cloudinaryUrlBelongsToCloud(asset.secureUrl, configuredCloudName)
  ) {
    throw new CmsError(
      "CLOUDINARY_ACCOUNT_MISMATCH",
      "This asset belongs to a different Cloudinary account; its remote file was not deleted.",
      409,
    );
  }
  if (isRemoteCloudinaryAsset && !options?.cloudinaryClient && !isCloudinaryConfigured()) {
    throw new CmsError(
      "CLOUDINARY_UNCONFIGURED",
      "Cloudinary credentials are not configured on the server, so the remote Cloudinary asset cannot be deleted safely.",
      503,
    );
  }

  const [claimedAsset] = await db
    .update(mediaAssets)
    .set({ isDeleting: true, updatedAt: new Date() })
    .where(and(eq(mediaAssets.id, id), eq(mediaAssets.isDeleting, false)))
    .returning();
  const newlyClaimed = Boolean(claimedAsset);
  if (!newlyClaimed && !asset.isDeleting) {
    throw new CmsError(
      "MEDIA_DELETE_IN_PROGRESS",
      "This media asset is already being deleted. Refresh and try again.",
      409,
    );
  }

  const releaseDeletionClaim = async () => {
    await db
      .update(mediaAssets)
      .set({ isDeleting: false, updatedAt: new Date() })
      .where(eq(mediaAssets.id, id));
  };

  let refsMap: Awaited<ReturnType<typeof collectMediaReferencesMap>>;
  try {
    refsMap = await collectMediaReferencesMap(db);
  } catch (error) {
    if (newlyClaimed) await releaseDeletionClaim();
    throw error;
  }
  const refs = getRefsForAsset(asset, refsMap);
  if (refs.length > 0) {
    if (newlyClaimed) await releaseDeletionClaim();
    const usedBySummary = refs
      .slice(0, 3)
      .map((r) => `${r.label} (${r.field})`)
      .join(", ");
    throw new CmsError(
      "MEDIA_IN_USE",
      `Cannot delete asset while it is still referenced by ${usedBySummary}. Replace or remove the reference first.`,
      409,
    );
  }

  let remoteDeleted = false;
  let remoteDeletionConfirmed = false;
  if (isRemoteCloudinaryAsset) {
    await db
      .insert(mediaAssetTombstones)
      .values({
        publicId: asset.publicId,
        secureUrl: asset.secureUrl,
      })
      .onConflictDoNothing();

    try {
      const destroyRes = await deleteAssetFromCloudinary(
        asset.publicId,
        asset.resourceType,
        options?.cloudinaryClient,
      );
      if (destroyRes.result !== "ok" && destroyRes.result !== "not found") {
        throw new CmsError(
          "CLOUDINARY_DELETE_FAILED",
          `Cloudinary rejected asset deletion (${destroyRes.result}); database record was preserved.`,
          502,
        );
      }
      remoteDeleted = destroyRes.result === "ok";
      remoteDeletionConfirmed = true;
    } catch (error) {
      if (error instanceof CmsError) throw error;
      throw new CmsError(
        "CLOUDINARY_DELETE_FAILED",
        "Failed to confirm remote Cloudinary deletion; the media record is retained and cannot be reused until deletion is retried.",
        502,
      );
    }
  }

  try {
    await db
      .delete(mediaAssets)
      .where(and(eq(mediaAssets.id, id), eq(mediaAssets.isDeleting, true)));
  } catch (error) {
    if (newlyClaimed && !remoteDeletionConfirmed) await releaseDeletionClaim();
    if (getPgErrorCode(error) === "23503" && !remoteDeletionConfirmed) {
      throw new CmsError("MEDIA_IN_USE", "Asset is still referenced.", 409);
    }
    throw new CmsError(
      "MEDIA_LEDGER_DELETE_FAILED",
      remoteDeletionConfirmed
        ? "Cloudinary confirms the asset is deleted or missing, but media library cleanup failed. Verify the record and retry if it remains."
        : "Media library cleanup failed. The Cloudinary asset was not deleted.",
      500,
    );
  }

  return {
    deletedId: asset.id,
    deletedPublicId: asset.publicId,
    remoteDeleted,
  };
}
