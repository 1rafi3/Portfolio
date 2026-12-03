import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { closeDb, getDb } from "@/db";
import {
  queryEducations,
  queryExperiences,
  queryProjectBySlug,
  queryPublishedProjects,
  queryPublishedProjectSlugs,
  querySkillCategories,
} from "@/db/repository";
import {
  educations,
  experiences,
  mediaAssets,
  projects,
  skillCategories,
  skills,
} from "@/db/schema";
import {
  createEducation,
  deleteEducation,
  listAdminEducations,
  reorderEducations,
  updateEducation,
} from "@/lib/cms/education-service";
import { CmsError, getPgErrorCode } from "@/lib/cms/errors";
import {
  createExperience,
  deleteExperience,
  listAdminExperiences,
  reorderExperiences,
  updateExperience,
} from "@/lib/cms/experience-service";
import {
  createProject,
  deleteProject,
  getAdminProjectById,
  listAdminProjects,
  setProjectFeatured,
  setProjectPublished,
  updateProject,
} from "@/lib/cms/projects-service";
import {
  createSkill,
  createSkillCategory,
  deleteSkill,
  deleteSkillCategory,
  listAdminSkillCategories,
  reorderSkillCategories,
  reorderSkillsInCategory,
  updateSkill,
  updateSkillCategory,
} from "@/lib/cms/skills-service";

const TEST_PROJECT_SLUG = "phase4-integration-project";
const TEST_PROJECT_RENAMED = "phase4-integration-project-renamed";
const TEST_MEDIA_PUBLIC_ID = "portfolio-phase4-integration/cover";
const TEST_CAT_SLUGS = ["phase4-cat-alpha", "phase4-cat-beta"];
const TEST_EDU_SLUGS = ["phase4-edu-one", "phase4-edu-two"];
const TEST_EXP_SLUGS = ["phase4-exp-one", "phase4-exp-two"];

async function cleanupTestRecords(): Promise<void> {
  const db = getDb();
  await db.delete(mediaAssets).where(eq(mediaAssets.publicId, TEST_MEDIA_PUBLIC_ID));
  await db
    .delete(projects)
    .where(inArray(projects.slug, [TEST_PROJECT_SLUG, TEST_PROJECT_RENAMED]));

  const testCats = await db
    .select({ id: skillCategories.id })
    .from(skillCategories)
    .where(inArray(skillCategories.slug, TEST_CAT_SLUGS));
  if (testCats.length > 0) {
    const catIds = testCats.map((c) => c.id);
    await db.delete(skills).where(inArray(skills.categoryId, catIds));
    await db.delete(skillCategories).where(inArray(skillCategories.id, catIds));
  }

  await db.delete(educations).where(inArray(educations.slug, TEST_EDU_SLUGS));
  await db.delete(experiences).where(inArray(experiences.slug, TEST_EXP_SLUGS));
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL must be set to run PostgreSQL integration tests.");
  }
  await cleanupTestRecords();
});

afterAll(async () => {
  if (process.env.DATABASE_URL?.trim()) {
    await cleanupTestRecords();
    await closeDb();
  }
});

