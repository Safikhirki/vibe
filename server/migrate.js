import {
  runMigrations,
  seedIfEmpty,
  ensureProductionAdmin,
  pool,
} from "./db.js";

try {
  await runMigrations();
  if (process.env.NODE_ENV === "production") {
    if (process.argv.includes("--seed")) {
      console.warn("[db] --seed ignored in production; running production admin check instead.");
    }
    await ensureProductionAdmin();
  } else if (process.argv.includes("--seed")) {
    await seedIfEmpty();
  }
  console.log("[db] Migrations complete.");
} finally {
  await pool.end();
}
