import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { closeDb, getDb } from "@/db";
import {
  queryAboutContent,
  queryHomepageSections,
  queryProfileSettings,
  queryResume,
  querySocialLinks,
} from "@/db/repository";
import {
  aboutContent,
  homepageItems,
  mediaAssets,
  profileSettings,
  projects,
  resumeDocuments,
  socialLinks,
} from "@/db/schema";
import type { ICloudinaryClient } from "@/lib/cloudinary";
import { CmsError } from "@/lib/cms/errors";
import {
  createHomepageItem,
  deleteHomepageItem,
  listAdminHomepageItems,
  reorderHomepageItemsInSection,
  updateHomepageItem,
} from "@/lib/cms/homepage-service";
import {
  deleteMediaAssetSafely,
  listAdminMediaAssets,
  registerUploadedMediaAsset,
  replaceMediaAssetSafely,
  updateMediaAssetMetadata,
} from "@/lib/cms/media-service";
import {
  getAdminProfileAbout,
  updateProfileAbout,
} from "@/lib/cms/profile-about-service";
import { createProject, deleteProject } from "@/lib/cms/projects-service";
import {
  activateResumeMediaAsset,
  getAdminResumeData,
  updateResumeDocument,
} from "@/lib/cms/resume-service";
import {
  createSocialLink,
  deleteSocialLink,
  listAdminSocialLinks,
  reorderSocialLinks,
  setSocialLinkActive,
  updateSocialLink,
} from "@/lib/cms/social-links-service";

const TEST_HOMEPAGE_SLUGS = ["phase5-test-item-1", "phase5-test-item-2"];
const TEST_SOCIAL_PLATFORM = "Phase5TestPlatform";
const TEST_MEDIA_IDS = [
  "portfolio-phase5-test/project-cover",
  "portfolio-phase5-test/project-cover-v2",
  "portfolio-phase5-test/resume-cv",
  "portfolio-phase5-test/resume-cv-alt",
  "portfolio-phase5-test/orphan-asset",
];
const TEST_PROJECT_SLUG = "phase5-media-project";

let originalProfileRow: typeof profileSettings.$inferSelect | null = null;
let originalAboutRow: typeof aboutContent.$inferSelect | null = null;
let originalResumeRow: typeof resumeDocuments.$inferSelect | null = null;

function createMockCloudinaryClient(
  overrideDestroyResult: "ok" | "not found" | Error = "ok",
): ICloudinaryClient {
  return {
    uploader: {
      upload: async () => {
        throw new Error("Unexpected server upload call");
      },
      destroy: async () => {
        if (overrideDestroyResult instanceof Error) {
          throw overrideDestroyResult;
        }
        return { result: overrideDestroyResult };
      },
    },
  };
}

async function cleanupPhase5TestRows(): Promise<void> {
  const db = getDb();
  await db.delete(projects).where(eq(projects.slug, TEST_PROJECT_SLUG));
  await db
    .delete(homepageItems)
    .where(inArray(homepageItems.slug, TEST_HOMEPAGE_SLUGS));
  await db
    .delete(socialLinks)
    .where(eq(socialLinks.platform, TEST_SOCIAL_PLATFORM));
  await db
    .delete(mediaAssets)
    .where(inArray(mediaAssets.publicId, TEST_MEDIA_IDS));
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL must be set to run PostgreSQL integration tests.");
  }

  const db = getDb();
  const [[prof], [abt], [res]] = await Promise.all([
    db.select().from(profileSettings).where(eq(profileSettings.key, "default")).limit(1),
    db.select().from(aboutContent).where(eq(aboutContent.key, "default")).limit(1),
    db.select().from(resumeDocuments).where(eq(resumeDocuments.key, "default")).limit(1),
  ]);
  originalProfileRow = prof ?? null;
  originalAboutRow = abt ?? null;
  originalResumeRow = res ?? null;

  await cleanupPhase5TestRows();
});

