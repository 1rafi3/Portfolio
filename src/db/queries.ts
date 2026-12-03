import "server-only";

import { unstable_cache } from "next/cache";

import { getDb, isDatabaseConfigured } from "./index";
import {
  mapSnapshotProfile,
  queryAboutContent,
  queryEducations,
  queryExperiences,
  queryHomepageSections,
  queryProblemSolving,
  queryProfileSettings,
  queryProjectBySlug,
  queryPublishedProjectSlugs,
  queryPublishedProjects,
  queryResume,
  querySkillCategories,
  querySocialLinks,
  type IHomepageSectionsView,
  type IProblemSolvingView,
  type IProfileSettingsView,
} from "./repository";
import { getLegacyPortfolioSnapshot } from "./snapshot";
import type { IAbout } from "@/types/about";
import type { ISocialLink } from "@/types/common";
import type { IEducation } from "@/types/education";
import type { IExperience } from "@/types/experience";
import type { IProject } from "@/types/project";
import type { IResume } from "@/types/resume";
import type { ISkillCategory } from "@/types/skill";

export const PORTFOLIO_CACHE_TAGS = {
  all: "portfolio:all",
  profile: "portfolio:profile",
  social: "portfolio:social",
  projects: "portfolio:projects",
  skills: "portfolio:skills",
  education: "portfolio:education",
  experience: "portfolio:experience",
  about: "portfolio:about",
  homepage: "portfolio:homepage",
  problemSolving: "portfolio:problem-solving",
  resume: "portfolio:resume",
} as const;

const CACHE_REVALIDATE_SECONDS = 3600;

