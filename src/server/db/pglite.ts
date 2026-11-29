/*
 * PGlite (embedded Postgres in WebAssembly) for local dev and tests only.
 * Never imported on Cloudflare Workers: next.config.ts aliases this module to an empty stub
 * for the Workers build, so PGlite and its WASM stay out of the Worker bundle.
 */
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

/** Open PGlite (in memory when `dir` is undefined, else a file database) and apply migrations. */
export async function openPglite(migrationsFolder: string, dir?: string) {
  if (dir) mkdirSync(dir, { recursive: true });
  const db = drizzle(dir ? new PGlite(dir) : new PGlite(), { schema });
  await migrate(db, { migrationsFolder });
  return db;
}
