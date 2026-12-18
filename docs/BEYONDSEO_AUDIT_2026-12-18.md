# Vibe It — BeyondSEO audit (SEO + AEO + GEO)

**Date:** 18 December 2026  
**Scope:** Source review of the current working tree at `/Volumes/ExternalDisk/Development/VIBE`, plus a public-source benchmark of Daraz.pk, Amazon seller guidance, Alibaba seller guidance, and current Google/OpenAI crawler and ecommerce guidance.  
**Method:** Static code/config review of the worktree as observed during this audit and public documentation review. SEO-related files appeared in the uncommitted worktree during the audit; their current integration state is included below. No tests, build, live-site crawl, browser rendering, Search Console, Merchant Center, CrUX, backlink tools, or production provider checks were run.

## Follow-up verification — remediation snapshot

This section supersedes the original implementation-state findings below for the current working tree. On 18 December 2026, the source and refreshed `VIBE-project.zip` were re-inspected after the P0/P1 remediation. This was a static verification only; the test, lint, and build results below were supplied by the project owner and were not rerun in this pass.

| Area | Current source evidence | Verification |
|---|---|---|
| SEO runtime wiring | `server/index.js` imports and mounts `createSeoRouter` before the SPA catch-all and passes `logServerError`; it imports `createSpaSeoHandler` for the final route. | Confirmed in source. |
| PostgreSQL schema | Product SEO query uses `product_images`, approved `reviews` aggregates, and category join; shop/category sort uses `COALESCE((attributes->>'featured')::boolean, false)`. | Confirmed in source; Postgres integration behavior remains unverified here. |
| Catalog feeds | JSON and CSV feed queries hydrate primary/gallery images from `product_images`, convert them to absolute URLs, and call `mapGoogleProductCategory`. | Confirmed in source. |
| Category and indexing behavior | `/category/:slug` is consumed by `Shop`; category SEO and sitemap/llms queries include active-product categories; empty category pages are noindex. Unknown and missing product/category pages resolve as 404/noindex. | Confirmed in source. |
| Robots/noindex | `robots.txt` disallows `/api/` and `/admin`; utility routes are handled with HTML noindex and `X-Robots-Tag`. | Confirmed in source. |
| Return and Product data | Policy copy, PDP badge, server metadata, and Organization schema use the 2-day/48-hour policy. Product JSON-LD only emits `aggregateRating` when positive real rating and review count are present. Unverified transit claim and `SearchAction` are absent from the reviewed SEO sources. | Confirmed in source. |
| Refreshed archive | `VIBE-project.zip` is 682,741 bytes (displayed as 667K); `unzip -t` reported no compressed-data errors. SHA-256 hashes for `server/index.js`, `server/seo.js`, `server/routes/seo.js`, and `src/pages/Storefront.jsx` match the working tree. | Confirmed for the inspected members. |

**Owner-reported checks (not rerun):** `node --check` passed; `npm run lint` passed with 0 errors/warnings; `npm run test:unit` passed 53/53; `npm run build` passed in 1.63s. Docker rebuild and PostgreSQL integration tests were explicitly left for the owner to run.

**Residual UI issue — resolved:** `src/pages/Storefront.jsx` now renders the PDP rating block only when real reviews and a positive rating exist; otherwise it displays “No reviews yet.” The five-star fallback is gone, and the displayed score uses one decimal place. This was confirmed in the current source and in `VIBE-project.zip` (matching SHA-256 for the file). The commit `b4f6f5e` is at `HEAD` on local `main`.

**Owner-reported final checks (not rerun):** `npm run lint` passed with 0 errors; `npm run test:unit` passed 53/53; `npm run build` passed in 1.68s. The refreshed `VIBE-project.zip` is 683,976 bytes (displayed as 668K) and passed `unzip -t`. These checks supplement, and supersede for this latest UI change, the earlier owner-reported results above.

