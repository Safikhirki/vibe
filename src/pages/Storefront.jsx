import { ADDRESS_PATTERN_HINT, validateAddressPattern, validatePakistanPostalCode } from "../constants/addressPattern";
import { PAKISTAN_CITIES } from "../constants/pakistanCities";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams , useLocation } from "react-router-dom";
import {
  Star,
  Heart,
  Truck,
  ShieldCheck,
  RotateCcw,
  Minus,
  Plus,
  Trash2,
  Tag,
  CheckCircle2,
  PackageCheck,
  ThumbsUp,
  Flag,
  ChevronLeft,
  ChevronRight,
  Check,
  ShoppingBag,
} from "lucide-react";

const SCHEMA_ORG = ["https:", "", "schema.org"].join("/");

export function categorySlug(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function categoryPath(name) {
  const slug = categorySlug(name);
  return slug ? `/category/${slug}` : "/shop";
}

export function productPath(product) {
  const slug = categorySlug(product?.name || "product") || "product";
  return `/product/${slug}-${product.id}`;
}
import { useStore } from "../context/StoreContext";
import { apiFetch, money, PAYMENT_LABELS } from "../api";
import { ProductVisual } from "../components/Layout";
import { Seo } from "../components/Seo";
import { sanitizeHtml } from "../components/RichTextEditor";

export function SectionTitle({ title, sub, link }) {
  return (
    <div className="mb-7 flex items-end justify-between gap-4">
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-3xl font-bold tracking-tight text-vibe sm:text-4xl">{title}</h2>
        {sub && <p className="mt-2 text-sm text-[#777]">{sub}</p>}
      </div>
      {link && (
        <Link
          to="/shop"
          className="shrink-0 whitespace-nowrap rounded-full border border-[#e8e1ee] bg-white px-5 py-2.5 text-xs font-extrabold text-ink transition hover:border-vibe hover:text-vibe"
        >
          See More
        </Link>
      )}
    </div>
  );
}

export function Empty({ icon, title, sub, action = "/shop", label = "EXPLORE PRODUCTS" }) {
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <div className="text-6xl">{icon}</div>
      <h2 className="mt-5 font-display text-3xl font-bold">{title}</h2>
      <p className="mt-3 text-sm text-[#777]">{sub}</p>
      <Link
        to={action}
        className="mt-7 inline-flex rounded-lg bg-vibe px-6 py-4 text-xs font-extrabold text-white transition hover:bg-indigo"
      >
        {label}
      </Link>
    </div>
  );
}

export function ProductCard({ p }) {
  const { add, wishlist, toggleWish } = useStore();
  const soldOut = p.stock <= 0;
  const lowStock = p.stock > 0 && p.stock <= 5;

  return (
    <article className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#eee8f3] bg-white transition hover:shadow-md">
      <div className={`relative grid aspect-square w-full place-items-center overflow-hidden pb-5 ${p.color}`}>
        <Link to={productPath(p)} className="grid h-full w-full place-items-center p-4">
          <ProductVisual
            product={p}
            sizeClass="text-[64px] leading-none sm:text-[78px] lg:text-[86px]"
            imgClass="h-[72%] w-[72%] max-h-44 max-w-44 object-contain"
          />
        </Link>

        {p.tag && (
          <span className="absolute left-3 top-3 rounded-full bg-lime px-2.5 py-1 text-[9px] font-extrabold text-ink">
            {p.tag}
          </span>
        )}

        {soldOut ? (
          <span className="absolute bottom-7 left-3 rounded-full bg-ink/85 px-2.5 py-1 text-[9px] font-extrabold text-white">
            SOLD OUT
          </span>
        ) : (
          lowStock && (
            <span className="absolute bottom-7 left-3 rounded-full bg-amber-500 px-2.5 py-1 text-[9px] font-extrabold text-white">
              ONLY {p.stock} LEFT
            </span>
          )
        )}

        <button
          onClick={() => toggleWish(p.id)}
          aria-label="Toggle wishlist"
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm transition hover:brightness-95 sm:h-9 sm:w-9"
        >
          {wishlist.includes(p.id) ? (
            <Heart size={16} fill="#8A2BE2" color="#8A2BE2" />
          ) : (
            <Heart size={16} />
          )}
        </button>
      </div>

      <div className="relative z-10 -mt-5 flex flex-1 flex-col rounded-t-[22px] bg-white p-3 pt-3.5 sm:p-4">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] text-amber-600">
          <Star size={11} fill="currentColor" /> {p.rating}
          <span className="truncate text-[#999]">
            · {p.reviews_count ? `${p.reviews_count} review${p.reviews_count > 1 ? "s" : ""}` : "VIBE favourite"}
          </span>
        </div>

        <Link
          to={productPath(p)}
          className="line-clamp-2 text-xs font-bold leading-snug transition hover:text-vibe sm:text-sm"
        >
          {p.name}
        </Link>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <b className="text-xs sm:text-sm">{money(p.price)}</b>
          {p.was > p.price && (
            <span className="text-[11px] text-[#aaa] line-through">{money(p.was)}</span>
          )}
        </div>

        <button
          onClick={() => add(p)}
          disabled={soldOut}
          className="mt-auto pt-3"
        >
          <span
            className={`block w-full rounded-lg py-2.5 text-[10px] font-extrabold tracking-wide transition sm:py-3 ${
              soldOut
                ? "cursor-not-allowed bg-[#eee8f3] text-[#8c8495]"
                : "bg-ink text-white hover:bg-vibe"
            }`}
          >
            {soldOut ? "OUT OF STOCK" : "ADD TO BAG"}
          </span>
        </button>
      </div>
    </article>
  );
}

