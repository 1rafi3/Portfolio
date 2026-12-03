import { and, asc, eq } from "drizzle-orm";

import type { TPortfolioDatabase } from "./index";
import {
  aboutContent,
  educations,
  experiences,
  homepageItems,
  problemSolvingPlatforms,
  profileSettings,
  projects,
  resumeDocuments,
  skillCategories,
  skills,
  socialLinks,
  type IMediaAssetJson,
} from "./schema";
import { getLegacyPortfolioSnapshot, type TPortfolioExportPayload } from "./snapshot";
import type { IOnlineJudgePlatform } from "@/data/problemSolving";
import { resolveMediaUrl } from "@/lib/cloudinary";
import type { IAbout } from "@/types/about";
import type { IImage, ISocialLink } from "@/types/common";
import type { IContact } from "@/types/contact";
import type { IEducation } from "@/types/education";
import type { IExperience } from "@/types/experience";
import type { IHero } from "@/types/hero";
import type { IProject } from "@/types/project";
import type { IResume } from "@/types/resume";
import type { ISkillCategory } from "@/types/skill";

export interface IProfileSettingsView {
  brand: {
    name: string;
    shortName: string;
    initial: string;
    tagline: string;
  };
  hero: IHero & {
    statusBadgeText: string;
    techBadges: Array<{ label: string; short: string }>;
  };
  contact: IContact;
  problemSolvingHeader: {
    label: string;
    title: string;
    subtitle: string;
  };
  site: {
    name: string;
    description: string;
    url: string;
    locale: string;
  };
  seo: {
    title: string;
    description: string;
    keywords: string[];
    openGraph: {
      title: string;
      description: string;
      image: string | null;
      type: "website" | "article" | "profile";
      locale: string;
    };
    twitter: {
      card: "summary" | "summary_large_image";
    };
    robots: {
      index: boolean;
      follow: boolean;
      sitemap: boolean;
    };
  };
  footer: {
    copyright: string;
    showSocialLinks: boolean;
    showNavigation: boolean;
    statusLabel: string;
  };
}

export interface IHomepageSectionsView {
  developmentPhilosophy: Array<{ number: string; title: string; description: string }>;
  whyWorkWithMe: Array<{ title: string; description: string; iconName: string | null }>;
  currentLearning: Array<{ title: string; description: string; iconName: string | null }>;
}

export interface IProblemSolvingView {
  label: string;
  title: string;
  subtitle: string;
  platforms: IOnlineJudgePlatform[];
}

function toPublicImage(media: IMediaAssetJson | null | undefined): IImage | undefined {
  if (!media) return undefined;
  return {
    src: resolveMediaUrl(media),
    alt: media.alt,
    width: media.width,
    height: media.height,
  };
}

export function mapSnapshotProfile(snapshot: TPortfolioExportPayload): IProfileSettingsView {
  const p = snapshot.profile;
  const socialByPlatform = new Map(
    snapshot.socialLinks.map((link) => [link.platform.toLowerCase(), link.url]),
  );

  return {
    brand: {
      name: p.brandName,
      shortName: p.brandShortName,
      initial: p.brandInitial,
      tagline: p.brandTagline,
    },
    hero: {
      name: p.heroName,
      professionalTitle: p.professionalTitle,
      shortIntroduction: p.shortIntroduction,
      professionalSummary: p.professionalSummary,
      ctaButtons: p.ctaButtons,
      professionalPhoto: toPublicImage(p.professionalPhoto),
      status: p.status,
      availability: p.availability,
      statusBadgeText: p.statusBadgeText,
      techBadges: p.heroTechBadges,
    },
    contact: {
      email: p.contactEmail,
      location: p.contactLocation || undefined,
      responseTime: p.contactResponseTime || undefined,
      availability: p.availability,
      github: socialByPlatform.get("github") ?? "https://github.com/1rafi3",
      linkedin:
        socialByPlatform.get("linkedin") ?? "https://www.linkedin.com/in/rafiwolkarimrafi/",
      contactForm: {
        enabled: p.contactFormEnabled,
        endpoint: "/api/contact",
        fields: ["name", "email", "subject", "message"],
      },
    },
    problemSolvingHeader: {
      label: p.problemSolvingLabel,
      title: p.problemSolvingTitle,
      subtitle: p.problemSolvingSubtitle,
    },
    site: {
      name: p.siteName,
      description: p.siteDescription,
      url: p.siteUrl,
      locale: p.siteLocale,
    },
    seo: {
      title: p.seoTitle,
      description: p.seoDescription,
      keywords: p.seoKeywords,
      openGraph: {
        title: p.ogTitle,
        description: p.ogDescription,
        image: p.ogImageUrl,
        type: p.ogType,
        locale: p.ogLocale,
      },
      twitter: {
        card: p.twitterCard,
      },
      robots: {
        index: p.robotsIndex,
        follow: p.robotsFollow,
        sitemap: p.robotsSitemap,
      },
    },
    footer: {
      copyright: p.footerCopyright,
      showSocialLinks: p.footerShowSocialLinks,
      showNavigation: p.footerShowNavigation,
      statusLabel: p.footerStatusLabel,
    },
  };
}

