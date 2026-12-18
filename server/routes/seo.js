import express from "express";
import fs from "node:fs";
import path from "node:path";
import { resolveRouteSeo, injectSeoIntoHtml, seoSlugify } from "../seo.js";

const SITEMAP_NS = ["http:", "", "www.sitemaps.org", "schemas", "sitemap", "0.9"].join("/");

function xmlEscape(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function stripHtmlText(html, maxLen = 160) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function createSeoRouter({
  pool,
  distDir,
  getBaseUrl,
  getCachedEndpoint,
  setCachedEndpoint,
  loadHydratedBuckets,
  logServerError,
}) {
  const router = express.Router();

  router.get("/robots.txt", (_req, res) => {
    const baseUrl = getBaseUrl();
    const lines = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "",
      "# AI Search & Shopping Crawlers",
      "User-agent: GPTBot",
      "Allow: /",
      "User-agent: OAI-SearchBot",
      "Allow: /",
      "User-agent: ChatGPT-User",
      "Allow: /",
      "User-agent: ClaudeBot",
      "Allow: /",
      "User-agent: anthropic-ai",
      "Allow: /",
      "User-agent: Google-Extended",
      "Allow: /",
      "User-agent: PerplexityBot",
      "Allow: /",
      "",
      `Sitemap: ${baseUrl}/sitemap.xml`,
      `# LLMs: ${baseUrl}/llms.txt`,
      `# Catalog JSON: ${baseUrl}/api/catalog/feed.json`,
      `# Catalog CSV: ${baseUrl}/api/catalog/feed.csv`,
      "",
    ];
    res.type("text/plain; charset=utf-8").send(lines.join("\n"));
  });

  router.get("/llms.txt", async (req, res) => {
    const baseUrl = getBaseUrl();
    try {
      const cached = getCachedEndpoint?.("llms_txt");
      if (cached) return res.type("text/plain; charset=utf-8").send(cached);

      const [{ rows: catRows }, { rows: prodRows }, buckets] = await Promise.all([
        pool.query(
          `SELECT c.id, c.name
           FROM categories c
           WHERE EXISTS (
             SELECT 1 FROM products p WHERE p.category_id = c.id AND p.status = 'active'
           )
           ORDER BY c.id ASC`
        ),
        pool.query(
          `SELECT p.id, p.name, p.sku, p.price, p.stock, p.meta_description, p.description, c.name AS category_name
           FROM products p
           JOIN categories c ON c.id = p.category_id
           WHERE p.status = 'active'
           ORDER BY COALESCE((p.attributes->>'featured')::boolean, false) DESC, p.id ASC`
        ),
        loadHydratedBuckets ? loadHydratedBuckets(pool, { onlyActive: true }) : Promise.resolve([]),
      ]);

      const lines = [
        "# Vibe It",
        "> Pakistan's single-seller lifestyle, desk, travel, and everyday essentials store. All prices in PKR with nationwide Cash on Delivery and a 2-day (48-hour) return/exchange window.",
        "",
        "## Discovery & Catalog Feeds",
        `- Sitemap: ${baseUrl}/sitemap.xml`,
        `- JSON Product Catalog: ${baseUrl}/api/catalog/feed.json`,
        `- CSV Product Catalog (Merchant Center): ${baseUrl}/api/catalog/feed.csv`,
        `- Return & Exchange Policy (2-Day / 48-Hour Window): ${baseUrl}/returns`,
        "",
        "## Categories",
        ...catRows.map((c) => {
          const slug = seoSlugify(c.name);
          return slug ? `- [${c.name}](${baseUrl}/category/${slug})` : `- ${c.name}`;
        }),
        "",
        "## Active Products",
        ...prodRows.map((p) => {
          const slug = seoSlugify(p.name) || "product";
          const desc = p.meta_description || stripHtmlText(p.description, 160);
          const avail = Number(p.stock) > 0 ? "In Stock" : "Out of Stock";
          return `- [${p.name}](${baseUrl}/product/${slug}-${p.id}) — Rs. ${Number(p.price).toLocaleString("en-US")} PKR (${avail}, SKU: ${p.sku}, Category: ${p.category_name})${desc ? `: ${desc}` : ""}`;
        }),
      ];

      if (buckets.length) {
        lines.push("", "## Value Buckets (Discounted Bundles)");
        for (const b of buckets) {
          lines.push(
            `- ${b.name} — Rs. ${Number(b.bundle_price).toLocaleString("en-US")} PKR (Save Rs. ${Number(b.savings).toLocaleString("en-US")} vs Rs. ${Number(b.original_total).toLocaleString("en-US")})`
          );
        }
      }

      const body = `${lines.join("\n")}\n`;
      setCachedEndpoint?.("llms_txt", body);
      res.type("text/plain; charset=utf-8").send(body);
    } catch (err) {
      logServerError?.(req, "llms_txt", err);
      res.status(500).type("text/plain; charset=utf-8").send("Could not generate llms.txt.");
    }
  });

  router.get("/sitemap.xml", async (req, res) => {
    const baseUrl = getBaseUrl();
    try {
      const cached = getCachedEndpoint?.("sitemap_xml");
      if (cached) return res.type("application/xml; charset=utf-8").send(cached);

      const [{ rows: categories }, { rows: products }] = await Promise.all([
        pool.query(
          `SELECT c.id, c.name
           FROM categories c
           WHERE EXISTS (
             SELECT 1 FROM products p WHERE p.category_id = c.id AND p.status = 'active'
           )
           ORDER BY c.id ASC`
        ),
        pool.query(
          `SELECT id, name, updated_at, created_at
           FROM products
           WHERE status = 'active'
           ORDER BY id ASC`
        ),
      ]);

      const staticEntries = [
        { loc: `${baseUrl}/`, changefreq: "daily", priority: "1.0" },
        { loc: `${baseUrl}/shop`, changefreq: "daily", priority: "0.9" },
        { loc: `${baseUrl}/returns`, changefreq: "monthly", priority: "0.4" },
        { loc: `${baseUrl}/privacy`, changefreq: "monthly", priority: "0.3" },
        { loc: `${baseUrl}/terms`, changefreq: "monthly", priority: "0.3" },
        { loc: `${baseUrl}/cookies`, changefreq: "monthly", priority: "0.3" },
      ];

      const categoryEntries = categories
        .map((c) => {
          const slug = seoSlugify(c.name);
          if (!slug) return null;
          return {
            loc: `${baseUrl}/category/${slug}`,
            changefreq: "weekly",
            priority: "0.8",
          };
        })
        .filter(Boolean);

      const productEntries = products.map((p) => {
        const slug = seoSlugify(p.name) || "product";
        const lastmodDate = p.updated_at || p.created_at;
        const lastmod = lastmodDate ? new Date(lastmodDate).toISOString().slice(0, 10) : null;
        return {
          loc: `${baseUrl}/product/${slug}-${p.id}`,
          lastmod,
          changefreq: "weekly",
          priority: "0.7",
        };
      });

      const allEntries = [...staticEntries, ...categoryEntries, ...productEntries];
      const urlsXml = allEntries
        .map((u) => {
          const parts = [`    <loc>${xmlEscape(u.loc)}</loc>`];
          if (u.lastmod) parts.push(`    <lastmod>${xmlEscape(u.lastmod)}</lastmod>`);
          if (u.changefreq) parts.push(`    <changefreq>${u.changefreq}</changefreq>`);
          if (u.priority) parts.push(`    <priority>${u.priority}</priority>`);
          return `  <url>\n${parts.join("\n")}\n  </url>`;
        })
        .join("\n");

      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NS}">\n${urlsXml}\n</urlset>\n`;
      setCachedEndpoint?.("sitemap_xml", xml);
      res.type("application/xml; charset=utf-8").send(xml);
    } catch (err) {
      logServerError?.(req, "sitemap", err);
      res.status(500).type("text/plain; charset=utf-8").send("Could not generate sitemap.");
    }
  });

  router.get("/favicon.ico", (_req, res) => {
    const iconPath = path.join(distDir, "brand", "favicon.png");
    if (fs.existsSync(iconPath)) {
      res.setHeader("Cache-Control", "no-cache, must-revalidate");
      return res.type("image/png").sendFile(iconPath);
    }
    return res.status(204).end();
  });

  return router;
}

export function createSpaSeoHandler({ pool, distDir, getBaseUrl, logServerError }) {
  const indexHtmlPath = path.join(distDir, "index.html");
  let cachedTemplate = null;

  function getTemplate() {
    if (cachedTemplate !== null) return cachedTemplate;
    if (fs.existsSync(indexHtmlPath)) {
      cachedTemplate = fs.readFileSync(indexHtmlPath, "utf8");
      return cachedTemplate;
    }
    return null;
  }

  return async function spaSeoHandler(req, res, next) {
    if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) {
      return next();
    }
    const template = getTemplate();
    if (!template) return next();

    try {
      const baseUrl = getBaseUrl();
      const seo = await resolveRouteSeo({ pathname: req.path, pool, baseUrl });
      if (seo.noindex) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      }
      const html = injectSeoIntoHtml(template, seo);
      return res.status(seo.status || 200).type("text/html; charset=utf-8").send(html);
    } catch (err) {
      logServerError?.(req, "spa_seo", err);
      return res.sendFile(indexHtmlPath);
    }
  };
}
