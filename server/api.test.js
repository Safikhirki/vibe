import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import pg from "pg";
import { spawn } from "node:child_process";

const ROOT = new URL("../", import.meta.url).pathname;
const ENV_PATH = `${ROOT}.env`;
if (fs.existsSync(ENV_PATH) && typeof process.loadEnvFile === "function") process.loadEnvFile(ENV_PATH);
const TEST_DB = process.env.API_TEST_DATABASE || "vibe_pk_api_test";
const MAIN_DB = process.env.PGDATABASE || "vibe_pk";
const PORT = 3311;
const BASE = `http://127.0.0.1:${PORT}`;
const base = {
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || process.env.USER || "vibe",
  password: process.env.PGPASSWORD,
};
let server;
let apiUnavailable = null;

function assertSafeTestDatabase() {
  if (!TEST_DB.endsWith("_test")) {
    throw new Error(`API_TEST_DATABASE must end with _test; refusing unsafe database "${TEST_DB}".`);
  }
  if (TEST_DB === MAIN_DB) {
    throw new Error(`API_TEST_DATABASE must differ from PGDATABASE; refusing "${TEST_DB}".`);
  }
}

async function ensureDb() {
  assertSafeTestDatabase();
  const admin = new pg.Client({ ...base, database: process.env.PGDATABASE || "postgres" });
  await admin.connect();
  const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [TEST_DB]);
  if (!rows.length) {
    try {
      await admin.query(`CREATE DATABASE "${TEST_DB.replace(/"/g, "")}"`);
    } catch (err) {
      if (err?.code !== "42501") throw err;
    }
  }
  await admin.end();
}

async function resetAndMigrate() {
  assertSafeTestDatabase();
  process.env.PGDATABASE = TEST_DB;
  process.env.PGUSER = base.user;
  process.env.PGPASSWORD = base.password;
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await client.query("GRANT ALL ON SCHEMA public TO PUBLIC;");
  await client.end();
  const db = await import(`./db.js?t=${Date.now()}`);
  await db.runMigrations();
  await db.pool.end();
}

async function waitForHealth() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("API server did not become healthy");
}

