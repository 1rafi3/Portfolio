import { and, asc, desc, eq, ne, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { mediaAssets, projects, type IMediaAssetJson } from "@/db/schema";
import type { IProjectLinks, ProjectStatus } from "@/types/project";
import { CmsError, getPgErrorCode } from "./errors";
import { projectInputSchema } from "./validators";

export interface ILinkedMediaSummary {
  id: number;
  publicId: string;
  secureUrl: string;
  format: string | null;
}

export interface IAdminProjectRecord {
  id: number;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  category: string;
  status: ProjectStatus;
  role: string | null;
  featured: boolean;
  published: boolean;
  sortOrder: number;
  techStack: string[];
  features: string[];
  challenges: string[];
  solutions: string[];
  lessonsLearned: string[];
  futureImprovements: string[];
  links: IProjectLinks;
  timelineStart: string | null;
  timelineEnd: string | null;
  thumbnail: IMediaAssetJson | null;
  heroImage: IMediaAssetJson | null;
  gallery: IMediaAssetJson[];
  linkedMediaCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface IProjectListFilter {
  search?: string;
  filter?: "all" | "published" | "draft" | "featured";
  sort?: "order" | "updated" | "title";
  page?: number;
  pageSize?: number;
}

export interface IProjectListResult {
  items: IAdminProjectRecord[];
  total: number;
  filteredTotal: number;
  page: number;
  pageSize: number;
  counts: {
    all: number;
    published: number;
    draft: number;
    featured: number;
  };
}

function mapAdminProjectRow(
  row: typeof projects.$inferSelect,
  linkedMediaCount: number,
): IAdminProjectRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    shortDescription: row.shortDescription,
    fullDescription: row.fullDescription,
    category: row.category,
    status: row.status,
    role: row.role,
    featured: row.featured,
    published: row.published,
    sortOrder: row.sortOrder,
    techStack: row.techStack,
    features: row.features,
    challenges: row.challenges,
    solutions: row.solutions,
    lessonsLearned: row.lessonsLearned,
    futureImprovements: row.futureImprovements,
    links: row.links,
    timelineStart: row.timelineStart,
    timelineEnd: row.timelineEnd,
    thumbnail: row.thumbnail,
    heroImage: row.heroImage,
    gallery: row.gallery,
    linkedMediaCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminProjects(
  db: TPortfolioDatabase,
  options: IProjectListFilter = {},
): Promise<IProjectListResult> {
  const sortMode = options.sort ?? "order";
  const orderByClauses =
    sortMode === "updated"
      ? [desc(projects.updatedAt), desc(projects.id)]
      : sortMode === "title"
        ? [asc(projects.title), asc(projects.id)]
        : [asc(projects.sortOrder), asc(projects.id)];

  const [rows, mediaCounts] = await Promise.all([
    db
      .select()
      .from(projects)
      .orderBy(...orderByClauses),
    db
      .select({
        entitySlug: mediaAssets.entitySlug,
        count: sql<number>`count(*)::int`,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.entityType, "project"))
      .groupBy(mediaAssets.entitySlug),
  ]);

  const countBySlug = new Map<string, number>();
  for (const row of mediaCounts) {
    if (row.entitySlug) {
      countBySlug.set(row.entitySlug, Number(row.count));
    }
  }

  const allMapped = rows.map((row) =>
    mapAdminProjectRow(row, countBySlug.get(row.slug) ?? 0),
  );

  const counts = {
    all: allMapped.length,
    published: allMapped.filter((p) => p.published).length,
    draft: allMapped.filter((p) => !p.published).length,
    featured: allMapped.filter((p) => p.featured).length,
  };

  const searchQuery = options.search?.trim().toLowerCase() ?? "";
  const filterMode = options.filter ?? "all";

  const filtered = allMapped.filter((item) => {
    if (filterMode === "published" && !item.published) return false;
    if (filterMode === "draft" && item.published) return false;
    if (filterMode === "featured" && !item.featured) return false;

    if (!searchQuery) return true;
    return (
      item.title.toLowerCase().includes(searchQuery) ||
      item.slug.toLowerCase().includes(searchQuery) ||
      item.category.toLowerCase().includes(searchQuery) ||
      item.techStack.some((t) => t.toLowerCase().includes(searchQuery))
    );
  });

  const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(1, Math.min(totalPages, options.page ?? 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total: allMapped.length,
    filteredTotal: filtered.length,
    page,
    pageSize,
    counts,
  };
}

export async function getAdminProjectById(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ project: IAdminProjectRecord; linkedMediaAssets: ILinkedMediaSummary[] } | null> {
  const [row] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  if (!row) return null;

  const linkedMedia = await db
    .select({
      id: mediaAssets.id,
      publicId: mediaAssets.publicId,
      secureUrl: mediaAssets.secureUrl,
      format: mediaAssets.format,
    })
    .from(mediaAssets)
    .where(
      and(eq(mediaAssets.entityType, "project"), eq(mediaAssets.entitySlug, row.slug)),
    )
    .orderBy(asc(mediaAssets.id));

  return {
    project: mapAdminProjectRow(row, linkedMedia.length),
    linkedMediaAssets: linkedMedia,
  };
}

export async function createProject(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminProjectRecord> {
  const parsed = projectInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review the project fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const [existingSlug] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.slug, data.slug))
    .limit(1);

  if (existingSlug) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "A project with this slug already exists.",
      409,
      { slug: ["This slug is already in use. Choose a unique slug."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${projects.sortOrder}), 0)::int` })
      .from(projects);
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  try {
    const [created] = await db
      .insert(projects)
      .values({
        slug: data.slug,
        title: data.title,
        shortDescription: data.shortDescription,
        fullDescription: data.fullDescription,
        category: data.category,
        status: data.status,
        role: data.role,
        featured: data.featured,
        published: data.published,
        sortOrder,
        techStack: data.techStack,
        features: data.features,
        challenges: data.challenges,
        solutions: data.solutions,
        lessonsLearned: data.lessonsLearned,
        futureImprovements: data.futureImprovements,
        links: data.links,
        timelineStart: data.timelineStart,
        timelineEnd: data.timelineEnd,
        thumbnail: data.thumbnail,
        heroImage: data.heroImage,
        gallery: data.gallery,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return mapAdminProjectRow(created, 0);
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      throw new CmsError("SLUG_CONFLICT", "A project with this slug already exists.", 409, {
        slug: ["This slug is already in use."],
      });
    }
    throw error;
  }
}

export async function updateProject(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<{ project: IAdminProjectRecord; previousSlug: string }> {
  const parsed = projectInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review the project fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Project not found.", 404);
  }

  const data = parsed.data;
  const [slugCollision] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.slug, data.slug), ne(projects.id, id)))
    .limit(1);

  if (slugCollision) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "Another project already uses this slug.",
      409,
      { slug: ["This slug is already assigned to another project."] },
    );
  }

  try {
    const now = new Date();
    const [updated] = await db
      .update(projects)
      .set({
        slug: data.slug,
        title: data.title,
        shortDescription: data.shortDescription,
        fullDescription: data.fullDescription,
        category: data.category,
        status: data.status,
        role: data.role,
        featured: data.featured,
        published: data.published,
        sortOrder: data.sortOrder ?? existing.sortOrder,
        techStack: data.techStack,
        features: data.features,
        challenges: data.challenges,
        solutions: data.solutions,
        lessonsLearned: data.lessonsLearned,
        futureImprovements: data.futureImprovements,
        links: data.links,
        timelineStart: data.timelineStart,
        timelineEnd: data.timelineEnd,
        thumbnail: data.thumbnail,
        heroImage: data.heroImage,
        gallery: data.gallery,
        updatedAt: now,
      })
      .where(eq(projects.id, id))
      .returning();

    if (existing.slug !== updated.slug) {
      await db
        .update(mediaAssets)
        .set({ entitySlug: updated.slug, updatedAt: now })
        .where(
          and(
            eq(mediaAssets.entityType, "project"),
            eq(mediaAssets.entitySlug, existing.slug),
          ),
        );
    }

    const [mediaCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(mediaAssets)
      .where(
        and(eq(mediaAssets.entityType, "project"), eq(mediaAssets.entitySlug, updated.slug)),
      );

    return {
      project: mapAdminProjectRow(updated, Number(mediaCountRow?.count ?? 0)),
      previousSlug: existing.slug,
    };
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      throw new CmsError("SLUG_CONFLICT", "Another project already uses this slug.", 409, {
        slug: ["This slug is already assigned to another project."],
      });
    }
    throw error;
  }
}

export async function setProjectPublished(
  db: TPortfolioDatabase,
  id: number,
  published: boolean,
): Promise<IAdminProjectRecord> {
  const [updated] = await db
    .update(projects)
    .set({ published, updatedAt: new Date() })
    .where(eq(projects.id, id))
    .returning();

  if (!updated) {
    throw new CmsError("NOT_FOUND", "Project not found.", 404);
  }

  return mapAdminProjectRow(updated, 0);
}

export async function setProjectFeatured(
  db: TPortfolioDatabase,
  id: number,
  featured: boolean,
): Promise<IAdminProjectRecord> {
  const [updated] = await db
    .update(projects)
    .set({ featured, updatedAt: new Date() })
    .where(eq(projects.id, id))
    .returning();

  if (!updated) {
    throw new CmsError("NOT_FOUND", "Project not found.", 404);
  }

  return mapAdminProjectRow(updated, 0);
}

export async function deleteProject(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number; deletedSlug: string; detachedMediaCount: number }> {
  const [existing] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Project not found.", 404);
  }

  const now = new Date();
  // Detach entitySlug rather than destroying external Cloudinary media silently
  const detached = await db
    .update(mediaAssets)
    .set({ entitySlug: null, updatedAt: now })
    .where(
      and(
        eq(mediaAssets.entityType, "project"),
        eq(mediaAssets.entitySlug, existing.slug),
      ),
    )
    .returning({ id: mediaAssets.id });

  await db.delete(projects).where(eq(projects.id, id));

  return {
    deletedId: id,
    deletedSlug: existing.slug,
    detachedMediaCount: detached.length,
  };
}
