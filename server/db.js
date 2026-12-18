import { computeCustomerScore, buildCustomerKey } from "./customer-score.js";
import "./env.js";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  hashPassword,
  validatePasswordStrength,
  configureSessionUserLookup,
  generateOpaqueToken,
  sha256Hex,
  REFRESH_TOKEN_TTL_MS,
} from "./auth.js";
import { AppError } from "./security.js";
import { calculateDiscount } from "./pricing.js";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const poolResilience = {
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  query_timeout: 15000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
};

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.PGSSLMODE === "require"
          ? { rejectUnauthorized: false }
          : undefined,
      ...poolResilience,
    }
  : {
      host: process.env.PGHOST || "127.0.0.1",
      port: Number(process.env.PGPORT || 5432),
      database: process.env.PGDATABASE || "vibe_pk",
      user: process.env.PGUSER || "vibe",
      password: process.env.PGPASSWORD,
      ...poolResilience,
    };

export const pool = new Pool(poolConfig);

pool.on("error", (err) => {
  console.error(
    JSON.stringify({
      level: "error",
      timestamp: new Date().toISOString(),
      context: "pg_pool_idle_client",
      errorCode: err?.code,
      message: err?.message || String(err),
    })
  );
});

// Small bounded read cache for catalog queries (per query key, short TTL, version-invalidated).
const CATALOG_CACHE_TTL_MS = 30_000;
const CATALOG_CACHE_MAX_ENTRIES = 200;
const catalogCache = new Map();

// Separate bounded cache for lightweight public endpoints (categories, buckets, sitemap, llms.txt, catalog feeds).
const ENDPOINT_CACHE_TTL_MS = 60_000;
const ENDPOINT_CACHE_MAX_ENTRIES = 100;
const endpointCache = new Map();

export function getCachedEndpoint(key) {
  const hit = endpointCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;
  if (hit) endpointCache.delete(key);
  return undefined;
}

export function setCachedEndpoint(key, value, ttlMs = ENDPOINT_CACHE_TTL_MS) {
  if (endpointCache.size >= ENDPOINT_CACHE_MAX_ENTRIES) {
    endpointCache.delete(endpointCache.keys().next().value);
  }
  endpointCache.set(key, { value, exp: Date.now() + ttlMs });
  return value;
}

export function invalidateCatalogCache() {
  catalogCache.clear();
  endpointCache.clear();
}

