import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { educations, type IMediaAssetJson } from "@/db/schema";
import { CmsError, getPgErrorCode } from "./errors";
import { educationInputSchema, normalizeSlug, reorderIdsSchema } from "./validators";

export interface IAdminEducationRecord {
  id: number;
  slug: string;
  institution: string;
  degree: string;
  startDate: string;
  endDate: string;
  cgpa: string | null;
  achievements: string[];
  relevantCoursework: string[];
  logo: IMediaAssetJson | null;
  sortOrder: number;
  updatedAt: string;
}

function mapEducationRow(row: typeof educations.$inferSelect): IAdminEducationRecord {
  return {
    id: row.id,
    slug: row.slug,
    institution: row.institution,
    degree: row.degree,
    startDate: row.startDate,
    endDate: row.endDate,
    cgpa: row.cgpa,
    achievements: row.achievements,
    relevantCoursework: row.relevantCoursework,
    logo: row.logo,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminEducations(
  db: TPortfolioDatabase,
): Promise<IAdminEducationRecord[]> {
  const rows = await db
    .select()
    .from(educations)
    .orderBy(asc(educations.sortOrder), asc(educations.id));

  return rows.map(mapEducationRow);
}

export async function createEducation(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminEducationRecord> {
  const parsed = educationInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review education fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(`${data.institution}-${data.degree}`);
  if (!slug || slug.length < 2) {
    throw new CmsError("VALIDATION_ERROR", "Could not derive a valid slug.", 400, {
      slug: ["Provide a valid slug (at least 2 characters)."],
    });
  }

  const [conflict] = await db
    .select({ id: educations.id })
    .from(educations)
    .where(eq(educations.slug, slug))
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "An education entry with this slug already exists.",
      409,
      { slug: ["This slug is already in use."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${educations.sortOrder}), 0)::int` })
      .from(educations);
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  try {
    const [created] = await db
      .insert(educations)
      .values({
        slug,
        institution: data.institution,
        degree: data.degree,
        startDate: data.startDate,
        endDate: data.endDate,
        cgpa: data.cgpa,
        achievements: data.achievements,
        relevantCoursework: data.relevantCoursework,
        logo: data.logo,
        sortOrder,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return mapEducationRow(created);
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      throw new CmsError("SLUG_CONFLICT", "An education entry with this slug already exists.", 409);
    }
    throw error;
  }
}

export async function updateEducation(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<IAdminEducationRecord> {
  const parsed = educationInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review education fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select()
    .from(educations)
    .where(eq(educations.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Education entry not found.", 404);
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(`${data.institution}-${data.degree}`) || existing.slug;

  const [conflict] = await db
    .select({ id: educations.id })
    .from(educations)
    .where(and(eq(educations.slug, slug), ne(educations.id, id)))
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "Another education entry already uses this slug.",
      409,
      { slug: ["This slug is already in use."] },
    );
  }

  const [updated] = await db
    .update(educations)
    .set({
      slug,
      institution: data.institution,
      degree: data.degree,
      startDate: data.startDate,
      endDate: data.endDate,
      cgpa: data.cgpa,
      achievements: data.achievements,
      relevantCoursework: data.relevantCoursework,
      logo: data.logo,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(educations.id, id))
    .returning();

  return mapEducationRow(updated);
}

export async function deleteEducation(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number }> {
  const deleted = await db
    .delete(educations)
    .where(eq(educations.id, id))
    .returning({ id: educations.id });

  if (deleted.length === 0) {
    throw new CmsError("NOT_FOUND", "Education entry not found.", 404);
  }

  return { deletedId: id };
}

export async function reorderEducations(
  db: TPortfolioDatabase,
  rawOrderedIds: unknown,
): Promise<void> {
  const parsed = reorderIdsSchema.safeParse(rawOrderedIds);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid education reorder payload.", 400);
  }

  const orderedIds = parsed.data;
  const existingRows = await db
    .select({ id: educations.id })
    .from(educations)
    .where(inArray(educations.id, orderedIds));

  if (existingRows.length !== orderedIds.length) {
    throw new CmsError("NOT_FOUND", "One or more education records were not found.", 404);
  }

  const now = new Date();
  const caseFragments = orderedIds.map(
    (id, index) => sql`WHEN ${educations.id} = ${id} THEN ${index + 1}`,
  );
  await db
    .update(educations)
    .set({
      sortOrder: sql<number>`CASE ${sql.join(caseFragments, sql` `)} ELSE ${educations.sortOrder} END`,
      updatedAt: now,
    })
    .where(inArray(educations.id, orderedIds));
}
