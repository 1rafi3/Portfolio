import { z } from "zod";

import { FOOTER } from "@/config/footer";
import { SEO } from "@/config/seo";
import { SITE } from "@/config/site";
import { SOCIAL_LINKS } from "@/config/social";
import { about } from "@/data/about";
import { BRAND } from "@/data/brand";
import { contact } from "@/data/contact";
import { education } from "@/data/education";
import { experiences } from "@/data/experience";
import { hero } from "@/data/hero";
import { HOMEPAGE } from "@/data/homepage";
import { problemSolvingData } from "@/data/problemSolving";
import { projects } from "@/data/projects";
import { resume } from "@/data/resume";
import { skillCategories } from "@/data/skills";

export const mediaAssetJsonSchema = z.object({
  src: z.string().min(1),
  alt: z.string(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  publicId: z.string().min(1).optional(),
});

export const ctaButtonSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
  variant: z.enum(["primary", "secondary", "outline"]),
  icon: z.string().optional(),
});

export const heroTechBadgeSchema = z.object({
  label: z.string().min(1),
  short: z.string().min(1),
});

export const profileExportSchema = z.object({
  brandName: z.string().min(1),
  brandShortName: z.string().min(1),
  brandInitial: z.string().min(1),
  brandTagline: z.string().min(1),
  heroName: z.string().min(1),
  professionalTitle: z.string().min(1),
  shortIntroduction: z.string().min(1),
  professionalSummary: z.string(),
  status: z.enum(["employed", "freelance", "open", "unavailable"]),
  availability: z.enum(["immediate", "two-weeks", "one-month", "not-available"]),
  statusBadgeText: z.string().min(1),
  professionalPhoto: mediaAssetJsonSchema.nullable(),
  ctaButtons: z.array(ctaButtonSchema),
  heroTechBadges: z.array(heroTechBadgeSchema),
  contactEmail: z.string().email(),
  contactLocation: z.string(),
  contactResponseTime: z.string(),
  contactFormEnabled: z.boolean(),
  problemSolvingLabel: z.string(),
  problemSolvingTitle: z.string(),
  problemSolvingSubtitle: z.string(),
  siteName: z.string().min(1),
  siteDescription: z.string().min(1),
  siteUrl: z.string().min(1),
  siteLocale: z.string().min(1),
  seoTitle: z.string().min(1),
  seoDescription: z.string().min(1),
  seoKeywords: z.array(z.string()),
  ogTitle: z.string().min(1),
  ogDescription: z.string().min(1),
  ogImageUrl: z.string().url().nullable().default(null),
  ogType: z.enum(["website", "article", "profile"]),
  ogLocale: z.string().min(1),
  twitterCard: z.enum(["summary", "summary_large_image"]),
  robotsIndex: z.boolean(),
  robotsFollow: z.boolean(),
  robotsSitemap: z.boolean(),
  footerCopyright: z.string().min(1),
  footerShowSocialLinks: z.boolean(),
  footerShowNavigation: z.boolean(),
  footerStatusLabel: z.string().min(1),
});

export const socialLinkExportSchema = z.object({
  platform: z.string().min(1),
  url: z.string().min(1),
  icon: z.string().min(1),
  label: z.string().min(1),
  active: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});

export const projectExportSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  shortDescription: z.string().min(1),
  fullDescription: z.string(),
  category: z.string().min(1),
  status: z.enum(["completed", "in-progress", "maintained", "archived", "open-source"]),
  role: z.string().nullable(),
  featured: z.boolean(),
  published: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
  techStack: z.array(z.string()),
  features: z.array(z.string()),
  challenges: z.array(z.string()),
  solutions: z.array(z.string()),
  lessonsLearned: z.array(z.string()),
  futureImprovements: z.array(z.string()),
  links: z.object({
    github: z.string().optional(),
    liveDemo: z.string().optional(),
    caseStudy: z.string().optional(),
    docs: z.string().optional(),
  }),
  timelineStart: z.string().nullable(),
  timelineEnd: z.string().nullable(),
  thumbnail: mediaAssetJsonSchema.nullable(),
  heroImage: mediaAssetJsonSchema.nullable(),
  gallery: z.array(mediaAssetJsonSchema),
});