export function formatProductRow(row) {
  const attrs = row.attributes || {};
  const reviewCount = Number(row.review_count || 0);
  const rating =
    reviewCount > 0 && row.rating_avg != null
      ? Number(Number(row.rating_avg).toFixed(1))
      : Number(attrs.rating || 0);
  const rawImages = Array.isArray(row.images) ? row.images : [];
  const images = rawImages.length
    ? rawImages
    : attrs.image_url
    ? [{ id: 0, url: attrs.image_url, storage_key: "", alt_text: row.name, sort_order: 0 }]
    : [];
  const variants = Array.isArray(row.variants)
    ? row.variants.map((v) => ({
        id: Number(v.id),
        sku: v.sku,
        size: v.size || "",
        color: v.color || "",
        price: Number(v.price),
        stock: Number(v.stock),
        active: Boolean(v.active),
      }))
    : [];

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
    image_url: images[0]?.url || attrs.image_url || "",
    images,
    variants,
    tag: attrs.tag || "NEW",
    color: attrs.color || "bg-[#F1E7FF]",
    rating,
    reviews_count: reviewCount,
    weight_grams: Number(row.weight_grams ?? 500),
    meta_title: row.meta_title || "",
    meta_description: row.meta_description || "",
    meta_keywords: row.meta_keywords || "",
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
    email_verified: Boolean(row.email_verified),
    totp_enabled: Boolean(row.totp_enabled),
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
    gateway: row.gateway || "",
    gateway_session_id: row.gateway_session_id || "",
    webhook_verified: Boolean(row.webhook_verified),
    refund_amount: Number(row.refund_amount || 0),
    refund_reason: row.refund_reason || "",
    refunded_at: row.refunded_at || null,
    courier_name: row.courier_name || "",
    tracking_number: row.tracking_number || "",
    tracking_url: row.tracking_url || "",
    cod_phone_verified: Boolean(row.cod_phone_verified),
    cancel_reason: row.cancel_reason || "",
    cancelled_at: row.cancelled_at || null,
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
        variant_id: it.variant_id || snap.variant_id || null,
        variant_size: snap.variant_size || "",
        variant_color: snap.variant_color || "",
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

export function formatTrackedOrderRow(row) {
  const full = formatOrderRow(row);
  return {
    order_number: full.order_number,
    status: full.status,
    city: full.city,
    payment_method: full.payment_method,
    payment_status: full.payment_status,
    subtotal: full.subtotal,
    discount: full.discount,
    delivery_fee: full.delivery_fee,
    total: full.total,
    promo_code: full.promo_code,
    courier_name: full.courier_name,
    tracking_number: full.tracking_number,
    tracking_url: full.tracking_url,
    created_at: full.created_at,
    updated_at: full.updated_at,
    items: full.items.map((it) => ({
      product_id: it.product_id,
      product_name: it.product_name,
      product_sku: it.product_sku,
      product_emoji: it.product_emoji,
      product_image_url: it.product_image_url,
      product_color: it.product_color,
      unit_price: it.unit_price,
      qty: it.qty,
      line_total: it.line_total,
    })),
  };
}

configureSessionUserLookup(async (userId, sessionId) => {
  const { rows } = await pool.query(
    `SELECT u.*
     FROM users u
     JOIN auth_sessions s ON s.user_id = u.id
     WHERE u.id = $1
       AND s.id = $2
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
     LIMIT 1`,
    [userId, sessionId]
  );
  return formatUserRow(rows[0]);
});

export async function createUserSession(
  clientOrPool,
  { userId, ip = "", userAgent = "", familyId = "" }
) {
  const sessionId = crypto.randomUUID();
  const resolvedFamilyId = familyId || crypto.randomUUID();
  const refreshToken = generateOpaqueToken(32);
  const refreshHash = sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

  await clientOrPool.query(
    `INSERT INTO auth_sessions (
       id, family_id, user_id, refresh_token_hash, ip_address, user_agent, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      sessionId,
      resolvedFamilyId,
      userId,
      refreshHash,
      String(ip || "").slice(0, 80),
      String(userAgent || "").slice(0, 250),
      expiresAt,
    ]
  );

  return { sessionId, familyId: resolvedFamilyId, refreshToken, expiresAt };
}

export async function rotateRefreshSession(
  rawRefreshToken,
  { ip = "", userAgent = "" } = {}
) {
  if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
    return { ok: false, reason: "missing" };
  }
  const incomingHash = sha256Hex(rawRefreshToken);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const sessRes = await client.query(
      "SELECT * FROM auth_sessions WHERE refresh_token_hash = $1 FOR UPDATE",
      [incomingHash]
    );
    if (!sessRes.rows.length) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "not_found" };
    }

    const current = sessRes.rows[0];

    // Replay detection: if a rotated token is presented again, revoke the entire token family!
    if (current.revoked_at) {
      if (current.replaced_by_hash) {
        await client.query(
          "UPDATE auth_sessions SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL",
          [current.family_id]
        );
        await client.query("COMMIT");
        return { ok: false, reason: "replayed" };
      }
      await client.query("ROLLBACK");
      return { ok: false, reason: "revoked" };
    }

    if (new Date(current.expires_at).getTime() <= Date.now()) {
      await client.query(
        "UPDATE auth_sessions SET revoked_at = NOW() WHERE id = $1",
        [current.id]
      );
      await client.query("COMMIT");
      return { ok: false, reason: "expired" };
    }

    const userRes = await client.query(
      "SELECT * FROM users WHERE id = $1 LIMIT 1",
      [current.user_id]
    );
    if (!userRes.rows.length) {
      await client.query(
        "UPDATE auth_sessions SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL",
        [current.family_id]
      );
      await client.query("COMMIT");
      return { ok: false, reason: "user_deleted" };
    }

    const nextSessionId = crypto.randomUUID();
    const nextRefreshToken = generateOpaqueToken(32);
    const nextRefreshHash = sha256Hex(nextRefreshToken);
    const nextExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await client.query(
      "UPDATE auth_sessions SET revoked_at = NOW(), replaced_by_hash = $1 WHERE id = $2",
      [nextRefreshHash, current.id]
    );

    await client.query(
      `INSERT INTO auth_sessions (
         id, family_id, user_id, refresh_token_hash, ip_address, user_agent, expires_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        nextSessionId,
        current.family_id,
        current.user_id,
        nextRefreshHash,
        String(ip || "").slice(0, 80),
        String(userAgent || "").slice(0, 250),
        nextExpiresAt,
      ]
    );

    await client.query("COMMIT");
    return {
      ok: true,
      user: formatUserRow(userRes.rows[0]),
      sessionId: nextSessionId,
      refreshToken: nextRefreshToken,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function revokeSessionFamily({ sessionId = "", rawRefreshToken = "" }) {
  const refreshHash = rawRefreshToken ? sha256Hex(rawRefreshToken) : "";
  if (!sessionId && !refreshHash) return;

  await pool.query(
    `UPDATE auth_sessions
     SET revoked_at = NOW()
     WHERE revoked_at IS NULL
       AND family_id IN (
         SELECT family_id
         FROM auth_sessions
         WHERE ($1 <> '' AND id = $1)
            OR ($2 <> '' AND refresh_token_hash = $2)
       )`,
    [String(sessionId || ""), refreshHash]
  );
}

export async function revokeAllUserSessions(clientOrPool, userId) {
  await clientOrPool.query(
    "UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL",
    [userId]
  );
}

export async function issueOneTimeAuthToken(
  clientOrPool,
  { userId, purpose, ttlMs }
) {
  await clientOrPool.query(
    `UPDATE auth_tokens
     SET used_at = NOW()
     WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
    [userId, purpose]
  );

  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);

  await clientOrPool.query(
    `INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, purpose, tokenHash, expiresAt]
  );

  return rawToken;
}

const PRODUCT_SELECT_SQL = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug,
         rv.rating_avg, COALESCE(rv.review_count, 0)::int AS review_count,
         COALESCE(pi.images, '[]'::json) AS images,
         COALESCE(pv.variants, '[]'::json) AS variants
  FROM products p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN LATERAL (
    SELECT AVG(r.rating)::numeric(4,2) AS rating_avg, COUNT(*) AS review_count
    FROM reviews r
    WHERE r.product_id = p.id AND r.status = 'approved'
  ) rv ON TRUE
  LEFT JOIN LATERAL (
    SELECT json_agg(
      json_build_object(
        'id', img.id,
        'url', img.url,
        'storage_key', img.storage_key,
        'alt_text', img.alt_text,
        'sort_order', img.sort_order
      ) ORDER BY img.sort_order ASC, img.id ASC
    ) AS images
    FROM product_images img
    WHERE img.product_id = p.id
  ) pi ON TRUE
  LEFT JOIN LATERAL (
    SELECT json_agg(
      json_build_object(
        'id', v.id,
        'sku', v.sku,
        'size', v.size,
        'color', v.color,
        'price', v.price,
        'stock', v.stock,
        'active', v.active
      ) ORDER BY v.id ASC
    ) AS variants
    FROM product_variants v
    WHERE v.product_id = p.id
  ) pv ON TRUE
`;

function escapeLike(input) {
  return String(input).replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function getProductById(clientOrPool, id) {
  const { rows } = await clientOrPool.query(
    `${PRODUCT_SELECT_SQL} WHERE p.id = $1`,
    [id]
  );
  return rows.length ? formatProductRow(rows[0]) : null;
}

export async function getRelatedProducts(clientOrPool, product, limit = 4) {
  if (!product) return [];
  const { rows } = await clientOrPool.query(
    `${PRODUCT_SELECT_SQL}
     WHERE p.status = 'active' AND p.id <> $1
     ORDER BY CASE WHEN p.category_id = $2 THEN 0 ELSE 1 END,
              COALESCE((p.attributes->>'featured')::boolean, FALSE) DESC,
              p.id DESC
     LIMIT $3`,
    [product.id, product.category_id, limit]
  );
  return rows.map(formatProductRow);
}

export async function listProductsForAdmin(limit = 2000) {
  const { rows } = await pool.query(
    `${PRODUCT_SELECT_SQL} ORDER BY p.id DESC LIMIT $1`,
    [limit]
  );
  return rows.map(formatProductRow);
}

export async function queryProducts({
  category = "",
  search = "",
  sort = "featured",
  featured = "",
  page = 1,
  limit = 12,
  includeInactive = false,
} = {}) {
  const safeLimit = Math.min(48, Math.max(1, Number(limit) || 12));
  const safePage = Math.max(1, Number(page) || 1);
  const cacheKey = JSON.stringify([
    category, search, sort, featured, safePage, safeLimit, includeInactive,
  ]);
  const hit = catalogCache.get(cacheKey);
  if (hit && hit.exp > Date.now()) return hit.value;

  const params = [];
  const where = [];
  if (!includeInactive) where.push("p.status = 'active'");
  if (category && category !== "All products") {
    params.push(category);
    where.push(`c.name = $${params.length}`);
  }
  if (featured === "1") where.push("(p.attributes->>'featured')::boolean IS TRUE");

  const term = String(search || "").trim();
  let rankSql = "";
  if (term) {
    params.push(term);
    const tsIdx = params.length;
    params.push(`%${escapeLike(term)}%`);
    const likeIdx = params.length;
    where.push(
      `(p.search_vector @@ websearch_to_tsquery('english', $${tsIdx})
        OR p.name ILIKE $${likeIdx}
        OR p.sku ILIKE $${likeIdx}
        OR c.name ILIKE $${likeIdx}
        OR COALESCE(p.attributes->>'tag', '') ILIKE $${likeIdx})`
    );
    rankSql = `ts_rank(p.search_vector, websearch_to_tsquery('english', $${tsIdx})) DESC, `;
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  let orderSql;
  if (sort === "low") orderSql = "p.price ASC, p.id ASC";
  else if (sort === "high") orderSql = "p.price DESC, p.id ASC";
  else if (sort === "rating")
    orderSql = "COALESCE(rv.rating_avg, (p.attributes->>'rating')::numeric, 0) DESC, p.id ASC";
  else
    orderSql = `${rankSql}COALESCE((p.attributes->>'featured')::boolean, FALSE) DESC, p.id ASC`;

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM products p JOIN categories c ON c.id = p.category_id
     ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(safeLimit, (safePage - 1) * safeLimit);
  const { rows } = await pool.query(
    `${PRODUCT_SELECT_SQL} ${whereSql}
     ORDER BY ${orderSql}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const value = {
    products: rows.map(formatProductRow),
    total,
    page: safePage,
    limit: safeLimit,
    pages: Math.max(1, Math.ceil(total / safeLimit)),
  };
  if (catalogCache.size >= CATALOG_CACHE_MAX_ENTRIES) {
    catalogCache.delete(catalogCache.keys().next().value);
  }
  catalogCache.set(cacheKey, { value, exp: Date.now() + CATALOG_CACHE_TTL_MS });
  return value;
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

// ================= PROMOS (PostgreSQL) =================
export function formatPromoRow(row, restrictions = null) {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: Number(row.value),
    min_order: Number(row.min_order),
    usage_limit: row.usage_limit == null ? null : Number(row.usage_limit),
    per_user_limit: Number(row.per_user_limit),
    usage_count: Number(row.usage_count),
    max_discount_amount:
      row.max_discount_amount == null ? null : Number(row.max_discount_amount),
    starts_at: row.starts_at ? new Date(row.starts_at).toISOString() : null,
    expires_at: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    first_order_only: Boolean(row.first_order_only),
    free_shipping: Boolean(row.free_shipping),
    description: row.description || "",
    category_ids: restrictions?.categoryIds || (Array.isArray(row.category_ids) ? row.category_ids.map(Number) : []),
    product_ids: restrictions?.productIds || (Array.isArray(row.product_ids) ? row.product_ids.map(Number) : []),
    active: row.active ? 1 : 0,
    created_at: row.created_at,
  };
}

export async function loadPromoRestrictions(clientOrPool, promoId) {
  const [catRes, prodRes] = await Promise.all([
    clientOrPool.query(
      "SELECT category_id FROM promo_categories WHERE promo_id = $1 ORDER BY category_id",
      [promoId]
    ),
    clientOrPool.query(
      "SELECT product_id FROM promo_products WHERE promo_id = $1 ORDER BY product_id",
      [promoId]
    ),
  ]);
  return {
    categoryIds: catRes.rows.map((r) => Number(r.category_id)),
    productIds: prodRes.rows.map((r) => Number(r.product_id)),
  };
}

// Validates a promo against live DB state. Pass lock=true inside the order transaction
// to serialize concurrent redemptions of the same code (SELECT ... FOR UPDATE).
export async function evaluatePromo(
  clientOrPool,
  rawCode,
  subtotal,
  { userId = null, email = "", cartItems = null, lock = false } = {}
) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) return { promo: null, discount: 0, freeShipping: false };
  const { rows } = await clientOrPool.query(
    `SELECT * FROM promos WHERE UPPER(code) = $1 AND active = TRUE ${lock ? "FOR UPDATE" : ""}`,
    [code]
  );
  const promo = rows[0];
  if (!promo) {
    throw new AppError(400, `Promo code "${code}" is invalid or inactive.`);
  }

  const now = Date.now();
  if (promo.starts_at && new Date(promo.starts_at).getTime() > now) {
    throw new AppError(400, `Promo code "${promo.code}" is not active yet.`);
  }
  if (promo.expires_at && new Date(promo.expires_at).getTime() <= now) {
    throw new AppError(400, `Promo code "${promo.code}" has expired.`);
  }

  if (subtotal < promo.min_order) {
    throw new AppError(
      400,
      `Promo code "${promo.code}" requires a minimum order of Rs. ${Number(promo.min_order).toLocaleString("en-PK")}.`
    );
  }
  if (promo.usage_limit != null && promo.usage_count >= promo.usage_limit) {
    throw new AppError(400, `Promo code "${promo.code}" has reached its usage limit.`);
  }

  const cleanEmail = String(email || "").trim().toLowerCase();
  if (userId || cleanEmail) {
    const used = await clientOrPool.query(
      `SELECT COUNT(*)::int AS n FROM promo_redemptions
       WHERE promo_id = $1
         AND (($2::int IS NOT NULL AND user_id = $2::int)
              OR ($3 <> '' AND LOWER(customer_email) = $3))`,
      [promo.id, userId, cleanEmail]
    );
    if (used.rows[0].n >= promo.per_user_limit) {
      throw new AppError(400, `You have already used promo code "${promo.code}".`);
    }
  }

  if (promo.first_order_only) {
    if (!userId && !cleanEmail) {
      throw new AppError(
        400,
        `Promo code "${promo.code}" is for first-time orders only. Please sign in or enter your email at checkout.`
      );
    }
    const prevOrders = await clientOrPool.query(
      `SELECT COUNT(*)::int AS n FROM orders
       WHERE status != 'cancelled'
         AND (($1::int IS NOT NULL AND user_id = $1::int)
              OR ($2 <> '' AND LOWER(shipping_address->>'email') = $2))`,
      [userId, cleanEmail]
    );
    if (prevOrders.rows[0].n > 0) {
      throw new AppError(400, `Promo code "${promo.code}" is valid for your first order only.`);
    }
  }

  const restrictions = await loadPromoRestrictions(clientOrPool, promo.id);
  const hasCategoryFilter = restrictions.categoryIds.length > 0;
  const hasProductFilter = restrictions.productIds.length > 0;
  let eligibleSubtotal = subtotal;

  if (hasCategoryFilter || hasProductFilter) {
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      throw new AppError(
        400,
        `Promo code "${promo.code}" applies only to selected items. Please apply it with items in your bag.`
      );
    }
    const catSet = new Set(restrictions.categoryIds);
    const prodSet = new Set(restrictions.productIds);
    eligibleSubtotal = 0;
    for (const item of cartItems) {
      const matchesProduct = hasProductFilter && prodSet.has(Number(item.product_id));
      const matchesCategory = hasCategoryFilter && catSet.has(Number(item.category_id));
      if (matchesProduct || matchesCategory) {
        eligibleSubtotal += Math.max(0, Number(item.line_total) || 0);
      }
    }
    if (eligibleSubtotal <= 0) {
      throw new AppError(
        400,
        `Promo code "${promo.code}" does not apply to the items in your bag.`
      );
    }
  }

  const discount = calculateDiscount({
    subtotal,
    eligibleSubtotal,
    type: promo.type,
    value: Number(promo.value),
    maxDiscountAmount: promo.max_discount_amount == null ? null : Number(promo.max_discount_amount),
  });
  return {
    promo: formatPromoRow(promo, restrictions),
    discount,
    freeShipping: Boolean(promo.free_shipping),
  };
}

