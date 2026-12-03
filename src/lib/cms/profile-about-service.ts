import { eq } from "drizzle-orm";

import type { TPortfolioDatabase } from "@/db";
import {
  aboutContent,
  profileSettings,
  type IHeroTechBadgeJson,
  type IMediaAssetJson,
} from "@/db/schema";
import type { IHobby } from "@/types/about";
import type { Availability, ICTAButton, Status } from "@/types/hero";
import { CmsError } from "./errors";
import {
  aboutUpdateInputSchema,
  profileAboutInputSchema,
  profileUpdateInputSchema,
} from "./validators";

export interface IAdminProfileSettingsRecord {
  id: number;
  key: string;
  brandName: string;
  brandShortName: string;
  brandInitial: string;
  brandTagline: string;
  heroName: string;
  professionalTitle: string;
  shortIntroduction: string;
  professionalSummary: string;
  status: Status;
  availability: Availability;
  statusBadgeText: string;
  professionalPhoto: IMediaAssetJson | null;
  ctaButtons: ICTAButton[];
  heroTechBadges: IHeroTechBadgeJson[];
  contactEmail: string;
  contactLocation: string;
  contactResponseTime: string;
  contactFormEnabled: boolean;
  footerCopyright: string;
  footerShowSocialLinks: boolean;
  footerShowNavigation: boolean;
  footerStatusLabel: string;
  updatedAt: string;
}

export interface IAdminAboutRecord {
  id: number;
  key: string;
  biography: string[];
  programmingJourney: string[];
  careerGoals: string[];
  interests: string[];
  hobbies: IHobby[];
  personality: string[];
  coreValues: string[];
  funFacts: string[];
  youtubeVideoUrl: string | null;
  updatedAt: string;
}

export interface IAdminProfileAboutData {
  profile: IAdminProfileSettingsRecord;
  about: IAdminAboutRecord;
}

