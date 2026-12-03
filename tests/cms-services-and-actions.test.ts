import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminApiSession: vi.fn(),
  getDb: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
  revalidatePath: mocks.revalidatePath,
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/auth/session", () => ({
  requireAdminApiSession: mocks.requireAdminApiSession,
}));

vi.mock("@/db", () => ({
  getDb: mocks.getDb,
  isDatabaseConfigured: () => true,
}));

import { PORTFOLIO_CACHE_TAGS } from "@/db/queries";
import {
  createEducationAction,
  createExperienceAction,
  createProjectAction,
  createSkillAction,
  createSkillCategoryAction,
  deleteEducationAction,
  deleteExperienceAction,
  deleteProjectAction,
  deleteSkillAction,
  deleteSkillCategoryAction,
  reorderEducationsAction,
  reorderExperiencesAction,
  reorderSkillCategoriesAction,
  reorderSkillsInCategoryAction,
  toggleProjectFeaturedAction,
  toggleProjectPublishedAction,
  updateEducationAction,
  updateExperienceAction,
  updateProjectAction,
  updateSkillAction,
  updateSkillCategoryAction,
} from "@/lib/cms/actions";
import {
  invalidateEducationCache,
  invalidateExperienceCache,
  invalidateProjectsCache,
  invalidateSkillsCache,
} from "@/lib/cms/cache";
import { CmsError, toSafeCmsActionError } from "@/lib/cms/errors";
import {
  educationInputSchema,
  experienceInputSchema,
  isSafeUrlOrPath,
  normalizeSlug,
  projectInputSchema,
  reorderIdsSchema,
  skillCategoryInputSchema,
  skillInputSchema,
} from "@/lib/cms/validators";

beforeEach(() => {
  mocks.requireAdminApiSession.mockReset();
  mocks.getDb.mockReset();
  mocks.revalidateTag.mockReset();
  mocks.revalidatePath.mockReset();
});

describe("CMS validators & sanitization helpers", () => {
  it("normalizes slugs cleanly across special characters and ampersands", () => {
    expect(normalizeSlug("RentNest — Full-Stack App!")).toBe("rentnest-full-stack-app");
    expect(normalizeSlug("CS & Engineering")).toBe("cs-and-engineering");
    expect(normalizeSlug("---Hello   World---")).toBe("hello-world");
  });

  it("blocks unsafe URL protocols while allowing https, http, and relative paths", () => {
    expect(isSafeUrlOrPath("https://example.com/demo")).toBe(true);
    expect(isSafeUrlOrPath("http://localhost:3000")).toBe(true);
    expect(isSafeUrlOrPath("/images/projects/cover.png")).toBe(true);
    expect(isSafeUrlOrPath("")).toBe(true);

    expect(isSafeUrlOrPath("javascript:alert(1)")).toBe(false);
    expect(isSafeUrlOrPath("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeUrlOrPath("//evil.example.com/payload")).toBe(false);
  });

  it("validates project payloads and rejects unsafe thumbnail or demo URLs", () => {
    const valid = projectInputSchema.safeParse({
      title: "Portfolio CMS",
      slug: "portfolio-cms",
      shortDescription: "Dynamic database-backed portfolio system built with Next.js.",
      category: "Full-Stack",
      status: "completed",
      techStack: ["Next.js", "PostgreSQL"],
      links: {
        liveDemo: "https://example.com",
        github: "https://github.com/user/repo",
      },
      thumbnail: {
        src: "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg",
        alt: "Cover",
        width: 1200,
        height: 675,
        publicId: "portfolio/sample",
      },
    });
    expect(valid.success).toBe(true);

    const invalidUrl = projectInputSchema.safeParse({
      title: "Unsafe App",
      slug: "unsafe-app",
      shortDescription: "Has an unsafe javascript URI in links.",
      category: "Web",
      links: {
        liveDemo: "javascript:alert(1)",
      },
    });
    expect(invalidUrl.success).toBe(false);
  });

  it("validates skill category, skill, education, experience, and reorder schemas", () => {
    expect(
      skillCategoryInputSchema.safeParse({ name: "Backend", sortOrder: 2 }).success,
    ).toBe(true);
    expect(
      skillInputSchema.safeParse({
        categoryId: 1,
        name: "PostgreSQL",
        proficiency: 88,
        yearsOfExperience: 2,
      }).success,
    ).toBe(true);
    expect(
      skillInputSchema.safeParse({
        categoryId: 1,
        name: "Bad Skill",
        proficiency: 120,
      }).success,
    ).toBe(false);

    expect(
      educationInputSchema.safeParse({
        institution: "BAUST",
        degree: "B.Sc. in CSE",
        startDate: "2023",
        endDate: "Present",
        cgpa: "3.90 / 4.00",
      }).success,
    ).toBe(true);

    expect(
      experienceInputSchema.safeParse({
        company: "Acme Corp",
        role: "Software Engineer",
        employmentType: "internship",
        startDate: "Jan 2025",
        endDate: "present",
      }).success,
    ).toBe(true);

    expect(reorderIdsSchema.safeParse([3, 1, 2]).success).toBe(true);
    expect(reorderIdsSchema.safeParse([1, 1]).success).toBe(false);
    expect(reorderIdsSchema.safeParse([]).success).toBe(false);
  });
});

describe("CMS error serialization", () => {
  it("maps CmsError, unique violation (23505), FK restrict (23503), and unknown errors safely", () => {
    const custom = toSafeCmsActionError(
      new CmsError("SLUG_CONFLICT", "Slug taken", 409, { slug: ["Taken"] }),
    );
    expect(custom).toEqual({
      ok: false,
      code: "SLUG_CONFLICT",
      message: "Slug taken",
      fieldErrors: { slug: ["Taken"] },
    });

    const uniqueErr = toSafeCmsActionError({ cause: { code: "23505" } });
    expect(uniqueErr).toMatchObject({ ok: false, code: "CONFLICT" });

    const fkErr = toSafeCmsActionError({ code: "23503" });
    expect(fkErr).toMatchObject({ ok: false, code: "CONSTRAINT_VIOLATION" });

    const internal = toSafeCmsActionError(
      new Error("postgres://secret:password@host/db detail leak"),
    );
    expect(internal).toEqual({
      ok: false,
      code: "INTERNAL_ERROR",
      message: "Unable to complete operation. Please try again.",
    });
  });
});

describe("Targeted Next.js cache invalidation helpers", () => {
  it("invalidates only project tags and affected project paths", () => {
    invalidateProjectsCache(["old-slug", "new-slug", "new-slug"]);

    expect(mocks.revalidateTag).toHaveBeenCalledTimes(1);
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.projects);
    expect(mocks.revalidateTag).not.toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.all);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/projects");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/projects/old-slug");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/projects/new-slug");
  });

  it("invalidates domain-specific tags for skills, education, and experience", () => {
    invalidateSkillsCache();
    expect(mocks.revalidateTag).toHaveBeenLastCalledWith(PORTFOLIO_CACHE_TAGS.skills);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/skills");

    invalidateEducationCache();
    expect(mocks.revalidateTag).toHaveBeenLastCalledWith(PORTFOLIO_CACHE_TAGS.education);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/education");

    invalidateExperienceCache();
    expect(mocks.revalidateTag).toHaveBeenLastCalledWith(PORTFOLIO_CACHE_TAGS.experience);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/experience");
  });
});

