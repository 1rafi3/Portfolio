import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { skillCategories, skills } from "@/db/schema";
import { CmsError, getPgErrorCode } from "./errors";
import {
  normalizeSlug,
  reorderIdsSchema,
  skillCategoryInputSchema,
  skillInputSchema,
} from "./validators";

export interface IAdminSkillRecord {
  id: number;
  categoryId: number;
  name: string;
  icon: string | null;
  proficiency: number | null;
  yearsOfExperience: number | null;
  sortOrder: number;
  updatedAt: string;
}

export interface IAdminSkillCategoryRecord {
  id: number;
  slug: string;
  name: string;
  icon: string | null;
  sortOrder: number;
  skills: IAdminSkillRecord[];
  updatedAt: string;
}

function mapSkillRow(row: typeof skills.$inferSelect): IAdminSkillRecord {
  return {
    id: row.id,
    categoryId: row.categoryId,
    name: row.name,
    icon: row.icon,
    proficiency: row.proficiency,
    yearsOfExperience: row.yearsOfExperience,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminSkillCategories(
  db: TPortfolioDatabase,
): Promise<IAdminSkillCategoryRecord[]> {
  const [catRows, skillRows] = await Promise.all([
    db
      .select()
      .from(skillCategories)
      .orderBy(asc(skillCategories.sortOrder), asc(skillCategories.id)),
    db.select().from(skills).orderBy(asc(skills.sortOrder), asc(skills.id)),
  ]);

  const byCategory = new Map<number, IAdminSkillRecord[]>();
  for (const skill of skillRows) {
    const existing = byCategory.get(skill.categoryId) ?? [];
    existing.push(mapSkillRow(skill));
    byCategory.set(skill.categoryId, existing);
  }

  return catRows.map((cat) => ({
    id: cat.id,
    slug: cat.slug,
    name: cat.name,
    icon: cat.icon,
    sortOrder: cat.sortOrder,
    skills: byCategory.get(cat.id) ?? [],
    updatedAt: cat.updatedAt.toISOString(),
  }));
}

export async function createSkillCategory(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminSkillCategoryRecord> {
  const parsed = skillCategoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review category fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(data.name);
  if (!slug || slug.length < 1) {
    throw new CmsError("VALIDATION_ERROR", "Category slug could not be derived.", 400, {
      slug: ["Enter a valid category slug."],
    });
  }

  const [conflict] = await db
    .select({ id: skillCategories.id, name: skillCategories.name, slug: skillCategories.slug })
    .from(skillCategories)
    .where(or(eq(skillCategories.name, data.name), eq(skillCategories.slug, slug)))
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "CATEGORY_CONFLICT",
      "A skill category with this name or slug already exists.",
      409,
      conflict.name === data.name
        ? { name: ["Category name already exists."] }
        : { slug: ["Category slug already exists."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${skillCategories.sortOrder}), 0)::int` })
      .from(skillCategories);
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  const [created] = await db
    .insert(skillCategories)
    .values({
      slug,
      name: data.name,
      icon: data.icon,
      sortOrder,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();

  return {
    id: created.id,
    slug: created.slug,
    name: created.name,
    icon: created.icon,
    sortOrder: created.sortOrder,
    skills: [],
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateSkillCategory(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<Omit<IAdminSkillCategoryRecord, "skills">> {
  const parsed = skillCategoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review category fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select()
    .from(skillCategories)
    .where(eq(skillCategories.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Skill category not found.", 404);
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(data.name) || existing.slug;

  const [conflict] = await db
    .select({ id: skillCategories.id, name: skillCategories.name })
    .from(skillCategories)
    .where(
      and(
        ne(skillCategories.id, id),
        or(eq(skillCategories.name, data.name), eq(skillCategories.slug, slug)),
      ),
    )
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "CATEGORY_CONFLICT",
      "Another category already uses that name or slug.",
      409,
      conflict.name === data.name
        ? { name: ["Category name already exists."] }
        : { slug: ["Category slug already exists."] },
    );
  }

  const [updated] = await db
    .update(skillCategories)
    .set({
      name: data.name,
      slug,
      icon: data.icon,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(skillCategories.id, id))
    .returning();

  return {
    id: updated.id,
    slug: updated.slug,
    name: updated.name,
    icon: updated.icon,
    sortOrder: updated.sortOrder,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteSkillCategory(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number }> {
  const [existing] = await db
    .select()
    .from(skillCategories)
    .where(eq(skillCategories.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Skill category not found.", 404);
  }

  const [childCountRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(skills)
    .where(eq(skills.categoryId, id));

  const childCount = Number(childCountRow?.count ?? 0);
  if (childCount > 0) {
    throw new CmsError(
      "CATEGORY_HAS_SKILLS",
      `Cannot delete "${existing.name}" while it contains ${childCount} skill(s). Move or delete those skills first.`,
      409,
    );
  }

  try {
    await db.delete(skillCategories).where(eq(skillCategories.id, id));
    return { deletedId: id };
  } catch (error) {
    if (getPgErrorCode(error) === "23503") {
      throw new CmsError(
        "CATEGORY_HAS_SKILLS",
        `Cannot delete "${existing.name}" while it still contains skills.`,
        409,
      );
    }
    throw error;
  }
}

export async function reorderSkillCategories(
  db: TPortfolioDatabase,
  rawOrderedIds: unknown,
): Promise<void> {
  const parsed = reorderIdsSchema.safeParse(rawOrderedIds);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid category reorder payload.", 400);
  }

  const orderedIds = parsed.data;
  const existingRows = await db
    .select({ id: skillCategories.id })
    .from(skillCategories)
    .where(inArray(skillCategories.id, orderedIds));

  if (existingRows.length !== orderedIds.length) {
    throw new CmsError("NOT_FOUND", "One or more skill categories were not found.", 404);
  }

  const now = new Date();
  const caseFragments = orderedIds.map(
    (id, index) => sql`WHEN ${skillCategories.id} = ${id} THEN ${index + 1}`,
  );
  await db
    .update(skillCategories)
    .set({
      sortOrder: sql<number>`CASE ${sql.join(caseFragments, sql` `)} ELSE ${skillCategories.sortOrder} END`,
      updatedAt: now,
    })
    .where(inArray(skillCategories.id, orderedIds));
}

export async function createSkill(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminSkillRecord> {
  const parsed = skillInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review skill fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const [category] = await db
    .select({ id: skillCategories.id })
    .from(skillCategories)
    .where(eq(skillCategories.id, data.categoryId))
    .limit(1);

  if (!category) {
    throw new CmsError("NOT_FOUND", "Selected skill category does not exist.", 404, {
      categoryId: ["Selected category was not found."],
    });
  }

  const [duplicate] = await db
    .select({ id: skills.id })
    .from(skills)
    .where(and(eq(skills.categoryId, data.categoryId), eq(skills.name, data.name)))
    .limit(1);

  if (duplicate) {
    throw new CmsError(
      "SKILL_CONFLICT",
      "This skill already exists in the selected category.",
      409,
      { name: ["Duplicate skill name in this category."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${skills.sortOrder}), 0)::int` })
      .from(skills)
      .where(eq(skills.categoryId, data.categoryId));
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  const [created] = await db
    .insert(skills)
    .values({
      categoryId: data.categoryId,
      name: data.name,
      icon: data.icon,
      proficiency: data.proficiency,
      yearsOfExperience: data.yearsOfExperience,
      sortOrder,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();

  return mapSkillRow(created);
}

export async function updateSkill(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<IAdminSkillRecord> {
  const parsed = skillInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review skill fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db.select().from(skills).where(eq(skills.id, id)).limit(1);
  if (!existing) {
    throw new CmsError("NOT_FOUND", "Skill not found.", 404);
  }

  const data = parsed.data;
  const [category] = await db
    .select({ id: skillCategories.id })
    .from(skillCategories)
    .where(eq(skillCategories.id, data.categoryId))
    .limit(1);

  if (!category) {
    throw new CmsError("NOT_FOUND", "Target skill category does not exist.", 404, {
      categoryId: ["Selected category was not found."],
    });
  }

  const [duplicate] = await db
    .select({ id: skills.id })
    .from(skills)
    .where(
      and(
        eq(skills.categoryId, data.categoryId),
        eq(skills.name, data.name),
        ne(skills.id, id),
      ),
    )
    .limit(1);

  if (duplicate) {
    throw new CmsError(
      "SKILL_CONFLICT",
      "A skill with that name already exists in the selected category.",
      409,
      { name: ["Duplicate skill name in this category."] },
    );
  }

  const [updated] = await db
    .update(skills)
    .set({
      categoryId: data.categoryId,
      name: data.name,
      icon: data.icon,
      proficiency: data.proficiency,
      yearsOfExperience: data.yearsOfExperience,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(skills.id, id))
    .returning();

  return mapSkillRow(updated);
}

export async function deleteSkill(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number }> {
  const deleted = await db
    .delete(skills)
    .where(eq(skills.id, id))
    .returning({ id: skills.id });

  if (deleted.length === 0) {
    throw new CmsError("NOT_FOUND", "Skill not found.", 404);
  }

  return { deletedId: id };
}

export async function reorderSkillsInCategory(
  db: TPortfolioDatabase,
  categoryId: number,
  rawOrderedIds: unknown,
): Promise<void> {
  const parsed = reorderIdsSchema.safeParse(rawOrderedIds);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid skill reorder payload.", 400);
  }

  const orderedIds = parsed.data;
  const existingRows = await db
    .select({ id: skills.id })
    .from(skills)
    .where(and(eq(skills.categoryId, categoryId), inArray(skills.id, orderedIds)));

  if (existingRows.length !== orderedIds.length) {
    throw new CmsError(
      "NOT_FOUND",
      "One or more skills do not belong to the specified category.",
      404,
    );
  }

  const now = new Date();
  const caseFragments = orderedIds.map(
    (id, index) => sql`WHEN ${skills.id} = ${id} THEN ${index + 1}`,
  );
  await db
    .update(skills)
    .set({
      sortOrder: sql<number>`CASE ${sql.join(caseFragments, sql` `)} ELSE ${skills.sortOrder} END`,
      updatedAt: now,
    })
    .where(and(eq(skills.categoryId, categoryId), inArray(skills.id, orderedIds)));
}
