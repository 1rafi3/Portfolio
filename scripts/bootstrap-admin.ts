import readline from "readline";
import { config as loadEnv } from "dotenv";

import { closeDb, getDb } from "../src/db";
import { bootstrapOwnerAdmin } from "../src/lib/auth/auth-service";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

function getArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  return process.argv[idx + 1] ?? null;
}

async function promptHiddenPassword(label: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      "ADMIN_PASSWORD environment variable is required when running non-interactively.",
    );
  }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    process.stdout.write(label);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    let value = "";

    function cleanup() {
      stdin.removeListener("data", onData);
      stdin.setRawMode?.(false);
      rl.close();
      process.stdout.write("\n");
    }

    function onData(chunk: Buffer) {
      const char = chunk.toString("utf8");
      if (char === "\n" || char === "\r" || char === "\u0004") {
        cleanup();
        resolve(value);
        return;
      }
      if (char === "\u0003") {
        cleanup();
        reject(new Error("Aborted by user."));
        return;
      }
      if (char === "\u007f" || char === "\b") {
        value = value.slice(0, -1);
        return;
      }
      value += char;
    }

    stdin.on("data", onData);
  });
}

async function main() {
  const email = getArgValue("--email") ?? process.env.ADMIN_EMAIL;
  const username = getArgValue("--username") ?? process.env.ADMIN_USERNAME;
  const name = getArgValue("--name") ?? process.env.ADMIN_NAME ?? "Portfolio Owner";
  const resetPassword = process.argv.includes("--reset-password");
  const password =
    process.env.ADMIN_PASSWORD || (await promptHiddenPassword("Enter admin password (min 12 chars): "));

  const result = await bootstrapOwnerAdmin(
    getDb(),
    {
      email,
      username,
      name,
      password,
    },
    { resetPassword },
  );

  // Never log passwords, password hashes, or secrets
  console.log(
    JSON.stringify(
      {
        status: result.action,
        admin: {
          id: result.admin.id,
          email: result.admin.email,
          username: result.admin.username,
          name: result.admin.name,
          role: result.admin.role,
        },
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(
      "Admin bootstrap failed:",
      err instanceof Error ? err.message : "Unknown error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
