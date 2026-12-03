import fs from "fs";
import os from "os";
import path from "path";
import { PassThrough } from "node:stream";
import type { UploadApiResponse } from "cloudinary";
import { afterEach, describe, expect, it } from "vitest";

import type { TPortfolioDatabase } from "@/db";
import { migratePortfolioMediaToCloudinary } from "@/db/media-migration";
import { mediaAssets, profileSettings, projects, resumeDocuments, type IMediaAssetJson } from "@/db/schema";
import {
  buildCloudinaryAssetUrl,
  cloudinaryUrlBelongsToCloud,
  isCloudinaryUrl,
  normalizePublicId,
  resolveMediaUrl,
  uploadAssetToCloudinary,
  uploadBufferToCloudinary,
  type ICloudinaryClient,
  type ICloudinaryStreamingClient,
} from "@/lib/cloudinary";

const ORIGINAL_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const tempDirs: string[] = [];

afterEach(() => {
  if (ORIGINAL_CLOUD_NAME === undefined) {
    delete process.env.CLOUDINARY_CLOUD_NAME;
  } else {
    process.env.CLOUDINARY_CLOUD_NAME = ORIGINAL_CLOUD_NAME;
  }

  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("cloudinary URL and upload helpers", () => {
  it("normalizes public IDs and generates delivery URLs for images and raw files", () => {
    expect(normalizePublicId("  /projects/rentnest//hero image.webp/ ")).toBe(
      "projects/rentnest/hero-image-webp",
    );

    expect(
      buildCloudinaryAssetUrl("projects/rentnest/hero", "demo-cloud", {
        width: 1200,
        crop: "limit",
      }),
    ).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto,w_1200,c_limit/projects/rentnest/hero",
    );

    expect(
      buildCloudinaryAssetUrl("resume/cv", "demo-cloud", { resourceType: "raw" }),
    ).toBe("https://res.cloudinary.com/demo-cloud/raw/upload/resume/cv");
  });

  it("resolves Cloudinary URLs only when publicId, cloud name, and Cloudinary src match", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";

    expect(isCloudinaryUrl("https://res.cloudinary.com/demo-cloud/image/upload/v1/test")).toBe(
      true,
    );
    expect(
      cloudinaryUrlBelongsToCloud(
        "https://res.cloudinary.com/demo-cloud/image/upload/v1/test",
        "demo-cloud",
      ),
    ).toBe(true);
    expect(
      cloudinaryUrlBelongsToCloud(
        "https://res.cloudinary.com/other-cloud/image/upload/v1/test",
        "demo-cloud",
      ),
    ).toBe(false);
    expect(isCloudinaryUrl("/images/projects/rentnest/hero.webp")).toBe(false);

    expect(
      resolveMediaUrl({
        src: "https://res.cloudinary.com/demo-cloud/image/upload/v1/portfolio/projects/rentnest/hero.webp",
        alt: "Hero",
        width: 1200,
        height: 675,
        publicId: "portfolio/projects/rentnest/hero",
      }),
    ).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto/portfolio/projects/rentnest/hero",
    );

    expect(
      resolveMediaUrl({
        src: "/images/projects/rentnest/hero.webp",
        alt: "Hero",
        width: 1200,
        height: 675,
      }),
    ).toBe("/images/projects/rentnest/hero.webp");
  });

  it("uploads assets using an injected Cloudinary client", async () => {
    const mockClient: ICloudinaryClient = {
      uploader: {
        async upload(file, options) {
          return {
            public_id: String(options.public_id),
            secure_url: `https://res.cloudinary.com/demo-cloud/image/upload/v1/${options.public_id}.webp`,
            resource_type: "image",
            format: "webp",
            width: 960,
            height: 540,
            bytes: 4096,
            asset_id: "asset-1",
            version: 1,
            version_id: "v1",
            signature: "sig",
            created_at: new Date().toISOString(),
            tags: [],
            pages: 1,
            type: "upload",
            etag: "etag",
            placeholder: false,
            url: "",
            access_mode: "public",
            original_filename: path.basename(file),
            moderation: [],
            access_control: [],
            context: {},
            metadata: {},
          };
        },
        async destroy() {
          return { result: "ok" };
        },
      },
    };

    const uploaded = await uploadAssetToCloudinary(
      {
        source: "/tmp/example.webp",
        publicId: "projects/demo/thumb",
        folder: "portfolio",
      },
      mockClient,
    );

    expect(uploaded.publicId).toBe("portfolio/projects/demo/thumb");
    expect(uploaded.secureUrl).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/v1/portfolio/projects/demo/thumb.webp",
    );
    expect(uploaded.width).toBe(960);
  });

  it("streams only the bounded server buffer with format restrictions", async () => {
    const previousEnv = {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      apiSecret: process.env.CLOUDINARY_API_SECRET,
    };
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "test-key";
    process.env.CLOUDINARY_API_SECRET = "test-secret";

    const bytes = Buffer.from("bounded file bytes");
    const received: Buffer[] = [];
    let uploadOptions: Record<string, unknown> | undefined;
    const mockClient = {
      uploader: {
        upload_stream(
          options: Record<string, unknown>,
          callback: (error?: unknown, result?: UploadApiResponse) => void,
        ) {
          uploadOptions = options;
          const stream = new PassThrough();
          stream.on("data", (chunk: Buffer) => received.push(Buffer.from(chunk)));
          stream.on("finish", () => {
            callback(undefined, {
              public_id: "portfolio/projects/demo/file",
              secure_url:
                "https://res.cloudinary.com/demo-cloud/image/upload/v1/portfolio/projects/demo/file.webp",
              resource_type: "image",
              format: "webp",
              width: 10,
              height: 10,
              bytes: bytes.length,
              asset_id: "asset-stream",
              version: 1,
              version_id: "v1",
              signature: "signature",
              created_at: new Date().toISOString(),
              tags: [],
              pages: 1,
              type: "upload",
              etag: "etag",
              placeholder: false,
              url: "",
              access_mode: "public",
              original_filename: "file",
              moderation: [],
              access_control: [],
              context: {},
              metadata: {},
            } satisfies UploadApiResponse);
          });
          return stream;
        },
      },
    } as unknown as ICloudinaryStreamingClient;

    try {
      const uploaded = await uploadBufferToCloudinary(
        {
          buffer: bytes,
          publicId: "file",
          folder: "portfolio/projects/demo",
          resourceType: "image",
          allowedFormats: ["jpg", "png", "webp"],
        },
        mockClient,
      );

      expect(Buffer.concat(received)).toEqual(bytes);
      expect(uploadOptions).toMatchObject({
        folder: "portfolio/projects/demo",
        public_id: "file",
        resource_type: "image",
        overwrite: false,
        allowed_formats: ["jpg", "png", "webp"],
      });
      expect(uploaded.bytes).toBe(bytes.length);
    } finally {
      for (const [key, value] of Object.entries(previousEnv)) {
        const envKey =
          key === "cloudName"
            ? "CLOUDINARY_CLOUD_NAME"
            : key === "apiKey"
              ? "CLOUDINARY_API_KEY"
              : "CLOUDINARY_API_SECRET";
        if (value === undefined) delete process.env[envKey];
        else process.env[envKey] = value;
      }
    }
  });
});

