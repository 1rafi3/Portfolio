import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminApiSession: vi.fn(),
  requireAdminSession: vi.fn(),
  getDb: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
  revalidatePath: mocks.revalidatePath,
  unstable_noStore: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/auth/session", () => ({
  requireAdminApiSession: mocks.requireAdminApiSession,
  requireAdminSession: mocks.requireAdminSession,
}));

vi.mock("@/db", () => ({
  getDb: mocks.getDb,
  isDatabaseConfigured: () => true,
}));

import { getAdminContactInboxData, getAdminGlobalSiteSettingsPageData } from "@/db/cms-queries";
import {
  deleteContactMessageAction,
  updateContactMessageStatusAction,
  updateGlobalSiteSettingsAction,
} from "@/lib/cms/actions";
import { parseContactInboxFilter } from "@/lib/cms/contact-inbox-service";
import { globalSiteSettingsSchema } from "@/lib/cms/site-settings-service";
import { mapSnapshotProfile } from "@/db/repository";
import { getLegacyPortfolioSnapshot } from "@/db/snapshot";
import { createPageMetadata, createRootMetadata } from "@/lib/site-metadata";
import { contactMessages, profileSettings } from "@/db/schema";
import type { TPortfolioDatabase } from "@/db";
import { collectMediaReferencesMap } from "@/lib/cms/media-service";

const validSiteSettings = {
  siteName: "Portfolio",
  siteUrl: "https://portfolio.example",
  seoTitle: "Portfolio | Full-Stack Developer",
  seoDescription: "A portfolio of software projects and experience.",
  seoKeywords: ["portfolio", "software"],
  ogTitle: "Portfolio",
  ogDescription: "Software projects and experience.",
  ogImageUrl: "https://portfolio.example/social.png",
  robotsIndex: true,
  robotsFollow: true,
  robotsSitemap: true,
};

function createFakeDb() {
  const update = vi.fn((table: unknown) => ({
    set: vi.fn((values: Record<string, unknown>) => ({
      where: vi.fn(() => ({
        returning: vi.fn(async () => {
          if (table === contactMessages) {
            return [{ id: 42, status: values.status }];
          }
          if (table === profileSettings) {
            return [values];
          }
          throw new Error("Unexpected update table.");
        }),
      })),
    })),
  }));
  const deleteFrom = vi.fn((table: unknown) => ({
    where: vi.fn(() => ({
      returning: vi.fn(async () => {
        if (table !== contactMessages) throw new Error("Unexpected delete table.");
        return [{ id: 42 }];
      }),
    })),
  }));

  return { update, delete: deleteFrom };
}

function adminWithRole(role: "owner" | "admin" | "editor") {
  return {
    id: 1,
    email: "admin@example.com",
    username: "admin",
    name: "Admin",
    role,
    sessionId: "session",
    sessionExpiresAt: new Date("2026-01-01T00:00:00.000Z"),
    lastLoginAt: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdminApiSession.mockResolvedValue({
    ok: true,
    admin: adminWithRole("owner"),
  });
  mocks.requireAdminSession.mockResolvedValue(adminWithRole("owner"));
  mocks.getDb.mockReturnValue(createFakeDb());
});