export const skillCategoryExportSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  icon: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
  skills: z.array(
    z.object({
      name: z.string().min(1),
      icon: z.string().nullable(),
      proficiency: z.number().int().nullable(),
      yearsOfExperience: z.number().int().nullable(),
      sortOrder: z.number().int().nonnegative(),
    }),
  ),
});

export const educationExportSchema = z.object({
  slug: z.string().min(1),
  institution: z.string().min(1),
  degree: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  cgpa: z.string().nullable(),
  achievements: z.array(z.string()),
  relevantCoursework: z.array(z.string()),
  logo: mediaAssetJsonSchema.nullable(),
  sortOrder: z.number().int().nonnegative(),
});

export const experienceExportSchema = z.object({
  slug: z.string().min(1),
  company: z.string().min(1),
  role: z.string().min(1),
  location: z.string().nullable(),
  employmentType: z.enum(["full-time", "part-time", "internship", "contract", "freelance"]),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  description: z.string().nullable(),
  technologies: z.array(z.string()),
  responsibilities: z.array(z.string()),
  achievements: z.array(z.string()),
  companyUrl: z.string().nullable(),
  companyLogo: mediaAssetJsonSchema.nullable(),
  sortOrder: z.number().int().nonnegative(),
});

export const aboutExportSchema = z.object({
  biography: z.array(z.string()),
  programmingJourney: z.array(z.string()),
  careerGoals: z.array(z.string()),
  interests: z.array(z.string()),
  hobbies: z.array(
    z.object({
      name: z.string().min(1),
      icon: z.string().optional(),
      description: z.string().optional(),
    }),
  ),
  personality: z.array(z.string()),
  coreValues: z.array(z.string()),
  funFacts: z.array(z.string()),
  youtubeVideoUrl: z.string().nullable().default(null),
});

export const homepageItemExportSchema = z.object({
  sectionKey: z.enum(["philosophy", "why_work_with_me", "current_learning"]),
  slug: z.string().min(1),
  numberLabel: z.string().nullable(),
  title: z.string().min(1),
  description: z.string().min(1),
  iconName: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
});

export const problemSolvingExportSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  handle: z.string().min(1),
  profileUrl: z.string().min(1),
  category: z.string().min(1),
  description: z.string().min(1),
  badge: z.string().min(1),
  iconName: z.string().min(1),
  accentColor: z.string().min(1),
  active: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});

export const resumeExportSchema = z.object({
  fileUrl: z.string().min(1),
  filePublicId: z.string().nullable(),
  fileFormat: z.enum(["pdf"]),
  fileSize: z.string().nullable(),
  lastUpdated: z.string().min(1),
  available: z.boolean(),
  versions: z.array(
    z.object({
      label: z.string().min(1),
      locale: z.string().min(1),
      url: z.string().min(1),
      size: z.string().optional(),
    }),
  ),
  highlights: z.array(z.string()),
});

export const mediaAssetRecordSchema = z.object({
  publicId: z.string().min(1),
  secureUrl: z.string().min(1),
  resourceType: z.enum(["image", "raw", "video"]),
  format: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  bytes: z.number().int().nullable(),
  alt: z.string(),
  folder: z.string().min(1),
  entityType: z.enum(["project", "profile", "resume"]).nullable(),
  entitySlug: z.string().nullable(),
  originalPath: z.string().nullable(),
});

export const mediaAssetTombstoneSchema = z.object({
  publicId: z.string().min(1),
  secureUrl: z
    .string()
    .url()
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && url.hostname === "res.cloudinary.com";
    }),
  deletedAt: z.string().datetime(),
});

export const portfolioExportSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string().optional(),
  profile: profileExportSchema,
  socialLinks: z.array(socialLinkExportSchema),
  projects: z.array(projectExportSchema),
  skillCategories: z.array(skillCategoryExportSchema),
  educations: z.array(educationExportSchema),
  experiences: z.array(experienceExportSchema),
  about: aboutExportSchema,
  homepageItems: z.array(homepageItemExportSchema),
  problemSolvingPlatforms: z.array(problemSolvingExportSchema),
  resume: resumeExportSchema,
  mediaAssets: z.array(mediaAssetRecordSchema).optional().default([]),
  mediaAssetTombstones: z.array(mediaAssetTombstoneSchema).optional().default([]),
});

