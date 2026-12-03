import { z } from "zod";

import { normalizeYouTubeVideoUrl } from "@/lib/youtube";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isSafeUrlOrPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(500, "URL must be at most 500 characters")
  .refine(isSafeUrlOrPath, "URL must start with https://, http://, or /")
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const mediaAssetInputSchema = z.object({
  src: z
    .string()
    .trim()
    .min(1, "Image source URL or path is required")
    .max(500, "Image source must be at most 500 characters")
    .refine(isSafeUrlOrPath, "Image source must start with https://, http://, or /"),
  alt: z.string().trim().max(240, "Alt text must be at most 240 characters").default(""),
  width: z.coerce.number().int().min(0).max(10_000).default(1200),
  height: z.coerce.number().int().min(0).max(10_000).default(675),
  publicId: z
    .string()
    .trim()
    .max(255)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

const stringListSchema = (maxItems: number, maxItemLen: number) =>
  z
    .array(z.string().trim().min(1).max(maxItemLen))
    .max(maxItems)
    .default([]);

export const projectStatusSchema = z.enum([
  "completed",
  "in-progress",
  "maintained",
  "archived",
  "open-source",
]);

export const projectLinksInputSchema = z.object({
  liveDemo: optionalSafeUrlSchema,
  github: optionalSafeUrlSchema,
  caseStudy: optionalSafeUrlSchema,
  docs: optionalSafeUrlSchema,
});

export const projectInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Project title must be at least 2 characters")
    .max(120, "Project title must be at most 120 characters"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters")
    .max(100, "Slug must be at most 100 characters")
    .regex(SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens"),
  shortDescription: z
    .string()
    .trim()
    .min(10, "Short description must be at least 10 characters")
    .max(400, "Short description must be at most 400 characters"),
  fullDescription: z
    .string()
    .trim()
    .max(15_000, "Full description must be at most 15,000 characters")
    .default(""),
  category: z
    .string()
    .trim()
    .min(2, "Category must be at least 2 characters")
    .max(60, "Category must be at most 60 characters"),
  status: projectStatusSchema.default("completed"),
  role: z
    .string()
    .trim()
    .max(100, "Role must be at most 100 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  techStack: stringListSchema(30, 60),
  features: stringListSchema(30, 500),
  challenges: stringListSchema(30, 500),
  solutions: stringListSchema(30, 500),
  lessonsLearned: stringListSchema(30, 500),
  futureImprovements: stringListSchema(30, 500),
  links: projectLinksInputSchema.default({
    liveDemo: undefined,
    github: undefined,
    caseStudy: undefined,
    docs: undefined,
  }),
  timelineStart: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  timelineEnd: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  thumbnail: mediaAssetInputSchema.nullable().optional().default(null),
  heroImage: mediaAssetInputSchema.nullable().optional().default(null),
  gallery: z.array(mediaAssetInputSchema).max(12).default([]),
});

export const skillCategoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required")
    .max(80, "Category name must be at most 80 characters"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Category slug is required")
    .max(80, "Category slug must be at most 80 characters")
    .regex(SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens")
    .optional(),
  icon: z
    .string()
    .trim()
    .max(60, "Icon identifier must be at most 60 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const skillInputSchema = z.object({
  categoryId: z.coerce.number().int().positive("A valid category is required"),
  name: z
    .string()
    .trim()
    .min(1, "Skill name is required")
    .max(80, "Skill name must be at most 80 characters"),
  icon: z
    .string()
    .trim()
    .max(60, "Icon name must be at most 60 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  proficiency: z
    .union([z.coerce.number().int().min(0).max(100), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  yearsOfExperience: z
    .union([z.coerce.number().int().min(0).max(50), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const educationInputSchema = z.object({
  institution: z
    .string()
    .trim()
    .min(2, "Institution name must be at least 2 characters")
    .max(140, "Institution name must be at most 140 characters"),
  degree: z
    .string()
    .trim()
    .min(2, "Degree title must be at least 2 characters")
    .max(140, "Degree title must be at most 140 characters"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters")
    .max(140, "Slug must be at most 140 characters")
    .regex(SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens")
    .optional(),
  startDate: z
    .string()
    .trim()
    .min(1, "Start date is required")
    .max(40, "Start date must be at most 40 characters"),
  endDate: z
    .string()
    .trim()
    .min(1, "End date is required")
    .max(40, "End date must be at most 40 characters"),
  cgpa: z
    .string()
    .trim()
    .max(20, "CGPA must be at most 20 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  achievements: stringListSchema(25, 400),
  relevantCoursework: stringListSchema(40, 120),
  logo: mediaAssetInputSchema.nullable().optional().default(null),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const employmentTypeSchema = z.enum([
  "full-time",
  "part-time",
  "internship",
  "contract",
  "freelance",
]);

export const experienceInputSchema = z.object({
  company: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(140, "Company name must be at most 140 characters"),
  role: z
    .string()
    .trim()
    .min(2, "Role title must be at least 2 characters")
    .max(140, "Role title must be at most 140 characters"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters")
    .max(140, "Slug must be at most 140 characters")
    .regex(SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens")
    .optional(),
  location: z
    .string()
    .trim()
    .max(120, "Location must be at most 120 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  employmentType: employmentTypeSchema.default("full-time"),
  startDate: z
    .string()
    .trim()
    .min(1, "Start date is required")
    .max(40, "Start date must be at most 40 characters"),
  endDate: z
    .string()
    .trim()
    .min(1, "End date is required")
    .max(40, "End date must be at most 40 characters"),
  description: z
    .string()
    .trim()
    .max(5000, "Description must be at most 5000 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  technologies: stringListSchema(30, 60),
  responsibilities: stringListSchema(30, 500),
  achievements: stringListSchema(30, 500),
  companyUrl: optionalSafeUrlSchema.nullable().transform((v) => v ?? null),
  companyLogo: mediaAssetInputSchema.nullable().optional().default(null),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const reorderIdsSchema = z
  .array(z.coerce.number().int().positive())
  .min(1, "At least one item is required")
  .max(200)
  .refine((ids) => new Set(ids).size === ids.length, "Duplicate IDs in reorder list");

// ─── Phase 5 Validators ──────────────────────────────────────────────────────

const MAILTO_EMAIL_REGEX = /^mailto:[^\s@<>?#]+@[^\s@<>?#]+\.[^\s@<>?#]+$/i;

export function isSafeSocialUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().startsWith("mailto:")) {
    return MAILTO_EMAIL_REGEX.test(trimmed);
  }
  return isSafeUrlOrPath(trimmed);
}

const requiredSafeUrlSchema = z
  .string()
  .trim()
  .min(1, "URL is required")
  .max(500, "URL must be at most 500 characters")
  .refine(isSafeUrlOrPath, "URL must start with https://, http://, or /");

export const ctaButtonInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Button label is required")
    .max(60, "Button label must be at most 60 characters"),
  href: requiredSafeUrlSchema,
  variant: z.enum(["primary", "secondary", "outline"]),
  icon: z
    .string()
    .trim()
    .max(40, "Icon name must be at most 40 characters")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const heroTechBadgeInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Tech label is required")
    .max(50, "Tech label must be at most 50 characters"),
  short: z
    .string()
    .trim()
    .min(1, "Short label is required")
    .max(12, "Short label must be at most 12 characters"),
});

export const hobbyInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Hobby name is required")
    .max(80, "Hobby name must be at most 80 characters"),
  icon: z
    .string()
    .trim()
    .max(40, "Hobby icon must be at most 40 characters")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  description: z
    .string()
    .trim()
    .max(240, "Hobby description must be at most 240 characters")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const profileUpdateInputSchema = z.object({
  brandName: z
    .string()
    .trim()
    .min(2, "Full brand name must be at least 2 characters")
    .max(120, "Full brand name must be at most 120 characters"),
  brandShortName: z
    .string()
    .trim()
    .min(1, "Short brand name is required")
    .max(40, "Short brand name must be at most 40 characters"),
  brandInitial: z
    .string()
    .trim()
    .min(1, "Brand initial is required")
    .max(6, "Brand initial must be at most 6 characters"),
  brandTagline: z
    .string()
    .trim()
    .min(2, "Tagline is required")
    .max(300, "Tagline must be at most 300 characters"),
  heroName: z
    .string()
    .trim()
    .min(2, "Hero display name must be at least 2 characters")
    .max(120, "Hero display name must be at most 120 characters"),
  professionalTitle: z
    .string()
    .trim()
    .min(2, "Professional title is required")
    .max(120, "Professional title must be at most 120 characters"),
  shortIntroduction: z
    .string()
    .trim()
    .min(2, "Short introduction is required")
    .max(300, "Short introduction must be at most 300 characters"),
  professionalSummary: z
    .string()
    .trim()
    .max(1200, "Professional summary must be at most 1200 characters")
    .default(""),
  status: z.enum(["employed", "freelance", "open", "unavailable"]),
  availability: z.enum(["immediate", "two-weeks", "one-month", "not-available"]),
  statusBadgeText: z
    .string()
    .trim()
    .min(1, "Status badge text is required")
    .max(100, "Status badge text must be at most 100 characters"),
  professionalPhoto: mediaAssetInputSchema.nullable().optional().default(null),
  ctaButtons: z.array(ctaButtonInputSchema).max(6).default([]),
  heroTechBadges: z.array(heroTechBadgeInputSchema).max(16).default([]),
  contactEmail: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(160, "Contact email must be at most 160 characters"),
  contactLocation: z
    .string()
    .trim()
    .max(120, "Location must be at most 120 characters")
    .default(""),
  contactResponseTime: z
    .string()
    .trim()
    .max(120, "Response time must be at most 120 characters")
    .default(""),
  contactFormEnabled: z.boolean().default(true),
  footerCopyright: z
    .string()
    .trim()
    .min(1, "Footer copyright is required")
    .max(200, "Footer copyright must be at most 200 characters"),
  footerShowSocialLinks: z.boolean().default(true),
  footerShowNavigation: z.boolean().default(true),
  footerStatusLabel: z
    .string()
    .trim()
    .min(1, "Footer status label is required")
    .max(80, "Footer status label must be at most 80 characters"),
});

export const aboutUpdateInputSchema = z.object({
  biography: stringListSchema(15, 2000).refine(
    (items) => items.length >= 1,
    "At least one biography paragraph is required",
  ),
  programmingJourney: stringListSchema(20, 1000),
  careerGoals: stringListSchema(20, 500),
  interests: stringListSchema(30, 80),
  hobbies: z.array(hobbyInputSchema).max(20).default([]),
  personality: stringListSchema(20, 300),
  coreValues: stringListSchema(20, 300),
  funFacts: stringListSchema(20, 300),
  youtubeVideoUrl: z
    .string()
    .trim()
    .max(500, "YouTube URL must be at most 500 characters")
    .refine(
      (value) => value.length === 0 || normalizeYouTubeVideoUrl(value) !== null,
      "Enter a valid YouTube watch, youtu.be, or embed URL.",
    )
    .transform((value) => (value ? normalizeYouTubeVideoUrl(value) : null))
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

export const profileAboutInputSchema = z.object({
  profile: profileUpdateInputSchema,
  about: aboutUpdateInputSchema,
});

export const homepageSectionKeySchema = z.enum([
  "philosophy",
  "why_work_with_me",
  "current_learning",
]);

export const homepageItemInputSchema = z.object({
  sectionKey: homepageSectionKeySchema,
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters")
    .max(100, "Slug must be at most 100 characters")
    .regex(SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens")
    .optional(),
  numberLabel: z
    .string()
    .trim()
    .max(12, "Number label must be at most 12 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(120, "Title must be at most 120 characters"),
  description: z
    .string()
    .trim()
    .min(5, "Description must be at least 5 characters")
    .max(800, "Description must be at most 800 characters"),
  iconName: z
    .string()
    .trim()
    .max(40, "Icon name must be at most 40 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const socialLinkInputSchema = z.object({
  platform: z
    .string()
    .trim()
    .min(2, "Platform name must be at least 2 characters")
    .max(60, "Platform name must be at most 60 characters"),
  url: z
    .string()
    .trim()
    .min(1, "URL is required")
    .max(500, "URL must be at most 500 characters")
    .refine(
      isSafeSocialUrl,
      "URL must start with https://, http://, /, or be a valid mailto: address",
    ),
  icon: z
    .string()
    .trim()
    .min(1, "Icon identifier is required")
    .max(40, "Icon identifier must be at most 40 characters"),
  label: z
    .string()
    .trim()
    .min(2, "Accessible label is required")
    .max(140, "Accessible label must be at most 140 characters"),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const resumeVersionInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Version label is required")
    .max(80, "Version label must be at most 80 characters"),
  locale: z
    .string()
    .trim()
    .min(2, "Locale is required")
    .max(20, "Locale must be at most 20 characters"),
  url: requiredSafeUrlSchema,
  size: z
    .string()
    .trim()
    .max(30, "Size must be at most 30 characters")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const resumeUpdateInputSchema = z.object({
  fileUrl: requiredSafeUrlSchema,
  filePublicId: z
    .string()
    .trim()
    .max(255, "Public ID must be at most 255 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  fileSize: z
    .string()
    .trim()
    .max(30, "File size must be at most 30 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  lastUpdated: z
    .string()
    .trim()
    .min(1, "Last updated label is required")
    .max(40, "Last updated label must be at most 40 characters"),
  available: z.boolean().default(true),
  versions: z.array(resumeVersionInputSchema).max(12).default([]),
  highlights: stringListSchema(25, 300),
});

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
] as const;

export const ALLOWED_RAW_MIME_TYPES = ["application/pdf"] as const;

export const MAX_MEDIA_UPLOAD_BYTES = 3 * 1024 * 1024;

export const mediaEntityTypeSchema = z.enum(["project", "profile", "resume"]);
export const mediaResourceTypeSchema = z.enum(["image", "raw", "video"]);

const optionalEntitySlugSchema = z
  .union([
    z
      .string()
      .trim()
      .toLowerCase()
      .max(100)
      .regex(SLUG_REGEX, "Entity slug may only contain lowercase letters, numbers, and hyphens"),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

export const mediaUploadRequestSchema = z
  .object({
    fileName: z
      .string()
      .trim()
      .min(1, "Filename is required")
      .max(180, "Filename is too long"),
    mimeType: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "MIME type is required")
      .max(100),
    fileSizeBytes: z.coerce
      .number()
      .int()
      .min(1, "File cannot be empty")
      .max(MAX_MEDIA_UPLOAD_BYTES, "File exceeds the 3 MiB upload limit"),
    resourceType: z.enum(["image", "raw"]).default("image"),
    entityType: mediaEntityTypeSchema.nullable().optional().default(null),
    entitySlug: optionalEntitySlugSchema,
    publicIdHint: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .default(null),
    alt: z.string().trim().max(240).default(""),
  })
  .superRefine((val, ctx) => {
    const ext = val.fileName.split(".").pop()?.toLowerCase() ?? "";
    const supportedExtensions: Record<string, readonly string[]> = {
      "image/jpeg": ["jpg", "jpeg"],
      "image/jpg": ["jpg", "jpeg"],
      "image/png": ["png"],
      "image/webp": ["webp"],
      "image/avif": ["avif"],
      "image/gif": ["gif"],
      "application/pdf": ["pdf"],
    };

    if (val.resourceType === "image") {
      if (
        !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(val.mimeType)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["mimeType"],
          message: "Only JPEG, PNG, WebP, AVIF, and GIF image uploads are allowed.",
        });
      }
    } else {
      if (!(ALLOWED_RAW_MIME_TYPES as readonly string[]).includes(val.mimeType)) {
        ctx.addIssue({
          code: "custom",
          path: ["mimeType"],
          message: "Only PDF documents are allowed for document uploads.",
        });
      }
    }

    if (!(supportedExtensions[val.mimeType] ?? []).includes(ext)) {
      ctx.addIssue({
        code: "custom",
        path: ["fileName"],
        message: "Filename extension must match the selected file type.",
      });
    }
  });

export const mediaRegisterInputSchema = z.object({
  publicId: z
    .string()
    .trim()
    .min(1, "Public ID is required")
    .max(255, "Public ID must be at most 255 characters"),
  secureUrl: z
    .string()
    .trim()
    .min(1, "Secure URL is required")
    .max(600, "Secure URL is too long")
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "Media secure URL must be a valid https:// URL"),
  resourceType: z.enum(["image", "raw"]).default("image"),
  format: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
  width: z.coerce.number().int().min(0).max(20_000).nullable().optional().default(null),
  height: z.coerce.number().int().min(0).max(20_000).nullable().optional().default(null),
  bytes: z.coerce.number().int().min(0).max(50_000_000).nullable().optional().default(null),
  alt: z.string().trim().max(240, "Alt text must be at most 240 characters").default(""),
  folder: z.string().trim().max(160).default("portfolio"),
  entityType: mediaEntityTypeSchema.nullable().optional().default(null),
  entitySlug: optionalEntitySlugSchema,
  originalPath: z
    .string()
    .trim()
    .max(255)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const mediaMetadataUpdateSchema = z.object({
  alt: z.string().trim().max(240, "Alt text must be at most 240 characters").default(""),
  entityType: mediaEntityTypeSchema.nullable().optional().default(null),
  entitySlug: optionalEntitySlugSchema,
});

export type TProjectInput = z.infer<typeof projectInputSchema>;
export type TSkillCategoryInput = z.infer<typeof skillCategoryInputSchema>;
export type TSkillInput = z.infer<typeof skillInputSchema>;
export type TEducationInput = z.infer<typeof educationInputSchema>;
export type TExperienceInput = z.infer<typeof experienceInputSchema>;