function mapProfileRow(
  row: typeof profileSettings.$inferSelect,
): IAdminProfileSettingsRecord {
  return {
    id: row.id,
    key: row.key,
    brandName: row.brandName,
    brandShortName: row.brandShortName,
    brandInitial: row.brandInitial,
    brandTagline: row.brandTagline,
    heroName: row.heroName,
    professionalTitle: row.professionalTitle,
    shortIntroduction: row.shortIntroduction,
    professionalSummary: row.professionalSummary,
    status: row.status,
    availability: row.availability,
    statusBadgeText: row.statusBadgeText,
    professionalPhoto: row.professionalPhoto,
    ctaButtons: row.ctaButtons,
    heroTechBadges: row.heroTechBadges,
    contactEmail: row.contactEmail,
    contactLocation: row.contactLocation,
    contactResponseTime: row.contactResponseTime,
    contactFormEnabled: row.contactFormEnabled,
    footerCopyright: row.footerCopyright,
    footerShowSocialLinks: row.footerShowSocialLinks,
    footerShowNavigation: row.footerShowNavigation,
    footerStatusLabel: row.footerStatusLabel,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAboutRow(row: typeof aboutContent.$inferSelect): IAdminAboutRecord {
  return {
    id: row.id,
    key: row.key,
    biography: row.biography,
    programmingJourney: row.programmingJourney,
    careerGoals: row.careerGoals,
    interests: row.interests,
    hobbies: row.hobbies,
    personality: row.personality,
    coreValues: row.coreValues,
    funFacts: row.funFacts,
    youtubeVideoUrl: row.youtubeVideoUrl,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getAdminProfileAbout(
  db: TPortfolioDatabase,
): Promise<IAdminProfileAboutData> {
  const [[profileRow], [aboutRow]] = await Promise.all([
    db
      .select()
      .from(profileSettings)
      .where(eq(profileSettings.key, "default"))
      .limit(1),
    db
      .select()
      .from(aboutContent)
      .where(eq(aboutContent.key, "default"))
      .limit(1),
  ]);

  if (!profileRow) {
    throw new CmsError(
      "NOT_FOUND",
      "Default profile_settings record does not exist.",
      404,
    );
  }
  if (!aboutRow) {
    throw new CmsError(
      "NOT_FOUND",
      "Default about_content record does not exist.",
      404,
    );
  }

  return {
    profile: mapProfileRow(profileRow),
    about: mapAboutRow(aboutRow),
  };
}

function prefixFieldErrors(
  prefix: string,
  errors: Record<string, string[] | undefined>,
): Record<string, string[]> {
  const mapped: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(errors)) {
    if (list && list.length > 0) {
      mapped[`${prefix}.${key}`] = list;
    }
  }
  return mapped;
}

export async function updateProfileSettingsOnly(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminProfileSettingsRecord> {
  const parsed = profileUpdateInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review highlighted profile fields.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select({ id: profileSettings.id })
    .from(profileSettings)
    .where(eq(profileSettings.key, "default"))
    .limit(1);

  if (!existing) {
    throw new CmsError(
      "NOT_FOUND",
      "Default profile_settings record does not exist.",
      404,
    );
  }

  const data = parsed.data;
  const [updated] = await db
    .update(profileSettings)
    .set({
      brandName: data.brandName,
      brandShortName: data.brandShortName,
      brandInitial: data.brandInitial,
      brandTagline: data.brandTagline,
      heroName: data.heroName,
      professionalTitle: data.professionalTitle,
      shortIntroduction: data.shortIntroduction,
      professionalSummary: data.professionalSummary,
      status: data.status,
      availability: data.availability,
      statusBadgeText: data.statusBadgeText,
      professionalPhoto: data.professionalPhoto,
      ctaButtons: data.ctaButtons,
      heroTechBadges: data.heroTechBadges,
      contactEmail: data.contactEmail,
      contactLocation: data.contactLocation,
      contactResponseTime: data.contactResponseTime,
      contactFormEnabled: data.contactFormEnabled,
      footerCopyright: data.footerCopyright,
      footerShowSocialLinks: data.footerShowSocialLinks,
      footerShowNavigation: data.footerShowNavigation,
      footerStatusLabel: data.footerStatusLabel,
      updatedAt: new Date(),
    })
    .where(eq(profileSettings.key, "default"))
    .returning();

  return mapProfileRow(updated);
}

export async function updateAboutContentOnly(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminAboutRecord> {
  const parsed = aboutUpdateInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review highlighted About content fields.",
      400,
      parsed.error.flatten().fieldErrors,
    );
  }

  const [existing] = await db
    .select({ id: aboutContent.id })
    .from(aboutContent)
    .where(eq(aboutContent.key, "default"))
    .limit(1);

  if (!existing) {
    throw new CmsError(
      "NOT_FOUND",
      "Default about_content record does not exist.",
      404,
    );
  }

  const data = parsed.data;
  const [updated] = await db
    .update(aboutContent)
    .set({
      biography: data.biography,
      programmingJourney: data.programmingJourney,
      careerGoals: data.careerGoals,
      interests: data.interests,
      hobbies: data.hobbies,
      personality: data.personality,
      coreValues: data.coreValues,
      funFacts: data.funFacts,
      youtubeVideoUrl: data.youtubeVideoUrl,
      updatedAt: new Date(),
    })
    .where(eq(aboutContent.key, "default"))
    .returning();

  return mapAboutRow(updated);
}

export async function updateProfileAbout(
  db: TPortfolioDatabase,
  rawInput: unknown,
): Promise<IAdminProfileAboutData> {
  const parsed = profileAboutInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const profileCheck = profileUpdateInputSchema.safeParse(
      (rawInput as { profile?: unknown } | null)?.profile,
    );
    const aboutCheck = aboutUpdateInputSchema.safeParse(
      (rawInput as { about?: unknown } | null)?.about,
    );

    const combinedErrors = {
      ...(profileCheck.success
        ? {}
        : prefixFieldErrors("profile", profileCheck.error.flatten().fieldErrors)),
      ...(aboutCheck.success
        ? {}
        : prefixFieldErrors("about", aboutCheck.error.flatten().fieldErrors)),
    };

    throw new CmsError(
      "VALIDATION_ERROR",
      "Please review highlighted Profile & About fields before saving.",
      400,
      combinedErrors,
    );
  }

  const [profile, about] = await Promise.all([
    updateProfileSettingsOnly(db, parsed.data.profile),
    updateAboutContentOnly(db, parsed.data.about),
  ]);

  return { profile, about };
}