afterAll(async () => {
  if (process.env.DATABASE_URL?.trim()) {
    const db = getDb();
    await cleanupPhase5TestRows();

    if (originalProfileRow) {
      await db
        .update(profileSettings)
        .set({
          brandName: originalProfileRow.brandName,
          brandShortName: originalProfileRow.brandShortName,
          brandInitial: originalProfileRow.brandInitial,
          brandTagline: originalProfileRow.brandTagline,
          heroName: originalProfileRow.heroName,
          professionalTitle: originalProfileRow.professionalTitle,
          shortIntroduction: originalProfileRow.shortIntroduction,
          professionalSummary: originalProfileRow.professionalSummary,
          status: originalProfileRow.status,
          availability: originalProfileRow.availability,
          statusBadgeText: originalProfileRow.statusBadgeText,
          professionalPhoto: originalProfileRow.professionalPhoto,
          ctaButtons: originalProfileRow.ctaButtons,
          heroTechBadges: originalProfileRow.heroTechBadges,
          contactEmail: originalProfileRow.contactEmail,
          contactLocation: originalProfileRow.contactLocation,
          contactResponseTime: originalProfileRow.contactResponseTime,
          contactFormEnabled: originalProfileRow.contactFormEnabled,
          footerCopyright: originalProfileRow.footerCopyright,
          footerShowSocialLinks: originalProfileRow.footerShowSocialLinks,
          footerShowNavigation: originalProfileRow.footerShowNavigation,
          footerStatusLabel: originalProfileRow.footerStatusLabel,
          updatedAt: originalProfileRow.updatedAt,
        })
        .where(eq(profileSettings.id, originalProfileRow.id));
    }

    if (originalAboutRow) {
      await db
        .update(aboutContent)
        .set({
          biography: originalAboutRow.biography,
          programmingJourney: originalAboutRow.programmingJourney,
          careerGoals: originalAboutRow.careerGoals,
          interests: originalAboutRow.interests,
          hobbies: originalAboutRow.hobbies,
          personality: originalAboutRow.personality,
          coreValues: originalAboutRow.coreValues,
          funFacts: originalAboutRow.funFacts,
          updatedAt: originalAboutRow.updatedAt,
        })
        .where(eq(aboutContent.id, originalAboutRow.id));
    }

    if (originalResumeRow) {
      await db
        .update(resumeDocuments)
        .set({
          fileUrl: originalResumeRow.fileUrl,
          filePublicId: originalResumeRow.filePublicId,
          fileSize: originalResumeRow.fileSize,
          lastUpdated: originalResumeRow.lastUpdated,
          available: originalResumeRow.available,
          versions: originalResumeRow.versions,
          highlights: originalResumeRow.highlights,
          updatedAt: originalResumeRow.updatedAt,
        })
        .where(eq(resumeDocuments.id, originalResumeRow.id));
    }

    await closeDb();
  }
});

