const SCHEMA_ORG = ["https:", "", "schema.org"].join("/");

const GOOGLE_TAXONOMY_MAP = {
  kitchen: "Home & Garden > Kitchen & Dining",
  "kitchen utilities": "Home & Garden > Kitchen & Dining",
  "home decor": "Home & Garden > Decor",
  "home utilities": "Home & Garden > Household Supplies",
  "everyday essentials": "Home & Garden > Household Supplies",
  lighting: "Home & Garden > Lighting",
  "storage & organizers": "Home & Garden > Household Supplies > Storage & Organization",
  "beauty & care": "Health & Beauty > Personal Care",
  "tech gadgets": "Electronics",
  travel: "Luggage & Bags",
  accessories: "Apparel & Accessories",
  "gift ideas": "Arts & Entertainment > Party & Celebration > Gift Giving",
};

export function mapGoogleProductCategory(categoryName) {
  const key = String(categoryName || "").trim().toLowerCase();
  return GOOGLE_TAXONOMY_MAP[key] || "";
}

export function resolveAbsoluteImageUrl(rawImg, baseUrl) {
  const val = String(rawImg || "").trim();
  if (!val) return "";
  if (/^https?:\/\//i.test(val)) return val;
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  return `${cleanBase}${val.startsWith("/") ? "" : "/"}${val}`;
}

export function seoSlugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripHtmlText(html, maxLen = 220) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function buildOrganizationSchema(baseUrl) {
  return {
    "@context": SCHEMA_ORG,
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${baseUrl}/#organization`,
        name: "Vibe It",
        url: baseUrl,
        logo: `${baseUrl}/brand/logo-gradient-square.png`,
        areaServed: { "@type": "Country", name: "Pakistan" },
        hasMerchantReturnPolicy: {
          "@type": "MerchantReturnPolicy",
          applicableCountry: "PK",
          returnPolicyCategory: `${SCHEMA_ORG}/MerchantReturnFiniteReturnWindow`,
          merchantReturnDays: 2,
          returnMethod: `${SCHEMA_ORG}/ReturnByMail`,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${baseUrl}/#website`,
        name: "Vibe It",
        url: baseUrl,
        publisher: { "@id": `${baseUrl}/#organization` },
      },
    ],
  };
}

export function buildProductSchema(product, baseUrl) {
  const slug = seoSlugify(product.name) || "product";
  const canonicalUrl = `${baseUrl}/product/${slug}-${product.id}`;
  const catName = product.category_name || product.category || "Shop";
  const catSlug = seoSlugify(catName);
  const attrs = product.attributes && typeof product.attributes === "object" ? product.attributes : {};

  const gallery = Array.isArray(product.gallery_images)
    ? product.gallery_images.map((u) => resolveAbsoluteImageUrl(u, baseUrl)).filter(Boolean)
    : [];
  const primaryImg =
    resolveAbsoluteImageUrl(product.primary_image_url || product.image_url || attrs.image_url, baseUrl) ||
    `${baseUrl}/brand/logo-gradient-square.png`;
  const images = gallery.length ? gallery : [primaryImg];

  const desc =
    String(product.meta_description || "").trim() ||
    stripHtmlText(product.description, 320) ||
    `${product.name} — available across Pakistan with Cash on Delivery at Vibe It.`;

  const productNode = {
    "@type": "Product",
    "@id": `${canonicalUrl}#product`,
    name: product.name,
    description: desc,
    url: canonicalUrl,
    image: images,
    sku: product.sku || `VIBE-${product.id}`,
    category: catName,
    brand: { "@type": "Brand", name: "Vibe It" },
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "PKR",
      price: String(Number(product.price || 0)),
      itemCondition: `${SCHEMA_ORG}/NewCondition`,
      availability:
        Number(product.stock || 0) > 0
          ? `${SCHEMA_ORG}/InStock`
          : `${SCHEMA_ORG}/OutOfStock`,
    },
  };

  const reviewCount = Number(product.reviews_count || 0);
  const ratingVal = Number(product.rating_avg ?? product.rating ?? 0);
  if (reviewCount > 0 && ratingVal > 0) {
    productNode.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(ratingVal.toFixed(1)),
      reviewCount,
    };
  }

  const breadcrumbNode = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
      ...(catSlug
        ? [
            {
              "@type": "ListItem",
              position: 2,
              name: catName,
              item: `${baseUrl}/category/${catSlug}`,
            },
            { "@type": "ListItem", position: 3, name: product.name, item: canonicalUrl },
          ]
        : [{ "@type": "ListItem", position: 2, name: product.name, item: canonicalUrl }]),
    ],
  };

  return {
    "@context": SCHEMA_ORG,
    "@graph": [productNode, breadcrumbNode],
  };
}

