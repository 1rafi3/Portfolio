import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import type { IHobby } from "@/types/about";
import type { Availability, ICTAButton, Status } from "@/types/hero";
import type { IProjectLinks, ProjectStatus } from "@/types/project";
import type { IResumeVersion } from "@/types/resume";
import type { EmploymentType } from "@/types/experience";

export interface IMediaAssetJson {
  src: string;
  alt: string;
  width: number;
  height: number;
  publicId?: string;
}

export interface IHeroTechBadgeJson {
  label: string;
  short: string;
}

export type HomepageSectionKey = "philosophy" | "why_work_with_me" | "current_learning";
export type ContactMessageStatus = "unread" | "read" | "replied" | "archived" | "spam";
export type MediaEntityType = "project" | "profile" | "resume";
export type MediaResourceType = "image" | "raw" | "video";
export type AdminRole = "owner" | "admin" | "editor";

export const profileSettings = pgTable("profile_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().default("default").unique(),
  brandName: text("brand_name").notNull(),
  brandShortName: text("brand_short_name").notNull(),
  brandInitial: text("brand_initial").notNull(),
  brandTagline: text("brand_tagline").notNull(),
  heroName: text("hero_name").notNull(),
  professionalTitle: text("professional_title").notNull(),
  shortIntroduction: text("short_introduction").notNull(),
  professionalSummary: text("professional_summary").notNull().default(""),
  status: text("status").$type<Status>().notNull().default("open"),
  availability: text("availability").$type<Availability>().notNull().default("immediate"),
  statusBadgeText: text("status_badge_text").notNull().default("Available for new projects & roles"),
  professionalPhoto: jsonb("professional_photo").$type<IMediaAssetJson | null>(),
  ctaButtons: jsonb("cta_buttons").$type<ICTAButton[]>().notNull().default([]),
  heroTechBadges: jsonb("hero_tech_badges").$type<IHeroTechBadgeJson[]>().notNull().default([]),
  contactEmail: text("contact_email").notNull(),
  contactLocation: text("contact_location").notNull().default(""),
  contactResponseTime: text("contact_response_time").notNull().default(""),
  contactFormEnabled: boolean("contact_form_enabled").notNull().default(true),
  problemSolvingLabel: text("problem_solving_label").notNull().default("Problem Solving"),
  problemSolvingTitle: text("problem_solving_title").notNull().default("Competitive Programming & Problem Solving"),
  problemSolvingSubtitle: text("problem_solving_subtitle").notNull().default(""),
  siteName: text("site_name").notNull(),
  siteDescription: text("site_description").notNull(),
  siteUrl: text("site_url").notNull(),
  siteLocale: text("site_locale").notNull().default("en-US"),
  seoTitle: text("seo_title").notNull(),
  seoDescription: text("seo_description").notNull(),
  seoKeywords: jsonb("seo_keywords").$type<string[]>().notNull().default([]),
  ogTitle: text("og_title").notNull(),
  ogDescription: text("og_description").notNull(),
  ogImageUrl: text("og_image_url"),
  ogType: text("og_type").$type<"website" | "article" | "profile">().notNull().default("website"),
  ogLocale: text("og_locale").notNull().default("en_US"),
  twitterCard: text("twitter_card").$type<"summary" | "summary_large_image">().notNull().default("summary_large_image"),
  robotsIndex: boolean("robots_index").notNull().default(true),
  robotsFollow: boolean("robots_follow").notNull().default(true),
  robotsSitemap: boolean("robots_sitemap").notNull().default(true),
  footerCopyright: text("footer_copyright").notNull(),
  footerShowSocialLinks: boolean("footer_show_social_links").notNull().default(true),
  footerShowNavigation: boolean("footer_show_navigation").notNull().default(true),
  footerStatusLabel: text("footer_status_label").notNull().default("Building & Exploring"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const socialLinks = pgTable(
  "social_links",
  {
    id: serial("id").primaryKey(),
    platform: text("platform").notNull().unique(),
    url: text("url").notNull(),
    icon: text("icon").notNull(),
    label: text("label").notNull(),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("social_links_sort_idx").on(t.sortOrder)],
);

export const projects = pgTable(
  "projects",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    shortDescription: text("short_description").notNull(),
    fullDescription: text("full_description").notNull().default(""),
    category: text("category").notNull(),
    status: text("status").$type<ProjectStatus>().notNull().default("completed"),
    role: text("role"),
    featured: boolean("featured").notNull().default(false),
    published: boolean("published").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    techStack: jsonb("tech_stack").$type<string[]>().notNull().default([]),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    challenges: jsonb("challenges").$type<string[]>().notNull().default([]),
    solutions: jsonb("solutions").$type<string[]>().notNull().default([]),
    lessonsLearned: jsonb("lessons_learned").$type<string[]>().notNull().default([]),
    futureImprovements: jsonb("future_improvements").$type<string[]>().notNull().default([]),
    links: jsonb("links").$type<IProjectLinks>().notNull().default({}),
    timelineStart: text("timeline_start"),
    timelineEnd: text("timeline_end"),
    thumbnail: jsonb("thumbnail").$type<IMediaAssetJson | null>(),
    heroImage: jsonb("hero_image").$type<IMediaAssetJson | null>(),
    gallery: jsonb("gallery").$type<IMediaAssetJson[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("projects_published_featured_sort_idx").on(t.published, t.featured, t.sortOrder)],
);

export const skillCategories = pgTable(
  "skill_categories",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull().unique(),
    icon: text("icon"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("skill_categories_sort_idx").on(t.sortOrder)],
);

export const skills = pgTable(
  "skills",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => skillCategories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    icon: text("icon"),
    proficiency: integer("proficiency"),
    yearsOfExperience: integer("years_of_experience"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("skills_category_name_uidx").on(t.categoryId, t.name),
    index("skills_category_sort_idx").on(t.categoryId, t.sortOrder),
  ],
);

export const educations = pgTable(
  "educations",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    institution: text("institution").notNull(),
    degree: text("degree").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    cgpa: text("cgpa"),
    achievements: jsonb("achievements").$type<string[]>().notNull().default([]),
    relevantCoursework: jsonb("relevant_coursework").$type<string[]>().notNull().default([]),
    logo: jsonb("logo").$type<IMediaAssetJson | null>(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("educations_sort_idx").on(t.sortOrder)],
);

export const experiences = pgTable(
  "experiences",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    company: text("company").notNull(),
    role: text("role").notNull(),
    location: text("location"),
    employmentType: text("employment_type").$type<EmploymentType>().notNull().default("full-time"),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    description: text("description"),
    technologies: jsonb("technologies").$type<string[]>().notNull().default([]),
    responsibilities: jsonb("responsibilities").$type<string[]>().notNull().default([]),
    achievements: jsonb("achievements").$type<string[]>().notNull().default([]),
    companyUrl: text("company_url"),
    companyLogo: jsonb("company_logo").$type<IMediaAssetJson | null>(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("experiences_sort_idx").on(t.sortOrder)],
);

export const aboutContent = pgTable("about_content", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().default("default").unique(),
  biography: jsonb("biography").$type<string[]>().notNull().default([]),
  programmingJourney: jsonb("programming_journey").$type<string[]>().notNull().default([]),
  careerGoals: jsonb("career_goals").$type<string[]>().notNull().default([]),
  interests: jsonb("interests").$type<string[]>().notNull().default([]),
  hobbies: jsonb("hobbies").$type<IHobby[]>().notNull().default([]),
  personality: jsonb("personality").$type<string[]>().notNull().default([]),
  coreValues: jsonb("core_values").$type<string[]>().notNull().default([]),
  funFacts: jsonb("fun_facts").$type<string[]>().notNull().default([]),
  youtubeVideoUrl: text("youtube_video_url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const homepageItems = pgTable(
  "homepage_items",
  {
    id: serial("id").primaryKey(),
    sectionKey: text("section_key").$type<HomepageSectionKey>().notNull(),
    slug: text("slug").notNull(),
    numberLabel: text("number_label"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    iconName: text("icon_name"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("homepage_items_section_slug_uidx").on(t.sectionKey, t.slug),
    index("homepage_items_section_sort_idx").on(t.sectionKey, t.sortOrder),
  ],
);

export const problemSolvingPlatforms = pgTable(
  "problem_solving_platforms",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    handle: text("handle").notNull(),
    profileUrl: text("profile_url").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    badge: text("badge").notNull(),
    iconName: text("icon_name").notNull(),
    accentColor: text("accent_color").notNull(),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("problem_solving_active_sort_idx").on(t.active, t.sortOrder)],
);

export const resumeDocuments = pgTable("resume_documents", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().default("default").unique(),
  fileUrl: text("file_url").notNull(),
  filePublicId: text("file_public_id"),
  fileFormat: text("file_format").$type<"pdf">().notNull().default("pdf"),
  fileSize: text("file_size"),
  lastUpdated: text("last_updated").notNull(),
  available: boolean("available").notNull().default(true),
  versions: jsonb("versions").$type<IResumeVersion[]>().notNull().default([]),
  highlights: jsonb("highlights").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id").notNull().unique(),
    secureUrl: text("secure_url").notNull(),
    resourceType: text("resource_type").$type<MediaResourceType>().notNull().default("image"),
    format: text("format"),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes"),
    alt: text("alt").notNull().default(""),
    folder: text("folder").notNull().default("portfolio"),
    isDeleting: boolean("is_deleting").notNull().default(false),
    entityType: text("entity_type").$type<MediaEntityType>(),
    entitySlug: text("entity_slug"),
    originalPath: text("original_path"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("media_assets_entity_idx").on(t.entityType, t.entitySlug)],
);

export const mediaAssetTombstones = pgTable("media_asset_tombstones", {
  publicId: text("public_id").primaryKey(),
  secureUrl: text("secure_url").notNull().unique(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }).defaultNow().notNull(),
});

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status").$type<ContactMessageStatus>().notNull().default("unread"),
    ipHash: text("ip_hash").notNull(),
    contentHash: text("content_hash").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("contact_messages_created_at_idx").on(t.createdAt),
    index("contact_messages_ip_created_idx").on(t.ipHash, t.createdAt),
    index("contact_messages_content_created_idx").on(t.contentHash, t.createdAt),
  ],
);

export const contactRateLimits = pgTable(
  "contact_rate_limits",
  {
    ipHash: text("ip_hash").primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    attemptCount: integer("attempt_count").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("contact_rate_limits_window_start_idx").on(t.windowStart)],
);

export const contactDuplicateLimits = pgTable(
  "contact_duplicate_limits",
  {
    duplicateHash: text("duplicate_hash").primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  },
  (t) => [index("contact_duplicate_limits_window_start_idx").on(t.windowStart)],
);

export const adminUsers = pgTable(
  "admin_users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull().unique(),
    username: text("username").notNull().unique(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<AdminRole>().notNull().default("owner"),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("admin_users_active_role_idx").on(t.isActive, t.role)],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: text("id").primaryKey(),
    adminUserId: integer("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastRotatedAt: timestamp("last_rotated_at", { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ipHash: text("ip_hash").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("admin_sessions_user_idx").on(t.adminUserId),
    index("admin_sessions_expires_idx").on(t.expiresAt),
  ],
);

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    bucketKey: text("bucket_key").primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    attemptCount: integer("attempt_count").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("auth_rate_limits_window_start_idx").on(t.windowStart)],
);
