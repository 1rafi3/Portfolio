import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TPortfolioDatabase } from "@/db";
import {
  educations,
  experiences,
  mediaAssetTombstones,
  mediaAssets,
  profileSettings,
  projects,
  resumeDocuments,
} from "@/db/schema";
import type { ICloudinaryClient } from "@/lib/cloudinary";
import {
  collectMediaReferencesMap,
  deleteMediaAssetSafely,
} from "@/lib/cms/media-service";

const ASSET = {
  id: 1,
  publicId: "portfolio/test/asset",
  secureUrl:
    "https://res.cloudinary.com/demo-cloud/image/upload/v123/portfolio/test/asset.webp",
  resourceType: "image",
  format: "webp",
  bytes: 1024,
  alt: "Test asset",
  folder: "portfolio/test",
  entityType: null,
  entitySlug: null,
  originalPath: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  isDeleting: false,
} as const;

interface IFakeSelectQuery extends Promise<unknown[]> {
  where(): IFakeSelectQuery;
  limit(): Promise<unknown[]>;
}

function fakeDatabase(
  rows: Map<unknown, unknown[]>,
  deleteRow: () => Promise<void> = async () => {},
): TPortfolioDatabase {
  let assetRow: Record<string, unknown> = { ...ASSET };
  const database = {
    select: () => ({
      from(table: unknown) {
        const resultRows =
          table === mediaAssets ? [assetRow] : (rows.get(table) ?? []);
        let query: IFakeSelectQuery;
        query = Object.assign(Promise.resolve(resultRows), {
          where: () => query,
          limit: async () => resultRows,
        }) as IFakeSelectQuery;
        return query;
      },
    }),
    delete: () => ({
      where: deleteRow,
    }),
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          return {
            where() {
              let updated = false;
              if (table === mediaAssets) {
                if (
                  values.isDeleting === true &&
                  assetRow.isDeleting === false
                ) {
                  assetRow = { ...assetRow, ...values };
                  updated = true;
                } else if (values.isDeleting === false || values.isDeleting === true) {
                  assetRow = { ...assetRow, ...values };
                  updated = true;
                }
              }
              return {
                async returning() {
                  return updated ? [assetRow] : [];
                },
              };
            },
          };
        },
      };
    },
    insert(table: unknown) {
      if (table !== mediaAssetTombstones) {
        throw new Error("Unexpected insert table.");
      }
      return {
        values() {
          return {
            async onConflictDoNothing() {},
          };
        },
      };
    },
  };

  return database as unknown as TPortfolioDatabase;
}

beforeEach(() => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo-cloud");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function fakeCloudinaryClient(
  result: "ok" | "not found" | Error = "ok",
): ICloudinaryClient {
  return {
    uploader: {
      upload: async () => {
        throw new Error("Unexpected Cloudinary upload.");
      },
      destroy: vi.fn(async () => {
        if (result instanceof Error) throw result;
        return { result };
      }),
    },
  };
}

const references: Array<{
  label: string;
  table: unknown;
  row: unknown;
}> = [
  {
    label: "project thumbnail",
    table: projects,
    row: {
      id: 1,
      slug: "project",
      title: "Project",
      thumbnail: { ...ASSET, src: ASSET.secureUrl, publicId: ASSET.publicId },
      heroImage: null,
      gallery: [],
    },
  },
  {
    label: "profile photo",
    table: profileSettings,
    row: {
      id: 1,
      key: "default",
      brandName: "Portfolio",
      professionalPhoto: {
        src: ASSET.secureUrl,
        alt: "Profile",
        width: 400,
        height: 400,
        publicId: ASSET.publicId,
      },
    },
  },
  {
    label: "education logo",
    table: educations,
    row: {
      id: 1,
      slug: "school",
      institution: "School",
      logo: { src: ASSET.secureUrl, alt: "School", width: 100, height: 100 },
    },
  },
  {
    label: "experience logo",
    table: experiences,
    row: {
      id: 1,
      slug: "company",
      company: "Company",
      companyLogo: {
        src: ASSET.secureUrl,
        alt: "Company",
        width: 100,
        height: 100,
        publicId: ASSET.publicId,
      },
    },
  },
  {
    label: "active resume",
    table: resumeDocuments,
    row: {
      id: 1,
      key: "default",
      fileUrl: ASSET.secureUrl,
      filePublicId: ASSET.publicId,
      versions: [],
    },
  },
  {
    label: "resume version with transformed URL",
    table: resumeDocuments,
    row: {
      id: 1,
      key: "default",
      fileUrl: "/resume/resume.pdf",
      filePublicId: null,
      versions: [
        {
          label: "Older version",
          locale: "en",
          url: "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto/v123/portfolio/test/asset.webp",
        },
      ],
    },
  },
];