describe("PostgreSQL Phase 5 CMS CRUD integration", () => {
  it("reads and updates Profile & About singletons while preserving untouched SEO columns", async () => {
    const db = getDb();
    const initial = await getAdminProfileAbout(db);
    const beforePublic = await queryProfileSettings(db);

    const updated = await updateProfileAbout(db, {
      profile: {
        ...initial.profile,
        professionalTitle: "Phase 5 Principal Architect",
        contactLocation: "Sylhet, Bangladesh",
      },
      about: {
        ...initial.about,
        biography: [...initial.about.biography, "Phase 5 temporary biography line."],
      },
    });

    expect(updated.profile.professionalTitle).toBe("Phase 5 Principal Architect");
    const afterPublicProfile = await queryProfileSettings(db);
    const afterPublicAbout = await queryAboutContent(db);

    expect(afterPublicProfile.hero.professionalTitle).toBe("Phase 5 Principal Architect");
    expect(afterPublicProfile.contact.location).toBe("Sylhet, Bangladesh");
    expect(afterPublicProfile.seo.title).toBe(beforePublic.seo.title);
    expect(afterPublicAbout.biography).toContain("Phase 5 temporary biography line.");
  });

  it("handles Homepage items CRUD and within-section atomic reordering", async () => {
    const db = getDb();
    const initialItems = await listAdminHomepageItems(db);
    const existingPhilIds = initialItems
      .filter((i) => i.sectionKey === "philosophy")
      .map((i) => i.id);

    const item1 = await createHomepageItem(db, {
      sectionKey: "philosophy",
      slug: TEST_HOMEPAGE_SLUGS[0],
      numberLabel: "98",
      title: "Phase 5 Principle One",
      description: "Verifying deterministic atomic ordering inside section.",
    });
    const item2 = await createHomepageItem(db, {
      sectionKey: "philosophy",
      slug: TEST_HOMEPAGE_SLUGS[1],
      numberLabel: "99",
      title: "Phase 5 Principle Two",
      description: "Verifying update & delete safety inside section.",
    });

    const edited1 = await updateHomepageItem(db, item1.id, {
      sectionKey: "philosophy",
      slug: item1.slug,
      numberLabel: "97",
      title: "Phase 5 Principle One Edited",
      description: item1.description,
    });
    expect(edited1.title).toBe("Phase 5 Principle One Edited");

    await reorderHomepageItemsInSection(db, "philosophy", [
      ...existingPhilIds,
      item2.id,
      item1.id,
    ]);
    const pubHome = await queryHomepageSections(db);
    const idx2 = pubHome.developmentPhilosophy.findIndex(
      (i) => i.title === "Phase 5 Principle Two",
    );
    const idx1 = pubHome.developmentPhilosophy.findIndex(
      (i) => i.title === "Phase 5 Principle One Edited",
    );
    expect(idx2).toBeGreaterThan(-1);
    expect(idx1).toBeGreaterThan(idx2);

    await deleteHomepageItem(db, item1.id);
    await deleteHomepageItem(db, item2.id);
  });

  it("handles Social Links CRUD, validation, visibility toggle, and reorder", async () => {
    const db = getDb();
    const initialLinks = await listAdminSocialLinks(db);
    const existingIds = initialLinks.map((l) => l.id);

    const created = await createSocialLink(db, {
      platform: TEST_SOCIAL_PLATFORM,
      url: "https://mastodon.social/@phase5test",
      icon: "globe",
      label: "Phase 5 Mastodon profile",
      active: true,
    });

    await expect(
      createSocialLink(db, {
        platform: TEST_SOCIAL_PLATFORM.toLowerCase(),
        url: "https://example.com",
        icon: "globe",
        label: "Duplicate check",
      }),
    ).rejects.toMatchObject({ code: "PLATFORM_CONFLICT", status: 409 });

    await expect(
      updateSocialLink(db, created.id, {
        platform: TEST_SOCIAL_PLATFORM,
        url: "javascript:alert(1)",
        icon: "globe",
        label: "Unsafe link",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });

    const updatedMail = await updateSocialLink(db, created.id, {
      platform: TEST_SOCIAL_PLATFORM,
      url: "mailto:phase5@example.com",
      icon: "mail",
      label: "Phase 5 mailto check",
      active: true,
    });
    expect(updatedMail.url).toBe("mailto:phase5@example.com");

    await setSocialLinkActive(db, created.id, false);
    const pubLinksAfterHide = await querySocialLinks(db);
    const foundHidden = pubLinksAfterHide.find(
      (l) => l.platform === TEST_SOCIAL_PLATFORM,
    );
    expect(foundHidden?.active).toBe(false);

    await reorderSocialLinks(db, [...existingIds, created.id]);
    await deleteSocialLink(db, created.id);
  });

  it("handles Resume updates, Media Library upload registration, reference protection, replacement, and safe delete", async () => {
    const db = getDb();
    const resumeState = await getAdminResumeData(db);
    expect(resumeState.resume.key).toBe("default");

    const pdfAsset = await registerUploadedMediaAsset(
      db,
      {
        publicId: TEST_MEDIA_IDS[2],
        secureUrl: "https://res.cloudinary.com/demo-cloud/raw/upload/v1/portfolio-phase5-test/resume-cv.pdf",
        resourceType: "raw",
        format: "pdf",
        bytes: 204_800,
        alt: "Phase 5 CV PDF",
        folder: "portfolio/resume",
        entityType: "resume",
        entitySlug: "cv",
      },
      { expectedCloudName: "demo-cloud" },
    );

    const activatedResume = await activateResumeMediaAsset(db, pdfAsset.id, {
      lastUpdated: "2026-11",
    });
    expect(activatedResume.filePublicId).toBe(TEST_MEDIA_IDS[2]);

    const pubResume = await queryResume(db);
    expect(pubResume.file.url).toBe(pdfAsset.secureUrl);
    expect(pubResume.file.size).toBe("200 KB");

    // Active resume PDF MUST NOT be deleted while referenced
    await expect(
      deleteMediaAssetSafely(db, pdfAsset.id, {
        cloudinaryClient: createMockCloudinaryClient("ok"),
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE", status: 409 });

    const alternatePdfAsset = await registerUploadedMediaAsset(
      db,
      {
        publicId: TEST_MEDIA_IDS[3],
        secureUrl: "https://res.cloudinary.com/demo-cloud/raw/upload/v1/portfolio-phase5-test/resume-cv-alt.pdf",
        resourceType: "raw",
        format: "pdf",
        bytes: 190_000,
        alt: "Alternate Phase 5 CV PDF",
        folder: "portfolio/resume",
        entityType: "resume",
        entitySlug: "cv-alt",
      },
      { expectedCloudName: "demo-cloud" },
    );

    await Promise.all([
      activateResumeMediaAsset(db, pdfAsset.id, { lastUpdated: "2026-11" }),
      activateResumeMediaAsset(db, alternatePdfAsset.id, {
        lastUpdated: "2026-11",
      }),
    ]);
    const activeAfterConcurrentUpdates = await getAdminResumeData(db);
    expect([
      pdfAsset.publicId,
      alternatePdfAsset.publicId,
    ]).toContain(activeAfterConcurrentUpdates.resume.filePublicId);
    const activeMediaId =
      activeAfterConcurrentUpdates.resume.filePublicId === pdfAsset.publicId
        ? pdfAsset.id
        : alternatePdfAsset.id;
    await expect(
      deleteMediaAssetSafely(db, activeMediaId, {
        cloudinaryClient: createMockCloudinaryClient("ok"),
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE", status: 409 });

    // Create project referencing a Cloudinary image asset -> protect -> replace cleanly -> detach & delete
    const projImg1 = await registerUploadedMediaAsset(
      db,
      {
        publicId: TEST_MEDIA_IDS[0],
        secureUrl: "https://res.cloudinary.com/demo-cloud/image/upload/v1/portfolio-phase5-test/project-cover.webp",
        resourceType: "image",
        format: "webp",
        width: 1200,
        height: 675,
        bytes: 55_000,
        alt: "Original Cover",
        folder: "portfolio/projects/phase5-media-project",
        entityType: "project",
        entitySlug: TEST_PROJECT_SLUG,
      },
      { expectedCloudName: "demo-cloud" },
    );

    const createdProj = await createProject(db, {
      title: "Phase 5 Media Project",
      slug: TEST_PROJECT_SLUG,
      shortDescription: "Testing coherent project media picker and replacement protection.",
      category: "Full-Stack",
      thumbnail: {
        src: projImg1.secureUrl,
        alt: projImg1.alt,
        width: 1200,
        height: 675,
        publicId: projImg1.publicId,
      },
    });

    // Referenced by project thumbnail -> blocked
    await expect(
      deleteMediaAssetSafely(db, projImg1.id, {
        cloudinaryClient: createMockCloudinaryClient("ok"),
      }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE", status: 409 });

    // Filter search confirms asset shows as referenced for that project
    const filteredList = await listAdminMediaAssets(db, {
      projectSlug: TEST_PROJECT_SLUG,
    });
    expect(filteredList.items.some((a) => a.id === projImg1.id && a.isReferenced)).toBe(
      true,
    );

    // Replace asset cleanly -> updates project thumbnail before deleting old asset
    const replaceRes = await replaceMediaAssetSafely(
      db,
      projImg1.id,
      {
        publicId: TEST_MEDIA_IDS[1],
        secureUrl:
          "https://res.cloudinary.com/demo-cloud/image/upload/v1/portfolio-phase5-test/project-cover-v2.webp",
        resourceType: "image",
        format: "webp",
        width: 1280,
        height: 720,
        bytes: 48_000,
        alt: "Updated Cover V2",
        folder: "portfolio/projects/phase5-media-project",
        entityType: "project",
        entitySlug: TEST_PROJECT_SLUG,
      },
      {
        expectedCloudName: "demo-cloud",
        cloudinaryClient: createMockCloudinaryClient("ok"),
      },
    );
    expect(replaceRes.updatedEntitiesCount).toBe(1);
    expect(replaceRes.remoteOldDeleted).toBe(true);
    expect(replaceRes.affected.projectSlugs).toContain(TEST_PROJECT_SLUG);

    // Metadata update & safe unreferenced deletion (preserving DB row if Cloudinary destroy fails!)
    const updatedMeta = await updateMediaAssetMetadata(db, replaceRes.asset.id, {
      alt: "Updated Cover V2 Edited",
      entityType: "project",
      entitySlug: TEST_PROJECT_SLUG,
    });
    expect(updatedMeta.alt).toBe("Updated Cover V2 Edited");

    // Delete project first so projImg2 becomes orphan
    await deleteProject(db, createdProj.id);

    // Failed Cloudinary destroy must NOT drop DB row
    await expect(
      deleteMediaAssetSafely(db, replaceRes.asset.id, {
        cloudinaryClient: createMockCloudinaryClient(
          new Error("Cloudinary timeout"),
        ),
      }),
    ).rejects.toBeInstanceOf(CmsError);

    const stillPresentList = await listAdminMediaAssets(db, {
      search: TEST_MEDIA_IDS[1],
      unreferencedOnly: true,
    });
    expect(stillPresentList.items.some((a) => a.id === replaceRes.asset.id)).toBe(
      true,
    );

    // Successful delete once remote responds ok/not found
    const deletedOk = await deleteMediaAssetSafely(db, replaceRes.asset.id, {
      cloudinaryClient: createMockCloudinaryClient("ok"),
    });
    expect(deletedOk.remoteDeleted).toBe(true);

    // Restore default resume before deleting test PDF asset
    if (originalResumeRow) {
      await updateResumeDocument(db, {
        fileUrl: originalResumeRow.fileUrl,
        filePublicId: originalResumeRow.filePublicId,
        fileSize: originalResumeRow.fileSize,
        lastUpdated: originalResumeRow.lastUpdated,
        available: originalResumeRow.available,
        versions: originalResumeRow.versions,
        highlights: originalResumeRow.highlights,
      });
    }
    const deletedPdf = await deleteMediaAssetSafely(db, pdfAsset.id, {
      cloudinaryClient: createMockCloudinaryClient("not found"),
    });
    expect(deletedPdf.deletedPublicId).toBe(TEST_MEDIA_IDS[2]);
    const deletedAlternatePdf = await deleteMediaAssetSafely(
      db,
      alternatePdfAsset.id,
      { cloudinaryClient: createMockCloudinaryClient("not found") },
    );
    expect(deletedAlternatePdf.deletedPublicId).toBe(TEST_MEDIA_IDS[3]);
  });
});
