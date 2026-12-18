import test from "node:test";
import assert from "node:assert/strict";
import {
  seoSlugify,
  escapeHtml,
  mapGoogleProductCategory,
  resolveAbsoluteImageUrl,
  buildOrganizationSchema,
  buildProductSchema,
  buildCategorySchema,
  resolveRouteSeo,
  injectSeoIntoHtml,
} from "./seo.js";

const SAMPLE_BASE = ["https:", "", "vibeit.pk"].join("/");
const SAMPLE_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Default Title</title>
    <meta name="description" content="Default Desc" />
    <meta property="og:image" content="/brand/logo-gradient-square.png" />
  </head>
  <body><div id="root"></div></body>
</html>`;

function makeMockPool(handler) {
  return {
    async query(sql, params) {
      return handler(sql, params);
    },
  };
}

test("seoSlugify, escapeHtml, and mapGoogleProductCategory work cleanly", () => {
  assert.equal(seoSlugify("Tech & Desk Gadgets!"), "tech-desk-gadgets");
  assert.equal(escapeHtml(`<script>"&'</script>`), "&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;");
  assert.equal(mapGoogleProductCategory("Kitchen"), "Home & Garden > Kitchen & Dining");
  assert.equal(mapGoogleProductCategory("Unknown Custom Group"), "");
  assert.equal(resolveAbsoluteImageUrl("/uploads/a.webp", SAMPLE_BASE), `${SAMPLE_BASE}/uploads/a.webp`);
});

test("buildOrganizationSchema includes Organization with 2-day return policy and WebSite", () => {
  const schema = buildOrganizationSchema(SAMPLE_BASE);
  assert.equal(schema["@graph"].length, 2);
  const [org, site] = schema["@graph"];
  assert.equal(org["@type"], "Organization");
  assert.equal(org.hasMerchantReturnPolicy.merchantReturnDays, 2);
  assert.equal(org.hasMerchantReturnPolicy.applicableCountry, "PK");
  assert.equal(site["@type"], "WebSite");
});

test("buildProductSchema uses gallery images, omits synthetic ratings, and includes BreadcrumbList", () => {
  const schemaWithRating = buildProductSchema(
    {
      id: 42,
      name: "Magnetic Desk Lamp",
      sku: "VIBE-LAMP-42",
      price: 3499,
      stock: 12,
      category_name: "Lighting",
      primary_image_url: "/uploads/lamp-1.webp",
      gallery_images: ["/uploads/lamp-1.webp", "/uploads/lamp-2.webp"],
      rating_avg: 4.8,
      reviews_count: 15,
    },
    SAMPLE_BASE
  );
  const [productNode, breadcrumbNode] = schemaWithRating["@graph"];
  assert.equal(productNode["@type"], "Product");
  assert.deepEqual(productNode.image, [
    `${SAMPLE_BASE}/uploads/lamp-1.webp`,
    `${SAMPLE_BASE}/uploads/lamp-2.webp`,
  ]);
  assert.equal(productNode.offers.priceCurrency, "PKR");
  assert.equal(productNode.aggregateRating.ratingValue, 4.8);
  assert.equal(productNode.aggregateRating.reviewCount, 15);
  assert.equal(breadcrumbNode["@type"], "BreadcrumbList");
  assert.equal(breadcrumbNode.itemListElement[1].item, `${SAMPLE_BASE}/category/lighting`);

  const schemaNoRating = buildProductSchema(
    {
      id: 43,
      name: "Unrated Item",
      price: 999,
      stock: 3,
      category_name: "Lighting",
      rating_avg: 0,
      reviews_count: 2,
    },
    SAMPLE_BASE
  );
  assert.equal(schemaNoRating["@graph"][0].aggregateRating, undefined);
});

