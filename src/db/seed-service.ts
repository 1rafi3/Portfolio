import { asc } from "drizzle-orm";

import type { TPortfolioDatabase } from "./index";
import {
  aboutContent,
  educations,
  experiences,
  homepageItems,
  mediaAssetTombstones,
  mediaAssets,
  problemSolvingPlatforms,
  profileSettings,
  projects,
  resumeDocuments,
  skillCategories,
  skills,
  socialLinks,
  type IMediaAssetJson,
} from "./schema";
import {
  getLegacyPortfolioSnapshot,
  portfolioExportSchema,
  type TPortfolioExportPayload,
} from "./snapshot";
import { isCloudinaryUrl } from "@/lib/cloudinary";

export interface ISeedOptions {
  preserveUploadedMedia?: boolean;
}

export interface ISeedSummary {
  profileSettings: number;
  socialLinks: number;
  projects: number;
  skillCategories: number;
  skills: number;
  educations: number;
  experiences: number;
  aboutContent: number;
  homepageItems: number;
  problemSolvingPlatforms: number;
  resumeDocuments: number;
  mediaAssets: number;
  mediaAssetTombstones: number;
}

export interface IParityReport {
  ok: boolean;
  mismatches: string[];
  counts: Record<string, { expected: number; actual: number }>;
}

function shouldKeepExistingMedia(
  existing: IMediaAssetJson | null | undefined,
  incoming: IMediaAssetJson | null | undefined,
  preserveUploadedMedia: boolean,
): IMediaAssetJson | null {
  if (
    preserveUploadedMedia &&
    existing?.publicId &&
    isCloudinaryUrl(existing.src)
  ) {
    return existing;
  }
  return incoming ?? null;
}

function mergeGalleryPreservingCloud(
  existingGallery: IMediaAssetJson[] | undefined,
  incomingGallery: IMediaAssetJson[],
  preserveUploadedMedia: boolean,
): IMediaAssetJson[] {
  if (!preserveUploadedMedia || !existingGallery || existingGallery.length === 0) {
    return incomingGallery;
  }

  return incomingGallery.map((item, idx) => {
    const existingItem = existingGallery[idx];
    if (existingItem?.publicId && isCloudinaryUrl(existingItem.src)) {
      return existingItem;
    }
    return item;
  });
}

