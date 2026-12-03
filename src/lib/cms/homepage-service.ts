import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { homepageItems, type HomepageSectionKey } from "@/db/schema";
import { CmsError, getPgErrorCode } from "./errors";
import {
  homepageItemInputSchema,
  homepageSectionKeySchema,
  normalizeSlug,
  reorderIdsSchema,
} from "./validators";

export interface IAdminHomepageItemRecord {
  id: number;
  sectionKey: HomepageSectionKey;
  slug: string;
  numberLabel: string | null;
  title: string;
  description: string;
  iconName: string | null;
  sortOrder: number;
  updatedAt: string;
}

const SECTION_RANK: Record<HomepageSectionKey, number> = {
  philosophy: 0,
  why_work_with_me: 1,
  current_learning: 2,
};

function mapHomepageItemRow(
  row: typeof homepageItems.$inferSelect,
): IAdminHomepageItemRecord {
  return {
    id: row.id,
    sectionKey: row.sectionKey,
    slug: row.slug,
    numberLabel: row.numberLabel,
    title: row.title,
    description: row.description,
    iconName: row.iconName,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminHomepageItems(
  db: TPortfolioDatabase,
): Promise<IAdminHomepageItemRecord[]> {
  const rows = await db
    .select()
    .from(homepageItems)
    .orderBy(asc(homepageItems.sortOrder), asc(homepageItems.id));

  return rows
    .sort((a, b) => {
      const rankDiff = (SECTION_RANK[a.sectionKey] ?? 99) - (SECTION_RANK[b.sectionKey] ?? 99);
      if (rankDiff !== 0) return rankDiff;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.id - b.id;
    })
    .map(mapHomepageItemRow);
}

export async function createHomepageItem(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminHomepageItemRecord> {
  const parsed = homepageItemInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review homepage item fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(data.title);
  if (!slug || slug.length < 2) {
    throw new CmsError("VALIDATION_ERROR", "Could not derive a valid item slug.", 400, {
      slug: ["Provide a valid slug (at least 2 characters)."],
    });
  }

  const [conflict] = await db
    .select({ id: homepageItems.id })
    .from(homepageItems)
    .where(and(eq(homepageItems.sectionKey, data.sectionKey), eq(homepageItems.slug, slug)))
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "An item with this slug already exists inside this homepage section.",
      409,
      { slug: ["This slug is already in use in the selected section."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${homepageItems.sortOrder}), 0)::int` })
      .from(homepageItems)
      .where(eq(homepageItems.sectionKey, data.sectionKey));
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  try {
    const [created] = await db
      .insert(homepageItems)
      .values({
        sectionKey: data.sectionKey,
        slug,
        numberLabel: data.sectionKey === "philosophy" ? data.numberLabel : null,
        title: data.title,
        description: data.description,
        iconName: data.sectionKey === "philosophy" ? null : data.iconName,
        sortOrder,
        updatedAt: new Date(),
      })
      .returning();

    return mapHomepageItemRow(created);
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      throw new CmsError(
        "SLUG_CONFLICT",
        "An item with this slug already exists in this section.",
        409,
        { slug: ["This slug is already in use in this section."] },
      );
    }
    throw error;
  }
}

export async function updateHomepageItem(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<IAdminHomepageItemRecord> {
  const [existing] = await db
    .select()
    .from(homepageItems)
    .where(eq(homepageItems.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Homepage item not found.", 404);
  }

  const parsed = homepageItemInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review homepage item fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const slug = data.slug || normalizeSlug(data.title) || existing.slug;

  const [conflict] = await db
    .select({ id: homepageItems.id })
    .from(homepageItems)
    .where(
      and(
        ne(homepageItems.id, id),
        eq(homepageItems.sectionKey, data.sectionKey),
        eq(homepageItems.slug, slug),
      ),
    )
    .limit(1);

  if (conflict) {
    throw new CmsError(
      "SLUG_CONFLICT",
      "Another item in this section already uses that slug.",
      409,
      { slug: ["This slug is already in use in the selected section."] },
    );
  }

  const [updated] = await db
    .update(homepageItems)
    .set({
      sectionKey: data.sectionKey,
      slug,
      numberLabel: data.sectionKey === "philosophy" ? data.numberLabel : null,
      title: data.title,
      description: data.description,
      iconName: data.sectionKey === "philosophy" ? null : data.iconName,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(homepageItems.id, id))
    .returning();

  return mapHomepageItemRow(updated);
}

export async function deleteHomepageItem(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number; sectionKey: HomepageSectionKey }> {
  const deleted = await db
    .delete(homepageItems)
    .where(eq(homepageItems.id, id))
    .returning({ id: homepageItems.id, sectionKey: homepageItems.sectionKey });

  if (deleted.length === 0) {
    throw new CmsError("NOT_FOUND", "Homepage item not found.", 404);
  }

  return { deletedId: deleted[0].id, sectionKey: deleted[0].sectionKey };
}

export async function reorderHomepageItemsInSection(
  db: TPortfolioDatabase,
  rawSectionKey: unknown,
  rawOrderedIds: unknown,
): Promise<{ sectionKey: HomepageSectionKey; orderedIds: number[] }> {
  const sectionParsed = homepageSectionKeySchema.safeParse(rawSectionKey);
  if (!sectionParsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid homepage section key.", 400);
  }

  const idsParsed = reorderIdsSchema.safeParse(rawOrderedIds);
  if (!idsParsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid homepage reorder payload.", 400);
  }

  const sectionKey = sectionParsed.data;
  const orderedIds = idsParsed.data;

  const existingRows = await db
    .select({ id: homepageItems.id })
    .from(homepageItems)
    .where(
      and(
        eq(homepageItems.sectionKey, sectionKey),
        inArray(homepageItems.id, orderedIds),
      ),
    );

  if (existingRows.length !== orderedIds.length) {
    throw new CmsError(
      "NOT_FOUND",
      "One or more homepage items do not belong to the selected section.",
      404,
    );
  }

  const now = new Date();
  const caseFragments = orderedIds.map(
    (itemId, index) => sql`WHEN ${homepageItems.id} = ${itemId} THEN ${index + 1}`,
  );
  await db
    .update(homepageItems)
    .set({
      sortOrder: sql<number>`CASE ${sql.join(caseFragments, sql` `)} ELSE ${homepageItems.sortOrder} END`,
      updatedAt: now,
    })
    .where(
      and(
        eq(homepageItems.sectionKey, sectionKey),
        inArray(homepageItems.id, orderedIds),
      ),
    );

  return { sectionKey, orderedIds };
}
