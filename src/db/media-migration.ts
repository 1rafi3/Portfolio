import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";

import type { TPortfolioDatabase } from "./index";
import {
  mediaAssets,
  profileSettings,
  projects,
  resumeDocuments,
  type IMediaAssetJson,
} from "./schema";
import {
  isCloudinaryUrl,
  uploadAssetToCloudinary,
  type ICloudinaryClient,
  type ICloudinaryUploadResult,
} from "@/lib/cloudinary";

export interface IMediaMigrationOptions {
  publicDir?: string;
  force?: boolean;
  folder?: string;
  cloudinaryClient?: ICloudinaryClient;
}

export interface IMediaMigrationReport {
  uploaded: number;
  skipped: number;
  warnings: string[];
  assets: Array<{ publicId: string; secureUrl: string; entityType: string; entitySlug: string }>;
}

const MIN_VALID_ASSET_BYTES = 1024;

function resolveUploadSource(
  src: string,
  publicDir: string,
): { source: string; originalPath: string | null } | { warning: string } {
  if (src.startsWith("http://") || src.startsWith("https://")) {
    return { source: src, originalPath: null };
  }

  const normalizedRel = src.replace(/^\/+/, "");
  const fullPath = path.resolve(publicDir, normalizedRel);
  if (!fullPath.startsWith(path.resolve(publicDir))) {
    return { warning: `Blocked path traversal asset path: ${src}` };
  }
  if (!fs.existsSync(fullPath)) {
    return { warning: `Local file missing, skipping upload: ${src}` };
  }
  const stat = fs.statSync(fullPath);
  if (!stat.isFile() || stat.size < MIN_VALID_ASSET_BYTES) {
    return { warning: `Asset too small (${stat.size} bytes), skipping stub file: ${src}` };
  }
  return { source: fullPath, originalPath: src };
}

async function upsertMediaRecord(
  db: TPortfolioDatabase,
  upload: ICloudinaryUploadResult,
  meta: {
    alt: string;
    folder: string;
    entityType: "project" | "profile" | "resume";
    entitySlug: string;
    originalPath: string | null;
  },
): Promise<void> {
  await db
    .insert(mediaAssets)
    .values({
      publicId: upload.publicId,
      secureUrl: upload.secureUrl,
      resourceType: upload.resourceType,
      format: upload.format || null,
      width: upload.width,
      height: upload.height,
      bytes: upload.bytes,
      alt: meta.alt,
      folder: meta.folder,
      entityType: meta.entityType,
      entitySlug: meta.entitySlug,
      originalPath: meta.originalPath,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: mediaAssets.publicId,
      set: {
        secureUrl: upload.secureUrl,
        resourceType: upload.resourceType,
        format: upload.format || null,
        width: upload.width,
        height: upload.height,
        bytes: upload.bytes,
        alt: meta.alt,
        folder: meta.folder,
        entityType: meta.entityType,
        entitySlug: meta.entitySlug,
        originalPath: meta.originalPath,
        updatedAt: new Date(),
      },
    });
}