export async function seedPortfolioDatabase(
  db: TPortfolioDatabase,
  rawPayload?: TPortfolioExportPayload,
  options: ISeedOptions = {},
): Promise<ISeedSummary> {
  const preserveUploadedMedia = options.preserveUploadedMedia ?? true;
  const payload = portfolioExportSchema.parse(rawPayload ?? getLegacyPortfolioSnapshot());

  const existingProfile = (await db.select().from(profileSettings))[0];
  const mergedPhoto = shouldKeepExistingMedia(
    existingProfile?.professionalPhoto,
    payload.profile.professionalPhoto,
    preserveUploadedMedia,
  );

  await db
    .insert(profileSettings)
    .values({
      key: "default",
      ...payload.profile,
      professionalPhoto: mergedPhoto,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: profileSettings.key,
      set: {
        ...payload.profile,
        professionalPhoto: mergedPhoto,
        updatedAt: new Date(),
      },
    });

  for (const link of payload.socialLinks) {
    await db
      .insert(socialLinks)
      .values({ ...link, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: socialLinks.platform,
        set: {
          url: link.url,
          icon: link.icon,
          label: link.label,
          active: link.active,
          sortOrder: link.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  const existingProjects = await db.select().from(projects);
  const existingProjectsBySlug = new Map(existingProjects.map((p) => [p.slug, p]));

  for (const project of payload.projects) {
    const existingProject = existingProjectsBySlug.get(project.slug);
    const thumbnail = shouldKeepExistingMedia(
      existingProject?.thumbnail,
      project.thumbnail,
      preserveUploadedMedia,
    );
    const heroImage = shouldKeepExistingMedia(
      existingProject?.heroImage,
      project.heroImage,
      preserveUploadedMedia,
    );
    const gallery = mergeGalleryPreservingCloud(
      existingProject?.gallery,
      project.gallery,
      preserveUploadedMedia,
    );

    await db
      .insert(projects)
      .values({
        ...project,
        thumbnail,
        heroImage,
        gallery,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: projects.slug,
        set: {
          title: project.title,
          shortDescription: project.shortDescription,
          fullDescription: project.fullDescription,
          category: project.category,
          status: project.status,
          role: project.role,
          featured: project.featured,
          published: project.published,
          sortOrder: project.sortOrder,
          techStack: project.techStack,
          features: project.features,
          challenges: project.challenges,
          solutions: project.solutions,
          lessonsLearned: project.lessonsLearned,
          futureImprovements: project.futureImprovements,
          links: project.links,
          timelineStart: project.timelineStart,
          timelineEnd: project.timelineEnd,
          thumbnail,
          heroImage,
          gallery,
          updatedAt: new Date(),
        },
      });
  }

  let totalSkillsUpserted = 0;
  for (const category of payload.skillCategories) {
    const [savedCat] = await db
      .insert(skillCategories)
      .values({
        slug: category.slug,
        name: category.name,
        icon: category.icon,
        sortOrder: category.sortOrder,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: skillCategories.slug,
        set: {
          name: category.name,
          icon: category.icon,
          sortOrder: category.sortOrder,
          updatedAt: new Date(),
        },
      })
      .returning({ id: skillCategories.id });

    for (const skill of category.skills) {
      await db
        .insert(skills)
        .values({
          categoryId: savedCat.id,
          name: skill.name,
          icon: skill.icon,
          proficiency: skill.proficiency,
          yearsOfExperience: skill.yearsOfExperience,
          sortOrder: skill.sortOrder,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [skills.categoryId, skills.name],
          set: {
            icon: skill.icon,
            proficiency: skill.proficiency,
            yearsOfExperience: skill.yearsOfExperience,
            sortOrder: skill.sortOrder,
            updatedAt: new Date(),
          },
        });
      totalSkillsUpserted += 1;
    }
  }

  for (const edu of payload.educations) {
    await db
      .insert(educations)
      .values({ ...edu, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: educations.slug,
        set: {
          institution: edu.institution,
          degree: edu.degree,
          startDate: edu.startDate,
          endDate: edu.endDate,
          cgpa: edu.cgpa,
          achievements: edu.achievements,
          relevantCoursework: edu.relevantCoursework,
          logo: edu.logo,
          sortOrder: edu.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  for (const exp of payload.experiences) {
    await db
      .insert(experiences)
      .values({ ...exp, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: experiences.slug,
        set: {
          company: exp.company,
          role: exp.role,
          location: exp.location,
          employmentType: exp.employmentType,
          startDate: exp.startDate,
          endDate: exp.endDate,
          description: exp.description,
          technologies: exp.technologies,
          responsibilities: exp.responsibilities,
          achievements: exp.achievements,
          companyUrl: exp.companyUrl,
          companyLogo: exp.companyLogo,
          sortOrder: exp.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  await db
    .insert(aboutContent)
    .values({
      key: "default",
      ...payload.about,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: aboutContent.key,
      set: {
        ...payload.about,
        updatedAt: new Date(),
      },
    });

  for (const item of payload.homepageItems) {
    await db
      .insert(homepageItems)
      .values({ ...item, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [homepageItems.sectionKey, homepageItems.slug],
        set: {
          numberLabel: item.numberLabel,
          title: item.title,
          description: item.description,
          iconName: item.iconName,
          sortOrder: item.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  for (const platform of payload.problemSolvingPlatforms) {
    await db
      .insert(problemSolvingPlatforms)
      .values({ ...platform, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: problemSolvingPlatforms.slug,
        set: {
          name: platform.name,
          handle: platform.handle,
          profileUrl: platform.profileUrl,
          category: platform.category,
          description: platform.description,
          badge: platform.badge,
          iconName: platform.iconName,
          accentColor: platform.accentColor,
          active: platform.active,
          sortOrder: platform.sortOrder,
          updatedAt: new Date(),
        },
      });
  }

  const existingResume = (await db.select().from(resumeDocuments))[0];
  const keepResumeUrl =
    preserveUploadedMedia &&
    existingResume?.filePublicId &&
    isCloudinaryUrl(existingResume.fileUrl);

  const resumeValues = {
    key: "default",
    fileUrl: keepResumeUrl ? existingResume.fileUrl : payload.resume.fileUrl,
    filePublicId: keepResumeUrl ? existingResume.filePublicId : payload.resume.filePublicId,
    fileFormat: payload.resume.fileFormat,
    fileSize: payload.resume.fileSize,
    lastUpdated: payload.resume.lastUpdated,
    available: payload.resume.available,
    versions: payload.resume.versions,
    highlights: payload.resume.highlights,
    updatedAt: new Date(),
  };

  await db
    .insert(resumeDocuments)
    .values(resumeValues)
    .onConflictDoUpdate({
      target: resumeDocuments.key,
      set: resumeValues,
    });

  for (const asset of payload.mediaAssets) {
    await db
      .insert(mediaAssets)
      .values({ ...asset, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: mediaAssets.publicId,
        set: {
          secureUrl: asset.secureUrl,
          resourceType: asset.resourceType,
          format: asset.format,
          width: asset.width,
          height: asset.height,
          bytes: asset.bytes,
          alt: asset.alt,
          folder: asset.folder,
          entityType: asset.entityType,
          entitySlug: asset.entitySlug,
          originalPath: asset.originalPath,
          updatedAt: new Date(),
        },
      });
  }

  for (const tombstone of payload.mediaAssetTombstones) {
    await db
      .insert(mediaAssetTombstones)
      .values({
        publicId: tombstone.publicId,
        secureUrl: tombstone.secureUrl,
        deletedAt: new Date(tombstone.deletedAt),
      })
      .onConflictDoUpdate({
        target: mediaAssetTombstones.publicId,
        set: {
          secureUrl: tombstone.secureUrl,
          deletedAt: new Date(tombstone.deletedAt),
        },
      });
  }

  return {
    profileSettings: 1,
    socialLinks: payload.socialLinks.length,
    projects: payload.projects.length,
    skillCategories: payload.skillCategories.length,
    skills: totalSkillsUpserted,
    educations: payload.educations.length,
    experiences: payload.experiences.length,
    aboutContent: 1,
    homepageItems: payload.homepageItems.length,
    problemSolvingPlatforms: payload.problemSolvingPlatforms.length,
    resumeDocuments: 1,
    mediaAssets: payload.mediaAssets.length,
    mediaAssetTombstones: payload.mediaAssetTombstones.length,
  };
}

export async function exportPortfolioDatabase(
  db: TPortfolioDatabase,
): Promise<TPortfolioExportPayload> {
  const [
    profileRows,
    socialRows,
    projectRows,
    categoryRows,
    skillRows,
    educationRows,
    experienceRows,
    aboutRows,
    homepageRows,
    platformRows,
    resumeRows,
    assetRows,
    tombstoneRows,
  ] = await Promise.all([
    db.select().from(profileSettings),
    db.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder), asc(socialLinks.id)),
    db.select().from(projects).orderBy(asc(projects.sortOrder), asc(projects.id)),
    db.select().from(skillCategories).orderBy(asc(skillCategories.sortOrder), asc(skillCategories.id)),
    db.select().from(skills).orderBy(asc(skills.sortOrder), asc(skills.id)),
    db.select().from(educations).orderBy(asc(educations.sortOrder), asc(educations.id)),
    db.select().from(experiences).orderBy(asc(experiences.sortOrder), asc(experiences.id)),
    db.select().from(aboutContent),
    db
      .select()
      .from(homepageItems)
      .orderBy(asc(homepageItems.sectionKey), asc(homepageItems.sortOrder), asc(homepageItems.id)),
    db
      .select()
      .from(problemSolvingPlatforms)
      .orderBy(asc(problemSolvingPlatforms.sortOrder), asc(problemSolvingPlatforms.id)),
    db.select().from(resumeDocuments),
    db.select().from(mediaAssets).orderBy(asc(mediaAssets.id)),
    db.select().from(mediaAssetTombstones).orderBy(asc(mediaAssetTombstones.deletedAt)),
  ]);

  const profileRow = profileRows[0];
  if (!profileRow) {
    throw new Error("profile_settings table is empty; database has not been seeded yet.");
  }

  const aboutRow = aboutRows[0];
  if (!aboutRow) {
    throw new Error("about_content table is empty; database has not been seeded yet.");
  }

  const resumeRow = resumeRows[0];
  if (!resumeRow) {
    throw new Error("resume_documents table is empty; database has not been seeded yet.");
  }

  const skillsByCatId = new Map<number, typeof skillRows>();
  for (const skill of skillRows) {
    const list = skillsByCatId.get(skill.categoryId) ?? [];
    list.push(skill);
    skillsByCatId.set(skill.categoryId, list);
  }

  return portfolioExportSchema.parse({
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: {
      brandName: profileRow.brandName,
      brandShortName: profileRow.brandShortName,
      brandInitial: profileRow.brandInitial,
      brandTagline: profileRow.brandTagline,
      heroName: profileRow.heroName,
      professionalTitle: profileRow.professionalTitle,
      shortIntroduction: profileRow.shortIntroduction,
      professionalSummary: profileRow.professionalSummary,
      status: profileRow.status,
      availability: profileRow.availability,
      statusBadgeText: profileRow.statusBadgeText,
      professionalPhoto: profileRow.professionalPhoto,
      ctaButtons: profileRow.ctaButtons,
      heroTechBadges: profileRow.heroTechBadges,
      contactEmail: profileRow.contactEmail,
      contactLocation: profileRow.contactLocation,
      contactResponseTime: profileRow.contactResponseTime,
      contactFormEnabled: profileRow.contactFormEnabled,
      problemSolvingLabel: profileRow.problemSolvingLabel,
      problemSolvingTitle: profileRow.problemSolvingTitle,
      problemSolvingSubtitle: profileRow.problemSolvingSubtitle,
      siteName: profileRow.siteName,
      siteDescription: profileRow.siteDescription,
      siteUrl: profileRow.siteUrl,
      siteLocale: profileRow.siteLocale,
      seoTitle: profileRow.seoTitle,
      seoDescription: profileRow.seoDescription,
      seoKeywords: profileRow.seoKeywords,
      ogTitle: profileRow.ogTitle,
      ogDescription: profileRow.ogDescription,
      ogImageUrl: profileRow.ogImageUrl,
      ogType: profileRow.ogType,
      ogLocale: profileRow.ogLocale,
      twitterCard: profileRow.twitterCard,
      robotsIndex: profileRow.robotsIndex,
      robotsFollow: profileRow.robotsFollow,
      robotsSitemap: profileRow.robotsSitemap,
      footerCopyright: profileRow.footerCopyright,
      footerShowSocialLinks: profileRow.footerShowSocialLinks,
      footerShowNavigation: profileRow.footerShowNavigation,
      footerStatusLabel: profileRow.footerStatusLabel,
    },
    socialLinks: socialRows.map((s) => ({
      platform: s.platform,
      url: s.url,
      icon: s.icon,
      label: s.label,
      active: s.active,
      sortOrder: s.sortOrder,
    })),
    projects: projectRows.map((p) => ({
      slug: p.slug,
      title: p.title,
      shortDescription: p.shortDescription,
      fullDescription: p.fullDescription,
      category: p.category,
      status: p.status,
      role: p.role,
      featured: p.featured,
      published: p.published,
      sortOrder: p.sortOrder,
      techStack: p.techStack,
      features: p.features,
      challenges: p.challenges,
      solutions: p.solutions,
      lessonsLearned: p.lessonsLearned,
      futureImprovements: p.futureImprovements,
      links: p.links,
      timelineStart: p.timelineStart,
      timelineEnd: p.timelineEnd,
      thumbnail: p.thumbnail,
      heroImage: p.heroImage,
      gallery: p.gallery,
    })),
    skillCategories: categoryRows.map((cat) => ({
      slug: cat.slug,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      skills: (skillsByCatId.get(cat.id) ?? []).map((sk) => ({
        name: sk.name,
        icon: sk.icon,
        proficiency: sk.proficiency,
        yearsOfExperience: sk.yearsOfExperience,
        sortOrder: sk.sortOrder,
      })),
    })),
    educations: educationRows.map((edu) => ({
      slug: edu.slug,
      institution: edu.institution,
      degree: edu.degree,
      startDate: edu.startDate,
      endDate: edu.endDate,
      cgpa: edu.cgpa,
      achievements: edu.achievements,
      relevantCoursework: edu.relevantCoursework,
      logo: edu.logo,
      sortOrder: edu.sortOrder,
    })),
    experiences: experienceRows.map((exp) => ({
      slug: exp.slug,
      company: exp.company,
      role: exp.role,
      location: exp.location,
      employmentType: exp.employmentType,
      startDate: exp.startDate,
      endDate: exp.endDate,
      description: exp.description,
      technologies: exp.technologies,
      responsibilities: exp.responsibilities,
      achievements: exp.achievements,
      companyUrl: exp.companyUrl,
      companyLogo: exp.companyLogo,
      sortOrder: exp.sortOrder,
    })),
    about: {
      biography: aboutRow.biography,
      programmingJourney: aboutRow.programmingJourney,
      careerGoals: aboutRow.careerGoals,
      interests: aboutRow.interests,
      hobbies: aboutRow.hobbies,
      personality: aboutRow.personality,
      coreValues: aboutRow.coreValues,
      funFacts: aboutRow.funFacts,
      youtubeVideoUrl: aboutRow.youtubeVideoUrl,
    },
    homepageItems: [...homepageRows]
      .sort((a, b) => {
        const secDiff =
          (HOMEPAGE_SECTION_ORDER[a.sectionKey] ?? 99) -
          (HOMEPAGE_SECTION_ORDER[b.sectionKey] ?? 99);
        if (secDiff !== 0) return secDiff;
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return a.id - b.id;
      })
      .map((item) => ({
        sectionKey: item.sectionKey,
        slug: item.slug,
        numberLabel: item.numberLabel,
        title: item.title,
        description: item.description,
        iconName: item.iconName,
        sortOrder: item.sortOrder,
      })),
    problemSolvingPlatforms: platformRows.map((p) => ({
      slug: p.slug,
      name: p.name,
      handle: p.handle,
      profileUrl: p.profileUrl,
      category: p.category,
      description: p.description,
      badge: p.badge,
      iconName: p.iconName,
      accentColor: p.accentColor,
      active: p.active,
      sortOrder: p.sortOrder,
    })),
    resume: {
      fileUrl: resumeRow.fileUrl,
      filePublicId: resumeRow.filePublicId,
      fileFormat: resumeRow.fileFormat,
      fileSize: resumeRow.fileSize,
      lastUpdated: resumeRow.lastUpdated,
      available: resumeRow.available,
      versions: resumeRow.versions,
      highlights: resumeRow.highlights,
    },
    mediaAssets: assetRows.map((a) => ({
      publicId: a.publicId,
      secureUrl: a.secureUrl,
      resourceType: a.resourceType,
      format: a.format,
      width: a.width,
      height: a.height,
      bytes: a.bytes,
      alt: a.alt,
      folder: a.folder,
      entityType: a.entityType,
      entitySlug: a.entitySlug,
      originalPath: a.originalPath,
    })),
    mediaAssetTombstones: tombstoneRows.map((tombstone) => ({
      publicId: tombstone.publicId,
      secureUrl: tombstone.secureUrl,
      deletedAt: tombstone.deletedAt.toISOString(),
    })),
  });
}

const HOMEPAGE_SECTION_ORDER: Record<string, number> = {
  philosophy: 0,
  why_work_with_me: 1,
  current_learning: 2,
};

function stableJson(value: unknown): string {
  return JSON.stringify(value);
}

export async function verifyMigrationParity(
  db: TPortfolioDatabase,
  expectedInput?: TPortfolioExportPayload,
): Promise<IParityReport> {
  const expected = expectedInput ?? getLegacyPortfolioSnapshot();
  const actual = await exportPortfolioDatabase(db);
  const mismatches: string[] = [];

  const counts: IParityReport["counts"] = {
    socialLinks: { expected: expected.socialLinks.length, actual: actual.socialLinks.length },
    projects: { expected: expected.projects.length, actual: actual.projects.length },
    skillCategories: {
      expected: expected.skillCategories.length,
      actual: actual.skillCategories.length,
    },
    skills: {
      expected: expected.skillCategories.reduce((acc, c) => acc + c.skills.length, 0),
      actual: actual.skillCategories.reduce((acc, c) => acc + c.skills.length, 0),
    },
    educations: { expected: expected.educations.length, actual: actual.educations.length },
    experiences: { expected: expected.experiences.length, actual: actual.experiences.length },
    homepageItems: {
      expected: expected.homepageItems.length,
      actual: actual.homepageItems.length,
    },
    problemSolvingPlatforms: {
      expected: expected.problemSolvingPlatforms.length,
      actual: actual.problemSolvingPlatforms.length,
    },
  };

  for (const [key, pair] of Object.entries(counts)) {
    if (pair.actual !== pair.expected) {
      mismatches.push(`Count mismatch on ${key}: expected ${pair.expected}, got ${pair.actual}`);
    }
  }

  if (actual.profile.brandName !== expected.profile.brandName) {
    mismatches.push("profile.brandName mismatch");
  }
  if (actual.profile.heroName !== expected.profile.heroName) {
    mismatches.push("profile.heroName mismatch");
  }
  if (actual.profile.contactEmail !== expected.profile.contactEmail) {
    mismatches.push("profile.contactEmail mismatch");
  }
  if (stableJson(actual.profile.seoKeywords) !== stableJson(expected.profile.seoKeywords)) {
    mismatches.push("profile.seoKeywords mismatch");
  }
  if (stableJson(actual.profile.ctaButtons) !== stableJson(expected.profile.ctaButtons)) {
    mismatches.push("profile.ctaButtons mismatch");
  }

  for (const expProj of expected.projects) {
    const actProj = actual.projects.find((p) => p.slug === expProj.slug);
    if (!actProj) {
      mismatches.push(`Missing migrated project: ${expProj.slug}`);
      continue;
    }
    if (actProj.title !== expProj.title || actProj.shortDescription !== expProj.shortDescription) {
      mismatches.push(`Content mismatch on project: ${expProj.slug}`);
    }
    if (stableJson(actProj.techStack) !== stableJson(expProj.techStack)) {
      mismatches.push(`TechStack mismatch on project: ${expProj.slug}`);
    }
    if (stableJson(actProj.features) !== stableJson(expProj.features)) {
      mismatches.push(`Features mismatch on project: ${expProj.slug}`);
    }
    if (actProj.gallery.length !== expProj.gallery.length) {
      mismatches.push(`Gallery length mismatch on project: ${expProj.slug}`);
    }
  }

  for (const expCat of expected.skillCategories) {
    const actCat = actual.skillCategories.find((c) => c.slug === expCat.slug);
    if (!actCat) {
      mismatches.push(`Missing skill category: ${expCat.name}`);
      continue;
    }
    if (stableJson(actCat.skills.map((s) => s.name)) !== stableJson(expCat.skills.map((s) => s.name))) {
      mismatches.push(`Skills mismatch inside category: ${expCat.name}`);
    }
  }

  if (stableJson(actual.about) !== stableJson(expected.about)) {
    mismatches.push("about_content mismatch");
  }

  for (const expEdu of expected.educations) {
    const actEdu = actual.educations.find((e) => e.slug === expEdu.slug);
    if (!actEdu || actEdu.cgpa !== expEdu.cgpa || actEdu.institution !== expEdu.institution) {
      mismatches.push(`Education mismatch: ${expEdu.institution} - ${expEdu.degree}`);
    }
  }

  if (stableJson(actual.homepageItems) !== stableJson(expected.homepageItems)) {
    mismatches.push("homepage_items mismatch");
  }

  if (
    stableJson(actual.problemSolvingPlatforms) !==
    stableJson(expected.problemSolvingPlatforms)
  ) {
    mismatches.push("problem_solving_platforms mismatch");
  }

  if (actual.resume.lastUpdated !== expected.resume.lastUpdated || !actual.resume.fileUrl) {
    mismatches.push("resume_documents mismatch");
  }

  return {
    ok: mismatches.length === 0,
    mismatches,
    counts,
  };
}