describe("central media-reference protection", () => {
  it.each(references)("blocks Cloudinary deletion for a $label reference", async ({
    table,
    row,
  }) => {
    const client = fakeCloudinaryClient();
    const db = fakeDatabase(new Map([[table, [row]]]));

    await expect(
      deleteMediaAssetSafely(db, ASSET.id, { cloudinaryClient: client }),
    ).rejects.toMatchObject({ code: "MEDIA_IN_USE", status: 409 });
    expect(client.uploader.destroy).not.toHaveBeenCalled();
  });

  it("deletes unreferenced assets and treats an already-missing Cloudinary file as resolved", async () => {
    const deleteRow = vi.fn(async () => {});
    const client = fakeCloudinaryClient("not found");
    const db = fakeDatabase(new Map(), deleteRow);

    const result = await deleteMediaAssetSafely(db, ASSET.id, {
      cloudinaryClient: client,
    });

    expect(result).toMatchObject({
      deletedId: ASSET.id,
      deletedPublicId: ASSET.publicId,
      remoteDeleted: false,
    });
    expect(deleteRow).toHaveBeenCalledOnce();
  });

  it("preserves the media record when Cloudinary deletion fails", async () => {
    const deleteRow = vi.fn(async () => {});
    const client = fakeCloudinaryClient(new Error("provider unavailable"));
    const db = fakeDatabase(new Map(), deleteRow);

    await expect(
      deleteMediaAssetSafely(db, ASSET.id, { cloudinaryClient: client }),
    ).rejects.toMatchObject({ code: "CLOUDINARY_DELETE_FAILED", status: 502 });
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it("refuses to delete an asset when the configured Cloudinary account differs", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "another-cloud");
    const client = fakeCloudinaryClient();
    const db = fakeDatabase(new Map());

    await expect(
      deleteMediaAssetSafely(db, ASSET.id, { cloudinaryClient: client }),
    ).rejects.toMatchObject({ code: "CLOUDINARY_ACCOUNT_MISMATCH", status: 409 });
    expect(client.uploader.destroy).not.toHaveBeenCalled();
  });

  it("reports Cloudinary success separately when media-record deletion fails", async () => {
    const client = fakeCloudinaryClient("ok");
    const db = fakeDatabase(new Map(), async () => {
      throw new Error("database unavailable");
    });

    await expect(
      deleteMediaAssetSafely(db, ASSET.id, { cloudinaryClient: client }),
    ).rejects.toMatchObject({
      code: "MEDIA_LEDGER_DELETE_FAILED",
      status: 500,
      message: expect.stringContaining("Cloudinary confirms the asset is deleted"),
    });
    expect(client.uploader.destroy).toHaveBeenCalledOnce();
  });

  it("does not prevent cleanup of unreferenced assets when no reference tables contain rows", async () => {
    const refs = await collectMediaReferencesMap(fakeDatabase(new Map()));
    expect(refs.byPublicId.size).toBe(0);
    expect(refs.byUrl.size).toBe(0);
  });
});