describe("PostgreSQL Phase 4 CMS CRUD integration", () => {
  it("handles Projects CRUD, slug conflict, media_assets rename/detach, and public query visibility", async () => {
    const db = getDb();

    const created = await createProject(db, {
      title: "Phase 4 Integration Project",
      slug: TEST_PROJECT_SLUG,
      shortDescription: "End-to-end CMS project lifecycle verification test.",
      fullDescription: "Detailed writeup rendered on the public project detail page.",
      category: "Full-Stack",
      status: "completed",
      role: "Lead Engineer",
      featured: true,
      published: true,
      techStack: ["Next.js", "PostgreSQL", "Drizzle ORM"],
      features: ["Database-backed CRUD"],
      links: {
        liveDemo: "https://example.com/phase4-demo",
      },
      thumbnail: {
        src: "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg",
        alt: "Sample project thumbnail",
        width: 1200,
        height: 675,
        publicId: TEST_MEDIA_PUBLIC_ID,
      },
    });

    await db.insert(mediaAssets).values({
      publicId: TEST_MEDIA_PUBLIC_ID,
      secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg",
      folder: "portfolio-phase4-integration",
      format: "jpg",
      width: 1200,
      height: 675,
      entityType: "project",
      entitySlug: TEST_PROJECT_SLUG,
    });

    const fetchedAdmin = await getAdminProjectById(db, created.id);
    expect(fetchedAdmin?.linkedMediaAssets).toHaveLength(1);
    expect(fetchedAdmin?.project.linkedMediaCount).toBe(1);

    const pubInitial = await queryProjectBySlug(db, TEST_PROJECT_SLUG);
    expect(pubInitial?.title).toBe("Phase 4 Integration Project");

    // Rename slug -> updates linked media_assets.entitySlug cleanly
    const renamed = await updateProject(db, created.id, {
      ...created,
      slug: TEST_PROJECT_RENAMED,
      title: "Phase 4 Integration Project Updated",
      shortDescription: created.shortDescription,
      links: created.links,
    });
    expect(renamed.previousSlug).toBe(TEST_PROJECT_SLUG);
    expect(renamed.project.slug).toBe(TEST_PROJECT_RENAMED);

    const [mediaAfterRename] = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.publicId, TEST_MEDIA_PUBLIC_ID))
      .limit(1);
    expect(mediaAfterRename?.entitySlug).toBe(TEST_PROJECT_RENAMED);
    expect(await queryProjectBySlug(db, TEST_PROJECT_SLUG)).toBeNull();
    expect((await queryProjectBySlug(db, TEST_PROJECT_RENAMED))?.title).toBe(
      "Phase 4 Integration Project Updated",
    );

    // Duplicate slug rejected with SLUG_CONFLICT (409)
    await expect(
      createProject(db, {
        title: "Duplicate Slug Attempt",
        slug: TEST_PROJECT_RENAMED,
        shortDescription: "Should fail because slug already exists.",
        category: "Web",
      }),
    ).rejects.toMatchObject({ code: "SLUG_CONFLICT", status: 409 });

    // Unpublish removes from public queries & sitemap slugs while keeping admin draft visible
    await setProjectPublished(db, created.id, false);
    await setProjectFeatured(db, created.id, false);
    expect(await queryProjectBySlug(db, TEST_PROJECT_RENAMED)).toBeNull();
    const publishedList = await queryPublishedProjects(db);
    expect(publishedList.some((p) => p.slug === TEST_PROJECT_RENAMED)).toBe(false);
    const sitemapSlugs = await queryPublishedProjectSlugs(db);
    expect(sitemapSlugs).not.toContain(TEST_PROJECT_RENAMED);

    const draftList = await listAdminProjects(db, {
      search: "Phase 4 Integration Project",
      filter: "draft",
    });
    expect(draftList.items.some((p) => p.id === created.id)).toBe(true);

    // Deleting project detaches linked media_assets row without destroying it
    const deleted = await deleteProject(db, created.id);
    expect(deleted.detachedMediaCount).toBe(1);
    const [mediaAfterDelete] = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.publicId, TEST_MEDIA_PUBLIC_ID))
      .limit(1);
    expect(mediaAfterDelete).toBeDefined();
    expect(mediaAfterDelete?.entitySlug).toBeNull();
  });

  it("handles Skill Categories & Skills CRUD, moves, reordering, and FK ON DELETE restrict protection", async () => {
    const db = getDb();
    const existingCats = await listAdminSkillCategories(db);
    const existingIds = existingCats.map((c) => c.id);

    const catAlpha = await createSkillCategory(db, {
      name: "Phase 4 Alpha",
      slug: TEST_CAT_SLUGS[0],
      icon: "code",
    });
    const catBeta = await createSkillCategory(db, {
      name: "Phase 4 Beta",
      slug: TEST_CAT_SLUGS[1],
      icon: "server",
    });

    const skillOne = await createSkill(db, {
      categoryId: catAlpha.id,
      name: "Vitest",
      icon: "typescript",
      proficiency: 90,
      yearsOfExperience: 2,
    });
    const skillTwo = await createSkill(db, {
      categoryId: catAlpha.id,
      name: "Drizzle Kit",
      icon: "dbms",
      proficiency: 85,
      yearsOfExperience: 1,
    });

    // Duplicate category or skill inside same category is rejected
    await expect(
      createSkill(db, { categoryId: catAlpha.id, name: "Vitest" }),
    ).rejects.toMatchObject({ code: "SKILL_CONFLICT", status: 409 });

    // Non-empty category deletion blocked at BOTH service layer AND PostgreSQL FK RESTRICT
    await expect(deleteSkillCategory(db, catAlpha.id)).rejects.toThrowError(CmsError);
    let rawPgCode: string | null = null;
    try {
      await db.delete(skillCategories).where(eq(skillCategories.id, catAlpha.id));
    } catch (err) {
      rawPgCode = getPgErrorCode(err);
    }
    expect(rawPgCode).toBe("23503");

    // Reorder skills inside Alpha, then move skillTwo to Beta
    await reorderSkillsInCategory(db, catAlpha.id, [skillTwo.id, skillOne.id]);
    const afterSkillReorder = await querySkillCategories(db);
    const alphaPub = afterSkillReorder.find((c) => c.categoryName === "Phase 4 Alpha");
    expect(alphaPub?.skills.map((s) => s.name)).toEqual(["Drizzle Kit", "Vitest"]);

    await updateSkill(db, skillTwo.id, {
      categoryId: catBeta.id,
      name: "Drizzle Studio",
      icon: "dbms",
      proficiency: 88,
      yearsOfExperience: 2,
    });

    await updateSkillCategory(db, catBeta.id, {
      name: "Phase 4 Beta Renamed",
      slug: TEST_CAT_SLUGS[1],
      icon: "dbms",
    });

    // Preserve seeded order first while swapping Beta before Alpha cleanly
    await reorderSkillCategories(db, [...existingIds, catBeta.id, catAlpha.id]);
    const publicCats = await querySkillCategories(db);
    const betaIdx = publicCats.findIndex((c) => c.categoryName === "Phase 4 Beta Renamed");
    const alphaIdx = publicCats.findIndex((c) => c.categoryName === "Phase 4 Alpha");
    expect(betaIdx).toBeGreaterThan(-1);
    expect(alphaIdx).toBeGreaterThan(betaIdx);

    // Now delete skills first, then categories succeed cleanly
    await deleteSkill(db, skillOne.id);
    await deleteSkill(db, skillTwo.id);
    await deleteSkillCategory(db, catAlpha.id);
    await deleteSkillCategory(db, catBeta.id);
  });

  it("handles Education CRUD, reordering, and public query reflection", async () => {
    const db = getDb();
    const existingEdus = await listAdminEducations(db);
    const existingIds = existingEdus.map((e) => e.id);

    const edu1 = await createEducation(db, {
      institution: "Phase 4 University One",
      degree: "M.Sc. Software Engineering",
      slug: TEST_EDU_SLUGS[0],
      startDate: "2027",
      endDate: "Present",
      cgpa: "3.95 / 4.00",
      achievements: ["Research Fellowship"],
      relevantCoursework: ["Distributed Systems"],
    });
    const edu2 = await createEducation(db, {
      institution: "Phase 4 Institute Two",
      degree: "Cloud Architecture Diploma",
      slug: TEST_EDU_SLUGS[1],
      startDate: "2026",
      endDate: "2026",
      achievements: [],
      relevantCoursework: ["Kubernetes"],
    });

    const updated1 = await updateEducation(db, edu1.id, {
      institution: edu1.institution,
      degree: "M.Sc. Computer Systems",
      slug: edu1.slug,
      startDate: edu1.startDate,
      endDate: "2028",
      cgpa: "3.98 / 4.00",
      achievements: ["Top Thesis"],
      relevantCoursework: ["Distributed Systems", "Compilers"],
    });
    expect(updated1.degree).toBe("M.Sc. Computer Systems");

    await reorderEducations(db, [...existingIds, edu2.id, edu1.id]);
    const pubEdus = await queryEducations(db);
    const idx2 = pubEdus.findIndex((e) => e.institution === "Phase 4 Institute Two");
    const idx1 = pubEdus.findIndex((e) => e.institution === "Phase 4 University One");
    expect(idx2).toBeGreaterThan(-1);
    expect(idx1).toBeGreaterThan(idx2);

    await deleteEducation(db, edu1.id);
    await deleteEducation(db, edu2.id);
  });

  it("handles Experience CRUD, ordering, Present toggle, and public query reflection", async () => {
    const db = getDb();
    const existingExps = await listAdminExperiences(db);
    const existingIds = existingExps.map((e) => e.id);

    const exp1 = await createExperience(db, {
      company: "Phase 4 Systems Ltd",
      role: "Backend Engineer",
      slug: TEST_EXP_SLUGS[0],
      location: "Remote",
      employmentType: "full-time",
      startDate: "Jan 2025",
      endDate: "present",
      description: "Built distributed API pipelines.",
      technologies: ["TypeScript", "PostgreSQL"],
      responsibilities: ["Designed DB migrations"],
      achievements: ["Reduced p95 latency by 35%"],
      companyUrl: "https://example.com",
    });
    const exp2 = await createExperience(db, {
      company: "Phase 4 Studio",
      role: "Frontend Intern",
      slug: TEST_EXP_SLUGS[1],
      employmentType: "internship",
      startDate: "May 2024",
      endDate: "Aug 2024",
      technologies: ["React", "Tailwind CSS"],
      responsibilities: ["Shipped accessible forms"],
      achievements: [],
    });

    const updatedExp = await updateExperience(db, exp1.id, {
      company: exp1.company,
      role: "Senior Backend Engineer",
      slug: exp1.slug,
      location: "Dhaka, Bangladesh",
      employmentType: "full-time",
      startDate: "Jan 2025",
      endDate: "Nov 2025",
      description: exp1.description,
      technologies: ["TypeScript", "PostgreSQL", "Next.js"],
      responsibilities: exp1.responsibilities,
      achievements: exp1.achievements,
      companyUrl: "https://example.com/updated",
    });
    expect(updatedExp.endDate).toBe("Nov 2025");

    await reorderExperiences(db, [...existingIds, exp2.id, exp1.id]);
    const pubExps = await queryExperiences(db);
    const idx2 = pubExps.findIndex((e) => e.company === "Phase 4 Studio");
    const idx1 = pubExps.findIndex((e) => e.company === "Phase 4 Systems Ltd");
    expect(idx2).toBeGreaterThan(-1);
    expect(idx1).toBeGreaterThan(idx2);

    await deleteExperience(db, exp1.id);
    await deleteExperience(db, exp2.id);
  });
});