export type TPortfolioExportPayload = z.infer<typeof portfolioExportSchema>;

export function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const DEFAULT_HERO_TECH_BADGES = [
  { label: "React · Next.js", short: "Re" },
  { label: "TypeScript", short: "TS" },
  { label: "Node · Express", short: "Nd" },
  { label: "MongoDB", short: "Db" },
];

export function getLegacyPortfolioSnapshot(): TPortfolioExportPayload {
  return {
    version: 1,
    profile: {
      brandName: BRAND.name,
      brandShortName: BRAND.shortName,
      brandInitial: BRAND.initial,
      brandTagline: BRAND.tagline,
      heroName: hero.name,
      professionalTitle: hero.professionalTitle,
      shortIntroduction: hero.shortIntroduction,
      professionalSummary: hero.professionalSummary ?? "",
      status: hero.status,
      availability: hero.availability,
      statusBadgeText: "Available for new projects & roles",
      professionalPhoto: hero.professionalPhoto
        ? {
            src: hero.professionalPhoto.src,
            alt: hero.professionalPhoto.alt,
            width: hero.professionalPhoto.width,
            height: hero.professionalPhoto.height,
          }
        : null,
      ctaButtons: hero.ctaButtons.map((btn) => ({ ...btn })),
      heroTechBadges: DEFAULT_HERO_TECH_BADGES.map((b) => ({ ...b })),
      contactEmail: contact.email,
      contactLocation: contact.location ?? "",
      contactResponseTime: contact.responseTime ?? "",
      contactFormEnabled: contact.contactForm.enabled,
      problemSolvingLabel: problemSolvingData.label,
      problemSolvingTitle: problemSolvingData.title,
      problemSolvingSubtitle: problemSolvingData.subtitle,
      siteName: SITE.name,
      siteDescription: SITE.description,
      siteUrl: SITE.url,
      siteLocale: SITE.locale,
      seoTitle: SEO.title,
      seoDescription: SEO.description,
      seoKeywords: [...SEO.keywords],
      ogTitle: SEO.openGraph.title,
      ogDescription: SEO.openGraph.description,
      ogImageUrl: null,
      ogType: SEO.openGraph.type,
      ogLocale: SEO.openGraph.locale ?? "en_US",
      twitterCard: SEO.twitter.card,
      robotsIndex: SEO.robots.index,
      robotsFollow: SEO.robots.follow,
      robotsSitemap: SEO.robots.sitemap,
      footerCopyright: FOOTER.copyright,
      footerShowSocialLinks: FOOTER.showSocialLinks,
      footerShowNavigation: FOOTER.showNavigation,
      footerStatusLabel: "Building & Exploring",
    },
    socialLinks: SOCIAL_LINKS.map((link, idx) => ({
      platform: link.platform,
      url: link.url,
      icon: link.icon,
      label: link.label,
      active: link.active ?? true,
      sortOrder: idx + 1,
    })),
    projects: projects.map((project, idx) => ({
      slug: project.slug,
      title: project.title,
      shortDescription: project.shortDescription,
      fullDescription: project.fullDescription ?? "",
      category: project.category,
      status: project.status,
      role: project.role ?? null,
      featured: Boolean(project.featured),
      published: true,
      sortOrder: project.order ?? idx + 1,
      techStack: [...project.techStack],
      features: [...(project.features ?? [])],
      challenges: [...(project.challenges ?? [])],
      solutions: [...(project.solutions ?? [])],
      lessonsLearned: [...(project.lessonsLearned ?? [])],
      futureImprovements: [...(project.futureImprovements ?? [])],
      links: { ...(project.links ?? {}) },
      timelineStart: project.timeline?.start ?? null,
      timelineEnd: project.timeline?.end ?? null,
      thumbnail: project.thumbnail ? { ...project.thumbnail } : null,
      heroImage: project.heroImage ? { ...project.heroImage } : null,
      gallery: (project.gallery ?? []).map((g) => ({ ...g })),
    })),
    skillCategories: skillCategories.map((cat, catIdx) => ({
      slug: toSlug(cat.categoryName),
      name: cat.categoryName,
      icon: cat.categoryIcon ?? null,
      sortOrder: catIdx + 1,
      skills: cat.skills.map((skill, skillIdx) => ({
        name: skill.name,
        icon: skill.icon ?? null,
        proficiency: skill.proficiency ?? null,
        yearsOfExperience: skill.yearsOfExperience ?? null,
        sortOrder: skillIdx + 1,
      })),
    })),
    educations: education.map((edu, idx) => ({
      slug: `${toSlug(edu.institution)}-${toSlug(edu.degree)}`,
      institution: edu.institution,
      degree: edu.degree,
      startDate: edu.duration.start,
      endDate: edu.duration.end,
      cgpa: edu.cgpa ?? null,
      achievements: [...(edu.achievements ?? [])],
      relevantCoursework: [...(edu.relevantCoursework ?? [])],
      logo: edu.logo ? { ...edu.logo } : null,
      sortOrder: idx + 1,
    })),
    experiences: experiences.map((exp, idx) => ({
      slug: `${toSlug(exp.company)}-${toSlug(exp.role)}-${idx + 1}`,
      company: exp.company,
      role: exp.role,
      location: exp.location ?? null,
      employmentType: exp.type,
      startDate: exp.duration.start,
      endDate: exp.duration.end,
      description: exp.description ?? null,
      technologies: [...(exp.technologies ?? [])],
      responsibilities: [...exp.responsibilities],
      achievements: [...(exp.achievements ?? [])],
      companyUrl: exp.companyUrl ?? null,
      companyLogo: exp.companyLogo ? { ...exp.companyLogo } : null,
      sortOrder: idx + 1,
    })),
    about: {
      biography: [...about.biography],
      programmingJourney: [...(about.programmingJourney ?? [])],
      careerGoals: [...(about.careerGoals ?? [])],
      interests: [...(about.interests ?? [])],
      hobbies: (about.hobbies ?? []).map((h) => ({ ...h })),
      personality: [...(about.personality ?? [])],
      coreValues: [...(about.coreValues ?? [])],
      funFacts: [...(about.funFacts ?? [])],
      youtubeVideoUrl: about.youtubeVideoUrl ?? null,
    },
    homepageItems: [
      ...HOMEPAGE.developmentPhilosophy.map((item, idx) => ({
        sectionKey: "philosophy" as const,
        slug: toSlug(item.title),
        numberLabel: item.number,
        title: item.title,
        description: item.description,
        iconName: null,
        sortOrder: idx + 1,
      })),
      ...HOMEPAGE.whyWorkWithMe.map((item, idx) => ({
        sectionKey: "why_work_with_me" as const,
        slug: toSlug(item.title),
        numberLabel: null,
        title: item.title,
        description: item.description,
        iconName: ["Code2", "Sparkles", "Rocket", "Lightbulb"][idx] ?? "Lightbulb",
        sortOrder: idx + 1,
      })),
      ...HOMEPAGE.currentLearning.map((item, idx) => ({
        sectionKey: "current_learning" as const,
        slug: toSlug(item.title),
        numberLabel: null,
        title: item.title,
        description: item.description,
        iconName: ["Brain", "Database", "Globe", "BookOpen"][idx] ?? "BookOpen",
        sortOrder: idx + 1,
      })),
    ],
    problemSolvingPlatforms: problemSolvingData.platforms.map((platform, idx) => ({
      slug: toSlug(platform.name),
      name: platform.name,
      handle: platform.handle,
      profileUrl: platform.profileUrl,
      category: platform.category,
      description: platform.description,
      badge: platform.badge,
      iconName: platform.iconName,
      accentColor: platform.accentColor,
      active: true,
      sortOrder: idx + 1,
    })),
    resume: {
      fileUrl: resume.file.url,
      filePublicId: null,
      fileFormat: resume.file.format,
      fileSize: resume.file.size ?? null,
      lastUpdated: resume.lastUpdated,
      available: resume.available,
      versions: (resume.versions ?? []).map((v) => ({ ...v })),
      highlights: [...(resume.highlights ?? [])],
    },
    mediaAssets: [],
    mediaAssetTombstones: [],
  };
}