export async function migratePortfolioMediaToCloudinary(
  db: TPortfolioDatabase,
  options: IMediaMigrationOptions = {},
): Promise<IMediaMigrationReport> {
  const publicDir = options.publicDir ?? path.resolve(process.cwd(), "public");
  const force = options.force ?? false;
  const folder = options.folder ?? process.env.CLOUDINARY_FOLDER?.trim() ?? "portfolio";

  const report: IMediaMigrationReport = {
    uploaded: 0,
    skipped: 0,
    warnings: [],
    assets: [],
  };

  async function processMediaRef(
    media: IMediaAssetJson,
    entityType: "project" | "profile" | "resume",
    entitySlug: string,
    targetPublicId: string,
  ): Promise<IMediaAssetJson> {
    if (!force && media.publicId && isCloudinaryUrl(media.src)) {
      report.skipped += 1;
      return media;
    }

    const resolved = resolveUploadSource(media.src, publicDir);
    if ("warning" in resolved) {
      report.warnings.push(resolved.warning);
      report.skipped += 1;
      return media;
    }

    const upload = await uploadAssetToCloudinary(
      {
        source: resolved.source,
        publicId: targetPublicId,
        folder,
        resourceType: "image",
        overwrite: true,
        invalidate: true,
        tags: [entityType, entitySlug],
      },
      options.cloudinaryClient,
    );

    await upsertMediaRecord(db, upload, {
      alt: media.alt,
      folder,
      entityType,
      entitySlug,
      originalPath: resolved.originalPath ?? media.src,
    });

    report.uploaded += 1;
    report.assets.push({
      publicId: upload.publicId,
      secureUrl: upload.secureUrl,
      entityType,
      entitySlug,
    });

    return {
      src: upload.secureUrl,
      alt: media.alt,
      width: upload.width ?? media.width,
      height: upload.height ?? media.height,
      publicId: upload.publicId,
    };
  }

  // 1. Migrate Profile Photo
  const [profile] = await db.select().from(profileSettings);
  if (profile?.professionalPhoto) {
    const nextPhoto = await processMediaRef(
      profile.professionalPhoto,
      "profile",
      "avatar",
      "profile/avatar",
    );
    await db
      .update(profileSettings)
      .set({ professionalPhoto: nextPhoto, updatedAt: new Date() })
      .where(eq(profileSettings.id, profile.id));
  }

  // 2. Migrate Project Media (thumbnail, heroImage, gallery)
  const projectRows = await db.select().from(projects);
  for (const project of projectRows) {
    const nextThumbnail = project.thumbnail
      ? await processMediaRef(
          project.thumbnail,
          "project",
          project.slug,
          `projects/${project.slug}/thumbnail`,
        )
      : null;

    const nextHero = project.heroImage
      ? await processMediaRef(
          project.heroImage,
          "project",
          project.slug,
          `projects/${project.slug}/hero`,
        )
      : null;

    const nextGallery: IMediaAssetJson[] = [];
    for (let i = 0; i < project.gallery.length; i++) {
      nextGallery.push(
        await processMediaRef(
          project.gallery[i],
          "project",
          project.slug,
          `projects/${project.slug}/gallery-${i + 1}`,
        ),
      );
    }

    await db
      .update(projects)
      .set({
        thumbnail: nextThumbnail,
        heroImage: nextHero,
        gallery: nextGallery,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, project.id));
  }

  // 3. Migrate Resume PDF
  const [resumeRow] = await db.select().from(resumeDocuments);
  if (resumeRow) {
    if (!force && resumeRow.filePublicId && isCloudinaryUrl(resumeRow.fileUrl)) {
      report.skipped += 1;
    } else {
      const resolved = resolveUploadSource(resumeRow.fileUrl, publicDir);
      if ("warning" in resolved) {
        report.warnings.push(resolved.warning);
        report.skipped += 1;
      } else {
        const upload = await uploadAssetToCloudinary(
          {
            source: resolved.source,
            publicId: "resume/cv",
            folder,
            resourceType: "raw",
            overwrite: true,
            invalidate: true,
            tags: ["resume"],
          },
          options.cloudinaryClient,
        );

        await upsertMediaRecord(db, upload, {
          alt: "Curriculum Vitae PDF",
          folder,
          entityType: "resume",
          entitySlug: "cv",
          originalPath: resolved.originalPath ?? resumeRow.fileUrl,
        });

        await db
          .update(resumeDocuments)
          .set({
            fileUrl: upload.secureUrl,
            filePublicId: upload.publicId,
            fileSize:
              upload.bytes > 0 ? `${Math.max(1, Math.round(upload.bytes / 1024))} KB` : resumeRow.fileSize,
            updatedAt: new Date(),
          })
          .where(eq(resumeDocuments.id, resumeRow.id));

        report.uploaded += 1;
        report.assets.push({
          publicId: upload.publicId,
          secureUrl: upload.secureUrl,
          entityType: "resume",
          entitySlug: "cv",
        });
      }
    }
  }

  return report;
}
