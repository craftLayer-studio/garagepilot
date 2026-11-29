import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Schema = typeof schema;
export type DB = PgDatabase<PgQueryResultHKT, Schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export const MIGRATIONS_DIR = path.join(process.cwd(), "src/server/db/migrations");

/** True inside the Cloudflare Workers runtime (workerd). */
export function isWorkers(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

/** In-memory PGlite with migrations applied. Used by tests. */
export async function createMemoryDb(): Promise<DB> {
  const { openPglite } = await import("./pglite");
  return (await openPglite(MIGRATIONS_DIR)) as unknown as DB;
}

/** Drizzle over a `pg` pool. Migrations run here only for plain Node; Workers expect `pnpm db:migrate`. */
async function createPgDb(connectionString: string, runMigrations: boolean): Promise<DB> {
  const [{ Pool }, { drizzle }] = await Promise.all([import("pg"), import("drizzle-orm/node-postgres")]);
  const db = drizzle(new Pool({ connectionString, max: 5 }), { schema });
  if (runMigrations) {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  }
  return db as unknown as DB;
}

/** Node database (DATABASE_URL pg or PGlite) with migrations applied, without seeding. */
export async function createNodeDb(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) return createPgDb(url, true);
  const { openPglite } = await import("./pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data/pglite");
  return (await openPglite(MIGRATIONS_DIR, dir)) as unknown as DB;
}

/*
 * Workers: one pool per request over Hyperdrive (Hyperdrive does the real pooling).
 * I/O objects cannot be shared across requests in workerd, so the pool is keyed on the
 * request's ExecutionContext and dropped with it.
 */
const perRequest = new WeakMap<object, Promise<DB>>();

async function getWorkersDb(): Promise<DB> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env, ctx } = getCloudflareContext();
  let db = perRequest.get(ctx);
  if (!db) {
    db = createPgDb(env.HYPERDRIVE.connectionString, false);
    perRequest.set(ctx, db);
  }
  return db;
}

const g = globalThis as unknown as { __gpDb?: Promise<DB> };

/**
 * Database for this request. In Node it is process-wide, applies migrations and seeds the demo
 * garage when empty. On Workers it is per request; migrate and seed with `pnpm db:migrate` / `pnpm db:seed`.
 */
export function getDb(): Promise<DB> {
  if (isWorkers()) return getWorkersDb();
  if (!g.__gpDb) {
    g.__gpDb = (async () => {
      const db = await createNodeDb();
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