// Must run inside the order transaction, after evaluatePromo(..., { lock: true }).
export async function redeemPromo(client, { promoId, orderId, userId, email }) {
  const upd = await client.query(
    `UPDATE promos SET usage_count = usage_count + 1, updated_at = NOW()
     WHERE id = $1 AND (usage_limit IS NULL OR usage_count < usage_limit)
     RETURNING id`,
    [promoId]
  );
  if (!upd.rows.length) {
    throw new AppError(400, "This promo code has reached its usage limit.");
  }
  await client.query(
    `INSERT INTO promo_redemptions (promo_id, order_id, user_id, customer_email)
     VALUES ($1, $2, $3, $4)`,
    [promoId, orderId, userId || null, String(email).trim().toLowerCase()]
  );
}

// Idempotent initial development seed using strictly parameterized queries (NEVER runs in production)
export async function seedIfEmpty() {
  if (process.env.NODE_ENV === "production") {
    console.log("[db] Skipping development seed in production environment.");
    return;
  }

  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT COUNT(*)::int AS count FROM categories");
    if (rows[0].count > 0) return;

    const devAdminEmail =
      (process.env.ADMIN_EMAIL || "admin@vibeit.pk").trim().toLowerCase();
    let devAdminPassword = process.env.ADMIN_PASSWORD || "";
    let generatedDevAdminPassword = false;

    if (devAdminPassword) {
      const check = validatePasswordStrength(devAdminPassword, devAdminEmail);
      if (!check.ok) {
        throw new Error(`[db] Weak ADMIN_PASSWORD rejected: ${check.error}`);
      }
    } else {
      devAdminPassword = `VibeDev_${crypto.randomBytes(12).toString("base64url")}!9`;
      generatedDevAdminPassword = true;
    }

    const sampleCustomerPass1 = `VibeCust_${crypto.randomBytes(12).toString("base64url")}!7`;
    const sampleCustomerPass2 = `VibeCust_${crypto.randomBytes(12).toString("base64url")}!8`;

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

    // 2. Users (no hardcoded passwords in source code)
    const adminRes = await client.query(
      `INSERT INTO users (name, email, password_hash, role, email_verified, email_verified_at, address_snapshot)
       VALUES ($1, $2, $3, 'admin', TRUE, NOW(), $4::jsonb)
       RETURNING id`,
      [
        "VIBE Admin",
        devAdminEmail,
        hashPassword(devAdminPassword),
        JSON.stringify({ phone: "+92 300 8423000", city: "Lahore", address: "Gulberg III, Main Boulevard" }),
      ]
    );
    void adminRes;

    if (generatedDevAdminPassword) {
      console.log(
        `[db] Generated local dev admin (${devAdminEmail}) with one-time password: ${devAdminPassword}`
      );
    }

    const u1 = await client.query(
      `INSERT INTO users (name, email, password_hash, role, email_verified, email_verified_at, address_snapshot)
       VALUES ($1, $2, $3, 'customer', TRUE, NOW(), $4::jsonb)
       RETURNING id`,
      [
        "Ayesha Khan",
        "ayesha@example.com",
        hashPassword(sampleCustomerPass1),
        JSON.stringify({ phone: "+92 321 4567890", city: "Karachi", address: "House 14-B, Block 5, Clifton" }),
      ]
    );

    const u2 = await client.query(
      `INSERT INTO users (name, email, password_hash, role, email_verified, email_verified_at, address_snapshot)
       VALUES ($1, $2, $3, 'customer', TRUE, NOW(), $4::jsonb)
       RETURNING id`,
      [
        "Bilal Ahmed",
        "bilal@example.com",
        hashPassword(sampleCustomerPass2),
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
          tag: "BEST PRICE",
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
      const { reviews: seedReviews = [], ...attrsWithoutReviews } = p.attributes;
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
          JSON.stringify(attrsWithoutReviews),
        ]
      );
      prodIds[r.rows[0].sku] = r.rows[0].id;
      for (const rev of seedReviews) {
        await client.query(
          `INSERT INTO reviews (product_id, user_id, user_name, city, rating, comment, status, verified_purchase)
           VALUES ($1, NULL, $2, $3, $4, $5, 'approved', TRUE)`,
          [r.rows[0].id, rev.user_name, rev.city, rev.rating, rev.comment]
        );
      }
    }

    // Sample promos & newsletter subscribers (development seed only)
    for (const [code, type, value, minOrder, used] of [
      ["VIBE10", "percent", 10, 1500, 0],
      ["WELCOME500", "fixed", 500, 3500, 0],
      ["PAKISTAN15", "percent", 15, 5000, 0],
    ]) {
      await client.query(
        `INSERT INTO promos (code, type, value, min_order, usage_count)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (code) DO NOTHING`,
        [code, type, value, minOrder, used]
      );
    }
    for (const email of ["ayesha@example.com", "zainab.designs@pk.co"]) {
      await client.query(
        "INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING",
        [email]
      );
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

export async function ensureProductionAdmin() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'"
    );
    if (rows[0].count > 0) return;

    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "";
    const adminName = (process.env.ADMIN_NAME || "VIBE Admin").trim() || "VIBE Admin";

    if (
      !adminEmail ||
      adminEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)
    ) {
      throw new Error(
        "[db] FATAL: No admin account exists in production. Set a valid ADMIN_EMAIL environment variable."
      );
    }

    const strength = validatePasswordStrength(adminPassword, adminEmail);
    if (!strength.ok) {
      throw new Error(
        `[db] FATAL: Refusing to bootstrap production admin with weak ADMIN_PASSWORD — ${strength.error}`
      );
    }

    const charClasses = [
      /[a-z]/.test(adminPassword),
      /[A-Z]/.test(adminPassword),
      /\d/.test(adminPassword),
      /[^A-Za-z0-9]/.test(adminPassword),
    ].filter(Boolean).length;

    if (charClasses < 3 && adminPassword.length < 16) {
      throw new Error(
        "[db] FATAL: Production ADMIN_PASSWORD is too weak. Use at least 3 character types (uppercase, lowercase, number, symbol) or a 16+ character random secret."
      );
    }

    await client.query("BEGIN");
    await client.query(
      `INSERT INTO users (name, email, password_hash, role, email_verified, email_verified_at, address_snapshot)
       VALUES ($1, $2, $3, 'admin', TRUE, NOW(), '{}'::jsonb)
       ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             role = 'admin',
             email_verified = TRUE,
             email_verified_at = COALESCE(users.email_verified_at, NOW())`,
      [adminName, adminEmail, hashPassword(adminPassword)]
    );
    await client.query("COMMIT");
    console.log(`[db] Created initial production admin account (${adminEmail}).`);
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}

