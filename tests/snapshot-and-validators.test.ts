import { describe, expect, it } from "vitest";

import { getLegacyPortfolioSnapshot, portfolioExportSchema, toSlug } from "@/db/snapshot";
import { contactApiPayloadSchema, contactFormSchema } from "@/lib/validators";

describe("toSlug", () => {
  it("normalizes ampersands, punctuation, spaces, and case", () => {
    expect(toSlug("Backend & Database")).toBe("backend-and-database");
    expect(toSlug("  CS Fundamentals & Problem Solving!  ")).toBe(
      "cs-fundamentals-and-problem-solving",
    );
    expect(toSlug("C++ / Python 3")).toBe("c-python-3");
  });
});

describe("getLegacyPortfolioSnapshot", () => {
  it("validates cleanly against portfolioExportSchema and preserves all portfolio entities", () => {
    const raw = getLegacyPortfolioSnapshot();
    const parsed = portfolioExportSchema.parse(raw);

    expect(parsed.version).toBe(1);
    expect(parsed.profile.heroName).toBe("MD Sheik Rafiwol Karim Rafi");
    expect(parsed.profile.contactEmail).toBe("rwolkorimrafi@gmail.com");
    expect(parsed.socialLinks.length).toBe(3);

    expect(parsed.projects.map((p) => p.slug)).toEqual([
      "rentnest",
      "intellistudy-ai",
      "qurbani-market",
      "a09-client",
    ]);

    expect(parsed.skillCategories).toHaveLength(6);
    const totalSkills = parsed.skillCategories.reduce((sum, cat) => sum + cat.skills.length, 0);
    expect(totalSkills).toBe(29);

    const allSkillNames = parsed.skillCategories.flatMap((c) => c.skills.map((s) => s.name));
    expect(allSkillNames).toContain("DSA");
    expect(allSkillNames).toContain("Competitive Programming (CP)");
    expect(allSkillNames).toContain("MySQL");
    expect(allSkillNames).toContain("XAMPP");
    expect(allSkillNames).toContain("NetBeans");

    expect(parsed.educations).toHaveLength(3);
    expect(parsed.educations[2]?.cgpa).toBe("3.92");

    expect(parsed.homepageItems.filter((i) => i.sectionKey === "philosophy")).toHaveLength(4);
    expect(parsed.homepageItems.filter((i) => i.sectionKey === "why_work_with_me")).toHaveLength(4);
    expect(parsed.homepageItems.filter((i) => i.sectionKey === "current_learning")).toHaveLength(
      4,
    );

    expect(parsed.problemSolvingPlatforms.map((p) => p.slug)).toEqual([
      "codeforces",
      "leetcode",
      "beecrowd",
      "hackerrank",
    ]);
    expect(parsed.resume.available).toBe(true);
    expect(parsed.resume.fileFormat).toBe("pdf");
    expect(parsed.mediaAssetTombstones).toEqual([]);
  });

  it("only accepts HTTPS Cloudinary URLs for media tombstones", () => {
    const raw = getLegacyPortfolioSnapshot();
    const payload = {
      ...raw,
      mediaAssetTombstones: [
        {
          publicId: "portfolio/deleted-image",
          secureUrl: "https://res.cloudinary.com/example/image/upload/deleted-image.jpg",
          deletedAt: "2025-01-01T00:00:00.000Z",
        },
      ],
    };

    expect(portfolioExportSchema.parse(payload).mediaAssetTombstones).toHaveLength(1);
    expect(
      portfolioExportSchema.safeParse({
        ...payload,
        mediaAssetTombstones: [
          { ...payload.mediaAssetTombstones[0], secureUrl: "https://attacker.example/file" },
        ],
      }).success,
    ).toBe(false);
    expect(
      portfolioExportSchema.safeParse({
        ...payload,
        mediaAssetTombstones: [
          {
            ...payload.mediaAssetTombstones[0],
            secureUrl: "http://res.cloudinary.com/example/image/upload/deleted-image.jpg",
          },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("contact validators", () => {
  it("accepts valid form data and normalizes whitespace and email casing", () => {
    const parsed = contactFormSchema.parse({
      name: "  Alice Doe  ",
      email: "  ALICE@Example.COM ",
      subject: "  Project Collaboration  ",
      message: "  Hello, I would love to discuss building a Next.js platform together.  ",
    });

    expect(parsed.name).toBe("Alice Doe");
    expect(parsed.email).toBe("alice@example.com");
    expect(parsed.subject).toBe("Project Collaboration");
  });

  it("rejects control characters and URLs inside name or subject", () => {
    const urlInName = contactFormSchema.safeParse({
      name: "Visit https://spam.example",
      email: "user@example.com",
      subject: "Valid subject",
      message: "This is a valid message body.",
    });
    expect(urlInName.success).toBe(false);

    const urlInSubject = contactFormSchema.safeParse({
      name: "Bob Smith",
      email: "bob@example.com",
      subject: "Check http://evil.example now",
      message: "This is a valid message body.",
    });
    expect(urlInSubject.success).toBe(false);

    const ctrlChar = contactFormSchema.safeParse({
      name: "Bob\u0007Smith",
      email: "bob@example.com",
      subject: "Valid subject",
      message: "This is a valid message body.",
    });
    expect(ctrlChar.success).toBe(false);
  });

  it("rejects excessive links in message while allowing up to 3 links", () => {
    const okPayload = contactApiPayloadSchema.safeParse({
      name: "Jane Developer",
      email: "jane@example.com",
      subject: "Portfolio inquiry",
      message:
        "See https://a.example and https://b.example and https://c.example for reference.",
      formStartedAt: 1_700_000_000_000,
    });
    expect(okPayload.success).toBe(true);

    const tooManyLinks = contactApiPayloadSchema.safeParse({
      name: "Jane Developer",
      email: "jane@example.com",
      subject: "Portfolio inquiry",
      message:
        "Links: https://a.example https://b.example https://c.example https://d.example",
    });
    expect(tooManyLinks.success).toBe(false);
  });
});
