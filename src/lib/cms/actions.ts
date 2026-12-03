"use server";

import { getDb, type TPortfolioDatabase } from "@/db";
import type { IAuthenticatedAdmin } from "@/lib/auth/auth-service";
import { requireAdminApiSession } from "@/lib/auth/session";
import {
  invalidateEducationCache,
  invalidateExperienceCache,
  invalidateContactInboxCache,
  invalidateGlobalSiteSettingsCache,
  invalidateHomepageCache,
  invalidateMediaAffectedCaches,
  invalidateProfileAndAboutCache,
  invalidateProjectsCache,
  invalidateResumeCache,
  invalidateSkillsCache,
  invalidateSocialLinksCache,
} from "./cache";
import type { ContactMessageStatus, HomepageSectionKey } from "@/db/schema";
import {
  createHomepageItem,
  deleteHomepageItem,
  reorderHomepageItemsInSection,
  updateHomepageItem,
  type IAdminHomepageItemRecord,
} from "./homepage-service";
import {
  deleteMediaAssetSafely,
  registerUploadedMediaAsset,
  replaceMediaAssetSafely,
  updateMediaAssetMetadata,
  type IAdminMediaAssetRecord,
} from "./media-service";
import {
  updateProfileAbout,
  type IAdminProfileAboutData,
} from "./profile-about-service";
import {
  activateResumeMediaAsset,
  updateResumeDocument,
  type IAdminResumeRecord,
} from "./resume-service";
import {
  createSocialLink,
  deleteSocialLink,
  reorderSocialLinks,
  setSocialLinkActive,
  updateSocialLink,
  type IAdminSocialLinkRecord,
} from "./social-links-service";
import {
  createEducation,
  deleteEducation,
  reorderEducations,
  updateEducation,
  type IAdminEducationRecord,
} from "./education-service";
import { toSafeCmsActionError, type TCmsActionResult } from "./errors";
import { assertInboxAndSettingsAccess } from "./admin-access";
import {
  deleteContactMessage,
  updateContactMessageStatus,
} from "./contact-inbox-service";
import {
  updateGlobalSiteSettings,
  type IGlobalSiteSettings,
} from "./site-settings-service";
import {
  createExperience,
  deleteExperience,
  reorderExperiences,
  updateExperience,
  type IAdminExperienceRecord,
} from "./experience-service";
import {
  createProject,
  deleteProject,
  setProjectFeatured,
  setProjectPublished,
  updateProject,
  type IAdminProjectRecord,
} from "./projects-service";
import {
  createSkill,
  createSkillCategory,
  deleteSkill,
  deleteSkillCategory,
  reorderSkillCategories,
  reorderSkillsInCategory,
  updateSkill,
  updateSkillCategory,
  type IAdminSkillCategoryRecord,
  type IAdminSkillRecord,
} from "./skills-service";

async function runAuthorizedMutation<T>(
  executor: (db: TPortfolioDatabase, admin: IAuthenticatedAdmin) => Promise<{
    result: T;
    message: string;
    onSuccess?: () => void;
  }>,
): Promise<TCmsActionResult<T>> {
  const auth = await requireAdminApiSession();
  if (!auth.ok) {
    return {
      ok: false,
      code: auth.code,
      message: auth.message,
    };
  }

  try {
    const db = getDb();
    const { result, message, onSuccess } = await executor(db, auth.admin);
    onSuccess?.();
    return {
      ok: true,
      message,
      data: result,
    };
  } catch (error) {
    return toSafeCmsActionError(error);
  }
}

// ─── Projects Actions ────────────────────────────────────────────────────────

export async function createProjectAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminProjectRecord>> {
  return runAuthorizedMutation(async (db) => {
    const project = await createProject(db, rawInput);
    return {
      result: project,
      message: `Project "${project.title}" created.`,
      onSuccess: () => invalidateProjectsCache([project.slug]),
    };
  });
}

export async function updateProjectAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminProjectRecord>> {
  return runAuthorizedMutation(async (db) => {
    const { project, previousSlug } = await updateProject(db, id, rawInput);
    return {
      result: project,
      message: `Project "${project.title}" saved.`,
      onSuccess: () => invalidateProjectsCache([project.slug, previousSlug]),
    };
  });
}

export async function toggleProjectPublishedAction(
  id: number,
  published: boolean,
): Promise<TCmsActionResult<IAdminProjectRecord>> {
  return runAuthorizedMutation(async (db) => {
    const project = await setProjectPublished(db, id, published);
    return {
      result: project,
      message: published
        ? `Project "${project.title}" is now published.`
        : `Project "${project.title}" moved to draft.`,
      onSuccess: () => invalidateProjectsCache([project.slug]),
    };
  });
}