function mapProjectRow(row: typeof projects.$inferSelect): IProject {
  return {
    slug: row.slug,
    title: row.title,
    shortDescription: row.shortDescription,
    fullDescription: row.fullDescription || undefined,
    thumbnail: toPublicImage(row.thumbnail),
    heroImage: toPublicImage(row.heroImage),
    gallery: row.gallery.map((g) => ({
      src: resolveMediaUrl(g),
      alt: g.alt,
      width: g.width,
      height: g.height,
    })),
    category: row.category,
    status: row.status,
    techStack: row.techStack,
    features: row.features,
    challenges: row.challenges,
    solutions: row.solutions.length > 0 ? row.solutions : undefined,
    lessonsLearned: row.lessonsLearned,
    futureImprovements: row.futureImprovements,
    links: row.links,
    timeline:
      row.timelineStart && row.timelineEnd
        ? { start: row.timelineStart, end: row.timelineEnd }
        : undefined,
    role: row.role ?? undefined,
    featured: row.featured,
    order: row.sortOrder,
  };
}

export async function queryProfileSettings(
  db: TPortfolioDatabase,
): Promise<IProfileSettingsView> {
  const [row] = await db
    .select()
    .from(profileSettings)
    .where(eq(profileSettings.key, "default"))
    .limit(1);

  if (!row) {
    throw new Error("profile_settings default record not found in PostgreSQL.");
  }

  const links = await db.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder));
  const snapshotBase = getLegacyPortfolioSnapshot();

  return mapSnapshotProfile({
    ...snapshotBase,
    profile: {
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
      problemSolvingLabel: row.problemSolvingLabel,
      problemSolvingTitle: row.problemSolvingTitle,
      problemSolvingSubtitle: row.problemSolvingSubtitle,
      siteName: row.siteName,
      siteDescription: row.siteDescription,
      siteUrl: row.siteUrl,
      siteLocale: row.siteLocale,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      seoKeywords: row.seoKeywords,
      ogTitle: row.ogTitle,
      ogDescription: row.ogDescription,
      ogImageUrl: row.ogImageUrl,
      ogType: row.ogType,
      ogLocale: row.ogLocale,
      twitterCard: row.twitterCard,
      robotsIndex: row.robotsIndex,
      robotsFollow: row.robotsFollow,
      robotsSitemap: row.robotsSitemap,
      footerCopyright: row.footerCopyright,
      footerShowSocialLinks: row.footerShowSocialLinks,
      footerShowNavigation: row.footerShowNavigation,
      footerStatusLabel: row.footerStatusLabel,
    },
    socialLinks: links.map((l) => ({
      platform: l.platform,
      url: l.url,
      icon: l.icon,
      label: l.label,
      active: l.active,
      sortOrder: l.sortOrder,
    })),
  });
}

export async function querySocialLinks(db: TPortfolioDatabase): Promise<ISocialLink[]> {
  const rows = await db.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder));
  return rows.map((row) => ({
    platform: row.platform,
    url: row.url,
    icon: row.icon,
    label: row.label,
    active: row.active,
  }));
}

export async function queryPublishedProjects(
  db: TPortfolioDatabase,
  options?: { featuredOnly?: boolean },
): Promise<IProject[]> {
  const condition = options?.featuredOnly
    ? and(eq(projects.published, true), eq(projects.featured, true))
    : eq(projects.published, true);

  const rows = await db
    .select()
    .from(projects)
    .where(condition)
    .orderBy(asc(projects.sortOrder), asc(projects.id));

  return rows.map(mapProjectRow);
}

export async function queryProjectBySlug(
  db: TPortfolioDatabase,
  slug: string,
): Promise<IProject | null> {
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.slug, slug), eq(projects.published, true)))
    .limit(1);

  return row ? mapProjectRow(row) : null;
}

export async function queryPublishedProjectSlugs(db: TPortfolioDatabase): Promise<string[]> {
  const rows = await db
    .select({ slug: projects.slug })
    .from(projects)
    .where(eq(projects.published, true))
    .orderBy(asc(projects.sortOrder), asc(projects.id));

  return rows.map((r) => r.slug);
}

export async function querySkillCategories(db: TPortfolioDatabase): Promise<ISkillCategory[]> {
  const [catRows, skillRows] = await Promise.all([
    db.select().from(skillCategories).orderBy(asc(skillCategories.sortOrder), asc(skillCategories.id)),
    db.select().from(skills).orderBy(asc(skills.sortOrder), asc(skills.id)),
  ]);

  const byCat = new Map<number, typeof skillRows>();
  for (const row of skillRows) {
    const existing = byCat.get(row.categoryId) ?? [];
    existing.push(row);
    byCat.set(row.categoryId, existing);
  }

  return catRows.map((cat) => ({
    categoryName: cat.name,
    categoryIcon: cat.icon ?? undefined,
    skills: (byCat.get(cat.id) ?? []).map((s) => ({
      name: s.name,
      icon: s.icon ?? undefined,
      proficiency: s.proficiency ?? undefined,
      yearsOfExperience: s.yearsOfExperience ?? undefined,
      category: cat.name,
    })),
  }));
}