describe("Phase 6 contact inbox", () => {
  it("validates filters and bounds pagination", () => {
    expect(parseContactInboxFilter({ q: "  hello ", status: "unread", page: "3" })).toEqual({
      q: "hello",
      status: "unread",
      page: 3,
    });
    expect(() => parseContactInboxFilter({ q: "x", status: "invalid", page: "1" })).toThrow();
    expect(() => parseContactInboxFilter({ q: "x".repeat(121) })).toThrow();
  });

  it("blocks editor access to inbox reads and status mutations", async () => {
    mocks.requireAdminSession.mockResolvedValue(adminWithRole("editor"));
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: true,
      admin: adminWithRole("editor"),
    });

    await expect(getAdminContactInboxData()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getAdminGlobalSiteSettingsPageData()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
    const result = await updateContactMessageStatusAction(42, "read");

    expect(result).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(mocks.getDb.mock.results[0]?.value.update).not.toHaveBeenCalled();
  });

  it("persists status changes and deletion, then invalidates inbox views", async () => {
    const db = createFakeDb();
    mocks.getDb.mockReturnValue(db);

    const updated = await updateContactMessageStatusAction(42, "replied");
    const deleted = await deleteContactMessageAction(42);

    expect(updated).toMatchObject({
      ok: true,
      data: { id: 42, status: "replied" },
    });
    expect(deleted).toMatchObject({ ok: true, data: { deletedId: 42 } });
    expect(db.update).toHaveBeenCalledWith(contactMessages);
    expect(db.delete).toHaveBeenCalledWith(contactMessages);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/messages");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/messages/42");
  });

  it("rejects unsupported status values before writing", async () => {
    const db = createFakeDb();
    mocks.getDb.mockReturnValue(db);

    const result = await updateContactMessageStatusAction(42, "resolved");

    expect(result).toMatchObject({ ok: false, code: "VALIDATION_ERROR" });
    expect(db.update).not.toHaveBeenCalled();
  });
});

describe("Phase 6 global SEO settings", () => {
  it("requires secure normalized site and social image URLs", () => {
    expect(globalSiteSettingsSchema.safeParse(validSiteSettings).success).toBe(true);
    expect(
      globalSiteSettingsSchema.safeParse({
        ...validSiteSettings,
        siteUrl: "http://portfolio.example",
      }).success,
    ).toBe(false);
    expect(
      globalSiteSettingsSchema.safeParse({
        ...validSiteSettings,
        siteUrl: "https://portfolio.example/path",
      }).success,
    ).toBe(false);
    expect(
      globalSiteSettingsSchema.safeParse({
        ...validSiteSettings,
        ogImageUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });

  it("saves settings and revalidates public metadata routes", async () => {
    const db = createFakeDb();
    mocks.getDb.mockReturnValue(db);

    const result = await updateGlobalSiteSettingsAction(validSiteSettings);

    expect(result).toMatchObject({
      ok: true,
      data: {
        siteUrl: "https://portfolio.example",
        ogImageUrl: "https://portfolio.example/social.png",
      },
    });
    expect(db.update).toHaveBeenCalledWith(profileSettings);
    expect(mocks.revalidateTag).toHaveBeenCalledWith("portfolio:profile");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/robots.txt");
  });

  it("emits canonical and social metadata with safe profile defaults", () => {
    const profile = mapSnapshotProfile(getLegacyPortfolioSnapshot());
    const root = createRootMetadata(profile);
    const page = createPageMetadata(profile, {
      title: "About",
      pathname: "/about",
      description: "About the portfolio owner.",
    });
    const fallbackPage = createPageMetadata(profile, {
      title: "Blog",
      pathname: "/blog",
    });

    expect(root.metadataBase?.toString()).toBe(new URL(profile.site.url).toString());
    expect(root.openGraph?.title).toBe(profile.seo.openGraph.title);
    expect(page.alternates?.canonical).toBe("/about");
    expect(page.description).toBe("About the portfolio owner.");
    expect(fallbackPage.description).toBe(profile.seo.description);
    expect(fallbackPage.openGraph?.description).toBe(profile.seo.openGraph.description);
  });

  it("tracks Cloudinary Open Graph URLs as profile media references", async () => {
    const ogImageUrl =
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1234567890/portfolio/social-card.png";
    const fakeDb = {
      select: () => ({
        from: (table: unknown) =>
          Promise.resolve(
            table === profileSettings
              ? [
                  {
                    id: 1,
                    key: "default",
                    brandName: "Portfolio",
                    professionalPhoto: null,
                    ogImageUrl,
                  },
                ]
              : [],
          ),
      }),
    } as unknown as TPortfolioDatabase;

    const references = await collectMediaReferencesMap(fakeDb);

    expect(references.byPublicId.get("portfolio/social-card")).toContainEqual(
      expect.objectContaining({ entityType: "profile", field: "ogImageUrl" }),
    );
    expect(references.byUrl.get(ogImageUrl)).toContainEqual(
      expect.objectContaining({ entityType: "profile", field: "ogImageUrl" }),
    );
  });
});