const cachedProfile = unstable_cache(
  async () => queryProfileSettings(getDb()),
  ["portfolio-profile"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.profile], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedSocialLinks = unstable_cache(
  async () => querySocialLinks(getDb()),
  ["portfolio-social-links"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.social], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedPublishedProjects = unstable_cache(
  async (featuredOnly: boolean) => queryPublishedProjects(getDb(), { featuredOnly }),
  ["portfolio-projects"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.projects], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedProjectBySlug = unstable_cache(
  async (slug: string) => queryProjectBySlug(getDb(), slug),
  ["portfolio-project-by-slug"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.projects], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedProjectSlugs = unstable_cache(
  async () => queryPublishedProjectSlugs(getDb()),
  ["portfolio-project-slugs"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.projects], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedSkillCategories = unstable_cache(
  async () => querySkillCategories(getDb()),
  ["portfolio-skill-categories"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.skills], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedEducations = unstable_cache(
  async () => queryEducations(getDb()),
  ["portfolio-educations"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.education], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedExperiences = unstable_cache(
  async () => queryExperiences(getDb()),
  ["portfolio-experiences"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.experience], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedAboutContent = unstable_cache(
  async () => queryAboutContent(getDb()),
  ["portfolio-about-content"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.about], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedHomepageSections = unstable_cache(
  async () => queryHomepageSections(getDb()),
  ["portfolio-homepage-sections"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.homepage], revalidate: CACHE_REVALIDATE_SECONDS },
);

const cachedProblemSolving = unstable_cache(
  async () => queryProblemSolving(getDb()),
  ["portfolio-problem-solving"],
  {
    tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.problemSolving],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

const cachedResume = unstable_cache(
  async () => queryResume(getDb()),
  ["portfolio-resume"],
  { tags: [PORTFOLIO_CACHE_TAGS.all, PORTFOLIO_CACHE_TAGS.resume], revalidate: CACHE_REVALIDATE_SECONDS },
);

export async function getProfileSettingsData(): Promise<IProfileSettingsView> {
  if (!isDatabaseConfigured()) {
    return mapSnapshotProfile(getLegacyPortfolioSnapshot());
  }
  return cachedProfile();
}

export async function getSocialLinksData(): Promise<ISocialLink[]> {
  if (!isDatabaseConfigured()) {
    return getLegacyPortfolioSnapshot().socialLinks.map((l) => ({
      platform: l.platform,
      url: l.url,
      icon: l.icon,
      label: l.label,
      active: l.active,
    }));
  }
  return cachedSocialLinks();
}

export async function getPublishedProjectsData(options?: {
  featuredOnly?: boolean;
}): Promise<IProject[]> {
  const featuredOnly = Boolean(options?.featuredOnly);
  if (!isDatabaseConfigured()) {
    const snap = getLegacyPortfolioSnapshot();
    return snap.projects
      .filter((p) => p.published && (!featuredOnly || p.featured))
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        shortDescription: p.shortDescription,
        fullDescription: p.fullDescription || undefined,
        thumbnail: p.thumbnail ?? undefined,
        heroImage: p.heroImage ?? undefined,
        gallery: p.gallery,
        category: p.category,
        status: p.status,
        techStack: p.techStack,
        features: p.features,
        challenges: p.challenges,
        solutions: p.solutions.length > 0 ? p.solutions : undefined,
        lessonsLearned: p.lessonsLearned,
        futureImprovements: p.futureImprovements,
        links: p.links,
        timeline:
          p.timelineStart && p.timelineEnd
            ? { start: p.timelineStart, end: p.timelineEnd }
            : undefined,
        role: p.role ?? undefined,
        featured: p.featured,
        order: p.sortOrder,
      }));
  }
  return cachedPublishedProjects(featuredOnly);
}

export async function getProjectBySlugData(slug: string): Promise<IProject | null> {
  if (!isDatabaseConfigured()) {
    const all = await getPublishedProjectsData();
    return all.find((p) => p.slug === slug) ?? null;
  }
  return cachedProjectBySlug(slug);
}

export async function getPublishedProjectSlugsData(): Promise<string[]> {
  if (!isDatabaseConfigured()) {
    return getLegacyPortfolioSnapshot().projects.map((p) => p.slug);
  }
  return cachedProjectSlugs();
}

export async function getSkillCategoriesData(): Promise<ISkillCategory[]> {
  if (!isDatabaseConfigured()) {
    return getLegacyPortfolioSnapshot().skillCategories.map((cat) => ({
      categoryName: cat.name,
      categoryIcon: cat.icon ?? undefined,
      skills: cat.skills.map((s) => ({
        name: s.name,
        icon: s.icon ?? undefined,
        proficiency: s.proficiency ?? undefined,
        yearsOfExperience: s.yearsOfExperience ?? undefined,
        category: cat.name,
      })),
    }));
  }
  return cachedSkillCategories();
}

export async function getEducationsData(): Promise<IEducation[]> {
  if (!isDatabaseConfigured()) {
    return getLegacyPortfolioSnapshot().educations.map((e) => ({
      institution: e.institution,
      degree: e.degree,
      duration: { start: e.startDate, end: e.endDate },
      cgpa: e.cgpa ?? undefined,
      achievements: e.achievements.length > 0 ? e.achievements : undefined,
      relevantCoursework: e.relevantCoursework.length > 0 ? e.relevantCoursework : undefined,
      logo: e.logo ?? undefined,
    }));
  }
  return cachedEducations();
}

export async function getExperiencesData(): Promise<IExperience[]> {
  if (!isDatabaseConfigured()) {
    return getLegacyPortfolioSnapshot().experiences.map((e) => ({
      company: e.company,
      role: e.role,
      location: e.location ?? undefined,
      type: e.employmentType,
      duration: { start: e.startDate, end: e.endDate },
      description: e.description ?? undefined,
      technologies: e.technologies.length > 0 ? e.technologies : undefined,
      responsibilities: e.responsibilities,
      achievements: e.achievements.length > 0 ? e.achievements : undefined,
      companyUrl: e.companyUrl ?? undefined,
      companyLogo: e.companyLogo ?? undefined,
    }));
  }
  return cachedExperiences();
}

export async function getAboutContentData(): Promise<IAbout> {
  if (!isDatabaseConfigured()) {
    const a = getLegacyPortfolioSnapshot().about;
    return {
      biography: a.biography,
      programmingJourney: a.programmingJourney.length > 0 ? a.programmingJourney : undefined,
      careerGoals: a.careerGoals.length > 0 ? a.careerGoals : undefined,
      interests: a.interests.length > 0 ? a.interests : undefined,
      hobbies: a.hobbies.length > 0 ? a.hobbies : undefined,
      personality: a.personality.length > 0 ? a.personality : undefined,
      coreValues: a.coreValues.length > 0 ? a.coreValues : undefined,
      funFacts: a.funFacts.length > 0 ? a.funFacts : undefined,
      youtubeVideoUrl: a.youtubeVideoUrl ?? undefined,
    };
  }
  return cachedAboutContent();
}

export async function getHomepageSectionsData(): Promise<IHomepageSectionsView> {
  if (!isDatabaseConfigured()) {
    const items = getLegacyPortfolioSnapshot().homepageItems;
    return {
      developmentPhilosophy: items
        .filter((i) => i.sectionKey === "philosophy")
        .map((i, idx) => ({
          number: i.numberLabel ?? String(idx + 1).padStart(2, "0"),
          title: i.title,
          description: i.description,
        })),
      whyWorkWithMe: items
        .filter((i) => i.sectionKey === "why_work_with_me")
        .map((i) => ({ title: i.title, description: i.description, iconName: i.iconName })),
      currentLearning: items
        .filter((i) => i.sectionKey === "current_learning")
        .map((i) => ({ title: i.title, description: i.description, iconName: i.iconName })),
    };
  }
  return cachedHomepageSections();
}

export async function getProblemSolvingData(): Promise<IProblemSolvingView> {
  if (!isDatabaseConfigured()) {
    const snap = getLegacyPortfolioSnapshot();
    return {
      label: snap.profile.problemSolvingLabel,
      title: snap.profile.problemSolvingTitle,
      subtitle: snap.profile.problemSolvingSubtitle,
      platforms: snap.problemSolvingPlatforms.map((p) => ({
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
  return cachedProblemSolving();
}

export async function getResumeData(): Promise<IResume> {
  if (!isDatabaseConfigured()) {
    const r = getLegacyPortfolioSnapshot().resume;
    return {
      file: { url: r.fileUrl, format: r.fileFormat, size: r.fileSize ?? undefined },
      lastUpdated: r.lastUpdated,
      available: r.available,
      versions: r.versions.length > 0 ? r.versions : undefined,
      highlights: r.highlights.length > 0 ? r.highlights : undefined,
    };
  }
  return cachedResume();
}