export async function queryEducations(db: TPortfolioDatabase): Promise<IEducation[]> {
  const rows = await db
    .select()
    .from(educations)
    .orderBy(asc(educations.sortOrder), asc(educations.id));

  return rows.map((row) => ({
    institution: row.institution,
    degree: row.degree,
    duration: {
      start: row.startDate,
      end: row.endDate,
    },
    cgpa: row.cgpa ?? undefined,
    achievements: row.achievements.length > 0 ? row.achievements : undefined,
    relevantCoursework: row.relevantCoursework.length > 0 ? row.relevantCoursework : undefined,
    logo: toPublicImage(row.logo),
  }));
}

export async function queryExperiences(db: TPortfolioDatabase): Promise<IExperience[]> {
  const rows = await db
    .select()
    .from(experiences)
    .orderBy(asc(experiences.sortOrder), asc(experiences.id));

  return rows.map((row) => ({
    company: row.company,
    role: row.role,
    location: row.location ?? undefined,
    type: row.employmentType,
    duration: {
      start: row.startDate,
      end: row.endDate,
    },
    description: row.description ?? undefined,
    technologies: row.technologies.length > 0 ? row.technologies : undefined,
    responsibilities: row.responsibilities,
    achievements: row.achievements.length > 0 ? row.achievements : undefined,
    companyUrl: row.companyUrl ?? undefined,
    companyLogo: toPublicImage(row.companyLogo),
  }));
}

export async function queryAboutContent(db: TPortfolioDatabase): Promise<IAbout> {
  const [row] = await db
    .select()
    .from(aboutContent)
    .where(eq(aboutContent.key, "default"))
    .limit(1);

  if (!row) {
    throw new Error("about_content default record not found in PostgreSQL.");
  }

  return {
    biography: row.biography,
    programmingJourney: row.programmingJourney.length > 0 ? row.programmingJourney : undefined,
    careerGoals: row.careerGoals.length > 0 ? row.careerGoals : undefined,
    interests: row.interests.length > 0 ? row.interests : undefined,
    hobbies: row.hobbies.length > 0 ? row.hobbies : undefined,
    personality: row.personality.length > 0 ? row.personality : undefined,
    coreValues: row.coreValues.length > 0 ? row.coreValues : undefined,
    funFacts: row.funFacts.length > 0 ? row.funFacts : undefined,
    youtubeVideoUrl: row.youtubeVideoUrl ?? undefined,
  };
}

export async function queryHomepageSections(
  db: TPortfolioDatabase,
): Promise<IHomepageSectionsView> {
  const rows = await db
    .select()
    .from(homepageItems)
    .orderBy(asc(homepageItems.sortOrder), asc(homepageItems.id));

  return {
    developmentPhilosophy: rows
      .filter((r) => r.sectionKey === "philosophy")
      .map((r, idx) => ({
        number: r.numberLabel ?? String(idx + 1).padStart(2, "0"),
        title: r.title,
        description: r.description,
      })),
    whyWorkWithMe: rows
      .filter((r) => r.sectionKey === "why_work_with_me")
      .map((r) => ({
        title: r.title,
        description: r.description,
        iconName: r.iconName,
      })),
    currentLearning: rows
      .filter((r) => r.sectionKey === "current_learning")
      .map((r) => ({
        title: r.title,
        description: r.description,
        iconName: r.iconName,
      })),
  };
}

export async function queryProblemSolving(db: TPortfolioDatabase): Promise<IProblemSolvingView> {
  const [profile, platforms] = await Promise.all([
    queryProfileSettings(db),
    db
      .select()
      .from(problemSolvingPlatforms)
      .where(eq(problemSolvingPlatforms.active, true))
      .orderBy(asc(problemSolvingPlatforms.sortOrder), asc(problemSolvingPlatforms.id)),
  ]);

  return {
    label: profile.problemSolvingHeader.label,
    title: profile.problemSolvingHeader.title,
    subtitle: profile.problemSolvingHeader.subtitle,
    platforms: platforms.map((p) => ({
      name: p.name,
      handle: p.handle,
      profileUrl: p.profileUrl,
      category: p.category,
      description: p.description,
      badge: p.badge,
      iconName: p.iconName,
      accentColor: p.accentColor,
    })),
  };
}

export async function queryResume(db: TPortfolioDatabase): Promise<IResume> {
  const [row] = await db
    .select()
    .from(resumeDocuments)
    .where(eq(resumeDocuments.key, "default"))
    .limit(1);

  if (!row) {
    throw new Error("resume_documents default record not found in PostgreSQL.");
  }

  return {
    file: {
      url: row.fileUrl,
      format: row.fileFormat,
      size: row.fileSize ?? undefined,
    },
    lastUpdated: row.lastUpdated,
    available: row.available,
    versions: row.versions.length > 0 ? row.versions : undefined,
    highlights: row.highlights.length > 0 ? row.highlights : undefined,
  };
}