export function buildCategorySchema({ categoryName, categorySlug, products = [], baseUrl }) {
  const canonicalUrl = categorySlug ? `${baseUrl}/category/${categorySlug}` : `${baseUrl}/shop`;
  const itemListElements = products.slice(0, 24).map((p, idx) => ({
    "@type": "ListItem",
    position: idx + 1,
    name: p.name,
    url: `${baseUrl}/product/${seoSlugify(p.name) || "product"}-${p.id}`,
  }));

  const breadcrumbItems = [
    { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
    ...(categorySlug
      ? [
          { "@type": "ListItem", position: 2, name: "Shop", item: `${baseUrl}/shop` },
          { "@type": "ListItem", position: 3, name: categoryName, item: canonicalUrl },
        ]
      : [{ "@type": "ListItem", position: 2, name: "Shop", item: canonicalUrl }]),
  ];

  return {
    "@context": SCHEMA_ORG,
    "@graph": [
      {
        "@type": "CollectionPage",
        name: categoryName ? `${categoryName} — Vibe It Pakistan` : "Shop All Products — Vibe It",
        url: canonicalUrl,
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: itemListElements.length,
          itemListElement: itemListElements,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
    ],
  };
}

const STATIC_PUBLIC_SEO = {
  "/": (baseUrl) => ({
    status: 200,
    title: "Vibe It — Everyday Things. Extraordinary Vibes. | Online Shopping Pakistan",
    description:
      "Shop curated everyday essentials, tech gadgets, desk & travel organizers, home decor, and gift ideas across Pakistan with fast Cash on Delivery.",
    canonical: `${baseUrl}/`,
    ogType: "website",
    ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
    jsonLd: buildOrganizationSchema(baseUrl),
  }),
  "/privacy": (baseUrl) => ({
    status: 200,
    title: "Privacy Policy — Vibe It",
    description: "How Vibe It collects, protects, and uses your personal and order information.",
    canonical: `${baseUrl}/privacy`,
    ogType: "website",
    ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
  }),
  "/terms": (baseUrl) => ({
    status: 200,
    title: "Terms & Conditions — Vibe It",
    description: "Terms of service, pricing, Cash on Delivery, and order policies for Vibe It Pakistan.",
    canonical: `${baseUrl}/terms`,
    ogType: "website",
    ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
  }),
  "/returns": (baseUrl) => ({
    status: 200,
    title: "Return & Exchange Policy — Vibe It",
    description: "2-day (48-hour) return, exchange, and inspection policy for orders placed on Vibe It Pakistan.",
    canonical: `${baseUrl}/returns`,
    ogType: "website",
    ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
  }),
  "/cookies": (baseUrl) => ({
    status: 200,
    title: "Cookie Policy — Vibe It",
    description: "Details on essential session, cart, and security cookies used by Vibe It.",
    canonical: `${baseUrl}/cookies`,
    ogType: "website",
    ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
  }),
};

const NOINDEX_PATTERNS = [
  /^\/admin(\/|$)/,
  /^\/account(\/|$)/,
  /^\/cart(\/|$)/,
  /^\/wishlist(\/|$)/,
  /^\/checkout(\/|$)/,
  /^\/invoice\/[^/]+$/,
  /^\/confirm-order\/[^/]+$/,
  /^\/track(\/[^/]+)?$/,
];

export async function resolveRouteSeo({ pathname, pool, baseUrl }) {
  const cleanPath = String(pathname || "/").replace(/\/+$/, "") || "/";

  if (STATIC_PUBLIC_SEO[cleanPath]) {
    return STATIC_PUBLIC_SEO[cleanPath](baseUrl);
  }

  if (NOINDEX_PATTERNS.some((re) => re.test(cleanPath))) {
    return {
      status: 200,
      noindex: true,
      title: "Vibe It — Everyday Things. Extraordinary Vibes.",
      description: "Vibe It Pakistan online storefront.",
      canonical: `${baseUrl}${cleanPath}`,
      ogType: "website",
      ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
    };
  }

  if (cleanPath === "/shop") {
    const { rows } = await pool.query(
      `SELECT id, name
       FROM products
       WHERE status = 'active'
       ORDER BY COALESCE((attributes->>'featured')::boolean, false) DESC, id DESC
       LIMIT 24`
    );
    return {
      status: 200,
      title: "Shop All Products — Vibe It Pakistan",
      description:
        "Browse all curated everyday essentials, tech gadgets, home decor, and travel accessories in Pakistan with Cash on Delivery.",
      canonical: `${baseUrl}/shop`,
      ogType: "website",
      ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
      jsonLd: buildCategorySchema({ categoryName: "", categorySlug: "", products: rows, baseUrl }),
    };
  }

  const catMatch = cleanPath.match(/^\/category\/([a-z0-9-]+)$/i);
  if (catMatch) {
    const requestedSlug = catMatch[1].toLowerCase();
    const { rows: cats } = await pool.query("SELECT id, name FROM categories ORDER BY id ASC");
    const matched = cats.find((c) => seoSlugify(c.name) === requestedSlug);
    if (!matched) {
      return {
        status: 404,
        noindex: true,
        title: "Category Not Found — Vibe It",
        description: "The requested category could not be found on Vibe It.",
        canonical: `${baseUrl}${cleanPath}`,
        ogType: "website",
        ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
      };
    }
    const { rows: prods } = await pool.query(
      `SELECT id, name
       FROM products
       WHERE status = 'active' AND category_id = $1
       ORDER BY COALESCE((attributes->>'featured')::boolean, false) DESC, id DESC
       LIMIT 24`,
      [matched.id]
    );
    const slug = seoSlugify(matched.name);
    return {
      status: 200,
      noindex: prods.length === 0,
      title: `${matched.name} in Pakistan — Buy Online | Vibe It`,
      description: `Shop ${matched.name} online in Pakistan at Vibe It. Quality-checked picks, PKR prices, and nationwide Cash on Delivery.`,
      canonical: `${baseUrl}/category/${slug}`,
      ogType: "website",
      ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
      jsonLd: buildCategorySchema({
        categoryName: matched.name,
        categorySlug: slug,
        products: prods,
        baseUrl,
      }),
    };
  }

  const prodMatch = cleanPath.match(/^\/product\/(?:.+?-)?(\d+)$/);
  if (prodMatch) {
    const productId = Number(prodMatch[1]);
    const { rows } = await pool.query(
      `SELECT p.id, p.name, p.sku, p.price, p.stock, p.attributes, p.description,
              p.meta_title, p.meta_description,
              c.name AS category_name,
              (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_url,
              (SELECT COALESCE(json_agg(pi.url ORDER BY pi.sort_order ASC, pi.id ASC), '[]'::json) FROM product_images pi WHERE pi.product_id = p.id) AS gallery_images,
              (SELECT ROUND(AVG(r.rating)::numeric, 1) FROM reviews r WHERE r.product_id = p.id AND r.status = 'approved') AS rating_avg,
              (SELECT COUNT(*)::int FROM reviews r WHERE r.product_id = p.id AND r.status = 'approved') AS reviews_count
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = $1 AND p.status = 'active'
       LIMIT 1`,
      [productId]
    );
    if (!rows.length) {
      return {
        status: 404,
        noindex: true,
        title: "Product Not Found — Vibe It",
        description: "This product is unavailable or could not be found.",
        canonical: `${baseUrl}${cleanPath}`,
        ogType: "website",
        ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
      };
    }
    const p = rows[0];
    const attrs = p.attributes && typeof p.attributes === "object" ? p.attributes : {};
    const slug = seoSlugify(p.name) || "product";
    const canonical = `${baseUrl}/product/${slug}-${p.id}`;
    const ogImage =
      resolveAbsoluteImageUrl(p.primary_image_url || attrs.image_url, baseUrl) ||
      `${baseUrl}/brand/logo-gradient-square.png`;
    const desc =
      String(p.meta_description || "").trim() ||
      stripHtmlText(p.description, 220) ||
      `${p.name} — Rs. ${Number(p.price || 0).toLocaleString("en-US")} PKR at Vibe It Pakistan.`;

    return {
      status: 200,
      title: p.meta_title || `${p.name} — Rs. ${Number(p.price || 0).toLocaleString("en-US")} | Vibe It`,
      description: desc,
      canonical,
      ogType: "product",
      ogImage,
      jsonLd: buildProductSchema(p, baseUrl),
    };
  }

  return {
    status: 404,
    noindex: true,
    title: "Page Not Found — Vibe It",
    description: "The page you are looking for does not exist on Vibe It.",
    canonical: `${baseUrl}${cleanPath}`,
    ogType: "website",
    ogImage: `${baseUrl}/brand/logo-gradient-square.png`,
  };
}

export function injectSeoIntoHtml(htmlTemplate, seo) {
  if (!htmlTemplate || !seo) return htmlTemplate;
  let out = String(htmlTemplate);

  const safeTitle = escapeHtml(seo.title || "Vibe It — Everyday Things. Extraordinary Vibes.");
  const safeDesc = escapeHtml(seo.description || "Vibe It — Everyday things. Extraordinary vibes.");
  const safeImg = escapeHtml(seo.ogImage || "/brand/logo-gradient-square.png");
  const safeCanonical = escapeHtml(seo.canonical || "");
  const safeType = escapeHtml(seo.ogType || "website");

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeImg}" />`
  );

  const extraTags = [
    seo.noindex ? `<meta name="robots" content="noindex, nofollow" />` : "",
    safeCanonical ? `<link rel="canonical" href="${safeCanonical}" />` : "",
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:type" content="${safeType}" />`,
    safeCanonical ? `<meta property="og:url" content="${safeCanonical}" />` : "",
    `<meta name="twitter:card" content="summary_large_image" />`,
    seo.jsonLd
      ? `<script type="application/ld+json" data-vibe-ssr-jsonld="true">${JSON.stringify(
          seo.jsonLd
        ).replace(/</g, "\\u003c")}</script>`
      : "",
  ]
    .filter(Boolean)
    .join("\n    ");

  return out.replace("</head>", `    ${extraTags}\n  </head>`);
}
