import { runMigrations, seedIfEmpty, pool } from "./db.js";

try {
  await runMigrations();
  if (process.argv.includes("--seed")) {
    await seedIfEmpty();
  }
  console.log("[db] Migrations complete.");
} finally {
  await pool.end();
}
