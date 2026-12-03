import { config as loadEnv } from "dotenv";

import { closeDb, getDb } from "../src/db";
import { seedPortfolioDatabase, verifyMigrationParity } from "../src/db/seed-service";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

async function main() {
  const forceMedia = process.argv.includes("--force-media");
  const skipVerify = process.argv.includes("--skip-verify");

  const db = getDb();
  const summary = await seedPortfolioDatabase(db, undefined, {
    preserveUploadedMedia: !forceMedia,
  });

  if (!skipVerify) {
    const parity = await verifyMigrationParity(db);
    if (!parity.ok) {
      console.error("Migration parity check failed:", JSON.stringify(parity, null, 2));
      process.exitCode = 1;
      return;
    }
  }

  console.log(JSON.stringify({ status: "seeded", summary }, null, 2));
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
