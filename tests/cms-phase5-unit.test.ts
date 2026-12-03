import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { POST as mediaUploadPost } from "@/app/api/admin/media/upload/route";
import { PORTFOLIO_CACHE_TAGS } from "@/db/queries";
import {
  activateResumeMediaAssetAction,
  createHomepageItemAction,
  createSocialLinkAction,
  deleteHomepageItemAction,
  deleteMediaAssetAction,
  deleteSocialLinkAction,
  registerUploadedMediaAssetAction,
  reorderHomepageItemsAction,
  reorderSocialLinksAction,
  replaceMediaAssetAction,
  toggleSocialLinkActiveAction,
  updateHomepageItemAction,
  updateMediaAssetMetadataAction,
  updateProfileAboutAction,
  updateResumeDocumentAction,
  updateSocialLinkAction,
} from "@/lib/cms/actions";
import {
  invalidateHomepageCache,
  invalidateMediaAffectedCaches,
  invalidateProfileAndAboutCache,
  invalidateResumeCache,
  invalidateSocialLinksCache,
} from "@/lib/cms/cache";
import {
  ABOUT_SAMPLE,
  PROFILE_SAMPLE,
} from "./phase5-test-fixtures";
import {
  aboutUpdateInputSchema,
  isSafeSocialUrl,
  mediaRegisterInputSchema,
  mediaUploadRequestSchema,
  profileAboutInputSchema,
  resumeUpdateInputSchema,
  socialLinkInputSchema,
  homepageItemInputSchema,
} from "@/lib/cms/validators";
import { extractYouTubeVideoId } from "@/lib/youtube";

