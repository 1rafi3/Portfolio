import fs from "fs";
import path from "path";
import { config as loadEnv } from "dotenv";

import { closeDb, getDb } from "../src/db";
import { exportPortfolioDatabase } from "../src/db/seed-service";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

function getArgValue(flag: string): string | null {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return null;
  return process.argv[index + 1] ?? null;
}

async function main() {
  const outPath = getArgValue("--out");
  const payload = await exportPortfolioDatabase(getDb());
  const serialized = JSON.stringify(payload, null, 2);

  if (outPath) {
    const resolved = path.resolve(process.cwd(), outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, serialized + "\n", "utf8");
    console.log(JSON.stringify({ status: "exported", out: resolved, projects: payload.projects.length }));
    return;
  }

  process.stdout.write(serialized + "\n");
}

main()
  .catch((err) => {
    console.error("Export failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