describe("migratePortfolioMediaToCloudinary", () => {
  it("migrates valid media assets, skips stub files < 1KB, and stays idempotent on rerun", async () => {
    const tmpPublic = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-media-"));
    tempDirs.push(tmpPublic);

    fs.mkdirSync(path.join(tmpPublic, "images/projects/demo"), { recursive: true });
    fs.mkdirSync(path.join(tmpPublic, "resume"), { recursive: true });

    const validThumbPath = path.join(tmpPublic, "images/projects/demo/thumbnail.webp");
    const stubHeroPath = path.join(tmpPublic, "images/projects/demo/hero.webp");
    const validResumePath = path.join(tmpPublic, "resume/resume.pdf");

    fs.writeFileSync(validThumbPath, Buffer.alloc(2048, 1));
    fs.writeFileSync(stubHeroPath, Buffer.alloc(300, 2)); // below MIN_VALID_ASSET_BYTES (1024)
    fs.writeFileSync(validResumePath, Buffer.alloc(4096, 3));

    const profileRow = {
      id: 1,
      professionalPhoto: {
        src: "https://i.ibb.co.com/example/avatar.jpg",
        alt: "Avatar",
        width: 400,
        height: 400,
      } as IMediaAssetJson | null,
    };
    const projectRows = [
      {
        id: 10,
        slug: "demo",
        thumbnail: {
          src: "/images/projects/demo/thumbnail.webp",
          alt: "Thumb",
          width: 960,
          height: 540,
        } as IMediaAssetJson | null,
        heroImage: {
          src: "/images/projects/demo/hero.webp",
          alt: "Hero stub",
          width: 1200,
          height: 675,
        } as IMediaAssetJson | null,
        gallery: [] as IMediaAssetJson[],
      },
    ];
    const resumeRows = [
      {
        id: 1,
        fileUrl: "/resume/resume.pdf",
        filePublicId: null as string | null,
        fileSize: null as string | null,
      },
    ];
    const upsertedMedia: Array<{ publicId: string }> = [];

    const dbStub = {
      select() {
        return {
          async from(table: unknown) {
            if (table === profileSettings) return profileRow ? [profileRow] : [];
            if (table === projects) return projectRows;
            if (table === resumeDocuments) return resumeRows;
            throw new Error("Unexpected select table");
          },
        };
      },
      update(table: unknown) {
        return {
          set(values: Record<string, unknown>) {
            return {
              async where() {
                if (table === profileSettings) {
                  profileRow.professionalPhoto = values.professionalPhoto as IMediaAssetJson | null;
                } else if (table === projects) {
                  projectRows[0].thumbnail = values.thumbnail as IMediaAssetJson | null;
                  projectRows[0].heroImage = values.heroImage as IMediaAssetJson | null;
                  projectRows[0].gallery = values.gallery as IMediaAssetJson[];
                } else if (table === resumeDocuments) {
                  resumeRows[0].fileUrl = String(values.fileUrl);
                  resumeRows[0].filePublicId = values.filePublicId as string | null;
                  resumeRows[0].fileSize = values.fileSize as string | null;
                }
              },
            };
          },
        };
      },
      insert(table: unknown) {
        if (table !== mediaAssets) throw new Error("Unexpected insert table");
        return {
          values(vals: { publicId: string }) {
            return {
              async onConflictDoUpdate() {
                upsertedMedia.push({ publicId: vals.publicId });
              },
            };
          },
        };
      },
    } as unknown as TPortfolioDatabase;

    const uploadCalls: string[] = [];
    const mockClient: ICloudinaryClient = {
      uploader: {
        async upload(_file, options) {
          const publicId = String(options.public_id);
          uploadCalls.push(publicId);
          const isRaw = options.resource_type === "raw";
          return {
            public_id: publicId,
            secure_url: isRaw
              ? `https://res.cloudinary.com/demo-cloud/raw/upload/v1/${publicId}`
              : `https://res.cloudinary.com/demo-cloud/image/upload/v1/${publicId}.webp`,
            resource_type: isRaw ? "raw" : "image",
            format: isRaw ? "" : "webp",
            width: isRaw ? (undefined as unknown as UploadApiResponse["width"]) : 960,
            height: isRaw ? (undefined as unknown as UploadApiResponse["height"]) : 540,
            bytes: isRaw ? 4096 : 2048,
            asset_id: publicId,
            version: 1,
            version_id: "v1",
            signature: "sig",
            created_at: new Date().toISOString(),
            tags: [],
            pages: 1,
            type: "upload",
            etag: "etag",
            placeholder: false,
            url: "",
            access_mode: "public",
            original_filename: "asset",
            moderation: [],
            access_control: [],
            context: {},
            metadata: {},
          };
        },
        async destroy() {
          return { result: "ok" };
        },
      },
    };

    const firstRun = await migratePortfolioMediaToCloudinary(dbStub, {
      publicDir: tmpPublic,
      folder: "portfolio-test",
      cloudinaryClient: mockClient,
    });

    // Uploaded: avatar + demo thumbnail + resume PDF = 3. Stub hero (<1024B) skipped with warning.
    expect(firstRun.uploaded).toBe(3);
    expect(firstRun.skipped).toBe(1);
    expect(firstRun.warnings).toHaveLength(1);
    expect(firstRun.warnings[0]).toContain("stub file");
    expect(uploadCalls).toEqual([
      "portfolio-test/profile/avatar",
      "portfolio-test/projects/demo/thumbnail",
      "portfolio-test/resume/cv",
    ]);
    expect(upsertedMedia).toHaveLength(3);
    expect(resumeRows[0].fileSize).toBe("4 KB");

    // Second run without force should skip all already-migrated assets + still warn on stub hero
    const secondRun = await migratePortfolioMediaToCloudinary(dbStub, {
      publicDir: tmpPublic,
      folder: "portfolio-test",
      cloudinaryClient: mockClient,
    });
    expect(secondRun.uploaded).toBe(0);
    expect(secondRun.skipped).toBe(4);
  });
});