beforeEach(() => {
  mocks.requireAdminApiSession.mockReset();
  mocks.getDb.mockReset();
  mocks.revalidateTag.mockReset();
  mocks.revalidatePath.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Phase 5 validators (Profile, About, Homepage, Social, Resume, Media)", () => {
  it("validates social URLs including safe mailto while rejecting XSS schemes", () => {
    expect(isSafeSocialUrl("https://github.com/1rafi3")).toBe(true);
    expect(isSafeSocialUrl("mailto:rwolkorimrafi@gmail.com")).toBe(true);
    expect(isSafeSocialUrl("/contact")).toBe(true);

    expect(isSafeSocialUrl("")).toBe(false);
    expect(isSafeSocialUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeSocialUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeSocialUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeSocialUrl("//evil.example.com")).toBe(false);
    expect(isSafeSocialUrl("mailto:invalid-email")).toBe(false);

    expect(
      socialLinkInputSchema.safeParse({
        platform: "GitHub",
        url: "javascript:alert(1)",
        icon: "github",
        label: "GitHub",
      }).success,
    ).toBe(false);
  });

  it("normalizes supported YouTube URLs and rejects untrusted or malformed hosts", () => {
    const canonical = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const acceptedUrls = [
      canonical,
      "https://youtu.be/dQw4w9WgXcQ?t=12",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ];

    for (const youtubeVideoUrl of acceptedUrls) {
      const parsed = aboutUpdateInputSchema.safeParse({
        ...ABOUT_SAMPLE,
        youtubeVideoUrl,
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.youtubeVideoUrl).toBe(canonical);
      }
    }

    for (const youtubeVideoUrl of [
      "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
      "https://youtu.be.evil.example/dQw4w9WgXcQ",
      "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/embed/not-a-video-id",
      "https://attacker.example/embed/dQw4w9WgXcQ",
    ]) {
      expect(
        aboutUpdateInputSchema.safeParse({
          ...ABOUT_SAMPLE,
          youtubeVideoUrl,
        }).success,
      ).toBe(false);
    }

    expect(extractYouTubeVideoId("https://attacker.example/embed/dQw4w9WgXcQ")).toBeNull();
    const cleared = aboutUpdateInputSchema.safeParse({
      ...ABOUT_SAMPLE,
      youtubeVideoUrl: "",
    });
    expect(cleared.success && cleared.data.youtubeVideoUrl).toBeNull();
  });

  it("validates Profile & About, Homepage, and Resume schemas", () => {
    expect(
      profileAboutInputSchema.safeParse({
        profile: PROFILE_SAMPLE,
        about: ABOUT_SAMPLE,
      }).success,
    ).toBe(true);

    expect(
      profileAboutInputSchema.safeParse({
        profile: { ...PROFILE_SAMPLE, contactEmail: "not-an-email" },
        about: ABOUT_SAMPLE,
      }).success,
    ).toBe(false);

    expect(
      profileAboutInputSchema.safeParse({
        profile: PROFILE_SAMPLE,
        about: { ...ABOUT_SAMPLE, biography: [] },
      }).success,
    ).toBe(false);

    expect(
      homepageItemInputSchema.safeParse({
        sectionKey: "philosophy",
        numberLabel: "05",
        title: "Automated Reliability",
        description: "Tested databases and verified migrations.",
      }).success,
    ).toBe(true);

    expect(
      resumeUpdateInputSchema.safeParse({
        fileUrl: "javascript:alert(1)",
        lastUpdated: "2026-11",
        available: true,
      }).success,
    ).toBe(false);

    expect(
      resumeUpdateInputSchema.safeParse({
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/portfolio/resume/cv.pdf",
        filePublicId: "portfolio/resume/cv",
        fileSize: "180 KB",
        lastUpdated: "2026-11",
        available: true,
        versions: [
          {
            label: "Full-Stack CV",
            locale: "en",
            url: "/resume/resume.pdf",
            size: "180 KB",
          },
        ],
        highlights: ["Next.js & PostgreSQL systems"],
      }).success,
    ).toBe(true);
  });

  it("enforces strict MIME, extension, and size limits for media uploads", () => {
    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "hero-banner.webp",
        mimeType: "image/webp",
        fileSizeBytes: 512_000,
        resourceType: "image",
        entityType: "project",
        entitySlug: "rentnest",
      }).success,
    ).toBe(true);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "resume.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 240_000,
        resourceType: "raw",
        entityType: "resume",
        entitySlug: "cv",
      }).success,
    ).toBe(true);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "max-size.png",
        mimeType: "image/png",
        fileSizeBytes: 3 * 1024 * 1024,
        resourceType: "image",
      }).success,
    ).toBe(true);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "too-large.png",
        mimeType: "image/png",
        fileSizeBytes: 3 * 1024 * 1024 + 1,
        resourceType: "image",
      }).success,
    ).toBe(false);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "demo.mp4",
        mimeType: "video/mp4",
        fileSizeBytes: 512_000,
        resourceType: "video",
      }).success,
    ).toBe(false);

    expect(
      mediaRegisterInputSchema.safeParse({
        publicId: "portfolio/demo/video",
        secureUrl: "https://res.cloudinary.com/demo-cloud/video/upload/v1/demo.mp4",
        resourceType: "video",
      }).success,
    ).toBe(false);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "payload.svg",
        mimeType: "image/svg+xml",
        fileSizeBytes: 1200,
        resourceType: "image",
      }).success,
    ).toBe(false);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "huge.png",
        mimeType: "image/png",
        fileSizeBytes: 15 * 1024 * 1024,
        resourceType: "image",
      }).success,
    ).toBe(false);

    expect(
      mediaUploadRequestSchema.safeParse({
        fileName: "fake.png",
        mimeType: "image/jpeg",
        fileSizeBytes: 1200,
        resourceType: "image",
      }).success,
    ).toBe(false);

    expect(
      mediaRegisterInputSchema.safeParse({
        publicId: "portfolio/test",
        secureUrl: "http://insecure.example.com/test.png",
        resourceType: "image",
      }).success,
    ).toBe(false);
  });
});

