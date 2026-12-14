import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  pool,
  initDatabase,
  getCachedCatalog,
  invalidateCatalogCache,
  formatProductRow,
  formatUserRow,
  formatOrderRow,
  getStoreConfig,
  saveStoreConfig,
} from "./db.js";
import {
  hashPassword,
  verifyPassword,
  signToken,
  attachUser,
  requireAuth,
  requireAdmin,
} from "./auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "..", "dist");
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(attachUser);

// Reusable single-query hydrated order SELECT (eliminates N+1 order_items & payments reads)
const HYDRATED_ORDERS_BASE_SQL = `
  SELECT
    o.*,
    pay.method AS payment_method,
    pay.status AS payment_status,
    pay.transaction_ref,
    COALESCE(
      json_agg(
        json_build_object(
          'id', oi.id,
          'product_id', oi.product_id,
          'quantity', oi.quantity,
          'unit_price', oi.unit_price,
          'line_total', oi.line_total,
          'product_snapshot', oi.product_snapshot
        ) ORDER BY oi.id
      ) FILTER (WHERE oi.id IS NOT NULL),
      '[]'::json
    ) AS items
  FROM orders o
  LEFT JOIN payments pay ON pay.order_id = o.id
  LEFT JOIN order_items oi ON oi.order_id = o.id
`;

function evaluatePromo(rawCode, subtotal) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) return { promo: null, discount: 0 };
  const cfg = getStoreConfig();
  const promo = cfg.promos.find(
    (p) => p.code.toUpperCase() === code && Boolean(p.active)
  );
  if (!promo) {
    throw new Error(`Promo code "${code}" is invalid or inactive.`);
  }
  if (subtotal < promo.min_order) {
    throw new Error(
      `Promo code "${promo.code}" requires a minimum order of Rs. ${promo.min_order.toLocaleString("en-PK")}.`
    );
  }
  const discount =
    promo.type === "percent"
      ? Math.round((subtotal * promo.value) / 100)
      : Math.min(subtotal, promo.value);
  return { promo, discount };
}

async function resolveCategoryId(clientOrPool, categoryName) {
  const cleanName = String(categoryName || "Home Decor").trim();
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const existing = await clientOrPool.query(
    "SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1",
    [cleanName]
  );
  if (existing.rows.length > 0) return existing.rows[0].id;
  const created = await clientOrPool.query(
    "INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id",
    [cleanName, slug || `cat-${Date.now()}`]
  );
  return created.rows[0].id;
}

// Health check
app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      database: "postgresql",
      service: "vibe-pk-api",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ================= AUTH =================
