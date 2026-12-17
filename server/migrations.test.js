// Migration test (node --test). Uses a throwaway database: MIGRATION_TEST_DATABASE (default vibe_pk_migtest).
// WARNING: the target database's public schema is DROPPED on every run.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "migrations");
const TEST_DB = process.env.MIGRATION_TEST_DATABASE || "vibe_pk_migtest";

// SHA-256 of the original 001 migration. Never edit 001; add a new numbered file instead.
const MIGRATION_001_SHA256 = process.env.MIGRATION_001_SHA256 ||
  "fb4457c10631032a1a19fc488f7ac5efd53dbbd289dee54bfc3d2ea257cfcb83";

const base = {
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
};

async function ensureDb() {
  const admin = new pg.Client({ ...base, database: process.env.PGDATABASE || "postgres" });
  await admin.connect();
  const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [TEST_DB]);
  if (!rows.length) await admin.query(`CREATE DATABASE "${TEST_DB.replace(/"/g, "")}"`);
  await admin.end();
}

async function resetSchema(client) {
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await client.query("GRANT ALL ON SCHEMA public TO PUBLIC;");
}

async function runAll() {
  process.env.PGDATABASE = TEST_DB;
  process.env.PGUSER = base.user || process.env.USER || "safiullah";
  process.env.PGPASSWORD = base.password || "";
  const db = await import(`./db.js?t=${Date.now()}`);
  try {
    await db.runMigrations();
  } finally {
    await db.pool.end();
  }
}

function sqlFiles() {
  return fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
}

test("migrations", async (t) => {
  await ensureDb();
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  t.after(() => client.end());

  await t.test("files are versioned and 001 is unchanged", () => {
    const files = sqlFiles();
    assert.ok(files.length >= 3);
    files.forEach((f, i) => assert.match(f, new RegExp(`^${String(i + 1).padStart(3, "0")}_`)));
    if (MIGRATION_001_SHA256) {
      const sha = crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(MIGRATIONS_DIR, files[0])))
        .digest("hex");
      assert.equal(sha, MIGRATION_001_SHA256, "001 migration must never be edited");
    }
  });

  await t.test("fresh database: all migrations apply, second run is a no-op", async () => {
    await resetSchema(client);
    await runAll();
    const applied = (await client.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map(
      (r) => r.version
    );
    assert.deepEqual(applied, sqlFiles());
    await runAll(); // idempotent
    const again = await client.query("SELECT COUNT(*)::int AS n FROM schema_migrations");
    assert.equal(again.rows[0].n, sqlFiles().length);

    for (const table of [
      "promos", "promo_redemptions", "newsletter_subscribers", "reviews", "wishlist_items",
    ]) {
      const r = await client.query("SELECT to_regclass($1) AS t", [`public.${table}`]);
      assert.ok(r.rows[0].t, `${table} missing`);
    }
    const idx = await client.query(
      "SELECT 1 FROM pg_indexes WHERE indexname IN ('idx_orders_idempotency_scope_key','idx_products_search_vector')"
    );
    assert.equal(idx.rows.length, 2);
    const uq = await client.query(
      "SELECT 1 FROM pg_constraint WHERE conname = 'uq_reviews_product_user'"
    );
    assert.equal(uq.rows.length, 1);
  });

  await t.test("upgrade from 001+002 migrates legacy JSON reviews", async () => {
    await resetSchema(client);
    await client.query(
      "CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
    );
    for (const f of sqlFiles().slice(0, 2)) {
      await client.query(fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8"));
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [f]);
    }
    await client.query("GRANT ALL ON ALL TABLES IN SCHEMA public TO PUBLIC");
    await client.query("GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO PUBLIC");
    const cat = await client.query(
      "INSERT INTO categories (name, slug) VALUES ('Kitchen','kitchen') RETURNING id"
    );
    await client.query(
      `INSERT INTO products (category_id, sku, name, description, price, compare_at_price, stock, status, attributes)
       VALUES ($1, 'T-1', 'Steel Kettle', 'Boils water fast', 1000, 1000, 5, 'active', $2::jsonb)`,
      [
        cat.rows[0].id,
        JSON.stringify({
          tag: "HOT",
          reviews: [
            { user_name: "Ali", city: "Lahore", rating: 4, comment: "Very good kettle" },
            { user_name: "", comment: "x" },
          ],
        }),
      ]
    );

    await runAll();

    const revs = await client.query("SELECT user_name, rating, status FROM reviews");
    assert.equal(revs.rows.length, 1);
    assert.deepEqual(revs.rows[0], { user_name: "Ali", rating: 4, status: "approved" });
    const prod = await client.query(
      "SELECT attributes, search_vector @@ to_tsquery('english','kettle') AS hit FROM products"
    );
    assert.equal(prod.rows[0].attributes.reviews, undefined);
    assert.equal(prod.rows[0].hit, true);
  });
});
