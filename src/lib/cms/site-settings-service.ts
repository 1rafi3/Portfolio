import "server-only";

import { eq } from "drizzle-orm";
import { z } from "zod";

import type { TPortfolioDatabase } from "@/db";
import { profileSettings } from "@/db/schema";
import { CmsError } from "./errors";

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const siteBaseUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .url()
  .refine((value) => {
    if (!isHttpsUrl(value)) return false;
    const url = new URL(value);
    return url.pathname === "/" && !url.search && !url.hash;
  }, "Enter an HTTPS origin without a path, query, or fragment.")
  .transform((value) => new URL(value).origin);

const optionalHttpsUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => value === "" || isHttpsUrl(value), "Enter a valid HTTPS URL.")
  .transform((value) => value || null);

export const globalSiteSettingsSchema = z.object({
  siteName: z.string().trim().min(1).max(80),
  siteUrl: siteBaseUrlSchema,
  seoTitle: z.string().trim().min(1).max(70),
  seoDescription: z.string().trim().min(1).max(300),
  seoKeywords: z.array(z.string().trim().min(1).max(50)).max(20),
  ogTitle: z.string().trim().min(1).max(95),
  ogDescription: z.string().trim().min(1).max(300),
  ogImageUrl: optionalHttpsUrlSchema,
  robotsIndex: z.boolean(),
  robotsFollow: z.boolean(),
  robotsSitemap: z.boolean(),
});

export type IGlobalSiteSettings = z.infer<typeof globalSiteSettingsSchema>;

function parseGlobalSiteSettings(rawInput: unknown): IGlobalSiteSettings {
  const parsed = globalSiteSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please correct the site settings and try again.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }
  return parsed.data;
}

const siteSettingsSelection = {
  siteName: profileSettings.siteName,
  siteUrl: profileSettings.siteUrl,
  seoTitle: profileSettings.seoTitle,
  seoDescription: profileSettings.seoDescription,
  seoKeywords: profileSettings.seoKeywords,
  ogTitle: profileSettings.ogTitle,
  ogDescription: profileSettings.ogDescription,
  ogImageUrl: profileSettings.ogImageUrl,
  robotsIndex: profileSettings.robotsIndex,
  robotsFollow: profileSettings.robotsFollow,
  robotsSitemap: profileSettings.robotsSitemap,
} as const;

export async function getAdminGlobalSiteSettings(
  db: TPortfolioDatabase,
): Promise<IGlobalSiteSettings> {
  const [settings] = await db
    .select(siteSettingsSelection)
    .from(profileSettings)
    .where(eq(profileSettings.key, "default"))
    .limit(1);

  if (!settings) {
    throw new Error("profile_settings default record not found in PostgreSQL.");
  }
  return {
    ...settings,
    ogImageUrl: settings.ogImageUrl ?? null,
  };
}

export async function updateGlobalSiteSettings(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IGlobalSiteSettings> {
  const settings = parseGlobalSiteSettings(rawInput);
  const [updated] = await db
    .update(profileSettings)
    .set({ ...settings, updatedAt: new Date() })
    .where(eq(profileSettings.key, "default"))
    .returning(siteSettingsSelection);

  if (!updated) {
    throw new CmsError("NOT_FOUND", "Global site settings were not found.", 404);
  }
  return {
    ...updated,
    ogImageUrl: updated.ogImageUrl ?? null,
  };
}