export async function toggleProjectFeaturedAction(
  id: number,
  featured: boolean,
): Promise<TCmsActionResult<IAdminProjectRecord>> {
  return runAuthorizedMutation(async (db) => {
    const project = await setProjectFeatured(db, id, featured);
    return {
      result: project,
      message: featured
        ? `Project "${project.title}" marked as featured.`
        : `Project "${project.title}" removed from featured.`,
      onSuccess: () => invalidateProjectsCache([project.slug]),
    };
  });
}

export async function deleteProjectAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number; deletedSlug: string; detachedMediaCount: number }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteProject(db, id);
    return {
      result: deleted,
      message:
        deleted.detachedMediaCount > 0
          ? `Project deleted and ${deleted.detachedMediaCount} linked media record(s) detached.`
          : "Project deleted.",
      onSuccess: () => invalidateProjectsCache([deleted.deletedSlug]),
    };
  });
}

// ─── Skills & Categories Actions ─────────────────────────────────────────────

export async function createSkillCategoryAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminSkillCategoryRecord>> {
  return runAuthorizedMutation(async (db) => {
    const category = await createSkillCategory(db, rawInput);
    return {
      result: category,
      message: `Category "${category.name}" created.`,
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function updateSkillCategoryAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<Omit<IAdminSkillCategoryRecord, "skills">>> {
  return runAuthorizedMutation(async (db) => {
    const category = await updateSkillCategory(db, id, rawInput);
    return {
      result: category,
      message: `Category "${category.name}" updated.`,
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function deleteSkillCategoryAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteSkillCategory(db, id);
    return {
      result: deleted,
      message: "Skill category deleted.",
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function reorderSkillCategoriesAction(
  orderedIds: number[],
): Promise<TCmsActionResult<{ orderedIds: number[] }>> {
  return runAuthorizedMutation(async (db) => {
    await reorderSkillCategories(db, orderedIds);
    return {
      result: { orderedIds },
      message: "Category order updated.",
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function createSkillAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminSkillRecord>> {
  return runAuthorizedMutation(async (db) => {
    const skill = await createSkill(db, rawInput);
    return {
      result: skill,
      message: `Skill "${skill.name}" added.`,
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function updateSkillAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminSkillRecord>> {
  return runAuthorizedMutation(async (db) => {
    const skill = await updateSkill(db, id, rawInput);
    return {
      result: skill,
      message: `Skill "${skill.name}" updated.`,
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function deleteSkillAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteSkill(db, id);
    return {
      result: deleted,
      message: "Skill removed.",
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

export async function reorderSkillsInCategoryAction(
  categoryId: number,
  orderedIds: number[],
): Promise<TCmsActionResult<{ categoryId: number; orderedIds: number[] }>> {
  return runAuthorizedMutation(async (db) => {
    await reorderSkillsInCategory(db, categoryId, orderedIds);
    return {
      result: { categoryId, orderedIds },
      message: "Skill order updated.",
      onSuccess: () => invalidateSkillsCache(),
    };
  });
}

// ─── Education Actions ───────────────────────────────────────────────────────

export async function createEducationAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminEducationRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await createEducation(db, rawInput);
    return {
      result: record,
      message: `Education entry "${record.degree}" added.`,
      onSuccess: () => invalidateEducationCache(),
    };
  });
}

export async function updateEducationAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminEducationRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await updateEducation(db, id, rawInput);
    return {
      result: record,
      message: `Education entry "${record.degree}" updated.`,
      onSuccess: () => invalidateEducationCache(),
    };
  });
}

export async function deleteEducationAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteEducation(db, id);
    return {
      result: deleted,
      message: "Education entry deleted.",
      onSuccess: () => invalidateEducationCache(),
    };
  });
}

export async function reorderEducationsAction(
  orderedIds: number[],
): Promise<TCmsActionResult<{ orderedIds: number[] }>> {
  return runAuthorizedMutation(async (db) => {
    await reorderEducations(db, orderedIds);
    return {
      result: { orderedIds },
      message: "Education order updated.",
      onSuccess: () => invalidateEducationCache(),
    };
  });
}

// ─── Experience Actions ──────────────────────────────────────────────────────

export async function createExperienceAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminExperienceRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await createExperience(db, rawInput);
    return {
      result: record,
      message: `Experience "${record.role}" at ${record.company} added.`,
      onSuccess: () => invalidateExperienceCache(),
    };
  });
}

export async function updateExperienceAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminExperienceRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await updateExperience(db, id, rawInput);
    return {
      result: record,
      message: `Experience "${record.role}" updated.`,
      onSuccess: () => invalidateExperienceCache(),
    };
  });
}

export async function deleteExperienceAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteExperience(db, id);
    return {
      result: deleted,
      message: "Experience entry deleted.",
      onSuccess: () => invalidateExperienceCache(),
    };
  });
}

export async function reorderExperiencesAction(
  orderedIds: number[],
): Promise<TCmsActionResult<{ orderedIds: number[] }>> {
  return runAuthorizedMutation(async (db) => {
    await reorderExperiences(db, orderedIds);
    return {
      result: { orderedIds },
      message: "Experience order updated.",
      onSuccess: () => invalidateExperienceCache(),
    };
  });
}

// ─── Profile & About Actions ─────────────────────────────────────────────────

export async function updateProfileAboutAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminProfileAboutData>> {
  return runAuthorizedMutation(async (db) => {
    const updated = await updateProfileAbout(db, rawInput);
    return {
      result: updated,
      message: "Profile & About content updated.",
      onSuccess: () => invalidateProfileAndAboutCache(),
    };
  });
}

// ─── Homepage Items Actions ──────────────────────────────────────────────────

export async function createHomepageItemAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminHomepageItemRecord>> {
  return runAuthorizedMutation(async (db) => {
    const item = await createHomepageItem(db, rawInput);
    return {
      result: item,
      message: `Added "${item.title}" to homepage.`,
      onSuccess: () => invalidateHomepageCache(),
    };
  });
}

export async function updateHomepageItemAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminHomepageItemRecord>> {
  return runAuthorizedMutation(async (db) => {
    const item = await updateHomepageItem(db, id, rawInput);
    return {
      result: item,
      message: `Updated homepage item "${item.title}".`,
      onSuccess: () => invalidateHomepageCache(),
    };
  });
}

export async function deleteHomepageItemAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number; sectionKey: HomepageSectionKey }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteHomepageItem(db, id);
    return {
      result: deleted,
      message: "Homepage item deleted.",
      onSuccess: () => invalidateHomepageCache(),
    };
  });
}

