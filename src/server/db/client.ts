import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

export type Schema = typeof schema;
export type DB = PgDatabase<PgQueryResultHKT, Schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export const MIGRATIONS_DIR = path.join(process.cwd(), "src/server/db/migrations");

/** In-memory PGlite with migrations applied. Used by tests. */
export async function createMemoryDb(): Promise<DB> {
  const client = new PGlite();
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR });
  return db as unknown as DB;
}

async function createDb(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const [{ Pool }, { drizzle }, { migrate }] = await Promise.all([
      import("pg"),
      import("drizzle-orm/node-postgres"),
      import("drizzle-orm/node-postgres/migrator"),
    ]);
    const db = drizzle(new Pool({ connectionString: url }), { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    return db as unknown as DB;
  }
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data/pglite");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR });
  return db as unknown as DB;
}

const g = globalThis as unknown as { __gpDb?: Promise<DB> };

/** Process-wide database. Applies migrations and seeds the demo garage when the database is empty. */
export function getDb(): Promise<DB> {
  if (!g.__gpDb) {
    g.__gpDb = (async () => {
      const db = await createDb();
      const { seedIfEmpty } = await import("../seed");
      await seedIfEmpty(db);
      return db;
    })().catch((err) => {
      g.__gpDb = undefined;
      throw err;
    });
  }
  return g.__gpDb;
}

/** Test hook: replace the process database. */
export function setDbForTests(db: DB): void {
  g.__gpDb = Promise.resolve(db);
}