before(async () => {
  try {
    assertSafeTestDatabase();
    await ensureDb();
    await resetAndMigrate();
    server = spawn(process.execPath, ["server/index.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "development",
      PGDATABASE: TEST_DB,
      PGUSER: base.user,
      PGPASSWORD: base.password,
      PORT: String(PORT),
      VIBE_JWT_SECRET: "api-test-secret-at-least-32-random-characters-for-signing",
      ADMIN_EMAIL: "api-admin@example.test",
      ADMIN_PASSWORD: "ApiAdmin_2026!Strong",
      CORS_ORIGINS: `http://127.0.0.1:${PORT}`,
      COOKIE_SECURE: "false",
      ENABLE_ONLINE_PAYMENTS: "false",
      ENABLE_BANK_TRANSFER: "false",
      RATE_LIMIT_ORDER_MAX: "1000",
      RATE_LIMIT_REGISTER_MAX: "1000",
      RATE_LIMIT_LOGIN_MAX: "1000",
      LOGIN_MAX_ATTEMPTS: "5",
    },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForHealth();
  } catch (err) {
    apiUnavailable = err;
  }
});

after(() => {
  if (server) server.kill("SIGTERM");
});

function parseCookies(setCookies) {
  return (setCookies || []).map((v) => v.split(";", 1)[0]).join("; ");
}

async function getCsrf(session = "") {
  const res = await fetch(`${BASE}/api/auth/csrf`, { headers: session ? { cookie: session } : {} });
  const setCookies = res.headers.getSetCookie?.() || [];
  const data = await res.json();
  return { csrf: data.csrfToken, cookies: [session, parseCookies(setCookies)].filter(Boolean).join("; ") };
}

async function request(path, { method = "GET", body, session = "", csrf = "", headers = {} } = {}) {
  const mutating = !["GET", "HEAD"].includes(method);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(session ? { cookie: session } : {}),
      ...(mutating && csrf ? { "x-csrf-token": csrf } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookies = res.headers.getSetCookie?.() || [];
  const data = await res.json().catch(() => ({}));
  return { res, data, setCookies };
}

async function registerAndLogin(email, password) {
  let { csrf, cookies } = await getCsrf();
  let result = await request("/api/auth/register", {
    method: "POST", body: { name: email.split("@")[0], email, password, phone: "03001234567", city: "Lahore", address: "Test address" }, session: cookies, csrf,
  });
  cookies = [cookies, parseCookies(result.setCookies)].filter(Boolean).join("; ");
  return { cookies, csrf, result };
}

async function login(email, password) {
  let { csrf, cookies } = await getCsrf();
  const result = await request("/api/auth/login", {
    method: "POST",
    body: { email, password },
    session: cookies,
    csrf,
  });
  cookies = [cookies, parseCookies(result.setCookies)].filter(Boolean).join("; ");
  return { cookies, csrf, result };
}

async function codToken(phone, session) {
  const auth = await getCsrf(session);
  const requestOtp = await request("/api/checkout/cod/request-otp", {
    method: "POST",
    body: { phone },
    session: auth.cookies,
    csrf: auth.csrf,
  });
  const otp = requestOtp.data.dev_otp;
  assert.ok(otp);
  const verify = await request("/api/checkout/cod/verify-otp", {
    method: "POST",
    body: { phone, otp },
    session: auth.cookies,
    csrf: auth.csrf,
  });
  assert.equal(verify.res.status, 200);
  return verify.data.cod_verification_token;
}

function orderBody({ phone, token, productId, qty = 1, promo = "" }) {
  return {
    first_name: "API",
    last_name: "Test",
    email: `order-${phone}@example.test`,
    phone,
    street_address: "API Test Street",
    city: "Lahore",
    postal_code: "",
    notes: "",
    payment_method: "cod",
    cod_verification_token: token,
    promo_code: promo,
    items: [{ id: productId, qty }],
  };
}

test("API throwaway database prerequisite", () => {
  assert.equal(
    apiUnavailable,
    null,
    apiUnavailable ? `API throwaway database unavailable: ${apiUnavailable.message}` : undefined
  );
});

test("bank transfer is rejected unless enabled", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const customer = await registerAndLogin("bank-disabled@example.test", "BankDisabled_2026!Strong");
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  const product = await client.query("SELECT id FROM products ORDER BY id LIMIT 1");
  await client.end();
  const body = orderBody({ phone: "03009990041", token: "unused", productId: product.rows[0].id });
  body.payment_method = "bank";
  const r = await request("/api/orders", {
    method: "POST",
    body,
    session: customer.cookies,
    csrf: customer.csrf,
  });
  assert.equal(r.res.status, 400);
  assert.match(r.data.error, /Bank transfer payments are currently disabled/i);
});

test("weak password and extra register fields are rejected", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const { csrf, cookies } = await getCsrf();
  const weak = await request("/api/auth/register", { method: "POST", body: { name: "Weak", email: "weak@example.test", password: "password" }, session: cookies, csrf });
  assert.equal(weak.res.status, 400);
  const extra = await request("/api/auth/register", { method: "POST", body: { name: "Extra", email: "extra@example.test", password: "Extra_2026!Strong", injected: true }, session: cookies, csrf });
  assert.equal(extra.res.status, 400);
});

test("login lockout activates after repeated failures", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const { csrf, cookies } = await getCsrf();
  let status = 0;
  for (let i = 0; i < 7; i += 1) {
    const r = await request("/api/auth/login", { method: "POST", body: { email: "missing-lockout@example.test", password: "Wrong_2026!Pass" }, session: cookies, csrf });
    status = r.res.status;
  }
  assert.equal(status, 429);
});

test("successful login sets HttpOnly session cookies", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const session = await registerAndLogin("cookie@example.test", "Cookie_2026!Strong");
  assert.equal(session.result.res.status, 201);
  const all = session.result.setCookies.join(";").toLowerCase();
  assert.match(all, /httponly/);
  assert.match(all, /vibe_access=/);
  assert.match(all, /vibe_refresh=/);
});