describe("Server Actions authorization fail-closed enforcement", () => {
  const sampleProjectInput = {
    title: "Valid Project",
    slug: "valid-project",
    shortDescription: "At least ten chars long description.",
    category: "Web",
  };

  it("rejects every CMS Server Action with UNAUTHORIZED when unauthenticated without hitting DB", async () => {
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });

    const results = await Promise.all([
      createProjectAction(sampleProjectInput),
      updateProjectAction(1, sampleProjectInput),
      toggleProjectPublishedAction(1, false),
      toggleProjectFeaturedAction(1, true),
      deleteProjectAction(1),
      createSkillCategoryAction({ name: "Frontend" }),
      updateSkillCategoryAction(1, { name: "Frontend" }),
      deleteSkillCategoryAction(1),
      reorderSkillCategoriesAction([1, 2]),
      createSkillAction({ categoryId: 1, name: "React" }),
      updateSkillAction(1, { categoryId: 1, name: "React" }),
      deleteSkillAction(1),
      reorderSkillsInCategoryAction(1, [1, 2]),
      createEducationAction({
        institution: "BAUST",
        degree: "BSc CSE",
        startDate: "2023",
        endDate: "Present",
      }),
      updateEducationAction(1, {
        institution: "BAUST",
        degree: "BSc CSE",
        startDate: "2023",
        endDate: "Present",
      }),
      deleteEducationAction(1),
      reorderEducationsAction([1]),
      createExperienceAction({
        company: "Acme",
        role: "Engineer",
        startDate: "2025",
        endDate: "present",
      }),
      updateExperienceAction(1, {
        company: "Acme",
        role: "Engineer",
        startDate: "2025",
        endDate: "present",
      }),
      deleteExperienceAction(1),
      reorderExperiencesAction([1]),
    ]);

    for (const res of results) {
      expect(res).toEqual({
        ok: false,
        code: "UNAUTHORIZED",
        message: "Authentication required.",
      });
    }
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });

  it("rejects non-admin roles with FORBIDDEN", async () => {
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Insufficient permissions.",
    });

    const res = await deleteProjectAction(99);
    expect(res).toEqual({
      ok: false,
      code: "FORBIDDEN",
      message: "Insufficient permissions.",
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("returns structured VALIDATION_ERROR on invalid input without invalidating cache", async () => {
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: true,
      admin: {
        id: 1,
        email: "owner@example.com",
        username: "owner",
        displayName: "Owner",
        role: "owner",
      },
    });
    mocks.getDb.mockReturnValue({});

    const res = await createProjectAction({
      title: "X",
      slug: "INVALID SLUG!",
      shortDescription: "short",
      category: "",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("VALIDATION_ERROR");
      expect(res.fieldErrors).toBeDefined();
    }
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });
});