describe("Cloudinary media upload API (/api/admin/media/upload)", () => {
  it("blocks cross-origin CSRF, unauthenticated users, and non-admin roles", async () => {
    const csrfRes = await mediaUploadPost(
      new Request("http://localhost:3000/api/admin/media/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(csrfRes.status).toBe(403);

    mocks.requireAdminApiSession.mockResolvedValueOnce({
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });
    const unauthRes = await mediaUploadPost(
      new Request("http://localhost:3000/api/admin/media/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(unauthRes.status).toBe(401);

    mocks.requireAdminApiSession.mockResolvedValueOnce({
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Insufficient permissions.",
    });
    const forbiddenRes = await mediaUploadPost(
      new Request("http://localhost:3000/api/admin/media/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(forbiddenRes.status).toBe(403);
  });

  it("rejects oversized raw bodies at the server boundary before Cloudinary is called", async () => {
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: true,
      admin: {
        id: 1,
        email: "owner@example.com",
        username: "owner",
        name: "Owner",
        role: "owner",
      },
    });

    const body = new Uint8Array(3 * 1024 * 1024 + 1);
    const oversizedRes = await mediaUploadPost(
      new Request("http://localhost:3000/api/admin/media/upload", {
        method: "POST",
        headers: {
          "Content-Type": "image/png",
          Origin: "http://localhost:3000",
          "X-Media-Metadata": encodeURIComponent(
            JSON.stringify({
              fileName: "oversized.png",
              mimeType: "image/png",
              resourceType: "image",
            }),
          ),
        },
        body,
      }),
    );
    expect(oversizedRes.status).toBe(413);
    const oversizedJson = (await oversizedRes.json()) as { code: string };
    expect(oversizedJson.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("rejects invalid metadata and ignores a client-provided file size", async () => {
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: true,
      admin: {
        id: 1,
        email: "owner@example.com",
        username: "owner",
        name: "Owner",
        role: "owner",
      },
    });
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "");
    vi.stubEnv("CLOUDINARY_API_KEY", "");
    vi.stubEnv("CLOUDINARY_API_SECRET", "");

    const invalidRes = await mediaUploadPost(
      new Request("http://localhost:3000/api/admin/media/upload", {
        method: "POST",
        headers: {
          "Content-Type": "image/svg+xml",
          Origin: "http://localhost:3000",
          "X-Media-Metadata": encodeURIComponent(
            JSON.stringify({
              fileName: "payload.svg",
              mimeType: "image/svg+xml",
              fileSizeBytes: 1,
              resourceType: "image",
            }),
          ),
        },
        body: new Uint8Array([1, 2, 3]),
      }),
    );
    expect(invalidRes.status).toBe(400);

    const sizeClaimRes = await mediaUploadPost(
      new Request("http://localhost:3000/api/admin/media/upload", {
        method: "POST",
        headers: {
          "Content-Type": "image/webp",
          Origin: "http://localhost:3000",
          "X-Media-Metadata": encodeURIComponent(
            JSON.stringify({
              fileName: "cover.webp",
              mimeType: "image/webp",
              fileSizeBytes: 1,
              resourceType: "image",
            }),
          ),
        },
        body: new Uint8Array([1, 2, 3]),
      }),
    );
    expect(sizeClaimRes.status).toBe(503);
    const sizeClaimJson = (await sizeClaimRes.json()) as { code: string };
    expect(sizeClaimJson.code).toBe("CLOUDINARY_UNCONFIGURED");
  });
});

describe("Phase 5 Server Actions authorization and targeted cache invalidation", () => {
  it("blocks every Phase 5 mutation when unauthenticated or non-admin without touching DB", async () => {
    mocks.requireAdminApiSession.mockResolvedValue({
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });

    const unauthResults = await Promise.all([
      updateProfileAboutAction({ profile: PROFILE_SAMPLE, about: ABOUT_SAMPLE }),
      createHomepageItemAction({
        sectionKey: "philosophy",
        title: "X",
        description: "Y",
      }),
      updateHomepageItemAction(1, {}),
      deleteHomepageItemAction(1),
      reorderHomepageItemsAction("philosophy", [1]),
      createSocialLinkAction({
        platform: "GitHub",
        url: "https://github.com/u",
        icon: "github",
        label: "GitHub",
      }),
      updateSocialLinkAction(1, {}),
      toggleSocialLinkActiveAction(1, false),
      deleteSocialLinkAction(1),
      reorderSocialLinksAction([1]),
      updateResumeDocumentAction({ fileUrl: "/resume/resume.pdf", lastUpdated: "2026-11" }),
      activateResumeMediaAssetAction(1),
      registerUploadedMediaAssetAction({}),
      updateMediaAssetMetadataAction(1, {}),
      replaceMediaAssetAction(1, {}),
      deleteMediaAssetAction(1),
    ]);

    for (const res of unauthResults) {
      expect(res).toEqual({
        ok: false,
        code: "UNAUTHORIZED",
        message: "Authentication required.",
      });
    }
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.revalidateTag).not.toHaveBeenCalled();

    mocks.requireAdminApiSession.mockResolvedValue({
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Insufficient permissions.",
    });
    const forbiddenRes = await deleteSocialLinkAction(1);
    expect(forbiddenRes).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("triggers domain-specific targeted cache invalidation helpers", () => {
    invalidateProfileAndAboutCache();
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.profile);
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.about);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/about");

    mocks.revalidateTag.mockClear();
    mocks.revalidatePath.mockClear();

    invalidateHomepageCache();
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.homepage);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/");

    mocks.revalidateTag.mockClear();
    invalidateSocialLinksCache();
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.social);
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.profile);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/contact");

    mocks.revalidateTag.mockClear();
    invalidateResumeCache();
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.resume);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/resume");

    mocks.revalidateTag.mockClear();
    invalidateMediaAffectedCaches({
      projectSlugs: ["rentnest"],
      touchesResume: true,
    });
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.projects);
    expect(mocks.revalidateTag).toHaveBeenCalledWith(PORTFOLIO_CACHE_TAGS.resume);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/projects/rentnest");
  });
});
