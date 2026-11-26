/* pnpm db:seed [--reset]: seed the dev database with the demo garage. */
import { getDb } from "./client";
import { resetAll, seedDemo, seedIfEmpty } from "../seed";

async function main() {
  const db = await getDb(); // auto-seeds an empty database
  if (process.argv.includes("--reset")) {
    await resetAll(db);
    await seedDemo(db);
    console.log("Demo data reset.");
  } else {
    const seeded = await seedIfEmpty(db);
    console.log(seeded ? "Seeded demo garage." : "Database already has data (use --reset to start over).");
  }
  process.exit(0);
}

void main();
