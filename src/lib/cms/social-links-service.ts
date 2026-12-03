import { asc, eq, inArray, ne, sql } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import { socialLinks } from "@/db/schema";
import { CmsError, getPgErrorCode } from "./errors";
import { reorderIdsSchema, socialLinkInputSchema } from "./validators";

export interface IAdminSocialLinkRecord {
  id: number;
  platform: string;
  url: string;
  icon: string;
  label: string;
  active: boolean;
  sortOrder: number;
  updatedAt: string;
}

function mapSocialLinkRow(
  row: typeof socialLinks.$inferSelect,
): IAdminSocialLinkRecord {
  return {
    id: row.id,
    platform: row.platform,
    url: row.url,
    icon: row.icon,
    label: row.label,
    active: row.active,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminSocialLinks(
  db: TPortfolioDatabase,
): Promise<IAdminSocialLinkRecord[]> {
  const rows = await db
    .select()
    .from(socialLinks)
    .orderBy(asc(socialLinks.sortOrder), asc(socialLinks.id));

  return rows.map(mapSocialLinkRow);
}

export async function createSocialLink(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminSocialLinkRecord> {
  const parsed = socialLinkInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review social link fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const existingAll = await db
    .select({ id: socialLinks.id, platform: socialLinks.platform })
    .from(socialLinks);
  const conflict = existingAll.find(
    (item) => item.platform.toLowerCase() === data.platform.toLowerCase(),
  );

  if (conflict) {
    throw new CmsError(
      "PLATFORM_CONFLICT",
      "A social link for this platform already exists.",
      409,
      { platform: ["This platform name is already in use."] },
    );
  }

  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const [maxRow] = await db
      .select({ maxSort: sql<number>`coalesce(max(${socialLinks.sortOrder}), 0)::int` })
      .from(socialLinks);
    sortOrder = Number(maxRow?.maxSort ?? 0) + 1;
  }

  try {
    const [created] = await db
      .insert(socialLinks)
      .values({
        platform: data.platform,
        url: data.url,
        icon: data.icon,
        label: data.label,
        active: data.active,
        sortOrder,
        updatedAt: new Date(),
      })
      .returning();

    return mapSocialLinkRow(created);
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      throw new CmsError(
        "PLATFORM_CONFLICT",
        "A social link for this platform already exists.",
        409,
        { platform: ["This platform name is already in use."] },
      );
    }
    throw error;
  }
}

export async function updateSocialLink(
  db: TPortfolioDatabase,
  id: number,
  rawInput: unknown,
): Promise<IAdminSocialLinkRecord> {
  const [existing] = await db
    .select()
    .from(socialLinks)
    .where(eq(socialLinks.id, id))
    .limit(1);

  if (!existing) {
    throw new CmsError("NOT_FOUND", "Social link not found.", 404);
  }

  const parsed = socialLinkInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review social link fields and fix highlighted errors.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const data = parsed.data;
  const others = await db
    .select({ id: socialLinks.id, platform: socialLinks.platform })
    .from(socialLinks)
    .where(ne(socialLinks.id, id));
  const conflict = others.find(
    (item) => item.platform.toLowerCase() === data.platform.toLowerCase(),
  );

  if (conflict) {
    throw new CmsError(
      "PLATFORM_CONFLICT",
      "Another social link already uses this platform name.",
      409,
      { platform: ["This platform name is already in use."] },
    );
  }

  const [updated] = await db
    .update(socialLinks)
    .set({
      platform: data.platform,
      url: data.url,
      icon: data.icon,
      label: data.label,
      active: data.active,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(socialLinks.id, id))
    .returning();

  return mapSocialLinkRow(updated);
}

export async function setSocialLinkActive(
  db: TPortfolioDatabase,
  id: number,
  active: boolean,
): Promise<IAdminSocialLinkRecord> {
  const [updated] = await db
    .update(socialLinks)
    .set({ active, updatedAt: new Date() })
    .where(eq(socialLinks.id, id))
    .returning();

  if (!updated) {
    throw new CmsError("NOT_FOUND", "Social link not found.", 404);
  }

  return mapSocialLinkRow(updated);
}

export async function deleteSocialLink(
  db: TPortfolioDatabase,
  id: number,
): Promise<{ deletedId: number }> {
  const deleted = await db
    .delete(socialLinks)
    .where(eq(socialLinks.id, id))
    .returning({ id: socialLinks.id });

  if (deleted.length === 0) {
    throw new CmsError("NOT_FOUND", "Social link not found.", 404);
  }

  return { deletedId: deleted[0].id };
}

export async function reorderSocialLinks(
  db: TPortfolioDatabase,
  rawOrderedIds: unknown,
): Promise<void> {
  const parsed = reorderIdsSchema.safeParse(rawOrderedIds);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid social links reorder payload.", 400);
  }

  const orderedIds = parsed.data;
  const existingRows = await db
    .select({ id: socialLinks.id })
    .from(socialLinks)
    .where(inArray(socialLinks.id, orderedIds));

  if (existingRows.length !== orderedIds.length) {
    throw new CmsError("NOT_FOUND", "One or more social links were not found.", 404);
  }

  const now = new Date();
  const caseFragments = orderedIds.map(
    (linkId, index) => sql`WHEN ${socialLinks.id} = ${linkId} THEN ${index + 1}`,
  );
  await db
    .update(socialLinks)
    .set({
      sortOrder: sql<number>`CASE ${sql.join(caseFragments, sql` `)} ELSE ${socialLinks.sortOrder} END`,
      updatedAt: now,
    })
    .where(inArray(socialLinks.id, orderedIds));
}