export async function calculateShippingFee(
  executor,
  { city = "", totalWeightGrams = 0, subtotal = 0 }
) {
  const cleanCity = String(city || "").trim();
  const weight = Math.max(0, Math.round(Number(totalWeightGrams || 0)));
  const sub = Math.max(0, Math.round(Number(subtotal || 0)));

  const { rows } = await executor.query(
    `SELECT *
     FROM shipping_rates
     WHERE active = TRUE
       AND min_weight_grams <= $2
       AND max_weight_grams >= $2
       AND (LOWER(city) = LOWER($1) OR city = '*')
     ORDER BY CASE WHEN LOWER(city) = LOWER($1) THEN 0 ELSE 1 END,
              base_fee ASC,
              id ASC
     LIMIT 1`,
    [cleanCity, weight]
  );

  if (!rows.length) {
    const fee = sub >= 3000 ? 0 : 250;
    return {
      fee,
      free_above_amount: 3000,
      estimated_days: "3-5 business days",
      rate_city: "*",
    };
  }

  const rate = rows[0];
  const freeAbove =
    rate.free_above_amount != null ? Number(rate.free_above_amount) : null;
  const fee = freeAbove != null && sub >= freeAbove ? 0 : Number(rate.base_fee);

  return {
    fee,
    base_fee: Number(rate.base_fee),
    free_above_amount: freeAbove,
    estimated_days: rate.estimated_days || "2-4 business days",
    rate_city: rate.city,
  };
}

