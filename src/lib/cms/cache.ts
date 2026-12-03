import { revalidatePath, revalidateTag } from "next/cache";

import { PORTFOLIO_CACHE_TAGS } from "@/db/queries";

export function invalidateProjectsCache(slugs: string[] = []): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.projects);
  revalidatePath("/");
  revalidatePath("/projects");
  revalidatePath("/sitemap.xml");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/projects");

  const uniqueSlugs = new Set(slugs.map((s) => s.trim()).filter(Boolean));
  for (const slug of uniqueSlugs) {
    revalidatePath(`/projects/${slug}`);
  }
}

export function invalidateSkillsCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.skills);
  revalidatePath("/");
  revalidatePath("/skills");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/skills");
}

export function invalidateEducationCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.education);
  revalidatePath("/");
  revalidatePath("/education");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/education");
}

export function invalidateExperienceCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.experience);
  revalidatePath("/experience");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/experience");
}

export function invalidateProfileCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.profile);
  revalidateTag(PORTFOLIO_CACHE_TAGS.problemSolving);
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/about");
  revalidatePath("/contact");
  revalidatePath("/resume");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/profile");
}

export function invalidateAboutCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.about);
  revalidatePath("/about");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/profile");
}

export function invalidateProfileAndAboutCache(): void {
  invalidateProfileCache();
  invalidateAboutCache();
}

export function invalidateHomepageCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.homepage);
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/homepage");
}

export function invalidateSocialLinksCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.social);
  revalidateTag(PORTFOLIO_CACHE_TAGS.profile);
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/contact");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/social-links");
}

export function invalidateResumeCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.resume);
  revalidatePath("/resume");
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/resume");
}

export function invalidateMediaAffectedCaches(affected?: {
  projectSlugs?: string[];
  touchesProfile?: boolean;
  touchesResume?: boolean;
  touchesEducation?: boolean;
  touchesExperience?: boolean;
}): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/media");

  if (affected?.projectSlugs && affected.projectSlugs.length > 0) {
    invalidateProjectsCache(affected.projectSlugs);
  }
  if (affected?.touchesProfile) {
    invalidateProfileCache();
  }
  if (affected?.touchesResume) {
    invalidateResumeCache();
  }
  if (affected?.touchesEducation) {
    invalidateEducationCache();
  }
  if (affected?.touchesExperience) {
    invalidateExperienceCache();
  }
}

export function invalidateContactInboxCache(messageId?: number): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/messages");
  if (messageId !== undefined) {
    revalidatePath(`/dashboard/messages/${messageId}`);
  }
}

export function invalidateGlobalSiteSettingsCache(): void {
  revalidateTag(PORTFOLIO_CACHE_TAGS.profile);
  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  revalidatePath("/robots.txt");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
}