export async function reorderHomepageItemsAction(
  sectionKey: HomepageSectionKey,
  orderedIds: number[],
): Promise<TCmsActionResult<{ sectionKey: HomepageSectionKey; orderedIds: number[] }>> {
  return runAuthorizedMutation(async (db) => {
    const reordered = await reorderHomepageItemsInSection(db, sectionKey, orderedIds);
    return {
      result: reordered,
      message: "Homepage section order updated.",
      onSuccess: () => invalidateHomepageCache(),
    };
  });
}

// ─── Social Links Actions ────────────────────────────────────────────────────

export async function createSocialLinkAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminSocialLinkRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await createSocialLink(db, rawInput);
    return {
      result: record,
      message: `Social link "${record.platform}" created.`,
      onSuccess: () => invalidateSocialLinksCache(),
    };
  });
}

export async function updateSocialLinkAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminSocialLinkRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await updateSocialLink(db, id, rawInput);
    return {
      result: record,
      message: `Social link "${record.platform}" updated.`,
      onSuccess: () => invalidateSocialLinksCache(),
    };
  });
}

export async function toggleSocialLinkActiveAction(
  id: number,
  active: boolean,
): Promise<TCmsActionResult<IAdminSocialLinkRecord>> {
  return runAuthorizedMutation(async (db) => {
    const record = await setSocialLinkActive(db, id, active);
    return {
      result: record,
      message: active
        ? `Social link "${record.platform}" is now active.`
        : `Social link "${record.platform}" hidden from public site.`,
      onSuccess: () => invalidateSocialLinksCache(),
    };
  });
}

export async function deleteSocialLinkAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number }>> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteSocialLink(db, id);
    return {
      result: deleted,
      message: "Social link deleted.",
      onSuccess: () => invalidateSocialLinksCache(),
    };
  });
}

export async function reorderSocialLinksAction(
  orderedIds: number[],
): Promise<TCmsActionResult<{ orderedIds: number[] }>> {
  return runAuthorizedMutation(async (db) => {
    await reorderSocialLinks(db, orderedIds);
    return {
      result: { orderedIds },
      message: "Social link order updated.",
      onSuccess: () => invalidateSocialLinksCache(),
    };
  });
}

// ─── Contact Inbox Actions ──────────────────────────────────────────────────

export async function updateContactMessageStatusAction(
  id: number,
  status: unknown,
): Promise<TCmsActionResult<{ id: number; status: ContactMessageStatus }>> {
  return runAuthorizedMutation(async (db, admin) => {
    assertInboxAndSettingsAccess(admin.role);
    const updated = await updateContactMessageStatus(db, id, status);
    return {
      result: updated,
      message: "Contact message status updated.",
      onSuccess: () => invalidateContactInboxCache(id),
    };
  });
}

