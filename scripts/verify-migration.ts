import { config as loadEnv } from "dotenv";

import { closeDb, getDb } from "../src/db";
import { verifyMigrationParity } from "../src/db/seed-service";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

async function main() {
  const report = await verifyMigrationParity(getDb());
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error("Verification failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
