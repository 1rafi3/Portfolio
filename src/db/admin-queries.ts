import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { eq, sql } from "drizzle-orm";

import { getDb } from "./index";
import {
  contactMessages,
  educations,
  experiences,
  homepageItems,
  mediaAssets,
  projects,
  resumeDocuments,
  skills,
  skillCategories,
  socialLinks,
} from "./schema";
import { requireAdminSession } from "@/lib/auth/session";

export interface IAdminDashboardSummary {
  projectsCount: number;
  featuredProjectsCount: number;
  skillsCount: number;
  skillCategoriesCount: number;
  educationsCount: number;
  experiencesCount: number;
  socialLinksCount: number;
  homepageItemsCount: number;
  resumeAvailable: boolean;
  contactMessagesCount: number;
  unreadMessagesCount: number;
  mediaAssetsCount: number;
}

export async function getAdminDashboardSummary(): Promise<IAdminDashboardSummary> {
  noStore();
  // Server-side authorization gate even if called directly by a sub-route
  await requireAdminSession();

  const db = getDb();

  const [
    [projectTotal],
    [featuredTotal],
    [skillTotal],
    [skillCatTotal],
    [educationTotal],
    [experienceTotal],
    [socialTotal],
    [homepageTotal],
    [resumeRow],
    [contactTotal],
    [unreadContactTotal],
    [mediaTotal],
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(projects),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(projects)
      .where(eq(projects.featured, true)),
    db.select({ count: sql<number>`count(*)::int` }).from(skills),
    db.select({ count: sql<number>`count(*)::int` }).from(skillCategories),
    db.select({ count: sql<number>`count(*)::int` }).from(educations),
    db.select({ count: sql<number>`count(*)::int` }).from(experiences),
    db.select({ count: sql<number>`count(*)::int` }).from(socialLinks),
    db.select({ count: sql<number>`count(*)::int` }).from(homepageItems),
    db
      .select({ available: resumeDocuments.available })
      .from(resumeDocuments)
      .where(eq(resumeDocuments.key, "default"))
      .limit(1),
    db.select({ count: sql<number>`count(*)::int` }).from(contactMessages),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(contactMessages)
      .where(eq(contactMessages.status, "unread")),
    db.select({ count: sql<number>`count(*)::int` }).from(mediaAssets),
  ]);

  return {
    projectsCount: Number(projectTotal?.count ?? 0),
    featuredProjectsCount: Number(featuredTotal?.count ?? 0),
    skillsCount: Number(skillTotal?.count ?? 0),
    skillCategoriesCount: Number(skillCatTotal?.count ?? 0),
    educationsCount: Number(educationTotal?.count ?? 0),
    experiencesCount: Number(experienceTotal?.count ?? 0),
    socialLinksCount: Number(socialTotal?.count ?? 0),
    homepageItemsCount: Number(homepageTotal?.count ?? 0),
    resumeAvailable: Boolean(resumeRow?.available),
    contactMessagesCount: Number(contactTotal?.count ?? 0),
    unreadMessagesCount: Number(unreadContactTotal?.count ?? 0),
    mediaAssetsCount: Number(mediaTotal?.count ?? 0),
  };
}