The original findings, recommendations, and roadmap below document the earlier audit snapshot and should be read as historical context where they conflict with this follow-up. External/live launch evidence and production checks remain outstanding as described in the limitations section.

## Executive summary

Vibe It already has useful SEO foundations: clean product URLs, product SEO fields, React product JSON-LD, product feeds, sitemap/robots/llms endpoints, and policy content. The biggest issue is the delivery layer: direct requests still receive the generic React shell. Although a new server SEO helper/router was added in the dirty worktree, it is not imported or mounted by `server/index.js`; the live route handlers remain the older implementations. Product titles, Open Graph metadata, canonical URLs, and JSON-LD therefore remain client-side in the effective app path.

That does **not** mean Google cannot index the site: Google can render JavaScript. It does mean the content and metadata are less dependable for social previews and non-rendering crawlers, and Google itself recommends putting ecommerce Product markup in initial HTML where possible. It also leaves category landing pages and server-correct not-found responses absent.

**Audit rating (qualitative):** High priority pre-launch technical work remains. No numeric SEO score is assigned because there is no live domain, crawl, Search Console, performance field data, or backlink dataset.

## Highest priority findings

| Priority | Finding | Why it matters |
|---|---|---|
| P0 | New server SEO code is not wired into Express; SPA routes still return generic shell | Product/page previews and unrendered crawler metadata remain generic; Product JSON-LD arrives after hydration. |
| P0 | Product catalog feeds can omit uploaded product images and use store categories as Google taxonomy | Merchant feed quality/eligibility and product data consistency may be affected. |
| P1 | No dedicated category landing pages or category URLs in sitemap | Search intent and internal linking are limited to `/shop` query filters. |
| P1 | Unknown routes receive HTTP 200; sitemap includes `/track` | Soft-404 and crawl/index quality risk; utility URLs should not be promoted as landing pages. |
| P1 | PDP return message conflicts with actual return policy | Customer trust and any future structured data/feed claims must match policy. |
| P1 | No homepage Organization/WebSite metadata; PDP Product schema is incomplete/client-only | Weaker machine-readable entity and merchant/product context. |
| P2 | Product details lack buyer-use specs and buying guides; Q&A exists but is client-fetched | Useful AEO/GEO content is not consistently present in initial HTML, and product answers/specs are thin. |

## Findings and evidence

### P0 — Product and category metadata are client-only in the active Express app

`index.html:7-12,17` contains a generic title, generic description, a relative logo image, and an empty `<div id="root">`. `src/components/Seo.jsx:16-49` updates title, meta description, Open Graph fields, canonical, and JSON-LD in a React `useEffect`. `src/pages/Storefront.jsx:1452-1491` calls it for product detail pages; `src/pages/Policies.jsx:291-295` calls it for policy pages. The homepage and Shop do not call `<Seo />` (`src/main.jsx:48-65`, `src/pages/Storefront.jsx:238,1051`).