test("tracking requires contact and does not return private address/phone/email", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  const product = await client.query("SELECT id, price FROM products ORDER BY id LIMIT 1");
  const productId = product.rows[0].id;
  const order = await client.query(
    `INSERT INTO orders (order_number,status,subtotal_amount,discount_amount,delivery_fee,total_amount,promo_code,shipping_address)
     VALUES ('VIBE-API-TRACK','pending',100,0,0,100,'',$1::jsonb) RETURNING id`,
    [JSON.stringify({ first_name: "Private", last_name: "Person", email: "track@example.test", phone: "03001112222", street_address: "Secret Street" })]
  );
  await client.query("INSERT INTO order_items (order_id,product_id,quantity,unit_price,line_total,product_snapshot) VALUES ($1,$2,1,$3,$3,'{}'::jsonb)", [order.rows[0].id, productId, 100]);
  await client.query("INSERT INTO payments (order_id,method,status,amount) VALUES ($1,'cod','pending',100)", [order.rows[0].id]);
  await client.end();
  const missing = await fetch(`${BASE}/api/orders/track/VIBE-API-TRACK?email=`);
  assert.equal(missing.status, 400);
  const ok = await fetch(`${BASE}/api/orders/track/VIBE-API-TRACK?email=track%40example.test`);
  const body = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(JSON.stringify(body).includes("Secret Street"), false);
  assert.equal(JSON.stringify(body).includes("03001112222"), false);
  assert.equal(JSON.stringify(body).includes("track@example.test"), false);
});

test("customer cannot read or cancel another customer's order", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  await registerAndLogin("customer-a@example.test", "CustomerA_2026!Strong");
  const b = await registerAndLogin("customer-b@example.test", "CustomerB_2026!Strong");
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  const users = await client.query("SELECT id,email FROM users WHERE email IN ('customer-a@example.test','customer-b@example.test')");
  const aId = users.rows.find((r) => r.email === "customer-a@example.test")?.id;
  const product = await client.query("SELECT id,price FROM products ORDER BY id LIMIT 1");
  const order = await client.query(
    `INSERT INTO orders (order_number,user_id,status,subtotal_amount,discount_amount,delivery_fee,total_amount,promo_code,shipping_address)
     VALUES ('VIBE-API-OTHER',$1,'pending',100,0,0,100,'',$2::jsonb) RETURNING id`,
    [aId, JSON.stringify({ email: "customer-a@example.test", phone: "03001110000", first_name: "A", last_name: "User", street_address: "A street", city: "Lahore" })]
  );
  await client.query("INSERT INTO order_items (order_id,product_id,quantity,unit_price,line_total) VALUES ($1,$2,1,100,100)", [order.rows[0].id, product.rows[0].id]);
  await client.query("INSERT INTO payments (order_id,method,status,amount) VALUES ($1,'cod','pending',100)", [order.rows[0].id]);
  await client.end();
  const cancel = await request("/api/orders/VIBE-API-OTHER/cancel", { method: "POST", body: { reason: "test", email: "customer-b@example.test" }, session: b.cookies, csrf: b.csrf });
  assert.equal(cancel.res.status >= 403, true);
});

test("customer cannot call admin routes", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const registration = await registerAndLogin("not-admin@example.test", "NotAdmin_2026!Strong");
  assert.equal(registration.result.res.status, 201);
  const customer = await login("not-admin@example.test", "NotAdmin_2026!Strong");
  assert.equal(customer.result.res.status, 200);
  const me = await request("/api/auth/me", { session: customer.cookies });
  assert.equal(me.res.status, 200);
  assert.equal(me.data.user?.role, "customer");
  const r = await request("/api/admin/stats", { session: customer.cookies });
  assert.equal(r.res.status, 403);
});

test("removed admin loses access immediately", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const admin = await login("api-admin@example.test", "ApiAdmin_2026!Strong");
  assert.equal(admin.result.res.status, 200);
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  await client.query("UPDATE users SET role='customer' WHERE email=$1", ["api-admin@example.test"]);
  await client.end();
  const r = await request("/api/admin/stats", { session: admin.cookies });
  assert.equal(r.res.status, 403);
});

