import fs from "fs";
import path from "path";
import { config as loadEnv } from "dotenv";

import { closeDb, getDb } from "../src/db";
import { seedPortfolioDatabase } from "../src/db/seed-service";
import { portfolioExportSchema } from "../src/db/snapshot";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

function getArgValue(flag: string): string | null {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return null;
  return process.argv[index + 1] ?? null;
}

async function main() {
  const filePath = getArgValue("--file");
  if (!filePath) {
    throw new Error("Missing required --file <path-to-export.json> argument");
  }

  const resolved = path.resolve(process.cwd(), filePath);
  const rawJson = fs.readFileSync(resolved, "utf8");
  const parsed = portfolioExportSchema.parse(JSON.parse(rawJson) as unknown);
  const forceMedia = process.argv.includes("--force-media");

  const summary = await seedPortfolioDatabase(getDb(), parsed, {
    preserveUploadedMedia: !forceMedia,
  });

  console.log(JSON.stringify({ status: "imported", file: resolved, summary }, null, 2));
}

main()
  .catch((err) => {
    console.error("Import failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
