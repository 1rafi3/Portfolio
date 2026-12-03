import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import nextConfig from "../next.config";

describe("security response policy", () => {
  it("allows only the portfolio's configured iframe providers", async () => {
    const rules = await nextConfig.headers?.();
    const policy = rules
      ?.flatMap((rule) => rule.headers)
      .find((header) => header.key === "Content-Security-Policy")?.value;

    expect(policy).toContain(
      "frame-src 'self' https://www.youtube-nocookie.com https://res.cloudinary.com",
    );
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("form-action 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'self'");
  });
});

describe("media deletion migration", () => {
  it("guards every persisted media consumer and keeps deleted Cloudinary IDs tombstoned", () => {
    const migration = readFileSync(
      new URL("../src/db/migrations/0007_broken_fenris.sql", import.meta.url),
      "utf8",
    );

    for (const table of [
      "projects",
      "profile_settings",
      "educations",
      "experiences",
      "resume_documents",
    ]) {
      expect(migration).toContain(`${table}_media_delete_guard`);
    }
    expect(migration).toContain("media_asset_tombstones");
    expect(migration).toContain("FOR UPDATE");
    expect(migration).toContain("Deleted media assets cannot be referenced.");
  });
});
