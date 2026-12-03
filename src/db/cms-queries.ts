import "server-only";

import { unstable_noStore as noStore } from "next/cache";

import { getDb } from "./index";
import { requireAdminSession } from "@/lib/auth/session";
import {
  listAdminEducations,
  type IAdminEducationRecord,
} from "@/lib/cms/education-service";
import {
  listAdminExperiences,
  type IAdminExperienceRecord,
} from "@/lib/cms/experience-service";
import {
  getAdminProjectById,
  listAdminProjects,
  type IAdminProjectRecord,
  type ILinkedMediaSummary,
  type IProjectListFilter,
  type IProjectListResult,
} from "@/lib/cms/projects-service";
import {
  listAdminSkillCategories,
  type IAdminSkillCategoryRecord,
} from "@/lib/cms/skills-service";
import {
  getAdminProfileAbout,
  type IAdminProfileAboutData,
} from "@/lib/cms/profile-about-service";
import {
  listAdminHomepageItems,
  type IAdminHomepageItemRecord,
} from "@/lib/cms/homepage-service";
import {
  listAdminSocialLinks,
  type IAdminSocialLinkRecord,
} from "@/lib/cms/social-links-service";
import {
  getAdminResumeData,
  type IAdminResumeData,
} from "@/lib/cms/resume-service";
import {
  listAdminMediaAssets,
  listMediaPickerAssets,
  type IAdminMediaAssetRecord,
  type IMediaListFilter,
  type IMediaListResult,
} from "@/lib/cms/media-service";
import type { MediaResourceType } from "@/db/schema";
import { isCloudinaryConfigured } from "@/lib/cloudinary";
import {
  getAdminContactMessage,
  listAdminContactMessages,
} from "@/lib/cms/contact-inbox-service";
import { getAdminGlobalSiteSettings } from "@/lib/cms/site-settings-service";
import { assertInboxAndSettingsAccess } from "@/lib/cms/admin-access";

export async function getAdminProjectsListData(
  filter: IProjectListFilter = {},
): Promise<IProjectListResult> {
  noStore();
  await requireAdminSession();
  return listAdminProjects(getDb(), filter);
}

export async function getAdminProjectEditData(id: number): Promise<{
  project: IAdminProjectRecord;
  linkedMediaAssets: ILinkedMediaSummary[];
} | null> {
  noStore();
  await requireAdminSession();
  return getAdminProjectById(getDb(), id);
}

export async function getAdminSkillsData(): Promise<IAdminSkillCategoryRecord[]> {
  noStore();
  await requireAdminSession();
  return listAdminSkillCategories(getDb());
}

export async function getAdminEducationsData(): Promise<IAdminEducationRecord[]> {
  noStore();
  await requireAdminSession();
  return listAdminEducations(getDb());
}

export async function getAdminExperiencesData(): Promise<IAdminExperienceRecord[]> {
  noStore();
  await requireAdminSession();
  return listAdminExperiences(getDb());
}

export async function getAdminProfileAboutData(): Promise<IAdminProfileAboutData> {
  noStore();
  await requireAdminSession();
  return getAdminProfileAbout(getDb());
}

export async function getAdminHomepageItemsData(): Promise<IAdminHomepageItemRecord[]> {
  noStore();
  await requireAdminSession();
  return listAdminHomepageItems(getDb());
}

export async function getAdminSocialLinksData(): Promise<IAdminSocialLinkRecord[]> {
  noStore();
  await requireAdminSession();
  return listAdminSocialLinks(getDb());
}

export async function getAdminResumePageData(): Promise<
  IAdminResumeData & { cloudinaryConfigured: boolean }
> {
  noStore();
  await requireAdminSession();
  const data = await getAdminResumeData(getDb());
  return {
    ...data,
    cloudinaryConfigured: isCloudinaryConfigured(),
  };
}

export async function getAdminMediaLibraryData(
  filter: IMediaListFilter = {},
): Promise<IMediaListResult> {
  noStore();
  await requireAdminSession();
  return listAdminMediaAssets(getDb(), filter);
}

export async function getAdminMediaPickerData(
  resourceType?: MediaResourceType,
): Promise<{
  assets: IAdminMediaAssetRecord[];
  cloudinaryConfigured: boolean;
}> {
  noStore();
  await requireAdminSession();
  const assets = await listMediaPickerAssets(getDb(), { resourceType });
  return {
    assets,
    cloudinaryConfigured: isCloudinaryConfigured(),
  };
}

export async function getAdminContactInboxData(
  filter: unknown = {},
) {
  noStore();
  const admin = await requireAdminSession();
  assertInboxAndSettingsAccess(admin.role);
  return listAdminContactMessages(getDb(), filter);
}

export async function getAdminContactMessageData(id: number) {
  noStore();
  const admin = await requireAdminSession();
  assertInboxAndSettingsAccess(admin.role);
  return getAdminContactMessage(getDb(), id);
}

export async function getAdminGlobalSiteSettingsData() {
  noStore();
  const admin = await requireAdminSession();
  assertInboxAndSettingsAccess(admin.role);
  return getAdminGlobalSiteSettings(getDb());
}

export async function getAdminGlobalSiteSettingsPageData() {
  noStore();
  const admin = await requireAdminSession();
  assertInboxAndSettingsAccess(admin.role);
  const db = getDb();
  const [settings, mediaAssets] = await Promise.all([
    getAdminGlobalSiteSettings(db),
    listMediaPickerAssets(db, { resourceType: "image" }),
  ]);
  return {
    settings,
    mediaAssets,
    cloudinaryConfigured: isCloudinaryConfigured(),
  };
}