app.post("/api/auth/register", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const phone = String(req.body.phone || "").trim();
    const city = String(req.body.city || "").trim();
    const address = String(req.body.address || "").trim();

    if (!name || !email || !email.includes("@")) {
      return res
        .status(400)
        .json({ error: "Please enter a valid full name and email address." });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters." });
    }

    const existing = await pool.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
      [email]
    );
    if (existing.rows.length > 0) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists." });
    }

    const snapshot = { phone, city, address };
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, address_snapshot)
       VALUES ($1, $2, $3, 'customer', $4::jsonb)
       RETURNING *`,
      [name, email, hashPassword(password), JSON.stringify(snapshot)]
    );
    const user = formatUserRow(rows[0]);

    // Link any previous guest orders matching this email in 1 single UPDATE
    await pool.query(
      `UPDATE orders
       SET user_id = $1
       WHERE user_id IS NULL AND LOWER(shipping_address->>'email') = LOWER($2)`,
      [user.id, email]
    );

    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    res.status(500).json({ error: err.message || "Registration failed." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const { rows } = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email]
    );
    const row = rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = formatUserRow(row);
    res.json({ token: signToken(user), user });
  } catch (err) {
    res.status(500).json({ error: err.message || "Sign-in failed." });
  }
});

app.get("/api/auth/me", async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [
    req.user.id,
  ]);
  res.json({ user: formatUserRow(rows[0]) });
});

app.patch("/api/auth/me", requireAuth, async (req, res) => {
  const name = String(req.body.name ?? req.user.name).trim();
  if (!name) return res.status(400).json({ error: "Name cannot be empty." });

  const snapshot = {
    phone: String(req.body.phone ?? "").trim(),
    city: String(req.body.city ?? "").trim(),
    address: String(req.body.address ?? "").trim(),
  };

  const { rows } = await pool.query(
    `UPDATE users
     SET name = $1, address_snapshot = $2::jsonb
     WHERE id = $3
     RETURNING *`,
    [name, JSON.stringify(snapshot), req.user.id]
  );
  res.json({ user: formatUserRow(rows[0]) });
});

// ================= CATEGORIES & PRODUCTS (CACHED FOR ZERO REPETITIVE DB READS) =================
app.get("/api/categories", async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM categories ORDER BY id ASC");
  res.json({ categories: rows });
});

app.get("/api/products", async (req, res) => {
  try {
    const { category, search, sort, featured } = req.query;
    const all = await getCachedCatalog();
    let list = all.filter((p) => p.status === "active");

    if (category && category !== "All products") {
      list = list.filter((p) => p.category === category);
    }
    if (featured === "1") {
      list = list.filter((p) => Boolean(p.featured));
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.tag.toLowerCase().includes(q)
      );
    }

    if (sort === "low") list = [...list].sort((a, b) => a.price - b.price);
    else if (sort === "high") list = [...list].sort((a, b) => b.price - a.price);
    else if (sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating);
    else list = [...list].sort((a, b) => b.featured - a.featured || a.id - b.id);

    res.json({ products: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/products/:id", async (req, res) => {
  const id = Number(req.params.id);
  const all = await getCachedCatalog();
  const product = all.find((p) => p.id === id);
  if (!product || (product.status !== "active" && req.user?.role !== "admin")) {
    return res.status(404).json({ error: "Product not found." });
  }
  res.json({ product, reviews: product.reviews || [] });
});

app.post("/api/products/:id/reviews", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const user_name = String(req.body.user_name || req.user?.name || "").trim();
    const city = String(req.body.city || "Pakistan").trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body.rating || 5))));
    const comment = String(req.body.comment || "").trim();

    if (!user_name || !comment) {
      return res
        .status(400)
        .json({ error: "Please enter your name and review comment." });
    }

    const { rows } = await pool.query(
      `SELECT p.*, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.id = $1 AND p.status = 'active'`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: "Product not found." });

    const attrs = rows[0].attributes || {};
    const existingReviews = Array.isArray(attrs.reviews) ? attrs.reviews : [];
    const newReview = {
      id: Date.now(),
      user_name,
      city,
      rating,
      comment,
      created_at: new Date().toISOString().slice(0, 10),
    };
    const nextReviews = [newReview, ...existingReviews];
    const avg =
      nextReviews.reduce((s, r) => s + Number(r.rating || 5), 0) /
      nextReviews.length;

    const nextAttrs = {
      ...attrs,
      rating: Number(avg.toFixed(1)),
      reviews: nextReviews,
    };

    const updated = await pool.query(
      `UPDATE products
       SET attributes = $1::jsonb, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(nextAttrs), id]
    );

    invalidateCatalogCache();
    const product = formatProductRow({
      ...updated.rows[0],
      category_name: rows[0].category_name,
    });
    res.status(201).json({ product, reviews: product.reviews });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ================= PROMOS & NEWSLETTER =================
