import { and, desc, eq, or, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { mediaAssets, resumeDocuments } from "@/db/schema";
import type { IResumeVersion } from "@/types/resume";
import { CmsError } from "./errors";
import { resumeUpdateInputSchema } from "./validators";

export interface IAdminResumeRecord {
  id: number;
  key: string;
  fileUrl: string;
  filePublicId: string | null;
  fileFormat: "pdf";
  fileSize: string | null;
  lastUpdated: string;
  available: boolean;
  versions: IResumeVersion[];
  highlights: string[];
  updatedAt: string;
}

export interface IResumeMediaOption {
  id: number;
  publicId: string;
  secureUrl: string;
  format: string | null;
  bytes: number | null;
  alt: string;
  updatedAt: string;
}

export interface IAdminResumeData {
  resume: IAdminResumeRecord;
  resumeMediaAssets: IResumeMediaOption[];
}

function mapResumeRow(row: typeof resumeDocuments.$inferSelect): IAdminResumeRecord {
  return {
    id: row.id,
    key: row.key,
    fileUrl: row.fileUrl,
    filePublicId: row.filePublicId,
    fileFormat: row.fileFormat,
    fileSize: row.fileSize,
    lastUpdated: row.lastUpdated,
    available: row.available,
    versions: row.versions,
    highlights: row.highlights,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function formatBytesSize(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function getAdminResumeData(
  db: TPortfolioDatabase,
): Promise<IAdminResumeData> {
  const [[row], assets] = await Promise.all([
    db
      .select()
      .from(resumeDocuments)
      .where(eq(resumeDocuments.key, "default"))
      .limit(1),
    db
      .select()
      .from(mediaAssets)
      .where(
        or(
          eq(mediaAssets.resourceType, "raw"),
          eq(mediaAssets.entityType, "resume"),
        ),
      )
      .orderBy(desc(mediaAssets.updatedAt), desc(mediaAssets.id)),
  ]);

  if (!row) {
    throw new CmsError(
      "NOT_FOUND",
      "Default resume_documents record does not exist.",
      404,
    );
  }

  return {
    resume: mapResumeRow(row),
    resumeMediaAssets: assets.map((asset) => ({
      id: asset.id,
      publicId: asset.publicId,
      secureUrl: asset.secureUrl,
      format: asset.format,
      bytes: asset.bytes,
      alt: asset.alt,
      updatedAt: asset.updatedAt.toISOString(),
    })),
  };
}

export async function updateResumeDocument(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminResumeRecord> {
  const parsed = resumeUpdateInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review resume fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select({ id: resumeDocuments.id })
    .from(resumeDocuments)
    .where(eq(resumeDocuments.key, "default"))
    .limit(1);

  if (!existing) {
    throw new CmsError(
      "NOT_FOUND",
      "Default resume_documents record does not exist.",
      404,
    );
  }

  const data = parsed.data;
  const [updated] = await db
    .update(resumeDocuments)
    .set({
      fileUrl: data.fileUrl,
      filePublicId: data.filePublicId,
      fileFormat: "pdf",
      fileSize: data.fileSize,
      lastUpdated: data.lastUpdated,
      available: data.available,
      versions: data.versions,
      highlights: data.highlights,
      updatedAt: new Date(),
    })
    .where(eq(resumeDocuments.key, "default"))
    .returning();

  return mapResumeRow(updated);
}

export async function activateResumeMediaAsset(
  db: TPortfolioDatabase,
  mediaAssetId: number,
  options?: { lastUpdated?: string },
): Promise<IAdminResumeRecord> {
  const [[resumeRow], [asset]] = await Promise.all([
    db
      .select()
      .from(resumeDocuments)
      .where(eq(resumeDocuments.key, "default"))
      .limit(1),
    db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, mediaAssetId))
      .limit(1),
  ]);

  if (!resumeRow) {
    throw new CmsError("NOT_FOUND", "Default resume record not found.", 404);
  }
  if (!asset) {
    throw new CmsError("NOT_FOUND", "Selected media asset was not found.", 404);
  }
  if (
    asset.resourceType !== "raw" ||
    asset.format?.toLowerCase() !== "pdf"
  ) {
    throw new CmsError(
      "INVALID_RESUME_ASSET",
      "Selected asset is not a PDF resume document.",
      400,
    );
  }

  const nextLastUpdated =
    options?.lastUpdated?.trim() || new Date().toISOString().slice(0, 7);

  const [updated] = await db
    .update(resumeDocuments)
    .set({
      fileUrl: sql`${mediaAssets.secureUrl}`,
      filePublicId: sql`${mediaAssets.publicId}`,
      fileFormat: "pdf",
      fileSize: formatBytesSize(asset.bytes) ?? sql`${resumeDocuments.fileSize}`,
      lastUpdated: nextLastUpdated,
      available: true,
      updatedAt: new Date(),
    })
    .from(mediaAssets)
    .where(
      and(
        eq(resumeDocuments.key, "default"),
        eq(mediaAssets.id, mediaAssetId),
        eq(mediaAssets.resourceType, "raw"),
        sql`lower(${mediaAssets.format}) = 'pdf'`,
      ),
    )
    .returning();

  if (!updated) {
    throw new CmsError(
      "NOT_FOUND",
      "The resume asset or default resume record is no longer available.",
      404,
    );
  }

  return mapResumeRow(updated);
}
