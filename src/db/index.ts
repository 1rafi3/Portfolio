import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeonHttp, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schemaTables from "./schema";
import * as schemaRelations from "./relations";

export const schema = {
  ...schemaTables,
  ...schemaRelations,
};

export type TPortfolioSchema = typeof schema;
export type TPortfolioDatabase = NodePgDatabase<TPortfolioSchema>;

type TDriverInstance = NeonHttpDatabase<TPortfolioSchema> | NodePgDatabase<TPortfolioSchema>;

const globalForDb = globalThis as {
  __portfolioDb?: TPortfolioDatabase;
  __portfolioPool?: Pool;
  __portfolioDbUrl?: string;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function shouldUseNeonHttp(databaseUrl: string): boolean {
  const override = process.env.DATABASE_DRIVER?.trim().toLowerCase();
  if (override === "neon-http") return true;
  if (override === "pg") return false;

  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    return host.endsWith(".neon.tech") || host.endsWith(".neon.build");
  } catch {
    return false;
  }
}

function asAppDatabase(instance: TDriverInstance): TPortfolioDatabase {
  return instance as TPortfolioDatabase;
}

export function getDb(): TPortfolioDatabase {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Check .env.example and set DATABASE_URL.");
  }

  if (globalForDb.__portfolioDb && globalForDb.__portfolioDbUrl === databaseUrl) {
    return globalForDb.__portfolioDb;
  }

  if (shouldUseNeonHttp(databaseUrl)) {
    const sqlClient = neon(databaseUrl);
    const db = asAppDatabase(drizzleNeonHttp(sqlClient, { schema }));
    globalForDb.__portfolioDb = db;
    globalForDb.__portfolioDbUrl = databaseUrl;
    return db;
  }

  const pool =
    globalForDb.__portfolioPool ??
    new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 20_000,
    });

  const db = drizzleNodePg(pool, { schema });
  globalForDb.__portfolioPool = pool;
  globalForDb.__portfolioDb = db;
  globalForDb.__portfolioDbUrl = databaseUrl;
  return db;
}

export async function closeDb(): Promise<void> {
  if (globalForDb.__portfolioPool) {
    await globalForDb.__portfolioPool.end();
    globalForDb.__portfolioPool = undefined;
  }
  globalForDb.__portfolioDb = undefined;
  globalForDb.__portfolioDbUrl = undefined;
}
