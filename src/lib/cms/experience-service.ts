import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { experiences, type IMediaAssetJson } from "@/db/schema";
import type { EmploymentType } from "@/types/experience";
import { CmsError, getPgErrorCode } from "./errors";
import { experienceInputSchema, normalizeSlug, reorderIdsSchema } from "./validators";

export interface IAdminExperienceRecord {
  id: number;
  slug: string;
  company: string;
  role: string;
  location: string | null;
  employmentType: EmploymentType;
  startDate: string;
  endDate: string;
  description: string | null;
  technologies: string[];
  responsibilities: string[];
  achievements: string[];
  companyUrl: string | null;
  companyLogo: IMediaAssetJson | null;
  sortOrder: number;
  updatedAt: string;
}

function mapExperienceRow(row: typeof experiences.$inferSelect): IAdminExperienceRecord {
  return {
    id: row.id,
    slug: row.slug,
    company: row.company,
    role: row.role,
    location: row.location,
    employmentType: row.employmentType,
    startDate: row.startDate,
    endDate: row.endDate,
    description: row.description,
    technologies: row.technologies,
    responsibilities: row.responsibilities,
    achievements: row.achievements,
    companyUrl: row.companyUrl,
    companyLogo: row.companyLogo,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminExperiences(
  db: TPortfolioDatabase,
): Promise<IAdminExperienceRecord[]> {
  const rows = await db
    .select()
    .from(experiences)
    .orderBy(asc(experiences.sortOrder), asc(experiences.id));

  return rows.map(mapExperienceRow);
}

export async function createExperience(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminExperienceRecord> {
  const parsed = experienceInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review experience fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(`${data.company}-${data.role}`);
  if (!slug || slug.length < 2) {
    throw new CmsError("VALIDATION_ERROR", "Could not derive a valid slug.", 400, {
      slug: ["Provide a valid slug (at least 2 characters)."],
    });
  }

  const [conflict] = await db
    .select({ id: experiences.id })
    .from(experiences)
    .where(eq(experiences.slug, slug))
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "An experience entry with this slug already exists.",
      409,
      { slug: ["This slug is already in use."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${experiences.sortOrder}), 0)::int` })
      .from(experiences);
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  try {
    const [created] = await db
      .insert(experiences)
      .values({
        slug,
        company: data.company,
        role: data.role,
        location: data.location,
        employmentType: data.employmentType,
        startDate: data.startDate,
        endDate: data.endDate,
        description: data.description,
        technologies: data.technologies,
        responsibilities: data.responsibilities,
        achievements: data.achievements,
        companyUrl: data.companyUrl,
        companyLogo: data.companyLogo,
        sortOrder,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return mapExperienceRow(created);
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      throw new CmsError("SLUG_CONFLICT", "An experience entry with this slug already exists.", 409);
    }
    throw error;
  }
}

export async function updateExperience(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<IAdminExperienceRecord> {
  const parsed = experienceInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review experience fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select()
    .from(experiences)
    .where(eq(experiences.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Experience entry not found.", 404);
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(`${data.company}-${data.role}`) || existing.slug;

  const [conflict] = await db
    .select({ id: experiences.id })
    .from(experiences)
    .where(and(eq(experiences.slug, slug), ne(experiences.id, id)))
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "Another experience entry already uses this slug.",
      409,
      { slug: ["This slug is already in use."] },
    );
  }

  const [updated] = await db
    .update(experiences)
    .set({
      slug,
      company: data.company,
      role: data.role,
      location: data.location,
      employmentType: data.employmentType,
      startDate: data.startDate,
      endDate: data.endDate,
      description: data.description,
      technologies: data.technologies,
      responsibilities: data.responsibilities,
      achievements: data.achievements,
      companyUrl: data.companyUrl,
      companyLogo: data.companyLogo,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(experiences.id, id))
    .returning();

  return mapExperienceRow(updated);
}

export async function deleteExperience(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number }> {
  const deleted = await db
    .delete(experiences)
    .where(eq(experiences.id, id))
    .returning({ id: experiences.id });

  if (deleted.length === 0) {
    throw new CmsError("NOT_FOUND", "Experience entry not found.", 404);
  }

  return { deletedId: id };
}

export async function reorderExperiences(
  db: TPortfolioDatabase,
  rawOrderedIds: unknown,
): Promise<void> {
  const parsed = reorderIdsSchema.safeParse(rawOrderedIds);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid experience reorder payload.", 400);
  }

  const orderedIds = parsed.data;
  const existingRows = await db
    .select({ id: experiences.id })
    .from(experiences)
    .where(inArray(experiences.id, orderedIds));

  if (existingRows.length !== orderedIds.length) {
    throw new CmsError("NOT_FOUND", "One or more experience records were not found.", 404);
  }

  const now = new Date();
  const caseFragments = orderedIds.map(
    (id, index) => sql`WHEN ${experiences.id} = ${id} THEN ${index + 1}`,
  );
  await db
    .update(experiences)
    .set({
      sortOrder: sql<number>`CASE ${sql.join(caseFragments, sql` `)} ELSE ${experiences.sortOrder} END`,
      updatedAt: now,
    })
    .where(inArray(experiences.id, orderedIds));
}