app.post("/api/promos/validate", (req, res) => {
  try {
    const subtotal = Math.round(Number(req.body.subtotal || 0));
    const { promo, discount } = evaluatePromo(req.body.code, subtotal);
    if (!promo) return res.status(400).json({ error: "Please enter a promo code." });
    res.json({
      promo: {
        code: promo.code,
        type: promo.type,
        value: promo.value,
        min_order: promo.min_order,
      },
      discount,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/newsletter", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "Please provide a valid email address." });
  }
  const cfg = getStoreConfig();
  if (!cfg.subscribers.some((s) => s.email === email)) {
    cfg.subscribers.unshift({
      id: Date.now(),
      email,
      created_at: new Date().toISOString().slice(0, 10),
    });
    saveStoreConfig(cfg);
  }
  res.json({
    ok: true,
    message: "You're on the VIBE list! Watch your inbox for fresh drops.",
  });
});

// ================= ORDERS (ATOMIC TRANSACTION: CREATE ORDER + SAVE PURCHASE PRICE + REDUCE STOCK) =================
app.post("/api/orders", async (req, res) => {
  const {
    first_name,
    last_name,
    email,
    phone,
    street_address,
    city,
    postal_code = "",
    notes = "",
    payment_method = "cod",
    payment_reference = "",
    promo_code = "",
    items = [],
  } = req.body || {};

  if (
    !String(first_name || "").trim() ||
    !String(last_name || "").trim() ||
    !String(email || "").trim() ||
    !String(phone || "").trim() ||
    !String(street_address || "").trim() ||
    !String(city || "").trim()
  ) {
    return res
      .status(400)
      .json({ error: "Please complete all required delivery fields." });
  }

  if (!["cod", "bank", "jazzcash", "easypaisa"].includes(payment_method)) {
    return res.status(400).json({ error: "Unsupported payment method." });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Your shopping bag is empty." });
  }

  // Merge quantities by product_id
  const qtyByProduct = new Map();
  for (const raw of items) {
    const pid = Number(raw.id || raw.product_id);
    const qty = Math.floor(Number(raw.qty || raw.quantity || 0));
    if (!Number.isInteger(pid) || pid <= 0 || qty <= 0) {
      return res.status(400).json({ error: "Invalid product or quantity in cart." });
    }
    qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
  }

  const productIds = Array.from(qtyByProduct.keys());
  const quantities = productIds.map((pid) => qtyByProduct.get(pid));

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Atomically lock & decrement stock in ONE bulk parameterized query.
    // Guarded by BOTH `p.stock >= req.qty` AND DB constraint `CHECK (stock >= 0)`.
    const stockRes = await client.query(
      `UPDATE products p
       SET stock = p.stock - req.qty,
           updated_at = NOW()
       FROM UNNEST($1::int[], $2::int[]) AS req(product_id, qty)
       WHERE p.id = req.product_id
         AND p.status = 'active'
         AND p.stock >= req.qty
       RETURNING p.id, p.sku, p.name, p.price, p.stock, p.attributes`,
      [productIds, quantities]
    );

    if (stockRes.rows.length !== productIds.length) {
      // Determine which item caused insufficient stock for a helpful message
      const checkRes = await client.query(
        "SELECT id, name, stock, status FROM products WHERE id = ANY($1::int[])",
        [productIds]
      );
      const byId = new Map(checkRes.rows.map((r) => [r.id, r]));
      for (const pid of productIds) {
        const row = byId.get(pid);
        const wanted = qtyByProduct.get(pid);
        if (!row || row.status !== "active") {
          throw new Error("One of the items in your bag is no longer available.");
        }
        if (row.stock < wanted) {
          throw new Error(
            row.stock === 0
              ? `"${row.name}" is out of stock.`
              : `Only ${row.stock} unit(s) of "${row.name}" left in stock.`
          );
        }
      }
      throw new Error("Insufficient stock for one or more items.");
    }

    // Build purchase-time line items using authoritative integer DB prices
    let subtotal = 0;
    const itemIds = [];
    const itemQtys = [];
    const itemUnitPrices = [];
    const itemLineTotals = [];
    const itemSnapshots = [];

    for (const prod of stockRes.rows) {
      const qty = qtyByProduct.get(prod.id);
      const unitPrice = Number(prod.price); // Integer PKR at purchase time
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;

      const attrs = prod.attributes || {};
      itemIds.push(prod.id);
      itemQtys.push(qty);
      itemUnitPrices.push(unitPrice);
      itemLineTotals.push(lineTotal);
      itemSnapshots.push(
        JSON.stringify({
          name: prod.name,
          sku: prod.sku,
          emoji: attrs.emoji || "✨",
          image_url: attrs.image_url || "",
          color: attrs.color || "bg-[#F1E7FF]",
        })
      );
    }

    const { promo, discount } = evaluatePromo(promo_code, subtotal);
    const deliveryFee = subtotal >= 3000 ? 0 : 250;
    const totalAmount = Math.max(0, subtotal - discount) + deliveryFee;

    const shippingSnapshot = {
      first_name: String(first_name).trim(),
      last_name: String(last_name).trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone).trim(),
      street_address: String(street_address).trim(),
      city: String(city).trim(),
      postal_code: String(postal_code || "").trim(),
      notes: String(notes || "").trim(),
    };

    // 2. Insert order row with generated VIBE-XXXX order_number in ONE query
    const orderRes = await client.query(
      `WITH next_id AS (SELECT nextval(pg_get_serial_sequence('orders', 'id')) AS id)
       INSERT INTO orders (
         id, order_number, user_id, status,
         subtotal_amount, discount_amount, delivery_fee, total_amount,
         promo_code, shipping_address
       )
       SELECT
         next_id.id,
         'VIBE-' || (1000 + next_id.id),
         $1,
         'pending',
         $2, $3, $4, $5,
         $6,
         $7::jsonb
       FROM next_id
       RETURNING *`,
      [
        req.user?.id || null,
        subtotal,
        discount,
        deliveryFee,
        totalAmount,
        promo ? promo.code : "",
        JSON.stringify(shippingSnapshot),
      ]
    );
    const createdOrder = orderRes.rows[0];

    // 3. Bulk-insert all order_items (saving purchase-time unit_price) in ONE query
    const insertedItemsRes = await client.query(
      `INSERT INTO order_items (
         order_id, product_id, quantity, unit_price, line_total, product_snapshot
       )
       SELECT $1, u.product_id, u.qty, u.unit_price, u.line_total, u.snap::jsonb
       FROM UNNEST($2::int[], $3::int[], $4::int[], $5::int[], $6::text[])
         AS u(product_id, qty, unit_price, line_total, snap)
       RETURNING *`,
      [
        createdOrder.id,
        itemIds,
        itemQtys,
        itemUnitPrices,
        itemLineTotals,
        itemSnapshots,
      ]
    );

    // 4. Insert payment record into normalized payments table
    const paymentRes = await client.query(
      `INSERT INTO payments (order_id, method, status, amount, transaction_ref)
       VALUES ($1, $2, 'pending', $3, $4)
       RETURNING *`,
      [
        createdOrder.id,
        payment_method,
        totalAmount,
        String(payment_reference || "").trim(),
      ]
    );

    await client.query("COMMIT");
    invalidateCatalogCache();

    if (promo) {
      const cfg = getStoreConfig();
      const target = cfg.promos.find((p) => p.code === promo.code);
      if (target) {
        target.usage_count = (target.usage_count || 0) + 1;
        saveStoreConfig(cfg);
      }
    }

    const formatted = formatOrderRow({
      ...createdOrder,
      payment_method: paymentRes.rows[0].method,
      payment_status: paymentRes.rows[0].status,
      transaction_ref: paymentRes.rows[0].transaction_ref,
      items: insertedItemsRes.rows,
    });

    res.status(201).json({ order: formatted });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not place order." });
  } finally {
    client.release();
  }
});