`server/seo.js` and `server/routes/seo.js` now contain route SEO resolution, HTML injection, robots, category sitemap, and SPA handler code. However, `server/index.js` does not import `createSeoRouter` or `createSpaSeoHandler` and still serves its old `/robots.txt`, `/sitemap.xml`, and static SPA fallback (`server/index.js:6450 onward, 6543-6601`). The new code is therefore inert in the current Express app. Direct requests to `/product/...`, `/shop`, and other client routes still begin with the same generic head. Social crawlers use Open Graph metadata and may otherwise guess the preview; non-rendering clients cannot see metadata that exists only after React executes. Meta documents explicit Open Graph tags for better link previews. Google supports JavaScript rendering, so this is a reliability/preview/initial-render problem, not “Google cannot index a React site.” Google recommends initial-HTML Product markup where feasible for ecommerce. [Google JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [Google metadata guidance](https://developers.google.com/search/docs/crawling-indexing/special-tags), [Meta sharing guidance](https://developers.facebook.com/docs/sharing/webmasters).

**Additional blocker in the draft:** `resolveRouteSeo` selects `p.image_url` and `p.rating` (`server/seo.js:324-327`), but the base product schema stores images in `attributes`/`product_images` and ratings are calculated from reviews (`server/migrations/001_initial_schema.sql`, `server/migrations/005_product_management.sql`, `server/db.js:85-137`). These columns do not exist on `products`, so wiring the handler as-is can make product SEO resolution fail. Its error fallback sends the unmodified generic shell (`server/routes/seo.js:192-199`).

**Recommendation:** Wire one tested SEO router/handler before the static SPA fallback; remove or delegate duplicate legacy handlers. First align its SQL with existing schema, hydrate gallery images and review aggregates using existing query helpers, and return a visible server error rather than silently serving a generic page on SEO database failure. Then provide route-specific title, description, absolute canonical URL, Open Graph/Twitter metadata, and JSON-LD in initial HTML. Keep user-specific pages out of public caches.

### P0 — Merchant feed image fields do not read the uploaded image gallery

The admin upload route inserts images into `product_images` (`server/index.js:3694-3732`), and product formatting uses the hydrated `images` list as its primary image (`server/db.js:92-125`). But JSON and CSV feeds select `products.attributes` and set `image_url` from `attrs.image_url` (`server/index.js:6313-6348,6392-6433`); they do not query `product_images`. An image uploaded through the gallery can therefore appear in the storefront while the feed still has an empty/stale image URL. The new SEO helper also reads the nonexistent `p.image_url` product column instead of the hydrated gallery image.

The CSV also fills `google_product_category` with the store’s own `category_name` (`server/index.js:6429-6432`). Google requires a value from its predefined taxonomy if this optional override is supplied; an internal value such as `Home Decor` or `Kitchen` is not necessarily a valid Google taxonomy path. The feed currently has no explicit per-product Google-taxonomy mapping. [Google Merchant Center product data specification](https://support.google.com/merchants/answer/7052112), [Google category attribute](https://support.google.com/merchants/answer/6324436).

**Recommendation:** Build feeds from the canonical product image collection and include all useful image URLs where the feed format supports them. Add a reviewed internal-category → Google Product Taxonomy mapping, or omit the optional override and let Google classify automatically. Validate feed rows for image, price/currency, availability, title, link, brand, condition, variant data, and taxonomy before submission.

### P1 — Category route exists, but is not a functional category landing page

The dirty worktree now has `/category/:slug` in `src/main.jsx:51`, and the draft SEO module can resolve category metadata. But the route renders the existing `Shop` component, which reads `category` from the query string and never reads the `slug` route parameter (`src/pages/Storefront.jsx:1051-1105`). Direct `/category/kitchen` therefore does not select Kitchen; it displays the unfiltered shop. The active sitemap contains only static paths and active product URLs, with no category URLs (`server/index.js:6543-6577`), because the category-aware router in `server/routes/seo.js` is unmounted. The draft sitemap also includes every category row regardless of active inventory.

Google recommends linking from navigation to categories and from categories to products; URLs and sitemaps alone do not replace a useful internal link structure. It also recommends that product markup focus on a single product rather than listing/category pages. [Google ecommerce structure](https://developers.google.com/search/docs/specialty/ecommerce/help-google-understand-your-ecommerce-site-structure), [Google Merchant listing guidelines](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing).

**Recommendation:** Make the React route read the slug, filter to the matching category, and render category-specific H1/copy/products. Align route resolution, category slugs, API filtering, sitemap membership, breadcrumb URLs, and canonical URLs. Publish only categories with active inventory and useful original content; exclude empty categories from the sitemap. Keep `/shop?category=...` as a filter and choose its canonical/noindex treatment to avoid duplicate indexable variants.

### P1 — Unknown frontend routes return HTTP 200 (soft 404) in the active handler

The Express SPA fallback serves `index.html` for every non-API path (`server/index.js:6596-6601`). The React wildcard then displays a “Page not found” component (`src/main.jsx:67-75`), but the server response remains 200. The new SEO handler has status-aware logic but is unmounted. Unknown product IDs therefore have the same status/content mismatch.

Google defines a page that reports not found but returns 200 as a soft 404 and recommends a real 404/410 for missing content. [Google soft-404 guidance](https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors), [Google SPA status-code guidance](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics).

**Recommendation:** Mount and validate the route-aware handler before the SPA fallback. Return 404 for unknown paths, retired products without replacements, and missing product IDs; use 301 only for a relevant replacement. Keep a branded not-found page with the actual 404 response.

### P1 — Sitemap includes a utility route, while several utility pages lack clear noindex handling

`/sitemap.xml` includes `/track` but not categories (`server/index.js:6543-6546`). `robots.txt` disallows `/admin`, `/account`, `/checkout`, and `/invoice/`, but not `/cart`, `/wishlist`, `/track`, or `/confirm-order/` (`server/index.js:6450-6475`). For user-specific or tokenized routes, a crawl block alone is not an access-control measure and may prevent a crawler from seeing a page-level noindex/status instruction.

**Recommendation:** Remove `/track` from the sitemap. Add `noindex`/`X-Robots-Tag` for cart, wishlist, account, checkout, order tracking, invoices, and confirmation routes; keep server authorization/token protection independent. The draft handler injects noindex for some utility paths, but its robots rules also disallow those same paths, which can prevent crawlers from seeing the noindex directive. Do not rely on robots.txt to secure pages. Decide separately whether to allow or disallow `GPTBot`: OpenAI documents it as training-related; `OAI-SearchBot` is the crawler for ChatGPT search. [OpenAI crawler documentation](https://developers.openai.com/api/docs/bots).

### P1 — Return-policy claim conflicts with the policy text

Product detail UI states “7-Day Returns” (`src/pages/Storefront.jsx:1687-1696`), but the Return Policy says the return/exchange request window is two days (48 hours) from delivery (`src/pages/Policies.jsx:165-176`). The new, currently unmounted SEO helper adds another seven-day claim on `/returns` and in Product return markup (`server/seo.js:219-225,110-116`); `server/routes/seo.js` labels it “7-Day Policy” in `llms.txt` (`:69-74`). This is a concrete customer-facing, crawler, and structured-data conflict. Do not encode a seven-day MerchantReturnPolicy unless the business policy is actually changed.

**Recommendation:** Resolve the policy with the business owner and make PDP text, `/returns`, support scripts, and future structured data consistent. Once true policy is confirmed, Google recommends putting standard merchant return policy under Organization rather than repeating it on every Product. [Google Product structured data](https://developers.google.com/search/docs/appearance/structured-data/product), [Google merchant listings](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing).

### P1 — Product structured data is basic, client-injected, and does not describe variants/shipping/returns

The current Product JSON-LD contains name, description, URL, one image, SKU, category, brand, PKR price, and stock availability (`src/pages/Storefront.jsx:1463-1491`). Aggregate rating is conditionally included when review count exists, but `ratingValue: Number(p.rating || 5)` can fall back to 5 if rating is missing/zero. Product variants exist in the database and UI but are not described as ProductGroup/hasVariant. The draft server schema adds item condition, delivery time, a 7-day return policy, and BreadcrumbList, but it remains unwired (`server/seo.js:55-149`). It repeats the synthetic rating fallback (`:120-125`) and hardcodes 2–5 day transit (`:91-108`) rather than deriving estimates from city/weight shipping rules.

Offer does not include `itemCondition`, `shippingDetails`, or `hasMerchantReturnPolicy`; there is no Organization/WebSite JSON-LD on the home page. Google’s merchant-listing feature supports product price, stock, shipping, returns, and variants; standard merchant return policies can be organization-level. These properties improve eligibility/understanding, but markup does not guarantee a rich result. [Google Product structured data](https://developers.google.com/search/docs/appearance/structured-data/product), [Google merchant listing structured data](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing).

**Recommendation:**

- Add accurate `Organization` (and optional basic `WebSite`) JSON-LD globally with verified live URL/logo and only confirmed social/support contacts. Do not leave placeholders or invent `sameAs`/telephone details.
- Keep Product/Offer fields tied to current visible data. Add `NewCondition` only if all items are new; use active, correct stock/price and absolute image URLs.
- Define a truthful Organization-level `hasMerchantReturnPolicy` after reconciling the two-day/seven-day mismatch. For shipping, the app calculates fees by city, weight, and basket value; do not claim a flat nationwide fee or delivery range unless it matches all applicable cases. Consider Merchant Center/Search Console configuration for policies that vary.
- Model variant groups and per-variant prices/availability only if each variant’s URL and visible selection data can be made consistent.
- Emit `aggregateRating` only when both a real aggregate and count exist; remove the `|| 5` fallback. Keep the rating and reviews visibly present and based on the same approved reviews.
- Don’t add `priceValidUntil` unless the offer really expires on a known date; a made-up expiration creates stale/inaccurate structured data.

### P2 — Homepage and Shop lack unique SEO metadata; category and home intent is underspecified

Only ProductDetail and PolicyPage currently render `<Seo />`; Home and Shop do not. The draft server resolver adds homepage Organization/WebSite metadata and Shop metadata, but is not mounted. Shop H1/content are broad rather than describing the active catalog and nationwide Pakistan service. Admin-managed product SEO fields exist (`meta_title`, `meta_description`, `meta_keywords`), but they cannot help social/initial response metadata until the server handler is active.

**Recommendation:** Activate and review dedicated home and Shop metadata. Home should accurately state Vibe It’s product scope and nationwide Pakistan service; Shop should have a distinct title/description/canonical. The draft WebSite schema includes `SearchAction`; Google’s sitelinks search box is retired, so do not treat that action as a Google rich-result opportunity. Write for English and Pakistani English queries, and use Roman Urdu vocabulary only where actual search and customer research supports it. Treat meta keywords as low priority; focus on useful titles, content, internal links, and product data.

### P2 — Product detail data and AEO depth are thinner than the UI claims

The visible product details grid includes category, SKU, stock, and payment method (`src/pages/Storefront.jsx:1742-1767`), but not dimensions, material, capacity, included items, compatibility, or other category-relevant specifications. The page does have real customer Q&A (`src/pages/Storefront.jsx:1982-2027`, API at `server/index.js:4864-4920`) and reviews, so “Q&A does not exist” would be inaccurate. However these are loaded with client API requests (`src/pages/Storefront.jsx:1303-1304`) and are not in the initial HTML; empty products also have no Q&A to expose. No durable buying-guide/blog route appears in the router.

**Recommendation:** Populate product attributes using category-specific, verified specifications. Render the same facts server-side. Keep customer questions/answers, moderation, timestamps, and verified-purchase labels honest. Add concise delivery/COD/returns answers and helpful buying guides where the business can substantiate them. FAQ copy can help customers and answer engines, but don’t promise Google FAQ rich results: Google limits that appearance to well-known authoritative government and health sites. [Google FAQ changes](https://developers.google.com/search/blog/2023/08/howto-faq-changes).

### P2 — Current `llms.txt` and AI bot allow-list are a useful start, not an indexing guarantee

`/llms.txt` and product catalog JSON/CSV feeds are generated in `server/index.js`; robots rules explicitly allow OAI-SearchBot, GPTBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended and others (`server/index.js:6461-6475`). This is a good intentional crawler policy. It does not guarantee that those systems crawl, cite, recommend, or purchase from the store. Also, `ChatGPT-User` is user-triggered and is not OpenAI’s automatic search crawler; OAI-SearchBot handles ChatGPT search, while GPTBot is training-related. [OpenAI crawler documentation](https://developers.openai.com/api/docs/bots).

**Recommendation:** Keep bot policy deliberate and monitor server logs for actual crawler access and response status. Publish stable direct product/category pages with factual prices, stock, policies, and specifications. Track referral/citation evidence only after launch; treat GEO visibility as an observed outcome rather than a schema score.

## Competitor benchmark (source-verified limits)

| Benchmark | Public-source evidence reviewed | What Vibe It should learn | Evidence limit |
|---|---|---|---|
| Daraz.pk — Pakistan marketplace | Public product/listing results expose product title, PKR price, ratings, brand, seller, and sales context. [Daraz listing](https://www.daraz.pk/all-products/) | Preserve a focused catalog, but make Vibe It’s own product facts, verified reviews, delivery/returns, and payment terms easy to understand. | Search-visible content does not prove Daraz’s server-rendering implementation, Core Web Vitals, or ranking cause. No score assigned. |
| Amazon — global B2C content benchmark | Amazon’s own seller guidance describes product pages with title, images, bullets, description, variations, and customer reviews; category-specific product attributes vary. [Amazon Seller Central](https://sellercentral.amazon.com/help/hub/reference/external/201911450?locale=en-US) | Improve completeness of product attributes, image galleries, concise benefits, variants, and review proof. | Amazon’s public storefront source/SSR/LCP was not independently verified in this pass. Claims such as “sub-second LCP” are not included. |
| Alibaba.com — catalog/taxonomy benchmark | Alibaba seller guidance stresses selecting the correct category and completing product details to improve internal search relevance. [Alibaba category guidance](https://activity.alibaba.com/ggs/Product_Category.html) | Use consistent category taxonomy and structured product attributes. Translate B2B catalog discipline into retail specs, not supplier/MOQ workflows. | This is seller-side B2B guidance, not evidence of Alibaba’s consumer SEO or GEO outcome. |

The competitor comparison supports a **content/data completeness** benchmark; it does not support making numerical claims about competitors’ SEO scores, speed, or ranking advantage. For the store’s own categories, Google recommends crawlable navigation from category to product and accurate product feeds/schema. [Google ecommerce structure](https://developers.google.com/search/docs/specialty/ecommerce/help-google-understand-your-ecommerce-site-structure), [Google feed + structured data guidance](https://developers.google.com/search/docs/specialty/ecommerce/share-your-product-data-with-google).

## 30 / 60 / 90-day roadmap

### Days 1–30 — Technical launch foundation

1. Wire the drafted initial-HTML metadata handler into Express; repair its product SQL/schema lookups and test Product JSON-LD. Activate home and Shop metadata with absolute canonical/Open Graph URLs.
2. Fix feed images to use `product_images`; map actual images, variants, category taxonomy, prices and availability; validate every feed row.
3. Make the existing `/category/:slug` route filter by slug and render useful category content. Include only inventory-backed category URLs in the active sitemap; remove `/track`.
4. Mount route-aware status handling so unknown paths and missing product IDs return actual 404s. Mark account/cart/wishlist/checkout/track/invoice/confirmation as noindex; do not treat robots as access control.
5. Reconcile return promise; add verified Organization policy markup and accurate Product/Offer data. No unverified phone/domain/social data.
6. Deploy to a public staging domain; test raw HTML with `curl`, page source, Rich Results Test, Merchant Center feed validation, and Search Console URL Inspection.

**Acceptance:** A direct product request returns its own title/description/canonical/OG image and Product JSON-LD in raw HTML before JavaScript. Missing product returns 404. One feed sample per category contains the same primary image, price, currency, availability, and URL as the page. Structured data contains no invented rating, delivery, return, or contact facts.

### Days 31–60 — On-page and answer quality

1. Complete factual product specs and clean image alt text/gallery data for the products with inventory.
2. Improve category copy from customer questions and product use cases; build internal linking between relevant categories, product pages, and guides.
3. Create a small set of genuinely useful Pakistan-specific guides (COD/payment, delivery coverage, product comparisons, use cases). Put a concise answer first, then supporting detail and links; do not generate thin pages for every keyword.
4. Verify phone layouts, image loading, indexable text, canonical selection, product variants, and structured data on a real staging build.
5. Once live, submit sitemap and Merchant Center feed; use URL Inspection and the Merchant listings report to resolve errors/warnings.

### Days 61–90 — Measure and improve authority

1. Use GSC queries/landing pages to prioritize high-impression, low-CTR and non-brand category terms. Use Merchant Center diagnostics to track item disapprovals and price/availability/image mismatch.
2. Collect real verified customer reviews and publish authentic product Q&A with consent/moderation controls.
3. Build legitimate local/creator/product review citations with links to relevant pages; keep business name/contact details consistent where applicable.
4. Compare field Core Web Vitals and mobile performance over real traffic; fix measured bottlenecks instead of estimating speed from source code.
5. Track AI referral visits and citations only where observable; review server logs and referral analytics monthly.

## Before-launch verification checklist

- [ ] Public domain, HTTPS, `APP_BASE_URL`, canonical host, and real logo/contact/social facts verified.
- [ ] Raw product/category HTML has unique metadata and JSON-LD without JavaScript.
- [ ] Products return 200 only when active and valid; unknown path/product returns 404; redirects are relevant.
- [ ] Sitemap lists canonical active products and curated categories only; no utility routes.
- [ ] Utility/user-specific pages emit noindex and remain independently protected.
- [ ] Product page, `/returns`, support templates, and Organization return markup agree.
- [ ] Product main image, price, currency, stock, variants and feed fields agree across UI, JSON/CSV feeds and schema.
- [ ] Google Product taxonomy values are valid; no fake reviews/ratings or unsupported shipping claims.
- [ ] Search Console, Merchant Center, Rich Results Test, live mobile rendering, Core Web Vitals, and backlink data are checked after launch.

## Unverified data and limits

- No Search Console or Merchant Center property/live domain was available; indexing, impressions, queries, CTR, errors, and feed acceptance are unknown.
- No CrUX field data or browser performance run was available; no LCP/INP/CLS or competitor speed claims are made.
- No backlink index was available; no DR/DA or authority score is made.
- The app was not built or runtime-crawled. Source confirms React hydration behavior, the unmounted SEO draft, and active Express fallback, but actual deployed response headers/cache/CDN behavior must be checked on staging.
- Daraz and Alibaba public pages/documentation were observed; Amazon’s seller-side guidance was used for content completeness. Competitor server rendering, performance, structured-data output, rankings, and GEO citations were not independently benchmarked.
- “BeyondSEO” was not present in the local skills catalog/filesystem, and the Plugin Management directory returned no matching plugin. This audit follows the requested SEO/AEO/GEO scope using direct source inspection and current authoritative public documentation instead.
- The dirty worktree includes new untracked `server/seo.js`, `server/routes/seo.js`, and `server/seo.test.js` alongside other changes. These files were reviewed but not edited. Git status showed substantial uncommitted work; it was preserved.

## Core reference set

- [Google JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
- [Google ecommerce SEO guide](https://developers.google.com/search/docs/specialty/ecommerce)
- [Google merchant listing structured data](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing)
- [Google Product structured data](https://developers.google.com/search/docs/appearance/structured-data/product)
- [Google product data feeds and structured data](https://developers.google.com/search/docs/specialty/ecommerce/share-your-product-data-with-google)
- [Google Merchant Center product data specification](https://support.google.com/merchants/answer/7052112)
- [Google soft-404 guidance](https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors)
- [OpenAI crawlers](https://developers.openai.com/api/docs/bots)
