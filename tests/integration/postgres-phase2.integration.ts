import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { closeDb, getDb } from "@/db";
import {
  queryAboutContent,
  queryEducations,
  queryExperiences,
  queryHomepageSections,
  queryProblemSolving,
  queryProfileSettings,
  queryProjectBySlug,
  queryPublishedProjects,
  queryPublishedProjectSlugs,
  queryResume,
  querySkillCategories,
  querySocialLinks,
} from "@/db/repository";
import { contactMessages, contactRateLimits } from "@/db/schema";
import {
  exportPortfolioDatabase,
  seedPortfolioDatabase,
  verifyMigrationParity,
} from "@/db/seed-service";
import { portfolioExportSchema } from "@/db/snapshot";
import { hashClientIp, submitContactMessage } from "@/lib/contact-service";

const TEST_IP = "198.51.100.244";
const TEST_EMAIL = "phase2-integration-test@example.com";

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL must be set to run PostgreSQL integration tests.");
  }
  const db = getDb();
  await db.delete(contactMessages).where(eq(contactMessages.email, TEST_EMAIL));
  await db.delete(contactRateLimits).where(eq(contactRateLimits.ipHash, hashClientIp(TEST_IP)));
});

afterAll(async () => {
  if (process.env.DATABASE_URL?.trim()) {
    const db = getDb();
    await db.delete(contactMessages).where(eq(contactMessages.email, TEST_EMAIL));
    await db.delete(contactRateLimits).where(eq(contactRateLimits.ipHash, hashClientIp(TEST_IP)));
    await closeDb();
  }
});

describe("PostgreSQL Phase 2 integration", () => {
  it("performs idempotent seeding and passes full migration parity verification", async () => {
    const db = getDb();

    const firstSeed = await seedPortfolioDatabase(db);
    expect(firstSeed.projects).toBe(4);
    expect(firstSeed.skillCategories).toBe(6);

    const secondSeed = await seedPortfolioDatabase(db);
    expect(secondSeed.projects).toBe(4);

    const parity = await verifyMigrationParity(db);
    expect(parity.mismatches).toEqual([]);
    expect(parity.ok).toBe(true);
  });

  it("exports valid backup JSON and re-imports without data loss", async () => {
    const db = getDb();

    const exported = await exportPortfolioDatabase(db);
    const validated = portfolioExportSchema.parse(exported);
    expect(validated.projects).toHaveLength(4);

    await seedPortfolioDatabase(db, validated);
    const parity = await verifyMigrationParity(db, validated);
    expect(parity.ok).toBe(true);
  });

  it("queries every public portfolio entity cleanly from PostgreSQL", async () => {
    const db = getDb();

    const [
      profile,
      socialLinks,
      allProjects,
      featuredProjects,
      rentnest,
      slugs,
      skillCats,
      educations,
      experiences,
      about,
      homepage,
      problemSolving,
      resume,
    ] = await Promise.all([
      queryProfileSettings(db),
      querySocialLinks(db),
      queryPublishedProjects(db),
      queryPublishedProjects(db, { featuredOnly: true }),
      queryProjectBySlug(db, "rentnest"),
      queryPublishedProjectSlugs(db),
      querySkillCategories(db),
      queryEducations(db),
      queryExperiences(db),
      queryAboutContent(db),
      queryHomepageSections(db),
      queryProblemSolving(db),
      queryResume(db),
    ]);

    expect(profile.hero.name).toBe("MD Sheik Rafiwol Karim Rafi");
    expect(profile.contact.email).toBe("rwolkorimrafi@gmail.com");
    expect(socialLinks).toHaveLength(3);
    expect(allProjects).toHaveLength(4);
    expect(featuredProjects).toHaveLength(4);
    expect(rentnest?.title).toBe("RentNest");
    expect(rentnest?.gallery).toHaveLength(3);
    expect(slugs).toEqual(["rentnest", "intellistudy-ai", "qurbani-market", "a09-client"]);
    expect(skillCats).toHaveLength(6);
    expect(educations).toHaveLength(3);
    expect(educations[2]?.cgpa).toBe("3.92");
    expect(experiences).toEqual([]);
    expect(about.biography.length).toBeGreaterThan(0);
    expect(homepage.developmentPhilosophy).toHaveLength(4);
    expect(homepage.whyWorkWithMe).toHaveLength(4);
    expect(homepage.currentLearning).toHaveLength(4);
    expect(problemSolving.platforms).toHaveLength(4);
    expect(resume.available).toBe(true);
  });

  it("persists contact messages, rejects duplicates, and enforces SQL rate limiting", async () => {
    const db = getDb();
    const now = Date.now();

    const first = await submitContactMessage(
      db,
      {
        name: "Integration Tester",
        email: TEST_EMAIL,
        subject: "Integration inquiry #1",
        message: "Testing real PostgreSQL contact persistence and anti-spam checks.",
        formStartedAt: now - 4000,
      },
      { ipOverride: TEST_IP, now },
    );
    expect(first).toMatchObject({ ok: true, status: 201 });

    // Identical payload must be rejected as duplicate (409)
    const duplicate = await submitContactMessage(
      db,
      {
        name: "Integration Tester",
        email: TEST_EMAIL,
        subject: "Integration inquiry #1",
        message: "Testing real PostgreSQL contact persistence and anti-spam checks.",
        formStartedAt: now - 4000,
      },
      { ipOverride: TEST_IP, now: now + 500 },
    );
    expect(duplicate).toMatchObject({ ok: false, status: 409, code: "DUPLICATE_SUBMISSION" });

    // Exhaust remaining rate limit budget (max 5 attempts)
    for (let attempt = 3; attempt <= 5; attempt++) {
      const res = await submitContactMessage(
        db,
        {
          name: "Integration Tester",
          email: TEST_EMAIL,
          subject: `Integration inquiry #${attempt}`,
          message: `Unique integration message body number ${attempt} for rate limit test.`,
          formStartedAt: now - 4000,
        },
        { ipOverride: TEST_IP, now: now + attempt * 100 },
      );
      expect(res.ok).toBe(true);
    }

    // 6th attempt in same window returns 429 RATE_LIMITED
    const blocked = await submitContactMessage(
      db,
      {
        name: "Integration Tester",
        email: TEST_EMAIL,
        subject: "Integration inquiry #6",
        message: "This sixth submission within the window must be rate limited.",
        formStartedAt: now - 4000,
      },
      { ipOverride: TEST_IP, now: now + 1000 },
    );
    expect(blocked).toMatchObject({ ok: false, status: 429, code: "RATE_LIMITED" });
  });
});