function ScrollRail({ children, innerClassName, fadeFrom = "from-white", mobileOnly = false, scrollRef }) {
  const localRef = useRef(null);
  const elRef = scrollRef || localRef;
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const update = () => {
      setCanScrollLeft(el.scrollLeft > 4);
      setCanScrollRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [elRef, children]);

  const scrollPrev = () => {
    const el = elRef.current;
    if (!el) return;
    el.scrollBy({ left: -Math.max(260, Math.round(el.clientWidth * 0.72)), behavior: "smooth" });
  };

  const scrollNext = () => {
    const el = elRef.current;
    if (!el) return;
    el.scrollBy({ left: Math.max(260, Math.round(el.clientWidth * 0.72)), behavior: "smooth" });
  };

  return (
    <div className="relative">
      <div ref={elRef} className={innerClassName}>
        {children}
      </div>
      {canScrollLeft && (
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 z-10 flex w-16 items-center justify-start bg-gradient-to-r ${fadeFrom} to-transparent pl-0.5 sm:w-20 ${
            mobileOnly ? "sm:hidden" : ""
          }`}
        >
          <button
            type="button"
            onClick={scrollPrev}
            aria-label="Scroll left"
            className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-transparent text-ink transition hover:text-vibe active:scale-95"
          >
            <ChevronLeft size={20} strokeWidth={2.4} />
          </button>
        </div>
      )}
      {canScrollRight && (
        <div
          className={`pointer-events-none absolute inset-y-0 right-0 z-10 flex w-16 items-center justify-end bg-gradient-to-l ${fadeFrom} to-transparent pr-0.5 sm:w-20 ${
            mobileOnly ? "sm:hidden" : ""
          }`}
        >
          <button
            type="button"
            onClick={scrollNext}
            aria-label="Scroll right"
            className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-transparent text-ink transition hover:text-vibe active:scale-95"
          >
            <ChevronRight size={20} strokeWidth={2.4} />
          </button>
        </div>
      )}
    </div>
  );
}

export function Home() {
  const { products, buckets, addBucket } = useStore();
  const [heroIndex, setHeroIndex] = useState(0);
  const [avatarGroupIdx, setAvatarGroupIdx] = useState(0);
  const [recVisible, setRecVisible] = useState(4);
  const catBarRef = useRef(null);
  const saleRowRef = useRef(null);

  const vibeAvatarGroups = [
    [
      { init: "AK", cls: "bg-[#E9E4FF] text-indigo" },
      { init: "SR", cls: "bg-lime text-ink" },
      { init: "ZH", cls: "bg-[#FCE8F4] text-vibe" },
    ],
    [
      { init: "MR", cls: "bg-[#DDF7E8] text-emerald-800" },
      { init: "FA", cls: "bg-[#FFE8C8] text-amber-800" },
      { init: "HM", cls: "bg-lime text-ink" },
    ],
    [
      { init: "US", cls: "bg-[#E3F2FF] text-sky-800" },
      { init: "NA", cls: "bg-[#FCE8F4] text-vibe" },
      { init: "KB", cls: "bg-[#E9E4FF] text-indigo" },
    ],
    [
      { init: "SA", cls: "bg-lime text-ink" },
      { init: "TH", cls: "bg-[#FFE8C8] text-amber-800" },
      { init: "AY", cls: "bg-[#DDF7E8] text-emerald-800" },
    ],
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setAvatarGroupIdx((i) => (i + 1) % vibeAvatarGroups.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [vibeAvatarGroups.length]);

  const scrollCategories = (dir) => {
    catBarRef.current?.scrollBy({ left: dir * 280, behavior: "smooth" });
  };

  const heroPool = products.length ? products.slice(0, 3) : [];
  const heroPausedRef = useRef(false);
  const heroDragStartXRef = useRef(null);
  const heroWheelLockRef = useRef(0);

  const goHeroSlide = (step) => {
    if (heroPool.length <= 1) return;
    setHeroIndex((i) => (i + step + heroPool.length) % heroPool.length);
  };

  useEffect(() => {
    if (heroPool.length <= 1) return;
    const timer = setInterval(() => {
      if (!heroPausedRef.current) {
        setHeroIndex((i) => (i + 1) % heroPool.length);
      }
    }, 3800);
    return () => clearInterval(timer);
  }, [heroPool.length]);

  const handleHeroPointerDown = (e) => {
    heroPausedRef.current = true;
    heroDragStartXRef.current = e.clientX;
  };

  const handleHeroPointerUp = (e) => {
    const startX = heroDragStartXRef.current;
    heroDragStartXRef.current = null;
    heroPausedRef.current = false;
    if (startX == null) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 35) {
      goHeroSlide(dx < 0 ? 1 : -1);
    }
  };

  const handleHeroWheel = (e) => {
    if (heroPool.length <= 1) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 20) {
      const now = Date.now();
      if (now - heroWheelLockRef.current < 450) return;
      heroWheelLockRef.current = now;
      goHeroSlide(e.deltaX > 0 ? 1 : -1);
    }
  };

  const featured = heroPool[heroIndex % (heroPool.length || 1)] || null;
  const featuredPct =
    featured && featured.was > featured.price
      ? Math.round((1 - featured.price / featured.was) * 100)
      : 0;

  const [promoIndex, setPromoIndex] = useState(0);
  const promoPausedRef = useRef(false);
  const promoPool = products.filter((p) => !featured || p.id !== featured.id);
  const promoProduct = promoPool.length
    ? promoPool[promoIndex % promoPool.length]
    : featured;
  const promoPct =
    promoProduct && promoProduct.was > promoProduct.price
      ? Math.round((1 - promoProduct.price / promoProduct.was) * 100)
      : 0;

  useEffect(() => {
    if (promoPool.length <= 1) return;
    const timer = setInterval(() => {
      if (!promoPausedRef.current) {
        setPromoIndex((i) => (i + 1) % promoPool.length);
      }
    }, 3200);
    return () => clearInterval(timer);
  }, [promoPool.length]);

  const discounted = products
    .filter((p) => Number(p.was) > Number(p.price))
    .sort((a, b) => (1 - a.price / a.was) - (1 - b.price / b.was));
  const onSaleProducts = (discounted.length ? discounted : products).slice(0, 8);

  const trendingProducts = [...products]
    .sort((a, b) => (Number(b.featured || 0) - Number(a.featured || 0)) || (Number(b.rating || 0) - Number(a.rating || 0)))
    .slice(0, 4);

  const trendingIds = new Set(trendingProducts.map((x) => x.id));
  const recommendedPool = products.filter((x) => !trendingIds.has(x.id));
  const recommendedAll = [...recommendedPool, ...trendingProducts];
  const visibleRecommended = recommendedAll.slice(0, recVisible);

  // Dynamically rank categories by actual product count so most-used categories appear first
  const categoryCounts = new Map();
  const categorySamples = new Map();
  for (const prod of products) {
    const cat = String(prod.category || "").trim();
    if (!cat) continue;
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    if (!categorySamples.has(cat)) categorySamples.set(cat, prod);
  }

  const defaultCategoryMeta = {
    Kitchen: {
      title: "Kitchen & Dining",
      sub: "Smart tools & everyday upgrades for your kitchen",
      emoji: "🍳",
      bg: "bg-[#F3EFD9]",
    },
    "Home Decor": {
      title: "Home Decor",
      sub: "Warm accents and modern pieces for your space",
      emoji: "🪴",
      bg: "bg-[#EFF5D5]",
    },
    "Everyday Essentials": {
      title: "Everyday Essentials",
      sub: "Useful daily utilities that keep life sorted",
      emoji: "🗂️",
      bg: "bg-[#E9E4FF]",
    },
    Accessories: {
      title: "Accessories",
      sub: "Compact finds built to carry your vibe",
      emoji: "🎧",
      bg: "bg-[#FCE8F4]",
    },
  };

  const fallbackCategories = [
    "Kitchen",
    "Home Utilities",
    "Kitchen Utilities",
    "Home Decor",
    "Everyday Essentials",
    "Accessories",
    "Lighting",
    "Storage & Organizers",
    "Beauty & Care",
    "Tech Gadgets",
    "Travel",
    "Gift Ideas",
  ];
  const allCategories = [
    ...new Set([
      ...[...categoryCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name),
      ...fallbackCategories,
    ]),
  ];

  // Top most-used categories for the square scrollable visual cards
  const topCategories = allCategories.slice(0, 8).map((cat, idx) => {
    const meta = defaultCategoryMeta[cat] || {
      title: cat,
      sub: `Explore our top picks in ${cat}`,
      emoji: "✨",
      bg: ["bg-[#F3EFD9]", "bg-[#EFF5D5]", "bg-[#E9E4FF]", "bg-[#FCE8F4]"][idx % 4],
    };
    const sample = categorySamples.get(cat);
    const count = categoryCounts.get(cat) || 0;
    return { cat, ...meta, sample, count };
  });

  const homeOrigin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <main>
      <Seo
        title="Vibe It — Everyday Things. Extraordinary Vibes. | Online Shopping Pakistan"
        description="Shop curated everyday essentials, tech gadgets, desk & travel organizers, home decor, and gift ideas across Pakistan with fast Cash on Delivery."
        canonical={homeOrigin ? `${homeOrigin}/` : "/"}
        jsonLd={{
          "@context": SCHEMA_ORG,
          "@graph": [
            {
              "@type": "Organization",
              "@id": `${homeOrigin}/#organization`,
              name: "Vibe It",
              url: homeOrigin || "/",
              logo: `${homeOrigin}/brand/logo-gradient-square.png`,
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
              "@id": `${homeOrigin}/#website`,
              name: "Vibe It",
              url: homeOrigin || "/",
              publisher: { "@id": `${homeOrigin}/#organization` },
            },
          ],
        }}
      />
      {/* Full-bleed Modern Hero (transparent floating header overlays top) */}
      <section className="hero-canvas relative flex min-h-[88vh] w-full flex-col justify-between overflow-hidden rounded-b-[28px] px-5 pb-8 pt-24 text-white sm:px-8 sm:pb-10 lg:min-h-[86vh] lg:px-10">
        <div className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-1/4 h-80 w-80 rounded-full bg-lime/10 blur-3xl" />

        {/* Responsive Main Hero Content: stacked on mobile/tablet, side-by-side on desktop — ZERO overlap */}
        <div className="relative z-10 mx-auto my-auto grid w-full max-w-[1320px] flex-1 items-center gap-8 py-6 md:gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:py-8">
          {/* Text Side */}
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="mb-5 inline-flex items-center gap-1 rounded-full bg-white/10 px-3.5 py-1.5 backdrop-blur-sm">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} size={13} fill="#FFD60A" color="#FFD60A" />
              ))}
            </div>

            <h1
              className="font-display font-extrabold leading-[1.0] tracking-[-2px] text-white"
              style={{ fontSize: "clamp(2.75rem, 6.2vw, 5.5rem)" }}
            >
              Everyday
              <br />
              <span className="text-lime">Upgraded</span>
              <br />
              Vibes
            </h1>

            <p className="mt-5 max-w-md text-sm leading-6 text-purple-100/90 sm:text-base sm:leading-7">
              Curated finds for your home, kitchen, and daily routines — delivered across Pakistan.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <Link
                to="/shop"
                className="rounded-full bg-lime px-6 py-3.5 text-xs font-extrabold text-ink transition hover:brightness-95"
              >
                Explore the Drop
              </Link>
              {featured && (
                <Link
                  to={productPath(featured)}
                  className="relative rounded-full border border-white/25 bg-white/10 px-6 py-3.5 text-xs font-extrabold text-white backdrop-blur transition hover:bg-white hover:text-ink"
                >
                  {(featuredPct > 0 || featured.tag) && (
                    <span className="absolute -left-2.5 -top-2 -rotate-12 rounded-md bg-lime px-1.5 py-0.5 text-[9px] font-extrabold text-ink shadow">
                      {featuredPct > 0 ? `-${featuredPct}%` : featured.tag}
                    </span>
                  )}
                  Buy Now
                </Link>
              )}
            </div>
          </div>

          {/* Image / Visual Side (Auto-sliding + Drag/Swipe/Scroll gestures) */}
          <div
            onMouseEnter={() => {
              heroPausedRef.current = true;
            }}
            onMouseLeave={() => {
              heroPausedRef.current = false;
              heroDragStartXRef.current = null;
            }}
            onPointerDown={handleHeroPointerDown}
            onPointerUp={handleHeroPointerUp}
            onPointerCancel={() => {
              heroDragStartXRef.current = null;
              heroPausedRef.current = false;
            }}
            onWheel={handleHeroWheel}
            className="relative mx-auto flex h-[240px] w-full max-w-[300px] cursor-grab select-none touch-pan-y items-center justify-center active:cursor-grabbing sm:h-[320px] sm:max-w-[380px] lg:h-[400px] lg:max-w-[440px]"
          >
            <div className="hero-orb pointer-events-none h-[210px] w-[210px] rounded-full opacity-95 sm:h-[280px] sm:w-[280px] lg:h-[340px] lg:w-[340px]" />
            {featured?.image_url ? (
              <img
                key={featured.id ?? heroIndex}
                src={featured.image_url}
                alt={featured.name}
                draggable={false}
                className="product-shadow pointer-events-none absolute h-44 w-44 animate-[fadeIn_.35s_ease-out] object-contain transition duration-500 sm:h-60 sm:w-60 lg:h-72 lg:w-72"
              />
            ) : (
              <span
                key={featured?.id ?? heroIndex}
                className="product-shadow pointer-events-none absolute -rotate-6 animate-[fadeIn_.35s_ease-out] text-[96px] leading-none transition duration-500 sm:text-[132px] lg:text-[164px]"
              >
                {featured?.emoji || "💡"}
              </span>
            )}
          </div>
          {/* Mobile vertical indicator dots on right side */}
          <div className="absolute right-0 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2 sm:hidden">
            {(heroPool.length ? heroPool : [0, 1]).map((item, idx) => (
              <button
                key={item?.id ?? idx}
                type="button"
                aria-label={`Show featured item ${idx + 1}`}
                onClick={() => setHeroIndex(idx)}
                className={`w-2 rounded-full transition-all duration-300 ${
                  idx === heroIndex % (heroPool.length || 1)
                    ? "h-6 bg-white"
                    : "h-2 bg-white/40 hover:bg-white/70"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Bottom Balanced Bar: Social Proof (Left) · Dots (Center) · Quick-Buy Featured Card (Right) */}
        <div className="relative z-10 mx-auto grid w-full max-w-[1320px] items-end gap-5 pt-4 sm:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <p className="text-[11px] font-semibold leading-snug text-purple-100/90 sm:text-xs">
              Trusted by the <span className="font-extrabold text-lime">VIBE tribe</span> across Pakistan
            </p>
            <div className="inline-flex items-center gap-2 rounded-full bg-white p-1.5 pr-3 shadow-lg">
              <div className="flex items-center -space-x-2.5">
                {vibeAvatarGroups[avatarGroupIdx].map((av, idx) => (
                  <span
                    key={`${avatarGroupIdx}-${av.init}`}
                    style={{
                      animation: `${
                        avatarGroupIdx % 2 === 0 ? "vibeAvatarPop" : "vibeAvatarFlip"
                      } 520ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 85}ms both`,
                    }}
                    className={`grid h-8 w-8 place-items-center rounded-full border-2 border-white text-[10px] font-extrabold shadow-sm transition-transform hover:z-10 hover:scale-110 sm:h-9 sm:w-9 sm:text-[11px] ${av.cls}`}
                  >
                    {av.init}
                  </span>
                ))}
              </div>
              <span className="text-[10px] font-extrabold text-ink sm:text-[11px]">
                4.9<span className="ml-0.5 text-amber-500">★</span>
              </span>
            </div>
          </div>

          <div className="order-first hidden justify-center gap-2 sm:order-none sm:flex sm:pb-2">
            {(heroPool.length ? heroPool : [0, 1]).map((item, idx) => (
              <button
                key={item?.id ?? idx}
                type="button"
                aria-label={`Show featured item ${idx + 1}`}
                onClick={() => setHeroIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === heroIndex % (heroPool.length || 1)
                    ? "w-6 bg-white"
                    : "w-2 bg-white/40 hover:bg-white/70"
                }`}
              />
            ))}
          </div>

          <div
            onMouseEnter={() => {
              promoPausedRef.current = true;
            }}
            onMouseLeave={() => {
              promoPausedRef.current = false;
            }}
            className="flex flex-col items-center gap-2.5 sm:items-end"
          >
            {promoProduct ? (
              <div
                key={promoProduct.id ?? promoIndex}
                className="flex animate-[fadeIn_.4s_ease-out] flex-col items-center gap-2.5 sm:items-end"
              >
                <div className="flex items-center gap-3">
                  <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/15 p-1 backdrop-blur">
                    {promoProduct.image_url ? (
                      <img
                        src={promoProduct.image_url}
                        alt={promoProduct.name}
                        className="h-10 w-10 object-contain"
                      />
                    ) : (
                      <span className="text-2xl">{promoProduct.emoji}</span>
                    )}
                    {(promoPct > 0 || promoProduct.tag) && (
                      <span className="absolute -left-2.5 -top-2 -rotate-12 rounded-md bg-lime px-1.5 py-0.5 text-[9px] font-extrabold text-ink shadow">
                        {promoPct > 0 ? `-${promoPct}%` : promoProduct.tag}
                      </span>
                    )}
                  </div>
                  <div className="text-left">
                    <b className="block max-w-[170px] truncate text-xs font-extrabold text-white sm:text-sm">
                      {promoProduct.name}
                    </b>
                    <span className="text-[11px] text-purple-100/80">{promoProduct.category}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-full bg-white p-1.5 pl-4 text-ink shadow-[0_12px_30px_rgba(10,10,10,0.22)]">
                  <div className="leading-tight">
                    <b className="block text-sm font-extrabold">{money(promoProduct.price)}</b>
                    {promoProduct.was > promoProduct.price && (
                      <span className="block text-[10px] text-[#888] line-through">
                        {money(promoProduct.was)}
                      </span>
                    )}
                  </div>
                  <Link
                    to={productPath(promoProduct)}
                    className="rounded-full bg-lime px-5 py-2.5 text-xs font-extrabold text-ink transition hover:brightness-95"
                  >
                    Shop Now
                  </Link>
                </div>
              </div>
            ) : (
              <Link
                to="/shop"
                className="rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-ink shadow-lg transition hover:bg-lime"
              >
                Shop All Products
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Scrollable Category Pill Bar right below hero (replaces header category buttons) */}
      <div className="relative border-b border-[#eee8f3] bg-white">
        <div className="relative mx-auto max-w-[1320px] px-3 py-3 sm:px-6">
          <div className="pointer-events-none absolute inset-y-0 left-3 z-10 hidden w-16 items-center justify-start bg-gradient-to-r from-white via-white/80 to-transparent sm:left-6 sm:flex sm:w-20">
            <button
              type="button"
              onClick={() => scrollCategories(-1)}
              aria-label="Scroll categories left"
              className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-transparent text-ink transition hover:text-vibe active:scale-95"
            >
              <ChevronLeft size={20} strokeWidth={2.4} />
            </button>
          </div>

          <div
            ref={catBarRef}
            className="no-scrollbar flex min-w-0 snap-x items-center gap-2 overflow-x-auto scroll-smooth px-0 py-0.5 sm:px-10"
          >
            <Link
              to="/shop"
              className="shrink-0 snap-start whitespace-nowrap rounded-full bg-ink px-4 py-2 text-xs font-extrabold text-white transition hover:bg-vibe"
            >
              All Products
            </Link>
            {allCategories.map((cat) => {
              const count = categoryCounts.get(cat);
              return (
                <Link
                  key={cat}
                  to={categoryPath(cat)}
                  className="shrink-0 snap-start whitespace-nowrap rounded-full border border-[#e8e1ee] bg-white px-4 py-2 text-xs font-bold text-ink transition hover:border-vibe hover:text-vibe"
                >
                  {cat}
                  {count ? <span className="ml-1.5 text-[10px] text-[#8c8495]">({count})</span> : null}
                </Link>
              );
            })}
          </div>

          <div className="pointer-events-none absolute inset-y-0 right-3 z-10 hidden w-16 items-center justify-end bg-gradient-to-l from-white via-white/80 to-transparent sm:right-6 sm:flex sm:w-20">
            <button
              type="button"
              onClick={() => scrollCategories(1)}
              aria-label="Scroll categories right"
              className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-transparent text-ink transition hover:text-vibe active:scale-95"
            >
              <ChevronRight size={20} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>

      {/* 1. On Sale Products — Horizontally Scrollable + See More */}
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-14">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-3xl font-bold tracking-tight text-vibe sm:text-4xl">
              On sale now
            </h2>
            <p className="mt-1.5 text-sm text-[#777]">Limited-time drops at discounted prices.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/shop"
              className="shrink-0 whitespace-nowrap rounded-full border border-[#e8e1ee] bg-white px-5 py-2.5 text-xs font-extrabold text-ink transition hover:border-vibe hover:text-vibe"
            >
              See More
            </Link>
          </div>
        </div>

        <ScrollRail
          scrollRef={saleRowRef}
          fadeFrom="from-white"
          innerClassName="no-scrollbar flex snap-x gap-3 overflow-x-auto scroll-smooth pb-2 pr-8 sm:gap-4"
        >
          {onSaleProducts.map((p) => (
            <div key={p.id} className="w-[46vw] min-w-[164px] max-w-[260px] shrink-0 snap-start sm:w-[220px] lg:w-[250px]">
              <ProductCard p={p} />
            </div>
          ))}
        </ScrollRail>
      </section>

      {/* 2. Trending Vibes — Horizontally Scrollable on Mobile, Grid on Desktop */}
      <section className="bg-[#fbf9fd] py-14 sm:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
          <SectionTitle
            title="Trending vibes"
            sub="Good finds everyone is loving right now."
            link
          />
          <ScrollRail
            fadeFrom="from-[#fbf9fd]"
            mobileOnly
            innerClassName="no-scrollbar flex snap-x gap-3 overflow-x-auto scroll-smooth pb-2 pr-8 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 sm:pr-0 md:grid-cols-4 lg:gap-5"
          >
            {trendingProducts.map((p) => (
              <div key={p.id} className="w-[46vw] min-w-[164px] max-w-[250px] shrink-0 snap-start sm:w-auto sm:max-w-none">
                <ProductCard p={p} />
              </div>
            ))}
          </ScrollRail>
        </div>
      </section>

      {/* 3. Shop by Your Vibe — Top / Most-Used Categories Showcase */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 sm:py-16">
        <SectionTitle
          title="Shop by your vibe"
          sub="Our most-used categories, front and center."
          link
        />
        <ScrollRail
          fadeFrom="from-white"
          innerClassName="no-scrollbar flex snap-x gap-4 overflow-x-auto scroll-smooth pb-2 pr-8"
        >
          {topCategories.map(({ cat, title, sub, emoji, bg, sample, count }) => (
            <Link
              to={categoryPath(cat)}
              key={cat}
              className={`group ${bg} flex aspect-square w-[220px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl p-5 transition hover:shadow-md sm:w-[250px] sm:p-6 lg:w-[270px]`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <b className="line-clamp-2 font-display text-lg font-extrabold leading-tight tracking-tight sm:text-xl">
                    {title}
                  </b>
                  {count > 0 && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-extrabold text-ink">
                      {count} items
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#5c5663]">{sub}</p>
              </div>
              <div className="mt-2 flex items-end justify-between gap-2">
                <span className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-[10px] font-extrabold text-white transition group-hover:bg-vibe">
                  Explore
                </span>
                {sample?.image_url ? (
                  <img
                    src={sample.image_url}
                    alt={title}
                    className="product-shadow h-20 w-20 object-contain transition duration-300 group-hover:scale-105 sm:h-24 sm:w-24"
                  />
                ) : (
                  <span className="product-shadow text-5xl leading-none transition duration-300 group-hover:scale-105 sm:text-6xl">
                    {sample?.emoji || emoji}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </ScrollRail>
      </section>

      {/* 3.5 Value Buckets — Bundle Packages with Discount & Reduced Delivery */}
      {buckets.length > 0 && (
        <section className="mx-auto max-w-[1320px] px-4 pb-14 sm:px-6 sm:pb-16">
          <SectionTitle
            title="Value Buckets"
            sub="Curated multi-item packages at special bundle prices with lower or free delivery."
          />
          <ScrollRail
            fadeFrom="from-white"
            innerClassName="no-scrollbar flex snap-x gap-4 overflow-x-auto scroll-smooth pb-2 pr-8 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:pb-0 md:pr-0 lg:grid-cols-3"
          >
            {buckets.map((b) => {
              const outOfStock = (b.items || []).some(
                (it) => !it.active || Number(it.stock) < Number(it.quantity)
              );
              const itemsPreview = (b.items || []).slice(0, 4);
              const extraCount = Math.max(0, (b.items || []).length - 4);
              return (
                <article
                  key={b.id}
                  className="flex w-[84vw] min-w-[280px] max-w-[380px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-[#eee8f3] bg-white shadow-xs transition hover:shadow-md md:w-auto md:max-w-none"
                >
                  <div className={`relative p-5 ${b.color || "bg-[#F1E7FF]"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-lime px-2.5 py-1 text-[9px] font-extrabold uppercase text-ink">
                        {b.badge_tag || "BUNDLE DEAL"}
                      </span>
                      {b.savings_pct > 0 && (
                        <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold text-vibe shadow-2xs">
                          SAVE {b.savings_pct}%
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {itemsPreview.map((it) => (
                        <div
                          key={it.id || it.product_id}
                          className="relative grid aspect-square place-items-center rounded-2xl bg-white/85 p-2 shadow-2xs"
                          title={`${it.name} × ${it.quantity}`}
                        >
                          {it.image_url ? (
                            <img
                              src={it.image_url}
                              alt={it.name}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <span className="text-2xl">{it.emoji || "✨"}</span>
                          )}
                          {it.quantity > 1 && (
                            <span className="absolute -bottom-1 -right-1 rounded-full bg-ink px-1.5 py-0.5 text-[9px] font-extrabold text-lime">
                              ×{it.quantity}
                            </span>
                          )}
                        </div>
                      ))}
                      {extraCount > 0 && (
                        <div className="grid aspect-square place-items-center rounded-2xl bg-ink/85 text-xs font-extrabold text-white">
                          +{extraCount}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-vibe">
                      <span>{b.total_units || (b.items || []).reduce((s, it) => s + Number(it.quantity || 1), 0)} items inside</span>
                      {b.delivery_fee === 0 ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                          FREE DELIVERY
                        </span>
                      ) : b.delivery_fee != null ? (
                        <span className="rounded-full bg-[#f3ebff] px-2 py-0.5 text-vibe">
                          DELIVERY {money(b.delivery_fee)}
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-2 font-display text-lg font-extrabold leading-snug text-ink">
                      {b.name}
                    </h3>
                    {b.description && (
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#68636e]">
                        {b.description}
                      </p>
                    )}

                    <ul className="mt-3 space-y-1 text-[11px] text-[#5c5663]">
                      {(b.items || []).slice(0, 4).map((it) => (
                        <li key={it.id || it.product_id} className="flex justify-between gap-2">
                          <span className="truncate">
                            {it.emoji} {it.name}{it.quantity > 1 ? ` × ${it.quantity}` : ""}
                          </span>
                          <span className="shrink-0 text-[#999] line-through">
                            {money(Number(it.price) * Number(it.quantity || 1))}
                          </span>
                        </li>
                      ))}
                      {(b.items || []).length > 4 && (
                        <li className="font-bold text-vibe">
                          + {(b.items || []).length - 4} more item{(b.items || []).length - 4 === 1 ? "" : "s"}
                        </li>
                      )}
                    </ul>

                    <div className="mt-auto pt-4">
                      <div className="mb-3 flex items-baseline justify-between gap-2 border-t border-[#eee8f3] pt-3">
                        <div className="flex items-baseline gap-2">
                          <b className="font-display text-xl font-extrabold text-vibe">
                            {money(b.bundle_price)}
                          </b>
                          {b.original_total > b.bundle_price && (
                            <span className="text-xs text-[#aaa] line-through">
                              {money(b.original_total)}
                            </span>
                          )}
                        </div>
                        {b.savings > 0 && (
                          <span className="text-[11px] font-extrabold text-emerald-700">
                            Save {money(b.savings)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addBucket(b)}
                        className={`w-full rounded-xl py-3 text-[11px] font-extrabold tracking-wide transition ${
                          outOfStock
                            ? "cursor-not-allowed bg-[#eee8f3] text-[#8c8495]"
                            : "bg-ink text-white hover:bg-vibe"
                        }`}
                      >
                        {outOfStock ? "PARTIALLY OUT OF STOCK" : "ADD BUCKET TO BAG"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </ScrollRail>
        </section>
      )}

      {/* 4. You May Like This Vibe — Products Card Grid + Bottom Center Expandable See More */}
      <section className="bg-[#fbf9fd] py-14 sm:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
          <div className="mb-7">
            <h2 className="font-display text-3xl font-bold tracking-tight text-vibe sm:text-4xl">
              You may like this vibe
            </h2>
            <p className="mt-2 text-sm text-[#777]">More clever upgrades worth making space for.</p>
          </div>

          <div className="relative">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:gap-5">
              {visibleRecommended.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>

            {recVisible < recommendedAll.length && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex h-36 items-end justify-center bg-gradient-to-t from-[#fbf9fd] via-[#fbf9fd]/85 to-transparent pb-4 sm:h-44 sm:pb-6">
                <button
                  type="button"
                  onClick={() => setRecVisible((n) => n + 8)}
                  className="pointer-events-auto rounded-full border border-[#e8e1ee] bg-white px-8 py-3 text-xs font-extrabold text-ink shadow-[0_8px_24px_rgba(10,10,10,0.1)] transition hover:border-vibe hover:text-vibe"
                >
                  See More
                </button>
              </div>
            )}
          </div>

          {recommendedAll.length > 4 && recVisible >= recommendedAll.length && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => setRecVisible(4)}
                className="rounded-full border border-[#e8e1ee] bg-white px-8 py-3 text-xs font-extrabold text-ink transition hover:border-vibe hover:text-vibe"
              >
                Show Less
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6">
        <div className="gradient-vibe flex flex-col items-start justify-between gap-6 rounded-3xl p-8 text-white sm:flex-row sm:items-center sm:p-12">
          <div>
            <p className="text-[10px] font-extrabold tracking-[2px] text-lime">THE VIBE EDIT</p>
            <h2 className="mt-3 font-display text-4xl font-bold">
              Make everyday
              <br />
              feel extra.
            </h2>
            <p className="mt-3 text-sm text-purple-100">
              Curated picks for a smarter, more expressive everyday.
            </p>
          </div>
          <Link
            to="/shop"
            className="rounded-full bg-lime px-6 py-4 text-xs font-extrabold text-ink"
          >
            DISCOVER THE EDIT
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-[1320px] px-4 pb-12 sm:px-6">
        <SectionTitle title="Good energy, built in." />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["✦", "Curated finds", "Useful, fun products worth making space for."],
            ["♡", "Everyday value", "Thoughtful picks for everyday budgets."],
            [<Truck key="truck" size={28} strokeWidth={1.75} />, "Easy shopping", "A simple, smooth shopping experience."],
            ["⌂", "Made for your space", "Little details that make life feel more you."],
          ].map((x) => (
            <div key={x[1]}>
              <span className="inline-flex text-3xl text-vibe">{x[0]}</span>
              <h3 className="mt-3 font-display font-bold">{x[1]}</h3>
              <p className="mt-2 text-sm leading-6 text-[#777]">{x[2]}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export function Shop() {
  const { products } = useStore();
  const { slug: routeCategorySlug } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const urlSearch = (params.get("search") || "").trim();
  const urlSort = params.get("sort") || "featured";
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const PAGE_SIZE = 12;

  const categoryCounts = new Map();
  for (const prod of products) {
    const cat = String(prod.category || "").trim();
    if (!cat) continue;
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
  }
  const fallbackCategories = [
    "Kitchen",
    "Home Utilities",
    "Kitchen Utilities",
    "Home Decor",
    "Everyday Essentials",
    "Accessories",
    "Lighting",
    "Storage & Organizers",
    "Beauty & Care",
    "Tech Gadgets",
    "Travel",
    "Gift Ideas",
  ];
  const allCategories = [
    "All products",
    ...new Set([
      ...[...categoryCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name),
      ...fallbackCategories,
    ]),
  ];

  const matchedSlugCategory = routeCategorySlug
    ? allCategories.find((c) => c !== "All products" && categorySlug(c) === routeCategorySlug.toLowerCase()) ||
      routeCategorySlug
        .split("-")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ")
    : null;
  const selected = matchedSlugCategory || params.get("category") || "All products";

  const selectCategory = (c) => {
    const next = new URLSearchParams(params);
    next.delete("category");
    const qs = next.toString();
    const target = c === "All products" ? "/shop" : categoryPath(c);
    navigate(qs ? `${target}?${qs}` : target);
  };

  const buildUrl = (pageNum) => {
    const q = new URLSearchParams({ page: String(pageNum), limit: String(PAGE_SIZE), sort: urlSort });
    if (selected !== "All products") q.set("category", selected);
    if (urlSearch) q.set("search", urlSearch);
    return `/api/products?${q.toString()}`;
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingProducts(true);
    setPage(1);
    apiFetch(buildUrl(1))
      .then((data) => {
        if (cancelled) return;
        setItems(data.products || []);
        setTotal(data.total || 0);
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setTotal(0);
        }
      })
      .finally(() => !cancelled && setLoadingProducts(false));
    return () => {
      cancelled = true;
    };
  }, [selected, urlSort, urlSearch]);

  const loadMore = async () => {
    const next = page + 1;
    setLoadingMore(true);
    try {
      const data = await apiFetch(buildUrl(next));
      setItems((prev) => [...prev, ...(data.products || [])]);
      setTotal(data.total || 0);
      setPage(next);
    } catch {
      /* keep current list */
    } finally {
      setLoadingMore(false);
    }
  };

  const list = items;
  const shopOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const isCategoryPage = selected !== "All products";
  const shopCanonical = isCategoryPage
    ? `${shopOrigin}${categoryPath(selected)}`
    : `${shopOrigin}/shop`;

  return (
    <>
      <Seo
        title={
          isCategoryPage
            ? `${selected} in Pakistan — Buy Online | Vibe It`
            : "Shop All Products — Vibe It Pakistan"
        }
        description={
          isCategoryPage
            ? `Shop ${selected} online in Pakistan at Vibe It. Quality-checked picks, PKR prices, and fast nationwide Cash on Delivery.`
            : "Browse all curated everyday essentials, tech gadgets, home decor, and travel accessories in Pakistan with Cash on Delivery."
        }
        canonical={shopCanonical}
        jsonLd={{
          "@context": SCHEMA_ORG,
          "@graph": [
            {
              "@type": "CollectionPage",
              name: isCategoryPage ? `${selected} — Vibe It Pakistan` : "Shop All Products — Vibe It",
              url: shopCanonical,
              mainEntity: {
                "@type": "ItemList",
                numberOfItems: list.length,
                itemListElement: list.slice(0, 24).map((p, idx) => ({
                  "@type": "ListItem",
                  position: idx + 1,
                  name: p.name,
                  url: `${shopOrigin}${productPath(p)}`,
                })),
              },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${shopOrigin}/` },
                ...(isCategoryPage
                  ? [
                      { "@type": "ListItem", position: 2, name: "Shop", item: `${shopOrigin}/shop` },
                      { "@type": "ListItem", position: 3, name: selected, item: shopCanonical },
                    ]
                  : [{ "@type": "ListItem", position: 2, name: "Shop", item: shopCanonical }]),
              ],
            },
          ],
        }}
      />
      <main className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-5">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {isCategoryPage ? selected : "Shop All Products"}
          </h1>
          <p className="mt-1 text-sm text-[#6f6778]">
            {isCategoryPage
              ? `Explore curated ${selected} picks across Pakistan with Cash on Delivery and a 2-day (48-hour) return window.`
              : "Curated everyday essentials, tech gadgets, home decor & gift ideas delivered nationwide in PKR."}
          </p>
        </div>
        <div className="mb-6 w-full">
          <ScrollRail
            fadeFrom="from-white"
            innerClassName="no-scrollbar flex snap-x items-center gap-2 overflow-x-auto scroll-smooth py-0.5 pr-12"
          >
            {allCategories.map((c) => {
              const count = c === "All products" ? 0 : categoryCounts.get(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => selectCategory(c)}
                  className={`shrink-0 snap-start whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold transition ${
                    selected === c
                      ? "border-vibe bg-vibe text-white"
                      : "border-[#e8e1ee] bg-white hover:border-vibe"
                  }`}
                >
                  {c}
                  {count ? (
                    <span className={`ml-1.5 text-[10px] ${selected === c ? "text-white/80" : "text-[#8c8495]"}`}>
                      ({count})
                    </span>
                  ) : null}
                </button>
              );
            })}
          </ScrollRail>
        </div>

        <p className="mb-5 text-xs text-[#777]">{total} products</p>

        {loadingProducts ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-[#eee8f3]" />
            ))}
          </div>
        ) : list.length ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
              {list.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
            {list.length < total && (
              <div className="mt-10 text-center">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="rounded-full border border-vibe px-8 py-3 text-xs font-extrabold text-vibe transition hover:bg-vibe hover:text-white disabled:opacity-50"
                >
                  {loadingMore ? "LOADING..." : `LOAD MORE (${total - list.length} left)`}
                </button>
              </div>
            )}
          </>
        ) : (
          <Empty
            icon="🔎"
            title="No products found"
            sub="Try another search keyword or reset your category filter."
            action="/shop"
            label="VIEW ALL PRODUCTS"
          />
        )}
      </main>
    </>
  );
}

export function ProductDetail() {
  const { slugAndId } = useParams();
  const navigate = useNavigate();
  const id = String(slugAndId || "").replace(/^.*-/, "");
  const { products, add, toggleWish, wishlist, user, refreshProducts, notify } = useStore();
  const [detail, setDetail] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  const [reviewForm, setReviewForm] = useState({ rating: 5, title: "", comment: "" });
  const [reviewSort, setReviewSort] = useState("newest");
  const [reviewFilterStar, setReviewFilterStar] = useState(0);
  const [eligibility, setEligibility] = useState(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [highlightedQuestionId, setHighlightedQuestionId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [qForm, setQForm] = useState({ asker_name: "", question: "" });
  const [submittingQuestion, setSubmittingQuestion] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const match = String(location.hash || "").match(/^#question-(\d+)$/);
    if (!match || !questions.length) return;
    const qid = match[1];
    const el = document.getElementById(`question-${qid}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedQuestionId(qid);
      const t = setTimeout(() => setHighlightedQuestionId(null), 3500);
      return () => clearTimeout(t);
    }
  }, [location.hash, questions]);
  const [notifyEmail, setNotifyEmail] = useState("");
  const [notifySaving, setNotifySaving] = useState(false);
  const [notifyDone, setNotifyDone] = useState("");

  useEffect(() => {
    setNotifyDone("");
    setNotifyEmail(user?.email || "");
  }, [id, user?.email]);

  const handleBackInStockSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = notifyEmail.trim();
    if (!cleanEmail) {
      notify("Please enter your email address.", "error");
      return;
    }
    setNotifySaving(true);
    try {
      const res = await apiFetch(`/api/products/${id}/back-in-stock`, {
        method: "POST",
        body: { email: cleanEmail },
      });
      setNotifyDone(res.message || "We'll email you when this item is back in stock!");
      notify("Back-in-stock alert saved!", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setNotifySaving(false);
    }
  };

  useEffect(() => {
    setQty(1);
    setLoading(true);
    apiFetch(`/api/products/${id}`)
      .then((data) => {
        setDetail(data.product);
        setReviews(data.reviews || []);
      })
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
    apiFetch(`/api/products/${id}/questions`)
      .then((data) => setQuestions(data.questions || []))
      .catch(() => setQuestions([]));
  }, [id]);

  const handleQuestionSubmit = async (e) => {
    e.preventDefault();
    const askerName = (user?.name || qForm.asker_name || "").trim();
    const questionText = qForm.question.trim();
    if (!user && askerName.length < 2) {
      notify("Please enter your name.", "error");
      return;
    }
    if (questionText.length < 5) {
      notify("Question must be at least 5 characters.", "error");
      return;
    }
    setSubmittingQuestion(true);
    try {
      const data = await apiFetch(`/api/products/${id}/questions`, {
        method: "POST",
        body: { asker_name: askerName, question: questionText },
      });
      if (data.question) {
        setQuestions((prev) => [data.question, ...prev]);
      }
      setQForm({ asker_name: "", question: "" });
      notify("Question posted! Our team will reply shortly.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmittingQuestion(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setEligibility(null);
      return;
    }
    apiFetch(`/api/products/${id}/review-eligibility`)
      .then(setEligibility)
      .catch(() => setEligibility(null));
  }, [id, user]);

  const p = detail || products.find((x) => x.id === Number(id));

  if (loading && !p) {
    return (
      <main className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2">
          <div className="h-[420px] animate-pulse rounded-3xl bg-[#eee8f3]" />
          <div className="space-y-4">
            <div className="h-6 w-28 animate-pulse rounded bg-[#eee8f3]" />
            <div className="h-12 w-3/4 animate-pulse rounded bg-[#eee8f3]" />
            <div className="h-24 w-full animate-pulse rounded bg-[#eee8f3]" />
          </div>
        </div>
      </main>
    );
  }

  if (!p) {
    return <Empty icon="🧭" title="Product not found" sub="This product may have moved." />;
  }

  const soldOut = p.stock <= 0;
  const savePct = p.was > p.price ? Math.round((1 - p.price / p.was) * 100) : 0;

  const submitReview = async (e) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const data = await apiFetch(`/api/products/${p.id}/reviews`, {
        method: "POST",
        body: reviewForm,
      });
      setDetail(data.product);
      setReviews(data.reviews || []);
      setReviewForm({ rating: 5, title: "", comment: "" });
      setEligibility({ can_review: false, already_reviewed: true, purchased: true });
      refreshProducts();
      notify(
        data.pending
          ? "Thanks! Your review will appear after moderation."
          : "Thanks for sharing your review!",
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleVoteReview = async (reviewId) => {
    if (!user) return notify("Please sign in to mark reviews as helpful.", "error");
    try {
      const data = await apiFetch(`/api/reviews/${reviewId}/vote`, {
        method: "POST",
        body: { vote: 1 },
      });
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, helpful_count: data.helpful_count, user_vote: data.user_vote }
            : r
        )
      );
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleReportReview = async (reviewId) => {
    if (!user) return notify("Please sign in to report a review.", "error");
    const reason = window.prompt("Why are you reporting this review? (e.g. spam, fake, offensive)");
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiFetch(`/api/reviews/${reviewId}/report`, {
        method: "POST",
        body: { reason: reason.trim() },
      });
      notify("Report submitted for moderation.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const ratingCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of reviews) {
    const k = Math.min(5, Math.max(1, Math.round(Number(r.rating || 0))));
    ratingCounts[k] += 1;
  }
  const displayedReviews = reviews
    .filter((r) => reviewFilterStar === 0 || Number(r.rating) === reviewFilterStar)
    .slice()
    .sort((a, b) => {
      if (reviewSort === "helpful") return (b.helpful_count || 0) - (a.helpful_count || 0);
      if (reviewSort === "highest") return b.rating - a.rating;
      if (reviewSort === "lowest") return a.rating - b.rating;
      return String(b.created_at || "").localeCompare(String(a.created_at || ""));
    });

  const canonicalUrl =
    typeof window !== "undefined" ? `${window.location.origin}${productPath(p)}` : productPath(p);

  return (
    <>
      <Seo
        title={p.meta_title || `${p.name} — Vibe It`}
        description={
          p.meta_description ||
          String(p.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 320) ||
          `${p.name} at Vibe It`
        }
        keywords={p.meta_keywords || `${p.name}, ${p.category}, Vibe It, Pakistan`}
        canonical={canonicalUrl}
        image={p.image_url}
        type="product"
        jsonLd={{
          "@context": SCHEMA_ORG,
          "@graph": [
            {
              "@type": "Product",
              "@id": `${canonicalUrl}#product`,
              name: p.name,
              description:
                p.meta_description ||
                String(p.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 320),
              url: canonicalUrl,
              image: (Array.isArray(p.images) && p.images.length
                ? p.images.map((img) => img?.url).filter(Boolean)
                : p.image_url
                ? [p.image_url]
                : []
              ).map((u) =>
                /^https?:\/\//i.test(u) || typeof window === "undefined"
                  ? u
                  : `${window.location.origin}${u.startsWith("/") ? "" : "/"}${u}`
              ),
              sku: p.sku,
              category: p.category,
              brand: { "@type": "Brand", name: "Vibe It" },
              offers: {
                "@type": "Offer",
                url: canonicalUrl,
                priceCurrency: "PKR",
                price: String(Number(p.price || 0)),
                itemCondition: `${SCHEMA_ORG}/NewCondition`,
                availability: p.stock > 0 ? `${SCHEMA_ORG}/InStock` : `${SCHEMA_ORG}/OutOfStock`,
              },
              ...(Number(p.reviews_count || 0) > 0 && Number(p.rating || 0) > 0
                ? {
                    aggregateRating: {
                      "@type": "AggregateRating",
                      ratingValue: Number(Number(p.rating).toFixed(1)),
                      reviewCount: Number(p.reviews_count),
                    },
                  }
                : {}),
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: "Home",
                  item: typeof window !== "undefined" ? `${window.location.origin}/` : "/",
                },
                ...(p.category
                  ? [
                      {
                        "@type": "ListItem",
                        position: 2,
                        name: p.category,
                        item:
                          typeof window !== "undefined"
                            ? `${window.location.origin}${categoryPath(p.category)}`
                            : categoryPath(p.category),
                      },
                      { "@type": "ListItem", position: 3, name: p.name, item: canonicalUrl },
                    ]
                  : [{ "@type": "ListItem", position: 2, name: p.name, item: canonicalUrl }]),
              ],
            },
          ],
        }}
      />
    <div className="min-h-screen bg-white">
      {/* iOS-style floating glass back button */}
      <button
        type="button"
        onClick={handleBack}
        aria-label="Go back"
        className="fixed left-4 top-4 z-50 grid h-10 w-10 place-items-center rounded-full border border-white/60 bg-white/65 text-ink shadow-[0_6px_20px_rgba(0,0,0,0.12)] backdrop-blur-xl transition hover:bg-white active:scale-95 md:hidden"
      >
        <ChevronLeft size={22} />
      </button>

      {/* Main Content: full-bleed top image on mobile, clean grid on tablet/desktop */}
      <main className="mx-auto max-w-[1320px] pb-16 md:px-6 md:pt-8">
        {(() => {
          const sameCategory = products.filter((x) => x.category === p.category);
          const switcherItems = [
            p,
            ...sameCategory.filter((x) => x.id !== p.id),
            ...products.filter((x) => x.category !== p.category && x.id !== p.id),
          ].slice(0, 6);

          return (
            <div className="grid items-start gap-6 md:grid-cols-[1.05fr_0.95fr] md:gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10">
              {/* IMAGE & SCROLLABLE THUMBNAILS */}
              <div>
                <div
                  className={`group relative grid h-[48vh] min-h-[300px] w-full place-items-center overflow-hidden rounded-b-[28px] p-8 sm:h-[420px] md:h-[440px] md:rounded-3xl lg:h-[480px] ${p.color || "bg-[#fbf9fd]"}`}
                >
                  {savePct > 0 ? (
                    <span className="absolute right-4 top-4 z-10 rounded-full bg-lime px-3 py-1.5 text-xs font-extrabold text-ink shadow-sm sm:text-sm">
                      -{savePct}%
                    </span>
                  ) : (
                    p.tag && (
                      <span className="absolute right-4 top-4 z-10 rounded-full bg-lime px-3 py-1.5 text-[10px] font-extrabold text-ink shadow-sm">
                        {p.tag}
                      </span>
                    )
                  )}

                  <ProductVisual
                    product={p}
                    sizeClass="text-[148px] sm:text-[184px] lg:text-[210px]"
                    imgClass="h-60 w-60 object-contain sm:h-72 sm:w-72 lg:h-[360px] lg:w-[360px]"
                  />
                </div>

                {/* Scrollable additional pictures strip */}
                <div className="no-scrollbar flex items-center gap-2.5 overflow-x-auto scroll-smooth px-4 py-3 md:px-0 md:pt-4">
                  {switcherItems.map((item) => (
                    <Link
                      key={item.id}
                      to={productPath(item)}
                      className={`grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 transition sm:h-[72px] sm:w-[72px] ${
                        item.id === p.id
                          ? "border-vibe bg-[#f8f4fc]"
                          : "border-[#eee8f3] bg-[#fbf9fd] hover:border-vibe/40"
                      }`}
                      title={item.name}
                    >
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-12 w-12 object-contain sm:h-14 sm:w-14"
                        />
                      ) : (
                        <span className="text-3xl">{item.emoji}</span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>

              {/* DETAILS, COMPACT BUY CONTROLS & SPECS */}
              <div className="px-4 sm:px-6 md:px-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl lg:text-4xl">
                      {p.name}
                    </h1>
                    {Number(reviews.length || p.reviews_count || 0) > 0 && Number(p.rating || 0) > 0 ? (
                      <a
                        href="#customer-reviews"
                        className="mt-1.5 inline-flex items-center gap-1.5 text-xs hover:opacity-80"
                      >
                        <span className="inline-flex items-center gap-0.5 text-amber-400">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              size={13}
                              fill={i < Math.round(Number(p.rating)) ? "currentColor" : "none"}
                            />
                          ))}
                        </span>
                        <b className="text-ink">{Number(p.rating).toFixed(1)}</b>
                        <span className="text-[#8c8495]">({reviews.length || p.reviews_count})</span>
                      </a>
                    ) : (
                      <a
                        href="#customer-reviews"
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#8c8495] hover:text-vibe"
                      >
                        No reviews yet
                      </a>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <b className="block font-display text-2xl font-extrabold text-vibe sm:text-3xl">
                      {money(p.price * qty)}
                    </b>
                    {p.was > p.price && (
                      <span className="block text-xs text-[#999] line-through">
                        {money(p.was * qty)}
                      </span>
                    )}
                  </div>
                </div>

                {p.description && (
                  <div
                    className="mt-3 text-sm leading-6 text-[#555] [&_a]:text-vibe [&_a]:underline [&_h3]:mb-1.5 [&_h3]:font-display [&_h3]:text-base [&_h3]:font-bold [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-xl [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.description) }}
                  />
                )}

                {/* Compact Qty + Add to Cart + Wishlist row */}
                <div className="mt-4 flex items-center gap-2.5">
                  <div className="flex shrink-0 items-center rounded-full border border-[#e8e1ee] bg-[#fbf9fd] p-1">
                    <button
                      className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-sm transition hover:text-vibe disabled:opacity-40"
                      disabled={soldOut || qty <= 1}
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="min-w-7 text-center text-sm font-extrabold text-ink">{qty}</span>
                    <button
                      className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-sm transition hover:text-vibe disabled:opacity-40"
                      disabled={soldOut || qty >= p.stock}
                      onClick={() => setQty(Math.min(p.stock, qty + 1))}
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <button
                    onClick={() => add(p, qty)}
                    disabled={soldOut}
                    id="add-to-bag-detail"
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-vibe px-5 text-xs font-extrabold tracking-wide text-white shadow-sm transition hover:bg-indigo disabled:cursor-not-allowed disabled:bg-[#ccc]"
                  >
                    <ShoppingBag size={15} />
                    {soldOut ? "SOLD OUT" : "Add to Cart"}
                  </button>

                  <button
                    onClick={() => toggleWish(p.id)}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#e8e1ee] bg-white text-ink transition hover:border-vibe hover:text-vibe"
                    aria-label="Save to wishlist"
                    title="Save to wishlist"
                  >
                    <Heart
                      size={18}
                      fill={wishlist.includes(p.id) ? "#8A2BE2" : "none"}
                      color={wishlist.includes(p.id) ? "#8A2BE2" : "currentColor"}
                    />
                  </button>
                </div>

                {soldOut && (
                  <div className="mt-3 rounded-2xl border border-[#e8e1ee] bg-[#fbf9fd] p-4">
                    {notifyDone ? (
                      <p className="text-xs font-bold text-emerald-700">{notifyDone}</p>
                    ) : (
                      <form onSubmit={handleBackInStockSubmit} className="space-y-2.5">
                        <p className="text-xs font-bold text-ink">
                          Notify me when back in stock
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="email"
                            required
                            value={notifyEmail}
                            onChange={(e) => setNotifyEmail(e.target.value)}
                            placeholder="Enter your email address"
                            className="flex-1 rounded-xl border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                          />
                          <button
                            type="submit"
                            disabled={notifySaving}
                            className="shrink-0 rounded-xl bg-ink px-4 py-2.5 text-xs font-extrabold text-lime transition hover:bg-vibe hover:text-white disabled:opacity-50"
                          >
                            {notifySaving ? "SAVING..." : "NOTIFY ME"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#68636e]">
                  <span className="inline-flex items-center gap-1">
                    <Truck size={13} className="text-vibe" /> Nationwide Delivery
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <RotateCcw size={13} className="text-vibe" /> 2-Day (48h) Returns
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={13} className="text-vibe" /> COD Ready
                  </span>
                </div>

                {/* Compact Explore This Vibe Switcher */}
                <div className="mt-5">
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-vibe">
                    Explore this vibe
                  </p>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {switcherItems.slice(0, 4).map((item) => {
                      const active = item.id === p.id;
                      return (
                        <Link
                          key={item.id}
                          to={productPath(item)}
                          className={`relative flex w-[112px] shrink-0 flex-col items-center rounded-2xl border p-2.5 text-center transition ${
                            active
                              ? "border-vibe bg-[#f8f4fc]"
                              : "border-[#eee8f3] bg-white hover:border-vibe/40"
                          }`}
                        >
                          {active && (
                            <span className="absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-vibe text-white">
                              <Check size={10} strokeWidth={3} />
                            </span>
                          )}
                          <div className="grid h-10 w-10 place-items-center">
                            {item.image_url ? (
                              <img
                                src={item.image_url}
                                alt={item.name}
                                className="h-9 w-9 object-contain"
                              />
                            ) : (
                              <span className="text-2xl">{item.emoji}</span>
                            )}
                          </div>
                          <span className="mt-1 line-clamp-1 text-[10px] font-bold text-ink">
                            {item.name}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Details Table */}
                <div className="mt-5">
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-vibe">
                    Product Details
                  </p>
                  <div className="grid grid-cols-2 gap-x-4 divide-y divide-[#eee8f3] border-y border-[#eee8f3] text-xs">
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-[#777]">Category</span>
                      <b className="truncate text-ink">{p.category}</b>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-[#777]">SKU</span>
                      <b className="font-mono text-ink">{p.sku}</b>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-[#777]">Stock</span>
                      <b className={soldOut ? "text-rose-600" : "text-emerald-700"}>
                        {soldOut ? "Out" : `${p.stock} left`}
                      </b>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-[#777]">Payment</span>
                      <b className="text-ink">COD &amp; Online</b>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Customer Reviews */}
        <section id="customer-reviews" className="mt-12 grid gap-8 border-t border-[#eee8f3] px-4 pt-10 sm:px-6 lg:grid-cols-[1.2fr_.8fr] lg:px-0">
        <div>
          <SectionTitle
            title={`Customer reviews (${reviews.length})`}
            sub="Real feedback from VIBE shoppers across Pakistan."
          />
          {reviews.length === 0 ? (
            <p className="rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-6 text-sm text-[#777]">
              No reviews yet — be the first to review {p.name}!
            </p>
          ) : (
            <>
              <div className="mb-5 grid gap-4 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-5 sm:grid-cols-[130px_1fr]">
                <div className="flex flex-col items-center justify-center border-b border-[#eee8f3] pb-3 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
                  <b className="font-display text-4xl font-extrabold">{p.rating}</b>
                  <span className="text-xs text-[#777]">{reviews.length} reviews</span>
                </div>
                <div className="space-y-1.5">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = ratingCounts[star] || 0;
                    const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setReviewFilterStar((cur) => (cur === star ? 0 : star))
                        }
                        className="flex w-full items-center gap-2 text-left text-xs"
                      >
                        <span className="w-8 font-bold">{star}★</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e8e1ee]">
                          <div
                            className="h-full rounded-full bg-amber-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-[#777]">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[0, 5, 4, 3, 2, 1].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setReviewFilterStar(s)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                        reviewFilterStar === s
                          ? "border-vibe bg-vibe text-white"
                          : "border-[#e8e1ee] bg-white text-[#68636e]"
                      }`}
                    >
                      {s === 0 ? "All" : `${s}★`}
                    </button>
                  ))}
                </div>
                <select
                  value={reviewSort}
                  onChange={(e) => setReviewSort(e.target.value)}
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-1.5 text-xs outline-none focus:border-vibe"
                >
                  <option value="newest">Newest</option>
                  <option value="helpful">Most Helpful</option>
                  <option value="highest">Highest Rated</option>
                  <option value="lowest">Lowest Rated</option>
                </select>
              </div>

              <div className="space-y-4">
                {displayedReviews.length === 0 ? (
                  <p className="rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-5 text-xs text-[#777]">
                    No reviews match this star filter.
                  </p>
                ) : (
                  displayedReviews.map((r) => (
                    <div key={r.id} className="rounded-2xl border border-[#eee8f3] bg-white p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <b className="text-sm">{r.user_name}</b>
                          {r.city && <span className="ml-2 text-xs text-[#8c8495]">· {r.city}</span>}
                          {r.verified_purchase && (
                            <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Verified
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: r.rating }).map((_, idx) => (
                            <Star key={idx} size={13} fill="currentColor" />
                          ))}
                        </div>
                      </div>
                      {r.title && <h4 className="mt-2 text-sm font-bold text-ink">{r.title}</h4>}
                      <p className="mt-1.5 text-sm leading-6 text-[#5c5663]">{r.comment}</p>
                      <div className="mt-3 flex items-center gap-4 text-[11px] text-[#777]">
                        <button
                          type="button"
                          onClick={() => handleVoteReview(r.id)}
                          className={`inline-flex items-center gap-1 font-bold hover:text-vibe ${
                            r.user_vote === 1 ? "text-vibe" : ""
                          }`}
                        >
                          <ThumbsUp size={12} /> Helpful ({r.helpful_count || 0})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportReview(r.id)}
                          className="inline-flex items-center gap-1 font-bold hover:text-rose-600"
                        >
                          <Flag size={12} /> Report
                        </button>
                        <span className="ml-auto">{r.created_at}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        {!user ? (
          <div className="h-fit rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-6">
            <h3 className="font-display text-lg font-bold">Write a review</h3>
            <p className="mt-2 text-xs text-[#777]">
              Sign in to review products you have received.
            </p>
            <Link
              to="/account"
              className="mt-4 inline-block rounded-lg bg-ink px-5 py-3 text-xs font-extrabold text-white hover:bg-vibe"
            >
              SIGN IN
            </Link>
          </div>
        ) : eligibility && !eligibility.can_review ? (
          <div className="h-fit rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-6">
            <h3 className="font-display text-lg font-bold">Write a review</h3>
            <p className="mt-2 text-xs text-[#777]">
              {eligibility.already_reviewed
                ? "You have already reviewed this product. Thank you!"
                : "Only customers with a delivered order for this product can leave a review."}
            </p>
          </div>
        ) : (
          <form
            onSubmit={submitReview}
            className="h-fit rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-6"
          >
            <h3 className="font-display text-lg font-bold">Write a review</h3>
            <p className="mt-1 text-xs text-[#777]">
              Verified buyers only — share your honest vibe.
            </p>

            <label className="mt-3 block text-xs font-bold">
              Rating
              <select
                value={reviewForm.rating}
                onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-vibe"
              >
                <option value={5}>★★★★★ (5/5 — Love it!)</option>
                <option value={4}>★★★★☆ (4/5 — Great find)</option>
                <option value={3}>★★★☆☆ (3/5 — Good)</option>
                <option value={2}>★★☆☆☆ (2/5 — Fair)</option>
                <option value={1}>★☆☆☆☆ (1/5 — Needs work)</option>
              </select>
            </label>

            <label className="mt-3 block text-xs font-bold">
              Headline (optional)
              <input
                maxLength={120}
                value={reviewForm.title}
                onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                placeholder="Quick summary of your experience"
                className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-vibe"
              />
            </label>

            <label className="mt-3 block text-xs font-bold">
              Your review * <span className="font-normal text-[#999]">({reviewForm.comment.length}/1000)</span>
              <textarea
                required
                minLength={2}
                maxLength={1000}
                rows={3}
                value={reviewForm.comment}
                onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                placeholder="How does it look and work in your space?"
                className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-vibe"
              />
            </label>

            <button
              disabled={submittingReview}
              className="mt-4 w-full rounded-lg bg-ink py-3 text-xs font-extrabold text-white transition hover:bg-vibe disabled:opacity-50"
            >
              {submittingReview ? "POSTING..." : "POST REVIEW"}
            </button>
          </form>
        )}
      </section>

      {/* Customer Q&A */}
      <section className="border-t border-[#eee8f3] px-4 py-14 sm:px-6 lg:px-0">
        <SectionTitle
          title={`Questions & Answers (${questions.length})`}
          sub="Got a question about sizing, material, or delivery? Ask us directly."
        />
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="space-y-3">
            {questions.length === 0 ? (
              <div className="rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-6 text-xs text-[#68636e]">
                No questions yet. Be the first to ask about {p.name}!
              </div>
            ) : (
              questions.map((q) => (
                <div
                  key={q.id}
                  id={`question-${q.id}`}
                  className={`rounded-2xl border p-4 transition-all duration-500 ${
                    String(highlightedQuestionId) === String(q.id)
                      ? "border-vibe bg-[#f7f2fc] ring-2 ring-vibe/30 shadow-md"
                      : "border-[#eee8f3] bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777]">
                    <b className="text-ink">Q: {q.question}</b>
                    <span>
                      {q.asker_name} · {q.created_at}
                    </span>
                  </div>
                  {q.answer ? (
                    <div className="mt-2.5 rounded-xl bg-[#f7f2fc] px-3.5 py-2.5 text-xs text-[#3b3442]">
                      <b className="text-vibe">Vibe It:</b> {q.answer}
                      {q.answered_at && (
                        <span className="ml-2 text-[10px] text-[#8a8293]">
                          {q.answered_at}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-[#8a8293]">
                      Awaiting reply from Vibe It team.
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleQuestionSubmit}
            className="h-fit space-y-3 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-5"
          >
            <h3 className="font-display text-sm font-bold">Ask a question</h3>
            {!user && (
              <input
                required
                minLength={2}
                maxLength={80}
                value={qForm.asker_name}
                onChange={(e) => setQForm({ ...qForm, asker_name: e.target.value })}
                placeholder="Your name"
                className="w-full rounded-xl border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
              />
            )}
            <textarea
              required
              minLength={5}
              maxLength={600}
              rows={3}
              value={qForm.question}
              onChange={(e) => setQForm({ ...qForm, question: e.target.value })}
              placeholder="Ask about specs, warranty, colors, or delivery time..."
              className="w-full rounded-xl border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
            />
            <button
              type="submit"
              disabled={submittingQuestion}
              className="w-full rounded-xl bg-vibe px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
            >
              {submittingQuestion ? "POSTING..." : "POST QUESTION"}
            </button>
          </form>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6 lg:px-0">
        <SectionTitle title="You may also vibe with" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:gap-5">
          {products
            .filter((x) => x.id !== p.id)
            .slice(0, 4)
            .map((x) => (
              <ProductCard key={x.id} p={x} />
            ))}
        </div>
      </section>
      </main>
    </div>
    </>
  );
}

export function Wishlist() {
  const { wishlist, products } = useStore();
  const [fetched, setFetched] = useState({});
  const wishKey = wishlist.join(",");
  useEffect(() => {
    const missing = wishlist.filter(
      (id) => !products.some((p) => p.id === id) && !fetched[id]
    );
    if (!missing.length) return;
    Promise.all(
      missing.slice(0, 48).map((id) =>
        apiFetch(`/api/products/${id}`)
          .then((d) => d.product)
          .catch(() => null)
      )
    ).then((found) =>
      setFetched((prev) => {
        const next = { ...prev };
        for (const f of found) if (f) next[f.id] = f;
        return next;
      })
    );
  }, [wishKey, products]);
  const list = wishlist
    .map((id) => products.find((p) => p.id === id) || fetched[id])
    .filter(Boolean);
  return (
    <>
      <main className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6">
        {list.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
            {list.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <Empty
            icon="♡"
            title="Your wishlist is waiting"
            sub="Save the finds you love and come back to them anytime."
            label="DISCOVER YOUR VIBE"
          />
        )}
      </main>
    </>
  );
}

export function Cart() {
  const {
    cart,
    updateQty,
    remove,
    appliedPromo,
    setAppliedPromo,
    appliedBuckets,
    removeBucket,
    notify,
  } = useStore();
  const [promoInput, setPromoInput] = useState(appliedPromo?.code || "");
  const [checkingPromo, setCheckingPromo] = useState(false);

  const subtotal = cart.reduce((s, x) => s + x.price * x.qty, 0);
  const promoEligible = Boolean(appliedPromo && subtotal >= appliedPromo.min_order);
  const freeShipByPromo = Boolean(promoEligible && appliedPromo.free_shipping);

  const bucketDiscount = (appliedBuckets || []).reduce(
    (sum, b) => sum + Math.max(0, Number(b.savings || 0)),
    0
  );
  const bucketDeliveryFees = (appliedBuckets || [])
    .map((b) => (b.delivery_fee === null || b.delivery_fee === undefined ? null : Number(b.delivery_fee)))
    .filter((f) => f !== null && Number.isFinite(f));
  const lowestBucketDelivery = bucketDeliveryFees.length ? Math.min(...bucketDeliveryFees) : null;

  const baseDelivery = subtotal === 0 || subtotal >= 3000 || freeShipByPromo ? 0 : 250;
  const delivery =
    baseDelivery === 0
      ? 0
      : lowestBucketDelivery !== null
      ? Math.min(baseDelivery, lowestBucketDelivery)
      : baseDelivery;

  let discount = 0;
  if (promoEligible) {
    const raw =
      appliedPromo.type === "percent"
        ? Math.round((subtotal * Math.min(90, appliedPromo.value)) / 100)
        : Math.min(subtotal, appliedPromo.value);
    discount = appliedPromo.max_discount_amount
      ? Math.min(raw, appliedPromo.max_discount_amount)
      : raw;
  }

  const totalDiscount = Math.min(subtotal, discount + bucketDiscount);
  const total = Math.max(0, subtotal - totalDiscount) + delivery;
  const freeDeliveryRemaining =
    freeShipByPromo || delivery === 0 ? 0 : Math.max(0, 3000 - subtotal);

  const handleApplyPromo = async (e) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setCheckingPromo(true);
    try {
      const data = await apiFetch("/api/promos/validate", {
        method: "POST",
        body: {
          code: promoInput.trim(),
          subtotal,
          items: cart.map((x) => ({ id: x.id, qty: x.qty })),
        },
      });
      setAppliedPromo(data.promo);
      setPromoInput(data.promo.code);
      const parts = [];
      if (data.discount > 0) parts.push(`you saved ${money(data.discount)}`);
      if (data.free_shipping) parts.push("free delivery unlocked");
      notify(
        `Promo ${data.promo.code} applied${parts.length ? ` — ${parts.join(" + ")}` : ""}!`,
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setCheckingPromo(false);
    }
  };

  return (
    <>
      <main className="mx-auto grid max-w-[1320px] gap-6 px-4 py-8 sm:px-6 sm:py-10 md:grid-cols-[1fr_320px] lg:grid-cols-[1fr_370px] lg:gap-8">
        {cart.length === 0 ? (
          <div className="md:col-span-2">
            <Empty
              icon="🛍️"
              title="Your bag is taking a break"
              sub="Find something that makes your everyday a little more VIBE."
            />
          </div>
        ) : (
          <>
            <section>
              <div className="mb-4 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] p-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>
                    {freeDeliveryRemaining === 0
                      ? "✨ You unlocked FREE nationwide delivery!"
                      : `Add ${money(freeDeliveryRemaining)} more for FREE delivery`}
                  </span>
                  <span className="text-vibe">{Math.min(100, Math.floor((subtotal / 3000) * 100))}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#eee8f3]">
                  <div
                    className="h-full rounded-full bg-vibe transition-all"
                    style={{ width: `${Math.min(100, (subtotal / 3000) * 100)}%` }}
                  />
                </div>
              </div>

              {cart.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-[76px_1fr_auto] items-center gap-4 border-b border-[#eee8f3] py-5 sm:grid-cols-[100px_1fr_auto]"
                >
                  <div
                    className={`grid h-[76px] place-items-center rounded-xl text-4xl sm:h-24 sm:text-5xl ${p.color}`}
                  >
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.name} className="h-16 w-16 object-contain" />
                    ) : (
                      p.emoji
                    )}
                  </div>
                  <div>
                    <Link to={productPath(p)} className="text-sm font-bold hover:text-vibe">
                      {p.name}
                    </Link>
                    <p className="mt-1 text-xs text-[#777]">{money(p.price)} each</p>
                    <div className="mt-3 inline-flex items-center rounded-lg border border-[#e8e1ee]">
                      <button onClick={() => updateQty(p.id, -1)} className="p-2" aria-label="Decrease">
                        <Minus size={12} />
                      </button>
                      <span className="min-w-7 text-center text-xs font-bold">{p.qty}</span>
                      <button onClick={() => updateQty(p.id, 1)} className="p-2" aria-label="Increase">
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="text-right">
                    <b className="text-sm">{money(p.price * p.qty)}</b>
                    <button
                      onClick={() => remove(p.id)}
                      className="mt-3 flex items-center gap-1 text-[10px] text-[#999] hover:text-red-500"
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </section>

            <aside className="h-fit rounded-2xl border border-[#eee8f3] p-5 sm:p-6 md:sticky md:top-24">
              <h3 className="font-display text-lg font-bold">Order summary</h3>

              <form onSubmit={handleApplyPromo} className="mt-5">
                <label className="text-[11px] font-bold text-[#68636e]">PROMO CODE</label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Try VIBE10"
                    className="min-w-0 flex-1 rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs font-bold uppercase outline-none focus:border-vibe"
                  />
                  <button
                    disabled={checkingPromo}
                    className="rounded-lg bg-ink px-3.5 py-2 text-[11px] font-extrabold text-white transition hover:bg-vibe"
                  >
                    {checkingPromo ? "..." : "APPLY"}
                  </button>
                </div>
                {appliedPromo && (
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-[#f3ebff] px-3 py-1.5 text-[11px] font-bold text-vibe">
                    <span className="flex flex-wrap items-center gap-1">
                      <Tag size={12} /> {appliedPromo.code} active
                      {appliedPromo.free_shipping && <span>· Free Delivery</span>}
                      {appliedPromo.max_discount_amount && (
                        <span>· Cap {money(appliedPromo.max_discount_amount)}</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoInput("");
                      }}
                      className="underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </form>

              {(appliedBuckets || []).length > 0 && (
                <div className="mb-4 space-y-2">
                  {appliedBuckets.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-vibe/25 bg-[#f6efff] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-lime px-2 py-0.5 text-[9px] font-extrabold text-ink">
                          BUCKET
                        </span>
                        <b className="text-ink">{b.name}</b>
                        {b.savings > 0 && (
                          <span className="font-bold text-emerald-700">
                            Save {money(b.savings)}
                          </span>
                        )}
                        {b.delivery_fee === 0 ? (
                          <span className="font-bold text-vibe">· Free Delivery</span>
                        ) : b.delivery_fee != null ? (
                          <span className="font-bold text-vibe">
                            · Delivery {money(b.delivery_fee)}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeBucket(b.id)}
                        className="text-[11px] font-bold text-vibe underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-6 flex justify-between text-sm text-[#68636e]">
                <span>Subtotal</span>
                <b className="text-ink">{money(subtotal)}</b>
              </div>

              {bucketDiscount > 0 && (
                <div className="mt-3 flex justify-between text-sm text-emerald-700">
                  <span>Bucket savings ({appliedBuckets.length})</span>
                  <b>- {money(bucketDiscount)}</b>
                </div>
              )}

              {discount > 0 && (
                <div className="mt-3 flex justify-between text-sm text-emerald-700">
                  <span>Discount ({appliedPromo.code})</span>
                  <b>- {money(discount)}</b>
                </div>
              )}

              <div className="mt-3 flex justify-between text-sm text-[#68636e]">
                <span>Delivery</span>
                <span>{delivery === 0 ? "FREE" : money(delivery)}</span>
              </div>

              <div className="mt-5 flex justify-between border-t border-[#eee8f3] pt-5 text-base font-extrabold">
                <span>Total</span>
                <span>{money(total)}</span>
              </div>

              <p className="mt-3 text-[11px] leading-5 text-[#888]">
                Free delivery on orders above Rs. 3,000. Standard nationwide delivery: Rs. 250.
              </p>

              <Link
                to="/checkout"
                id="proceed-to-checkout-btn"
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-vibe py-4 text-xs font-extrabold text-white transition hover:bg-indigo"
              >
                PROCEED TO CHECKOUT
              </Link>
              <Link
                to="/shop"
                className="mt-3 flex w-full justify-center rounded-lg border border-[#e8e1ee] py-3 text-xs font-bold transition hover:border-vibe"
              >
                CONTINUE SHOPPING
              </Link>
            </aside>
          </>
        )}
      </main>
    </>
  );
}

export function Checkout() {
  const {
    cart,
    clearCart,
    user,
    appliedPromo,
    appliedBuckets,
    refreshProducts,
    notify,
  } = useStore();
  const navigate = useNavigate();

  const formatPakPhoneInput = (raw) => {
    let local = String(raw || "").replace(/\D/g, "");
    if (local.startsWith("92")) local = local.slice(2);
    else if (local.startsWith("0")) local = local.slice(1);
    local = local.slice(0, 10);
    return local ? `+92 ${local}` : "+92 ";
  };

  const nameParts = (user?.name || "").trim().split(" ");
  const [form, setForm] = useState({
    first_name: nameParts[0] || "",
    last_name: nameParts.slice(1).join(" ") || "",
    email: user?.email || "",
    phone: formatPakPhoneInput(user?.phone),
    street_address: user?.address || "",
    city: user?.city || "Karachi",
    postal_code: "",
    notes: "",
  });

  useEffect(() => {
    if (user) {
      const parts = (user.name || "").trim().split(" ");
      setForm((prev) => {
        const prevLocal = String(prev.phone || "").replace(/^\+92\s*/, "").trim();
        return {
          ...prev,
          first_name: prev.first_name || parts[0] || "",
          last_name: prev.last_name || parts.slice(1).join(" ") || "",
          email: prev.email || user.email || "",
          phone: prevLocal ? prev.phone : formatPakPhoneInput(user.phone),
          street_address: prev.street_address || user.address || "",
          city: prev.city || user.city || "Karachi",
        };
      });
    }
  }, [user]);

  const [payment, setPayment] = useState("cod");
  const [enabledMethods, setEnabledMethods] = useState({
    cod: true,
    bank: import.meta.env.VITE_ENABLE_BANK_TRANSFER === "true",
    gateways: {
      safepay: false,
      jazzcash: false,
      easypaisa: false,
    },
  });
  const [savedCards, setSavedCards] = useState([]);
  const [selectedSavedCardId, setSelectedSavedCardId] = useState(null);

  useEffect(() => {
    if (!user) {
      setSavedCards([]);
      setSelectedSavedCardId(null);
      return;
    }
    let active = true;
    apiFetch("/api/account/cards")
      .then((d) => {
        if (!active) return;
        const list = d.cards || [];
        setSavedCards(list);
        const def = list.find((c) => c.is_default) || list[0];
        setSelectedSavedCardId(def ? def.id : null);
      })
      .catch(() => {
        if (active) setSavedCards([]);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    apiFetch("/api/payments/methods")
      .then((d) => {
        if (!active || !d) return;
        const nextGateways = {
          safepay: Boolean(d.gateways?.safepay),
          jazzcash: Boolean(d.gateways?.jazzcash),
          easypaisa: Boolean(d.gateways?.easypaisa),
        };
        const nextBank = Boolean(d.bank);
        setEnabledMethods({ cod: true, bank: nextBank, gateways: nextGateways });
        setPayment((prev) => {
          if (prev === "cod") return "cod";
          if (prev === "bank") return nextBank ? "bank" : "cod";
          return nextGateways[prev] ? prev : "cod";
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [paymentRef, setPaymentRef] = useState("");
  const [codOtpSent, setCodOtpSent] = useState(false);
  const [codOtp, setCodOtp] = useState("");
  const [codDevOtp, setCodDevOtp] = useState("");
  const [codToken, setCodToken] = useState("");
  const [codVerifiedPhone, setCodVerifiedPhone] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [shippingQuote, setShippingQuote] = useState({
    fee: 250,
    estimated_days: "3-5 business days",
  });
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [paymentSession, setPaymentSession] = useState(null);

  const subtotal = cart.reduce((s, x) => s + x.price * x.qty, 0);
  const totalWeightGrams = cart.reduce(
    (s, x) => s + Number(x.weight_grams ?? 500) * x.qty,
    0
  );

  useEffect(() => {
    if (!cart.length) return;
    const qs = new URLSearchParams({
      city: form.city || "",
      weightGrams: String(totalWeightGrams),
      subtotal: String(subtotal),
    });
    apiFetch(`/api/shipping/quote?${qs.toString()}`)
      .then((d) => {
        if (d.quote) setShippingQuote(d.quote);
      })
      .catch(() => {});
  }, [form.city, totalWeightGrams, subtotal, cart.length]);

  const promoEligible = Boolean(appliedPromo && subtotal >= appliedPromo.min_order);
  const freeShipByPromo = Boolean(promoEligible && appliedPromo.free_shipping);

  const bucketDiscount = (appliedBuckets || []).reduce(
    (sum, b) => sum + Math.max(0, Number(b.savings || 0)),
    0
  );
  const bucketDeliveryFees = (appliedBuckets || [])
    .map((b) => (b.delivery_fee === null || b.delivery_fee === undefined ? null : Number(b.delivery_fee)))
    .filter((f) => f !== null && Number.isFinite(f));
  const lowestBucketDelivery = bucketDeliveryFees.length ? Math.min(...bucketDeliveryFees) : null;

  const baseDelivery =
    cart.length === 0 || freeShipByPromo
      ? 0
      : Number(shippingQuote.fee ?? (subtotal >= 3000 ? 0 : 250));
  const delivery =
    baseDelivery === 0
      ? 0
      : lowestBucketDelivery !== null
      ? Math.min(baseDelivery, lowestBucketDelivery)
      : baseDelivery;

  let discount = 0;
  if (promoEligible) {
    const raw =
      appliedPromo.type === "percent"
        ? Math.round((subtotal * Math.min(90, appliedPromo.value)) / 100)
        : Math.min(subtotal, appliedPromo.value);
    discount = appliedPromo.max_discount_amount
      ? Math.min(raw, appliedPromo.max_discount_amount)
      : raw;
  }
  const totalDiscount = Math.min(subtotal, discount + bucketDiscount);
  const total = Math.max(0, subtotal - totalDiscount) + delivery;

  // One idempotency key per checkout attempt: double clicks / network retries re-use it,
  // so the server returns the same order instead of creating a duplicate.
  const idemRef = useRef({ sig: "", key: "" });
  const submittingRef = useRef(false);

  const sendCodOtp = async () => {
    if (!String(form.phone || "").replace(/^\+92\s*/, "").trim()) {
      return notify("Please enter your phone number first.", "error");
    }
    setOtpLoading(true);
    try {
      const res = await apiFetch("/api/checkout/cod/request-otp", {
        method: "POST",
        body: { phone: form.phone },
      });
      setCodOtpSent(true);
      setCodToken("");
      setCodVerifiedPhone("");
      if (res.dev_otp) setCodDevOtp(res.dev_otp);
      notify(res.message || "Verification code sent to your phone.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setOtpLoading(false);
    }
  };

  const verifyCodOtp = async () => {
    if (!codOtp.trim()) return;
    setOtpLoading(true);
    try {
      const res = await apiFetch("/api/checkout/cod/verify-otp", {
        method: "POST",
        body: { phone: form.phone, otp: codOtp.trim() },
      });
      setCodToken(res.cod_verification_token);
      setCodVerifiedPhone(form.phone);
      notify("Phone number verified for COD!", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setOtpLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!cart.length || submittingRef.current) return;
    if (payment === "cod" && (!codToken || codVerifiedPhone !== form.phone)) {
      return notify("Please verify your phone number with OTP for Cash on Delivery.", "error");
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const addrCheck = validateAddressPattern(form.street_address);
      if (addrCheck.level === "error") {
        setSubmitting(false);
        return notify(addrCheck.missing[0] || "Please enter a valid delivery address.", "error");
      }
      if (!validatePakistanPostalCode(form.postal_code).valid) {
        setSubmitting(false);
        return notify("Pakistan postal code must be 5 digits (or leave it blank).", "error");
      }
      const orderBody = {
        ...form,
        payment_method: payment,
        ...(payment === "safepay" && selectedSavedCardId ? { saved_card_id: selectedSavedCardId } : {}),
        payment_reference: paymentRef,
        cod_verification_token: payment === "cod" ? codToken : "",
        promo_code: appliedPromo?.code && (discount > 0 || appliedPromo.free_shipping) ? appliedPromo.code : "",
        bucket_ids: (appliedBuckets || []).map((b) => b.id),
        items: cart.map((x) => ({ id: x.id, qty: x.qty })),
      };
      const sig = JSON.stringify(orderBody);
      if (idemRef.current.sig !== sig) {
        idemRef.current = { sig, key: crypto.randomUUID().replace(/-/g, "") + Date.now().toString(36) };
      }
      const data = await apiFetch("/api/orders", {
        method: "POST",
        headers: { "Idempotency-Key": idemRef.current.key },
        body: orderBody,
      });
      idemRef.current = { sig: "", key: "" };
      setPlacedOrder(data.order);
      setPaymentSession(data.payment_session || null);
      clearCart();
      refreshProducts();
      notify(`Order ${data.order.order_number} confirmed!`, "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (placedOrder) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-16">
        <div className="rounded-3xl border border-[#eee8f3] bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-lime text-ink">
            <CheckCircle2 size={32} />
          </div>
          <p className="mt-5 text-[11px] font-extrabold tracking-[2px] text-vibe">
            ORDER CONFIRMED
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">
            Thank you, {placedOrder.first_name}!
          </h1>
          <p className="mt-2 text-sm text-[#68636e]">
            Your order <b className="text-ink">{placedOrder.order_number}</b> has been saved and our team is preparing your items for dispatch to <b>{placedOrder.city}</b>.
          </p>

          <div className="mt-6 rounded-2xl bg-[#fbf9fd] p-5 text-left text-xs">
            <div className="flex justify-between border-b border-[#eee8f3] pb-3">
              <span className="text-[#777]">Order Number</span>
              <b className="text-vibe">{placedOrder.order_number}</b>
            </div>
            <div className="mt-3 flex justify-between border-b border-[#eee8f3] pb-3">
              <span className="text-[#777]">Payment Method</span>
              <b>{PAYMENT_LABELS[placedOrder.payment_method]}</b>
            </div>
            <div className="mt-3 space-y-2 border-b border-[#eee8f3] pb-3">
              {placedOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.product_emoji} {it.product_name} × {it.qty}
                  </span>
                  <b>{money(it.line_total)}</b>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between text-sm font-extrabold">
              <span>Total Amount</span>
              <span>{money(placedOrder.total)}</span>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {paymentSession?.checkoutUrl && (
              <a
                href={paymentSession.checkoutUrl}
                className="inline-flex items-center gap-2 rounded-lg bg-ink px-6 py-4 text-xs font-extrabold text-lime transition hover:bg-vibe hover:text-white"
              >
                COMPLETE GATEWAY PAYMENT
              </a>
            )}
            <Link
              to={`/track/${placedOrder.order_number}`}
              state={{ contact: placedOrder.email }}
              className="inline-flex items-center gap-2 rounded-lg bg-vibe px-6 py-4 text-xs font-extrabold text-white transition hover:bg-indigo"
            >
              <PackageCheck size={16} /> TRACK ORDER LIVE
            </Link>
            <Link
              to={`/invoice/${placedOrder.order_number}`}
              state={{ contact: placedOrder.email }}
              className="inline-flex items-center gap-2 rounded-lg border border-[#e8e1ee] px-6 py-4 text-xs font-extrabold transition hover:border-vibe"
            >
              PRINT INVOICE
            </Link>
            <button
              onClick={() => navigate("/shop")}
              className="rounded-lg border border-[#e8e1ee] px-6 py-4 text-xs font-extrabold transition hover:border-vibe"
            >
              CONTINUE SHOPPING
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="mx-auto grid max-w-[1320px] gap-6 px-4 py-8 sm:px-6 sm:py-10 md:grid-cols-[1.15fr_0.85fr] lg:grid-cols-[1.2fr_.8fr] lg:gap-10">
        <form onSubmit={submit} className="space-y-7">
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] px-4 py-3 text-xs">
              <span>Have a Vibe It account? Sign in to pre-fill details & save your order history.</span>
              <Link to="/account" className="font-extrabold text-vibe underline">
                Sign in
              </Link>
            </div>
          )}

          <section>
            <h2 className="mb-5 font-display text-2xl font-bold">Delivery details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold">
                First name <span className="text-vibe">*</span>
                <input
                  required
                  value={form.first_name}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                  placeholder="First name"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold">
                Last name <span className="text-vibe">*</span>
                <input
                  required
                  value={form.last_name}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                  placeholder="Last name"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold">
                Email address <span className="text-vibe">*</span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold">
                Phone / WhatsApp <span className="text-vibe">*</span>
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: formatPakPhoneInput(e.target.value) })}
                  placeholder="+92 300 1234567"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold sm:col-span-2">
                Street address <span className="text-vibe">*</span>
                <span className="mt-0.5 block text-[10px] font-medium text-[#7c7386]">
                  {ADDRESS_PATTERN_HINT}
                </span>
                <input
                  required
                  value={form.street_address}
                  onChange={(e) => setForm({ ...form, street_address: e.target.value })}
                  placeholder="House 14-B, Street 5 Block J2, Johar Town, near Expo Centre"
                  className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
                {form.street_address.trim().length > 0 && (() => {
                  const check = validateAddressPattern(form.street_address);
                  if (!check.valid) {
                    return (
                      <span
                        className={`mt-1 block text-[10px] font-bold ${
                          check.level === "error" ? "text-red-600" : "text-amber-600"
                        }`}
                      >
                        {check.level === "error" ? "Invalid: " : "Tip — add: "}
                        {check.missing.join(" · ")}
                      </span>
                    );
                  }
                  return (
                    <span className="mt-1 block space-y-0.5 text-[10px] font-bold">
                      <span className="block text-emerald-600">
                        ✓ {check.styleLabel} — ready for courier dispatch.
                      </span>
                      {check.warnings?.map((w) => (
                        <span key={w} className="block text-amber-600">
                          {w}
                        </span>
                      ))}
                    </span>
                  );
                })()}
              </label>

              <label className="block text-xs font-bold">
                City <span className="text-vibe">*</span>
                <select
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] bg-white px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                >
                  {(() => {
                    const cities = PAKISTAN_CITIES;
                    const list =
                      form.city && !cities.includes(form.city)
                        ? [form.city, ...cities]
                        : cities;
                    return list.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ));
                  })()}
                </select>
              </label>

              <label className="block text-xs font-bold">
                Postal code
                <input
                  value={form.postal_code}
                  onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                  placeholder="Optional (e.g. 54770)"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
                {form.postal_code.trim() && !validatePakistanPostalCode(form.postal_code).valid && (
                  <span className="mt-1 block text-[10px] font-bold text-amber-600">
                    Pakistan postal codes are 5 digits (or leave blank).
                  </span>
                )}
              </label>

              <label className="block text-xs font-bold sm:col-span-2">
                Delivery notes (optional)
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Landmark or courier instructions"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
            </div>
          </section>

          <section>
            <h2 className="mb-4 font-display text-2xl font-bold">Payment method</h2>
            <div className="space-y-3">
              {[
                ["cod", "Cash on Delivery (COD)", "Pay in cash at your doorstep anywhere in Pakistan (phone OTP required)."],
                ...(enabledMethods.gateways.safepay
                  ? [["safepay", "Safepay (Card / Bank / Wallet)", "Instant online checkout via Safepay — verified automatically by webhook."]]
                  : []),
                ...(enabledMethods.gateways.jazzcash
                  ? [["jazzcash", "JazzCash Mobile Wallet", "Pay online via JazzCash gateway or enter TID below."]]
                  : []),
                ...(enabledMethods.gateways.easypaisa
                  ? [["easypaisa", "Easypaisa Mobile Wallet", "Pay online via Easypaisa gateway or enter TID below."]]
                  : []),
                ...(enabledMethods.bank
                  ? [["bank", "Bank Transfer (IBFT / Raast)", "Meezan Bank IBAN: PK36MEZN0002340108423000 · Title: vibeit.pk"]]
                  : []),
              ].map(([key, title, desc]) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition ${
                    payment === key ? "border-vibe bg-[#fbf9fd]" : "border-[#e8e1ee]"
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    className="mt-1"
                    checked={payment === key}
                    onChange={() => setPayment(key)}
                  />
                  <div>
                    <b className="block text-sm">{title}</b>
                    <span className="text-xs text-[#68636e]">{desc}</span>
                  </div>
                </label>
              ))}
            </div>

            {payment === "safepay" && user && savedCards.length > 0 && (
              <div className="mt-4 rounded-xl border border-[#e8e1ee] bg-[#fbf9fd] p-4">
                <p className="text-xs font-extrabold text-ink">Choose a saved card</p>
                <div className="mt-2.5 space-y-2">
                  {savedCards.map((card) => (
                    <label
                      key={card.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs transition ${
                        selectedSavedCardId === card.id
                          ? "border-vibe bg-white"
                          : "border-[#e8e1ee] bg-white/60"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="saved_card"
                          checked={selectedSavedCardId === card.id}
                          onChange={() => setSelectedSavedCardId(card.id)}
                        />
                        <b>{card.brand}</b>
                        <span className="font-mono font-bold text-[#4e4756]">{card.masked_number}</span>
                      </span>
                      <span className="text-[11px] text-[#68636e]">
                        Exp {String(card.exp_month).padStart(2, "0")}/{card.exp_year}
                      </span>
                    </label>
                  ))}
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                      selectedSavedCardId === null
                        ? "border-vibe bg-white"
                        : "border-[#e8e1ee] bg-white/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="saved_card"
                      checked={selectedSavedCardId === null}
                      onChange={() => setSelectedSavedCardId(null)}
                    />
                    <span className="font-semibold text-[#5c5663]">Use another card at Safepay checkout</span>
                  </label>
                </div>
              </div>
            )}

            {payment === "cod" && (
              <div className="mt-4 rounded-xl border border-[#e8e1ee] bg-[#fbf9fd] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-ink">
                      COD Phone Verification
                    </p>
                    <p className="text-[11px] text-[#68636e]">
                      Verify {String(form.phone || "").replace(/^\+92\s*/, "").trim() ? form.phone : "your phone"} to prevent fake COD orders.
                    </p>
                  </div>
                  {codToken && codVerifiedPhone === form.phone ? (
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">
                      Phone Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={otpLoading}
                      onClick={sendCodOtp}
                      className="rounded-lg bg-ink px-4 py-2 text-[11px] font-extrabold text-lime transition hover:bg-vibe hover:text-white disabled:opacity-50"
                    >
                      {codOtpSent ? "RESEND OTP" : "SEND OTP"}
                    </button>
                  )}
                </div>
                {codOtpSent && !(codToken && codVerifiedPhone === form.phone) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      value={codOtp}
                      onChange={(e) => setCodOtp(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      maxLength={6}
                      className="w-44 rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                    <button
                      type="button"
                      disabled={otpLoading}
                      onClick={verifyCodOtp}
                      className="rounded-lg bg-vibe px-4 py-2 text-xs font-extrabold text-white"
                    >
                      VERIFY OTP
                    </button>
                    {codDevOtp && (
                      <span className="text-[11px] font-mono text-[#68636e]">
                        Dev OTP: <b>{codDevOtp}</b>
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {payment === "bank" && (
              <label className="mt-4 block text-xs font-bold">
                Transaction / Reference ID <span className="text-vibe">*</span>
                <input
                  required
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="Enter your Bank IBFT / Raast Reference #"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
            )}
          </section>

          <button
            disabled={!cart.length || submitting}
            id="place-order-btn"
            className="w-full rounded-lg bg-vibe py-4 text-xs font-extrabold text-white transition hover:bg-indigo disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? "PLACING YOUR ORDER..." : `COMPLETE ORDER · ${money(total)}`}
          </button>
        </form>

        <aside className="h-fit rounded-2xl border border-[#eee8f3] p-6">
          <h3 className="font-display text-lg font-bold">Your order</h3>
          {cart.length ? (
            cart.map((x) => (
              <div key={x.id} className="mt-4 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#68636e]">
                  {x.emoji} {x.name} × {x.qty}
                </span>
                <b>{money(x.price * x.qty)}</b>
              </div>
            ))
          ) : (
            <p className="mt-5 text-sm text-[#888]">Your bag is empty.</p>
          )}

          <div className="mt-5 space-y-3 border-t border-[#eee8f3] pt-4 text-xs">
            <div className="flex justify-between">
              <span className="text-[#68636e]">Subtotal</span>
              <b>{money(subtotal)}</b>
            </div>
            {bucketDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Bucket savings ({appliedBuckets.length})</span>
                <b>- {money(bucketDiscount)}</b>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Promo ({appliedPromo.code})</span>
                <b>- {money(discount)}</b>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#68636e]">
                Delivery ({form.city || "Pakistan"} · {shippingQuote.estimated_days || "2-4 days"})
              </span>
              <b>{delivery === 0 ? "FREE" : money(delivery)}</b>
            </div>
          </div>

          <div className="mt-5 flex justify-between border-t border-[#eee8f3] pt-5 font-extrabold">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
        </aside>
      </main>
    </>
  );
}
