import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { hashPassword } from "./auth.js";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "migrations");
const DATA_DIR = path.join(__dirname, "..", "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.PGSSLMODE === "require"
          ? { rejectUnauthorized: false }
          : undefined,
      max: 10,
    }
  : {
      host: process.env.PGHOST || "127.0.0.1",
      port: Number(process.env.PGPORT || 5432),
      database: process.env.PGDATABASE || "vibe_pk",
      user: process.env.PGUSER || "vibe",
      password: process.env.PGPASSWORD,
      max: 10,
    };

export const pool = new Pool(poolConfig);

// Lightweight in-memory read cache for catalog to minimize repetitive DB reads
let catalogCache = null;

export function invalidateCatalogCache() {
  catalogCache = null;
}

export function formatProductRow(row) {
  const attrs = row.attributes || {};
  const reviews = Array.isArray(attrs.reviews) ? attrs.reviews : [];
  return {
    id: row.id,
    category_id: row.category_id,
    category: row.category_name || attrs.category || "Home Decor",
    sku: row.sku,
    name: row.name,
    description: row.description,
    price: Number(row.price),
    was: Number(row.compare_at_price || row.price),
    stock: Number(row.stock),
    status: row.status,
    active: row.status === "active" ? 1 : 0,
    featured: attrs.featured ? 1 : 0,
    emoji: attrs.emoji || "✨",
    image_url: attrs.image_url || "",
    tag: attrs.tag || "NEW",
    color: attrs.color || "bg-[#F1E7FF]",
    rating: Number(attrs.rating || 4.8),
    reviews_count: reviews.length,
    reviews,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function formatUserRow(row) {
  if (!row) return null;
  const addr = row.address_snapshot || {};
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    phone: addr.phone || "",
    city: addr.city || "",
    address: addr.address || "",
    created_at: row.created_at,
  };
}

export function formatOrderRow(row) {
  const addr = row.shipping_address || {};
  const items = Array.isArray(row.items) ? row.items : [];
  return {
    id: row.id,
    order_number: row.order_number,
    user_id: row.user_id,
    status: row.status,
    subtotal: Number(row.subtotal_amount),
    discount: Number(row.discount_amount),
    delivery_fee: Number(row.delivery_fee),
    total: Number(row.total_amount),
    promo_code: row.promo_code || "",
    stock_restored: Boolean(row.stock_restored),
    first_name: addr.first_name || "",
    last_name: addr.last_name || "",
    email: addr.email || "",
    phone: addr.phone || "",
    street_address: addr.street_address || "",
    city: addr.city || "",
    postal_code: addr.postal_code || "",
    notes: addr.notes || "",
    payment_method: row.payment_method || "cod",
    payment_status: row.payment_status || "pending",
    payment_reference: row.transaction_ref || "",
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString().slice(0, 16).replace("T", " ")
        : String(row.created_at || ""),
    updated_at: row.updated_at,
    items: items.map((it) => {
      const snap = it.product_snapshot || {};
      return {
        id: it.id,
        product_id: it.product_id,
        product_name: snap.name || "Product",
        product_sku: snap.sku || "",
        product_emoji: snap.emoji || "✨",
        product_image_url: snap.image_url || "",
        product_color: snap.color || "bg-[#F1E7FF]",
        unit_price: Number(it.unit_price),
        qty: Number(it.quantity),
        line_total: Number(it.line_total),
      };
    }),
  };
}

export async function getCachedCatalog() {
  if (catalogCache) return catalogCache;
  const { rows } = await pool.query(`
    SELECT p.*, c.name AS category_name, c.slug AS category_slug
    FROM products p
    JOIN categories c ON c.id = p.category_id
    ORDER BY p.id ASC
  `);
  catalogCache = rows.map(formatProductRow);
  return catalogCache;
}

// Versioned SQL migration runner
export async function runMigrations() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedRes = await client.query("SELECT version FROM schema_migrations");
    const applied = new Set(appliedRes.rows.map((r) => r.version));

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version) VALUES ($1)",
          [file]
        );
        await client.query("COMMIT");
        console.log(`[db] Applied migration: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
  } finally {
    client.release();
  }
}

// Storefront promos & newsletter config (kept in file cache for 0 extra DB tables & 0 DB reads)
const CONFIG_PATH = path.join(DATA_DIR, "store-config.json");
let storeConfig = null;

export function getStoreConfig() {
  if (storeConfig) return storeConfig;
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      storeConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
      return storeConfig;
    } catch {}
  }
  storeConfig = {
    promos: [
      { id: 1, code: "VIBE10", type: "percent", value: 10, min_order: 1500, active: 1, usage_count: 4 },
      { id: 2, code: "WELCOME500", type: "fixed", value: 500, min_order: 3500, active: 1, usage_count: 2 },
      { id: 3, code: "PAKISTAN15", type: "percent", value: 15, min_order: 5000, active: 1, usage_count: 1 },
    ],
    subscribers: [
      { id: 1, email: "ayesha@example.com", created_at: "2026-12-10" },
      { id: 2, email: "zainab.designs@pk.co", created_at: "2026-12-12" },
    ],
  };
  saveStoreConfig(storeConfig);
  return storeConfig;
}

export function saveStoreConfig(next) {
  storeConfig = next;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), "utf8");
}

// Idempotent initial seed using strictly parameterized queries
export async function seedIfEmpty() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT COUNT(*)::int AS count FROM categories");
    if (rows[0].count > 0) return;

    await client.query("BEGIN");

    // 1. Categories
    const categoriesSeed = [
      ["Home Decor", "home-decor", { subtitle: "Your space, your rules", emoji: "🪴", color: "bg-[#EFF5D5]" }],
      ["Kitchen", "kitchen", { subtitle: "Make room for good taste", emoji: "🍳", color: "bg-[#F3EFD9]" }],
      ["Everyday Essentials", "everyday-essentials", { subtitle: "Small things, sorted", emoji: "🗂️", color: "bg-[#E9E4FF]" }],
      ["Accessories", "accessories", { subtitle: "Carry your vibe", emoji: "🎧", color: "bg-[#FCE8F4]" }],
    ];
    const catMap = {};
    for (const [name, slug, attrs] of categoriesSeed) {
      const r = await client.query(
        `INSERT INTO categories (name, slug, attributes)
         VALUES ($1, $2, $3::jsonb)
         RETURNING id, name`,
        [name, slug, JSON.stringify(attrs)]
      );
      catMap[r.rows[0].name] = r.rows[0].id;
    }

    // 2. Users
    const adminRes = await client.query(
      `INSERT INTO users (name, email, password_hash, role, address_snapshot)
       VALUES ($1, $2, $3, 'admin', $4::jsonb)
       RETURNING id`,
      [
        "VIBE Admin",
        "admin@vibe.pk",
        hashPassword("VibeAdmin123!"),
        JSON.stringify({ phone: "+92 300 8423000", city: "Lahore", address: "Gulberg III, Main Boulevard" }),
      ]
    );
    void adminRes;

    const u1 = await client.query(
      `INSERT INTO users (name, email, password_hash, role, address_snapshot)
       VALUES ($1, $2, $3, 'customer', $4::jsonb)
       RETURNING id`,
      [
        "Ayesha Khan",
        "ayesha@example.com",
        hashPassword("VibeUser123!"),
        JSON.stringify({ phone: "+92 321 4567890", city: "Karachi", address: "House 14-B, Block 5, Clifton" }),
      ]
    );

    const u2 = await client.query(
      `INSERT INTO users (name, email, password_hash, role, address_snapshot)
       VALUES ($1, $2, $3, 'customer', $4::jsonb)
       RETURNING id`,
      [
        "Bilal Ahmed",
        "bilal@example.com",
        hashPassword("VibeUser123!"),
        JSON.stringify({ phone: "+92 333 9876543", city: "Islamabad", address: "Street 14, Sector F-7/2" }),
      ]
    );

    // 3. Products
    const productsSeed = [
      {
        category: "Home Decor",
        sku: "VB-HD-001",
        name: "Aura LED Desk Lamp",
        price: 2999,
        was: 3999,
        stock: 24,
        description:
          "A sculptural glow-up for your desk, bedside or reading corner. Minimal design, warm dimmable lighting, USB-C rechargeable battery and a compact footprint.",
        attributes: {
          emoji: "💡",
          tag: "BESTSELLER",
          color: "bg-[#F1E7FF]",
          featured: true,
          rating: 4.9,
          reviews: [
            { id: 1, user_name: "Ayesha K.", city: "Karachi", rating: 5, comment: "Warm glow looks unreal on my study desk. Battery easily lasts two nights!" },
            { id: 2, user_name: "Hamza R.", city: "Lahore", rating: 5, comment: "Super minimal and feels way more premium than Rs. 3,000. Fast delivery too." },
          ],
        },
      },
      {
        category: "Kitchen",
        sku: "VB-KT-002",
        name: "Air Fryer 3.5L",
        price: 18999,
        was: 21999,
        stock: 9,
        description:
          "Crispy favourites with up to 85% less oil. A compact everyday kitchen essential with digital touch presets, non-stick basket and rapid air circulation.",
        attributes: {
          emoji: "🍟",
          tag: "HOT PICK",
          color: "bg-[#F4F2DF]",
          featured: true,
          rating: 4.8,
          reviews: [
            { id: 3, user_name: "Bilal A.", city: "Islamabad", rating: 5, comment: "Crispy fries and wings in 14 minutes with barely a drop of oil. Quiet and sleek." },
          ],
        },
      },
      {
        category: "Home Decor",
        sku: "VB-HD-003",
        name: "Mini Ceramic Vase",
        price: 1499,
        was: 1899,
        stock: 32,
        description:
          "A playful matte-glazed statement piece for shelves, desks and coffee tables. Looks good solo or styled with dried pampas and fresh stems.",
        attributes: {
          emoji: "🏺",
          tag: "JUST DROPPED",
          color: "bg-[#FCEAF4]",
          featured: true,
          rating: 4.7,
          reviews: [
            { id: 4, user_name: "Maham S.", city: "Karachi", rating: 5, comment: "Cutest shelf accent! Matte finish looks straight out of a design studio." },
          ],
        },
      },
      {
        category: "Everyday Essentials",
        sku: "VB-EE-004",
        name: "Flexi Desk Organizer",
        price: 1999,
        was: 2499,
        stock: 18,
        description:
          "Give your everyday setup a reset. Modular compartments keep stationery, cables, earbuds and little essentials right in their place.",
        attributes: {
          emoji: "🗃️",
          tag: "VIBE PICK",
          color: "bg-[#EAF2E1]",
          featured: true,
          rating: 4.8,
          reviews: [],
        },
      },
      {
        category: "Kitchen",
        sku: "VB-KT-005",
        name: "Airtight Storage Jars",
        price: 2499,
        was: 2999,
        stock: 15,
        description:
          "Keep pantry staples fresh and your kitchen looking effortlessly organised with this clean, bamboo-lid borosilicate stackable jar set.",
        attributes: {
          emoji: "🫙",
          tag: "SET OF 3",
          color: "bg-[#E8F0F8]",
          featured: false,
          rating: 4.6,
          reviews: [],
        },
      },
      {
        category: "Accessories",
        sku: "VB-AC-006",
        name: "Hydro Smart Bottle",
        price: 2199,
        was: 2799,
        stock: 4,
        description:
          "Double-wall insulated stainless steel bottle made for busy days, gym sessions and campus commutes. Keeps drinks cold for 24h or hot for 12h.",
        attributes: {
          emoji: "🥤",
          tag: "TRENDING",
          color: "bg-[#E5E9FF]",
          featured: true,
          rating: 4.9,
          reviews: [
            { id: 5, user_name: "Usman F.", city: "Rawalpindi", rating: 5, comment: "Ice water stayed cold through an entire summer day in uni." },
          ],
        },
      },
      {
        category: "Home Decor",
        sku: "VB-HD-007",
        name: "Cloud Cushion",
        price: 1799,
        was: 2199,
        stock: 21,
        description:
          "Add a soft bouclé pop of comfort to your room, reading nook or favourite lounge chair.",
        attributes: {
          emoji: "☁️",
          tag: "SOFT TOUCH",
          color: "bg-[#F8E9E2]",
          featured: false,
          rating: 4.7,
          reviews: [],
        },
      },
      {
        category: "Accessories",
        sku: "VB-AC-008",
        name: "Portable Mini Fan",
        price: 1299,
        was: 1599,
        stock: 3,
        description:
          "Pocket-friendly 3-speed USB-C rechargeable breeze for commutes, load-shedding backups, campus days and your desk setup.",
        attributes: {
          emoji: "🌀",
          tag: "UNDER 1500",
          color: "bg-[#E7F4F2]",
          featured: false,
          rating: 4.5,
          reviews: [],
        },
      },
    ];

    const prodIds = {};
    for (const p of productsSeed) {
      const r = await client.query(
        `INSERT INTO products (category_id, sku, name, description, price, compare_at_price, stock, status, attributes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8::jsonb)
         RETURNING id, sku`,
        [
          catMap[p.category],
          p.sku,
          p.name,
          p.description,
          p.price,
          p.was,
          p.stock,
          JSON.stringify(p.attributes),
        ]
      );
      prodIds[r.rows[0].sku] = r.rows[0].id;
    }

    // 4. Sample Orders + Order Items (with purchase-time unit_price) + Payments
    const sampleOrders = [
      {
        order_number: "VIBE-1001",
        user_id: u1.rows[0].id,
        status: "delivered",
        subtotal: 4498,
        discount: 450,
        delivery: 0,
        total: 4048,
        promo: "VIBE10",
        address: {
          first_name: "Ayesha",
          last_name: "Khan",
          email: "ayesha@example.com",
          phone: "+92 321 4567890",
          street_address: "House 14-B, Block 5, Clifton",
          city: "Karachi",
          postal_code: "75600",
          notes: "Call on arrival at gate",
        },
        payment: { method: "cod", status: "paid", ref: "" },
        items: [
          { sku: "VB-HD-001", name: "Aura LED Desk Lamp", emoji: "💡", color: "bg-[#F1E7FF]", price: 2999, qty: 1 },
          { sku: "VB-HD-003", name: "Mini Ceramic Vase", emoji: "🏺", color: "bg-[#FCEAF4]", price: 1499, qty: 1 },
        ],
      },
      {
        order_number: "VIBE-1002",
        user_id: u2.rows[0].id,
        status: "shipped",
        subtotal: 18999,
        discount: 500,
        delivery: 0,
        total: 18499,
        promo: "WELCOME500",
        address: {
          first_name: "Bilal",
          last_name: "Ahmed",
          email: "bilal@example.com",
          phone: "+92 333 9876543",
          street_address: "Street 14, Sector F-7/2",
          city: "Islamabad",
          postal_code: "44000",
          notes: "",
        },
        payment: { method: "jazzcash", status: "paid", ref: "JC-8849201" },
        items: [
          { sku: "VB-KT-002", name: "Air Fryer 3.5L", emoji: "🍟", color: "bg-[#F4F2DF]", price: 18999, qty: 1 },
        ],
      },
      {
        order_number: "VIBE-1003",
        user_id: null,
        status: "pending",
        subtotal: 4198,
        discount: 0,
        delivery: 0,
        total: 4198,
        promo: "",
        address: {
          first_name: "Hassan",
          last_name: "Raza",
          email: "hassan.raza@gmail.com",
          phone: "+92 301 7744112",
          street_address: "Apt 402, Askari 11, Bedian Road",
          city: "Lahore",
          postal_code: "54000",
          notes: "Leave with reception if unavailable",
        },
        payment: { method: "cod", status: "pending", ref: "" },
        items: [
          { sku: "VB-EE-004", name: "Flexi Desk Organizer", emoji: "🗃️", color: "bg-[#EAF2E1]", price: 1999, qty: 1 },
          { sku: "VB-AC-006", name: "Hydro Smart Bottle", emoji: "🥤", color: "bg-[#E5E9FF]", price: 2199, qty: 1 },
        ],
      },
    ];

    for (const o of sampleOrders) {
      const ordRes = await client.query(
        `INSERT INTO orders (
           order_number, user_id, status, subtotal_amount, discount_amount,
           delivery_fee, total_amount, promo_code, shipping_address
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         RETURNING id`,
        [
          o.order_number,
          o.user_id,
          o.status,
          o.subtotal,
          o.discount,
          o.delivery,
          o.total,
          o.promo,
          JSON.stringify(o.address),
        ]
      );
      const orderId = ordRes.rows[0].id;

      for (const it of o.items) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, quantity, unit_price, line_total, product_snapshot)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
          [
            orderId,
            prodIds[it.sku],
            it.qty,
            it.price,
            it.price * it.qty,
            JSON.stringify({ name: it.name, sku: it.sku, emoji: it.emoji, color: it.color }),
          ]
        );
      }

      await client.query(
        `INSERT INTO payments (order_id, method, status, amount, transaction_ref, paid_at)
         VALUES ($1, $2, $3, $4, $5, CASE WHEN $3 = 'paid' THEN NOW() ELSE NULL END)`,
        [orderId, o.payment.method, o.payment.status, o.total, o.payment.ref]
      );
    }

    await client.query("COMMIT");
    console.log("[db] Seeded initial PostgreSQL categories, users, products, orders, order_items, and payments.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function initDatabase() {
  await runMigrations();
  await seedIfEmpty();
  await getCachedCatalog();
}