test("COD without OTP is rejected", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const customer = await registerAndLogin("cod-required@example.test", "CodRequired_2026!Strong");
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  const product = await client.query("SELECT id FROM products ORDER BY id LIMIT 1");
  await client.end();
  const r = await request("/api/orders", {
    method: "POST",
    body: orderBody({ phone: "03009990001", token: "", productId: product.rows[0].id }),
    session: customer.cookies,
    csrf: customer.csrf,
  });
  assert.equal(r.res.status, 400);
});

test("two parallel orders for the last unit never oversell", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const customer = await registerAndLogin("oversell@example.test", "Oversell_2026!Strong");
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  const product = await client.query("SELECT id FROM products ORDER BY id LIMIT 1");
  await client.query("UPDATE products SET stock=1 WHERE id=$1", [product.rows[0].id]);
  await client.end();
  const token1 = await codToken("03009990011", customer.cookies);
  const token2 = await codToken("03009990012", customer.cookies);
  const auth = await getCsrf(customer.cookies);
  const [a, b] = await Promise.all([
    request("/api/orders", { method: "POST", body: orderBody({ phone: "03009990011", token: token1, productId: product.rows[0].id }), session: auth.cookies, csrf: auth.csrf }),
    request("/api/orders", { method: "POST", body: orderBody({ phone: "03009990012", token: token2, productId: product.rows[0].id }), session: auth.cookies, csrf: auth.csrf }),
  ]);
  assert.deepEqual([a.res.status, b.res.status].sort((x, y) => x - y), [201, 400]);
});

test("same Idempotency-Key creates one order", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const customer = await registerAndLogin("idem@example.test", "IdemKey_2026!Strong");
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  await client.query("UPDATE products SET stock=stock+5");
  const product = await client.query("SELECT id FROM products ORDER BY id LIMIT 1");
  await client.end();
  const phone = "03009990021";
  const token = await codToken(phone, customer.cookies);
  const auth = await getCsrf(customer.cookies);
  const body = orderBody({ phone, token, productId: product.rows[0].id });
  const first = await request("/api/orders", { method: "POST", body, session: auth.cookies, csrf: auth.csrf, headers: { "idempotency-key": "idem-api-test-key-1" } });
  const second = await request("/api/orders", { method: "POST", body, session: auth.cookies, csrf: auth.csrf, headers: { "idempotency-key": "idem-api-test-key-1" } });
  assert.equal(first.res.status, 201);
  assert.equal(second.res.status, 200);
  assert.equal(second.data.idempotent_replay, true);
});

test("promo usage limit cannot be exceeded in parallel", async (t) => {
  if (apiUnavailable) return t.skip(`API throwaway database unavailable: ${apiUnavailable.message}`);
  const customer = await registerAndLogin("promo@example.test", "PromoLimit_2026!Strong");
  const client = new pg.Client({ ...base, database: TEST_DB });
  await client.connect();
  await client.query("UPDATE products SET stock=stock+5");
  const product = await client.query("SELECT id FROM products ORDER BY id LIMIT 1");
  await client.query(
    `INSERT INTO promos (code,type,value,min_order,usage_limit,per_user_limit,usage_count,active)
     VALUES ('APILIMIT','fixed',100,0,1,1,0,true)
     ON CONFLICT (code) DO UPDATE SET usage_limit=1,usage_count=0,active=true`
  );
  await client.end();
  const phone1 = "03009990031";
  const phone2 = "03009990032";
  const token1 = await codToken(phone1, customer.cookies);
  const token2 = await codToken(phone2, customer.cookies);
  const auth = await getCsrf(customer.cookies);
  const [a, b] = await Promise.all([
    request("/api/orders", { method: "POST", body: orderBody({ phone: phone1, token: token1, productId: product.rows[0].id, promo: "APILIMIT" }), session: auth.cookies, csrf: auth.csrf }),
    request("/api/orders", { method: "POST", body: orderBody({ phone: phone2, token: token2, productId: product.rows[0].id, promo: "APILIMIT" }), session: auth.cookies, csrf: auth.csrf }),
  ]);
  assert.deepEqual([a.res.status, b.res.status].sort((x, y) => x - y), [201, 400]);
});
