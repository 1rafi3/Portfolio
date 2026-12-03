import { config as loadEnv } from "dotenv";

import { closeDb, getDb } from "../src/db";
import { migratePortfolioMediaToCloudinary } from "../src/db/media-migration";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

async function main() {
  const force = process.argv.includes("--force");
  const report = await migratePortfolioMediaToCloudinary(getDb(), { force });
  console.log(JSON.stringify({ status: "migrated", ...report }, null, 2));
}

main()
  .catch((err) => {
    console.error("Media migration failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