export async function recordOrderStatusEvent(
  client,
  {
    orderId,
    status,
    note = "",
    courierName = "",
    trackingNumber = "",
    actorType = "system",
    actorId = null,
  }
) {
  await client.query(
    `INSERT INTO order_status_history (
       order_id, status, note, courier_name, tracking_number, actor_type, actor_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      orderId,
      status,
      String(note || "").trim().slice(0, 300),
      String(courierName || "").trim().slice(0, 80),
      String(trackingNumber || "").trim().slice(0, 120),
      actorType,
      actorId ?? null,
    ]
  );
}

export async function loadOrderTimelines(db, orderIds) {
  const map = new Map();
  if (!Array.isArray(orderIds) || orderIds.length === 0) return map;
  const { rows } = await db.query(
    `SELECT id, order_id, status, note, courier_name, tracking_number, actor_type, created_at
     FROM order_status_history
     WHERE order_id = ANY($1::int[])
     ORDER BY created_at ASC, id ASC`,
    [orderIds]
  );
  for (const r of rows) {
    const list = map.get(r.order_id) || [];
    list.push({
      id: r.id,
      status: r.status,
      note: r.note || "",
      courier_name: r.courier_name || "",
      tracking_number: r.tracking_number || "",
      actor_type: r.actor_type || "system",
      created_at: r.created_at,
    });
    map.set(r.order_id, list);
  }
  return map;
}



export async function recalculateCustomerScore(
  clientOrPool,
  { userId = null, email = "", phone = "" } = {}
) {
  const emailLower = String(email || "").trim().toLowerCase();
  const phoneNorm = String(phone || "").replace(/[^0-9]/g, "");
  const customerKey = buildCustomerKey({ userId, email: emailLower, phoneNorm });
  if (!customerKey) return null;

  const { rows } = await clientOrPool.query(
    `SELECT
       COUNT(*)::int AS total_orders,
       COUNT(*) FILTER (WHERE o.status = 'delivered')::int AS delivered_orders,
       COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled_orders,
       COUNT(*) FILTER (
         WHERE o.status = 'cancelled'
           AND COALESCE(pay.method, 'cod') = 'cod'
           AND LOWER(COALESCE(o.cancel_reason, '')) LIKE '%refus%'
       )::int AS cod_refusals
     FROM orders o
     LEFT JOIN payments pay ON pay.order_id = o.id
     WHERE ($1::int IS NOT NULL AND o.user_id = $1)
        OR ($2 <> '' AND LOWER(COALESCE(o.shipping_address->>'email', '')) = $2)
        OR ($3 <> '' AND REGEXP_REPLACE(COALESCE(o.shipping_address->>'phone', ''), '[^0-9]', '', 'g') = $3)`,
    [userId || null, emailLower, phoneNorm]
  );

  const stats = rows[0] || {};
  const computed = computeCustomerScore({
    totalOrders: stats.total_orders,
    deliveredOrders: stats.delivered_orders,
    cancelledOrders: stats.cancelled_orders,
    codRefusals: stats.cod_refusals,
  });

  const up = await clientOrPool.query(
    `INSERT INTO customer_scores (
       customer_key, user_id, email_lower, phone_norm,
       total_orders, delivered_orders, cancelled_orders, cod_refusals,
       score, risk_tier, cod_blocked, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
     ON CONFLICT (customer_key) DO UPDATE SET
       user_id = COALESCE(EXCLUDED.user_id, customer_scores.user_id),
       email_lower = CASE WHEN EXCLUDED.email_lower <> '' THEN EXCLUDED.email_lower ELSE customer_scores.email_lower END,
       phone_norm = CASE WHEN EXCLUDED.phone_norm <> '' THEN EXCLUDED.phone_norm ELSE customer_scores.phone_norm END,
       total_orders = EXCLUDED.total_orders,
       delivered_orders = EXCLUDED.delivered_orders,
       cancelled_orders = EXCLUDED.cancelled_orders,
       cod_refusals = EXCLUDED.cod_refusals,
       score = EXCLUDED.score,
       risk_tier = EXCLUDED.risk_tier,
       cod_blocked = EXCLUDED.cod_blocked,
       updated_at = NOW()
     RETURNING *`,
    [
      customerKey,
      userId || null,
      emailLower,
      phoneNorm,
      computed.total_orders,
      computed.delivered_orders,
      computed.cancelled_orders,
      computed.cod_refusals,
      computed.score,
      computed.risk_tier,
      computed.cod_blocked,
    ]
  );
  return up.rows[0] || null;
}

export async function loadCustomerScoresMap(db) {
  const { rows } = await db.query(
    `SELECT customer_key, user_id, email_lower, phone_norm,
            total_orders, delivered_orders, cancelled_orders, cod_refusals,
            score, risk_tier, cod_blocked, updated_at
     FROM customer_scores`
  );
  const byKey = new Map();
  const byEmail = new Map();
  for (const r of rows) {
    byKey.set(r.customer_key, r);
    if (r.email_lower) byEmail.set(r.email_lower, r);
  }
  return { byKey, byEmail, rows };
}

export async function initDatabase() {
  await runMigrations();
  if (process.env.NODE_ENV === "production") {
    await ensureProductionAdmin();
  } else {
    await seedIfEmpty();
  }
}