export async function deleteContactMessageAction(
  id: number,
): Promise<TCmsActionResult<{ deletedId: number }>> {
  return runAuthorizedMutation(async (db, admin) => {
    assertInboxAndSettingsAccess(admin.role);
    const deleted = await deleteContactMessage(db, id);
    return {
      result: deleted,
      message: "Contact message deleted.",
      onSuccess: () => invalidateContactInboxCache(id),
    };
  });
}

// ─── Global Site Settings Actions ───────────────────────────────────────────

export async function updateGlobalSiteSettingsAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IGlobalSiteSettings>> {
  return runAuthorizedMutation(async (db, admin) => {
    assertInboxAndSettingsAccess(admin.role);
    const settings = await updateGlobalSiteSettings(db, rawInput);
    return {
      result: settings,
      message: "Global site settings saved.",
      onSuccess: () => invalidateGlobalSiteSettingsCache(),
    };
  });
}

// ─── Resume Actions ──────────────────────────────────────────────────────────

export async function updateResumeDocumentAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminResumeRecord>> {
  return runAuthorizedMutation(async (db) => {
    const updated = await updateResumeDocument(db, rawInput);
    return {
      result: updated,
      message: "Resume configuration saved.",
      onSuccess: () => invalidateResumeCache(),
    };
  });
}

export async function activateResumeMediaAssetAction(
  mediaAssetId: number,
  lastUpdated?: string,
): Promise<TCmsActionResult<IAdminResumeRecord>> {
  return runAuthorizedMutation(async (db) => {
    const updated = await activateResumeMediaAsset(db, mediaAssetId, { lastUpdated });
    return {
      result: updated,
      message: "Active resume PDF updated.",
      onSuccess: () => invalidateResumeCache(),
    };
  });
}

// ─── Media Library Actions ───────────────────────────────────────────────────

export async function registerUploadedMediaAssetAction(
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminMediaAssetRecord>> {
  return runAuthorizedMutation(async (db) => {
    const asset = await registerUploadedMediaAsset(db, rawInput);
    return {
      result: asset,
      message: `Registered asset "${asset.publicId}".`,
      onSuccess: () => invalidateMediaAffectedCaches(),
    };
  });
}

export async function updateMediaAssetMetadataAction(
  id: number,
  rawInput: unknown,
): Promise<TCmsActionResult<IAdminMediaAssetRecord>> {
  return runAuthorizedMutation(async (db) => {
    const asset = await updateMediaAssetMetadata(db, id, rawInput);
    return {
      result: asset,
      message: `Updated metadata for "${asset.publicId}".`,
      onSuccess: () => invalidateMediaAffectedCaches(),
    };
  });
}

export async function replaceMediaAssetAction(
  id: number,
  rawNewAssetInput: unknown,
): Promise<
  TCmsActionResult<{
    asset: IAdminMediaAssetRecord;
    updatedEntitiesCount: number;
    remoteOldDeleted: boolean;
    warning?: string;
  }>
> {
  return runAuthorizedMutation(async (db) => {
    const replaced = await replaceMediaAssetSafely(db, id, rawNewAssetInput);
    return {
      result: {
        asset: replaced.asset,
        updatedEntitiesCount: replaced.updatedEntitiesCount,
        remoteOldDeleted: replaced.remoteOldDeleted,
        ...(replaced.warning ? { warning: replaced.warning } : {}),
      },
      message:
        replaced.warning ??
        `Asset replaced (${replaced.updatedEntitiesCount} entity reference(s) updated).`,
      onSuccess: () => invalidateMediaAffectedCaches(replaced.affected),
    };
  });
}

export async function deleteMediaAssetAction(
  id: number,
  options?: { detachMetadataOnly?: boolean },
): Promise<
  TCmsActionResult<{
    deletedId: number;
    deletedPublicId: string;
    remoteDeleted: boolean;
  }>
> {
  return runAuthorizedMutation(async (db) => {
    const deleted = await deleteMediaAssetSafely(db, id, {
      detachMetadataOnly: options?.detachMetadataOnly,
    });
    return {
      result: deleted,
      message: deleted.remoteDeleted
        ? `Deleted "${deleted.deletedPublicId}" from Cloudinary and Media Library.`
        : `Removed metadata record "${deleted.deletedPublicId}" from Media Library.`,
      onSuccess: () => invalidateMediaAffectedCaches(),
    };
  });
}