test("resolveRouteSeo uses valid PostgreSQL schema columns and handles 200/404/noindex", async () => {
  const queriesSeen = [];
  const pool = makeMockPool((sql, params) => {
    queriesSeen.push(sql);
    assert.ok(!sql.includes("p.image_url"), "SQL must not reference nonexistent p.image_url");
    assert.ok(!sql.includes("p.rating"), "SQL must not reference nonexistent p.rating");
    assert.ok(!sql.includes("ORDER BY featured"), "SQL must not reference nonexistent featured column");

    if (sql.includes("FROM categories")) {
      return { rows: [{ id: 3, name: "Tech Gadgets" }] };
    }
    if (sql.includes("WHERE p.id = $1")) {
      if (params[0] === 99) {
        return {
          rows: [
            {
              id: 99,
              name: "Mini Portable Fan",
              sku: "FAN-99",
              price: 1850,
              stock: 5,
              attributes: {},
              primary_image_url: "/uploads/fan.webp",
              gallery_images: ["/uploads/fan.webp"],
              description: "<p>Quiet USB rechargeable desk fan.</p>",
              category_name: "Tech Gadgets",
              rating_avg: 4.9,
              reviews_count: 4,
            },
          ],
        };
      }
      return { rows: [] };
    }
    return { rows: [{ id: 99, name: "Mini Portable Fan" }] };
  });

  const homeSeo = await resolveRouteSeo({ pathname: "/", pool, baseUrl: SAMPLE_BASE });
  assert.equal(homeSeo.status, 200);
  assert.equal(homeSeo.canonical, `${SAMPLE_BASE}/`);

  const catSeo = await resolveRouteSeo({ pathname: "/category/tech-gadgets", pool, baseUrl: SAMPLE_BASE });
  assert.equal(catSeo.status, 200);
  assert.equal(catSeo.noindex, false);
  assert.equal(catSeo.canonical, `${SAMPLE_BASE}/category/tech-gadgets`);

  const missingCat = await resolveRouteSeo({ pathname: "/category/does-not-exist", pool, baseUrl: SAMPLE_BASE });
  assert.equal(missingCat.status, 404);
  assert.equal(missingCat.noindex, true);

  const prodSeo = await resolveRouteSeo({ pathname: "/product/mini-portable-fan-99", pool, baseUrl: SAMPLE_BASE });
  assert.equal(prodSeo.status, 200);
  assert.equal(prodSeo.ogType, "product");
  assert.equal(prodSeo.ogImage, `${SAMPLE_BASE}/uploads/fan.webp`);

  const missingProd = await resolveRouteSeo({ pathname: "/product/missing-9999", pool, baseUrl: SAMPLE_BASE });
  assert.equal(missingProd.status, 404);
  assert.equal(missingProd.noindex, true);

  const adminSeo = await resolveRouteSeo({ pathname: "/admin", pool, baseUrl: SAMPLE_BASE });
  assert.equal(adminSeo.status, 200);
  assert.equal(adminSeo.noindex, true);

  const unknownSeo = await resolveRouteSeo({ pathname: "/random-unknown-page", pool, baseUrl: SAMPLE_BASE });
  assert.equal(unknownSeo.status, 404);
  assert.equal(unknownSeo.noindex, true);
  assert.ok(queriesSeen.length >= 3);
});

test("injectSeoIntoHtml injects title, canonical, noindex, and escaped JSON-LD", () => {
  const schema = buildCategorySchema({
    categoryName: "Lighting",
    categorySlug: "lighting",
    products: [{ id: 1, name: "Desk </script> Lamp" }],
    baseUrl: SAMPLE_BASE,
  });
  const html = injectSeoIntoHtml(SAMPLE_TEMPLATE, {
    status: 200,
    noindex: false,
    title: "Lighting — Vibe It",
    description: "Shop lighting in Pakistan",
    canonical: `${SAMPLE_BASE}/category/lighting`,
    ogType: "website",
    ogImage: `${SAMPLE_BASE}/brand/logo-gradient-square.png`,
    jsonLd: schema,
  });

  assert.match(html, /<title>Lighting — Vibe It<\/title>/);
  assert.ok(html.includes(`<link rel="canonical" href="${SAMPLE_BASE}/category/lighting" />`));
  assert.match(html, /data-vibe-ssr-jsonld="true"/);
  assert.ok(!html.includes("Desk </script> Lamp"));
  assert.ok(html.includes("\\u003c/script>"));
});