app.get("/api/orders/mine", requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `${HYDRATED_ORDERS_BASE_SQL}
     WHERE o.user_id = $1 OR LOWER(o.shipping_address->>'email') = LOWER($2)
     GROUP BY o.id, pay.id
     ORDER BY o.id DESC`,
    [req.user.id, req.user.email]
  );
  res.json({ orders: rows.map(formatOrderRow) });
});

app.get("/api/orders/track/:orderNumber", async (req, res) => {
  const orderNum = String(req.params.orderNumber || "").trim().toUpperCase();
  const { rows } = await pool.query(
    `${HYDRATED_ORDERS_BASE_SQL}
     WHERE UPPER(o.order_number) = $1
     GROUP BY o.id, pay.id
     LIMIT 1`,
    [orderNum]
  );
  if (!rows.length) {
    return res
      .status(404)
      .json({ error: `No order found matching "${orderNum}".` });
  }
  res.json({ order: formatOrderRow(rows[0]) });
});

// ================= ADMIN DASHBOARD ENDPOINTS =================
app.get("/api/admin/stats", requireAdmin, async (_req, res) => {
  try {
    const [catalog, ordersRes, usersCountRes] = await Promise.all([
      getCachedCatalog(),
      pool.query(
        `${HYDRATED_ORDERS_BASE_SQL}
         GROUP BY o.id, pay.id
         ORDER BY o.id DESC`
      ),
      pool.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'customer'"
      ),
    ]);

    const orders = ordersRes.rows.map(formatOrderRow);
    const nonCancelled = orders.filter((o) => o.status !== "cancelled");
    const totalRevenue = nonCancelled.reduce((s, o) => s + o.total, 0);
    const paidRevenue = nonCancelled
      .filter((o) => o.payment_status === "paid")
      .reduce((s, o) => s + o.total, 0);
    const activeOrders = orders.filter((o) =>
      ["pending", "confirmed", "processing"].includes(o.status)
    ).length;
    const deliveredOrders = orders.filter((o) => o.status === "delivered").length;

    const lowStockProducts = catalog
      .filter((p) => p.stock <= 5)
      .sort((a, b) => a.stock - b.stock);

    // Compute category & top-seller stats in memory from the already-fetched data (0 extra SQL queries)
    const soldByProduct = new Map();
    const revByProduct = new Map();
    for (const o of nonCancelled) {
      for (const it of o.items) {
        if (!it.product_id) continue;
        soldByProduct.set(
          it.product_id,
          (soldByProduct.get(it.product_id) || 0) + it.qty
        );
        revByProduct.set(
          it.product_id,
          (revByProduct.get(it.product_id) || 0) + it.line_total
        );
      }
    }

    const catMap = new Map();
    for (const p of catalog) {
      const entry = catMap.get(p.category) || {
        category: p.category,
        products: 0,
        unitsInStock: 0,
        revenue: 0,
      };
      entry.products += 1;
      entry.unitsInStock += p.stock;
      entry.revenue += revByProduct.get(p.id) || 0;
      catMap.set(p.category, entry);
    }

    const categoryBreakdown = Array.from(catMap.values()).sort(
      (a, b) => b.revenue - a.revenue
    );

    const topProducts = catalog
      .map((p) => ({
        ...p,
        unitsSold: soldByProduct.get(p.id) || 0,
        revenue: revByProduct.get(p.id) || 0,
      }))
      .sort((a, b) => b.unitsSold - a.unitsSold || b.rating - a.rating)
      .slice(0, 5);

    const cfg = getStoreConfig();

    res.json({
      kpis: {
        totalOrders: orders.length,
        totalRevenue,
        paidRevenue,
        activeOrders,
        deliveredOrders,
        avgOrderValue: nonCancelled.length
          ? Math.round(totalRevenue / nonCancelled.length)
          : 0,
        totalProducts: catalog.length,
        lowStockCount: catalog.filter((p) => p.stock > 0 && p.stock <= 5).length,
        outOfStockCount: catalog.filter((p) => p.stock === 0).length,
        inventoryValue: catalog.reduce((s, p) => s + p.stock * p.price, 0),
        customersCount: usersCountRes.rows[0].count,
        subscribersCount: cfg.subscribers.length,
      },
      categoryBreakdown,
      topProducts,
      lowStockProducts,
      recentOrders: orders.slice(0, 6),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/admin/products", requireAdmin, async (_req, res) => {
  const catalog = await getCachedCatalog();
  res.json({ products: [...catalog].sort((a, b) => b.id - a.id) });
});

app.post("/api/admin/products", requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || "").trim();
    const categoryName = String(b.category || "Home Decor").trim();
    const price = Math.max(0, Math.round(Number(b.price || 0)));
    const was = Math.max(price, Math.round(Number(b.was || price)));
    const stock = Math.max(0, Math.floor(Number(b.stock ?? 10)));
    const status = b.active === false || b.active === 0 ? "archived" : "active";
    const sku =
      String(b.sku || "").trim().toUpperCase() ||
      `VB-${categoryName.slice(0, 2).toUpperCase()}-${Date.now().toString().slice(-4)}`;

    if (!name || !price) {
      return res.status(400).json({ error: "Product name and price are required." });
    }

    const categoryId = await resolveCategoryId(pool, categoryName);
    const attributes = {
      emoji: String(b.emoji || "✨").trim() || "✨",
      image_url: String(b.image_url || "").trim(),
      tag: String(b.tag || "NEW DROP").trim().toUpperCase(),
      color: String(b.color || "bg-[#F1E7FF]").trim(),
      featured: Boolean(b.featured),
      rating: 5.0,
      reviews: [],
    };

    const { rows } = await pool.query(
      `INSERT INTO products (
         category_id, sku, name, description, price, compare_at_price, stock, status, attributes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
       RETURNING *`,
      [
        categoryId,
        sku,
        name,
        String(b.description || "").trim(),
        price,
        was,
        stock,
        status,
        JSON.stringify(attributes),
      ]
    );

    invalidateCatalogCache();
    res.status(201).json({
      product: formatProductRow({ ...rows[0], category_name: categoryName }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not create product." });
  }
});

app.put("/api/admin/products/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existingRes = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
    if (!existingRes.rows.length) {
      return res.status(404).json({ error: "Product not found." });
    }
    const existing = existingRes.rows[0];
    const prevAttrs = existing.attributes || {};
    const b = req.body || {};

    const categoryName = String(b.category || "Home Decor").trim();
    const categoryId = b.category
      ? await resolveCategoryId(pool, categoryName)
      : existing.category_id;

    const price = Math.max(0, Math.round(Number(b.price ?? existing.price)));
    const was = Math.max(
      price,
      Math.round(Number(b.was ?? existing.compare_at_price))
    );
    const stock = Math.max(0, Math.floor(Number(b.stock ?? existing.stock)));
    const status =
      b.active === undefined
        ? existing.status
        : b.active
        ? "active"
        : "archived";

    const nextAttrs = {
      ...prevAttrs,
      emoji: String(b.emoji ?? prevAttrs.emoji ?? "✨").trim() || "✨",
      image_url: String(b.image_url ?? prevAttrs.image_url ?? "").trim(),
      tag: String(b.tag ?? prevAttrs.tag ?? "NEW").trim().toUpperCase(),
      color: String(b.color ?? prevAttrs.color ?? "bg-[#F1E7FF]").trim(),
      featured:
        b.featured === undefined ? Boolean(prevAttrs.featured) : Boolean(b.featured),
    };

    const { rows } = await pool.query(
      `UPDATE products
       SET category_id = $1,
           sku = $2,
           name = $3,
           description = $4,
           price = $5,
           compare_at_price = $6,
           stock = $7,
           status = $8,
           attributes = $9::jsonb,
           updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [
        categoryId,
        String(b.sku ?? existing.sku).trim().toUpperCase(),
        String(b.name ?? existing.name).trim(),
        String(b.description ?? existing.description).trim(),
        price,
        was,
        stock,
        status,
        JSON.stringify(nextAttrs),
        id,
      ]
    );

    invalidateCatalogCache();
    res.json({
      product: formatProductRow({ ...rows[0], category_name: categoryName }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not update product." });
  }
});

app.patch("/api/admin/products/:id/stock", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    let result;
    if (req.body.stock !== undefined) {
      const exact = Math.max(0, Math.floor(Number(req.body.stock)));
      result = await pool.query(
        "UPDATE products SET stock = $1, updated_at = NOW() WHERE id = $2 RETURNING *",
        [exact, id]
      );
    } else {
      const delta = Math.floor(Number(req.body.delta || 0));
      result = await pool.query(
        "UPDATE products SET stock = GREATEST(0, stock + $1), updated_at = NOW() WHERE id = $2 RETURNING *",
        [delta, id]
      );
    }

    if (!result.rows.length) {
      return res.status(404).json({ error: "Product not found." });
    }
    invalidateCatalogCache();
    const all = await getCachedCatalog();
    res.json({ product: all.find((p) => p.id === id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  try {
    await pool.query("DELETE FROM products WHERE id = $1", [id]);
  } catch {
    // If referenced by historical order_items (ON DELETE RESTRICT), archive gracefully instead
    await pool.query(
      "UPDATE products SET status = 'archived', updated_at = NOW() WHERE id = $1",
      [id]
    );
  }
  invalidateCatalogCache();
  res.json({ ok: true });
});

app.get("/api/admin/orders", requireAdmin, async (req, res) => {
  const { status, search } = req.query;
  const conditions = [];
  const params = [];

  if (status && status !== "all") {
    params.push(status);
    conditions.push(`o.status = $${params.length}`);
  }
  if (search && String(search).trim()) {
    params.push(`%${String(search).trim().toLowerCase()}%`);
    const idx = params.length;
    conditions.push(
      `(LOWER(o.order_number) LIKE $${idx}
        OR LOWER(COALESCE(o.shipping_address->>'first_name','') || ' ' || COALESCE(o.shipping_address->>'last_name','')) LIKE $${idx}
        OR LOWER(COALESCE(o.shipping_address->>'email','')) LIKE $${idx}
        OR LOWER(COALESCE(o.shipping_address->>'city','')) LIKE $${idx}
        OR LOWER(COALESCE(o.shipping_address->>'phone','')) LIKE $${idx})`
    );
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `${HYDRATED_ORDERS_BASE_SQL}
     ${whereSql}
     GROUP BY o.id, pay.id
     ORDER BY o.id DESC`,
    params
  );
  res.json({ orders: rows.map(formatOrderRow) });
});

app.patch("/api/admin/orders/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const validStatuses = [
    "pending",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
  ];
  const validPayments = ["pending", "paid", "failed", "refunded"];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const curRes = await client.query(
      `SELECT o.*, pay.status AS payment_status
       FROM orders o
       LEFT JOIN payments pay ON pay.order_id = o.id
       WHERE o.id = $1
       FOR UPDATE OF o`,
      [id]
    );
    if (!curRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Order not found." });
    }

    const order = curRes.rows[0];
    const nextStatus = req.body.status || order.status;
    const nextPayment = req.body.payment_status || order.payment_status || "pending";

    if (!validStatuses.includes(nextStatus) || !validPayments.includes(nextPayment)) {
      throw new Error("Invalid order or payment status.");
    }

    let stockRestored = Boolean(order.stock_restored);

    if (nextStatus === "cancelled" && !stockRestored) {
      await client.query(
        `UPDATE products p
         SET stock = p.stock + oi.quantity, updated_at = NOW()
         FROM order_items oi
         WHERE oi.order_id = $1 AND p.id = oi.product_id`,
        [id]
      );
      stockRestored = true;
    } else if (nextStatus !== "cancelled" && stockRestored) {
      const itemsRes = await client.query(
        "SELECT COUNT(*)::int AS c FROM order_items WHERE order_id = $1",
        [id]
      );
      const deductRes = await client.query(
        `UPDATE products p
         SET stock = p.stock - oi.quantity, updated_at = NOW()
         FROM order_items oi
         WHERE oi.order_id = $1 AND p.id = oi.product_id AND p.stock >= oi.quantity
         RETURNING p.id`,
        [id]
      );
      if (deductRes.rows.length !== itemsRes.rows[0].c) {
        throw new Error(
          "Cannot un-cancel order: one or more items do not have sufficient stock."
        );
      }
      stockRestored = false;
    }

    await client.query(
      `UPDATE orders
       SET status = $1, stock_restored = $2, updated_at = NOW()
       WHERE id = $3`,
      [nextStatus, stockRestored, id]
    );

    await client.query(
      `UPDATE payments
       SET status = $1,
           paid_at = CASE WHEN $1 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
           updated_at = NOW()
       WHERE order_id = $2`,
      [nextPayment, id]
    );

    await client.query("COMMIT");
    invalidateCatalogCache();

    const refreshed = await pool.query(
      `${HYDRATED_ORDERS_BASE_SQL} WHERE o.id = $1 GROUP BY o.id, pay.id`,
      [id]
    );
    res.json({ order: formatOrderRow(refreshed.rows[0]) });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Failed to update order." });
  } finally {
    client.release();
  }
});

app.get("/api/admin/customers", requireAdmin, async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT
       u.*,
       COUNT(o.id)::int AS orders_count,
       COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0)::int AS total_spent
     FROM users u
     LEFT JOIN orders o
       ON (o.user_id = u.id OR LOWER(o.shipping_address->>'email') = LOWER(u.email))
     GROUP BY u.id
     ORDER BY total_spent DESC, u.id DESC`
  );
  res.json({
    customers: rows.map((r) => ({
      ...formatUserRow(r),
      orders_count: r.orders_count,
      total_spent: r.total_spent,
    })),
  });
});

app.get("/api/admin/promos", requireAdmin, (_req, res) => {
  res.json({ promos: getStoreConfig().promos });
});

app.post("/api/admin/promos", requireAdmin, (req, res) => {
  const code = String(req.body.code || "").trim().toUpperCase();
  const type = req.body.type === "fixed" ? "fixed" : "percent";
  const value = Math.max(1, Math.round(Number(req.body.value || 10)));
  const min_order = Math.max(0, Math.round(Number(req.body.min_order || 0)));

  if (!code) return res.status(400).json({ error: "Promo code is required." });
  if (type === "percent" && value > 90) {
    return res.status(400).json({ error: "Percent discount cannot exceed 90%." });
  }
  const cfg = getStoreConfig();
  if (cfg.promos.some((p) => p.code.toUpperCase() === code)) {
    return res.status(409).json({ error: "Promo code already exists." });
  }
  const promo = {
    id: Date.now(),
    code,
    type,
    value,
    min_order,
    active: 1,
    usage_count: 0,
  };
  cfg.promos.unshift(promo);
  saveStoreConfig(cfg);
  res.status(201).json({ promo });
});

app.patch("/api/admin/promos/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const cfg = getStoreConfig();
  const promo = cfg.promos.find((p) => p.id === id);
  if (!promo) return res.status(404).json({ error: "Promo code not found." });
  promo.active = req.body.active ? 1 : 0;
  saveStoreConfig(cfg);
  res.json({ promo });
});

app.delete("/api/admin/promos/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const cfg = getStoreConfig();
  cfg.promos = cfg.promos.filter((p) => p.id !== id);
  saveStoreConfig(cfg);
  res.json({ ok: true });
});

app.get("/api/admin/subscribers", requireAdmin, (_req, res) => {
  res.json({ subscribers: getStoreConfig().subscribers });
});

if (fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  app.use(express.static(DIST_DIR));
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(DIST_DIR, "index.html"));
  });
}

await initDatabase();
app.listen(PORT, "0.0.0.0", () => {
  console.log(`VIBE.pk PostgreSQL API server running on http://0.0.0.0:${PORT}`);
});
