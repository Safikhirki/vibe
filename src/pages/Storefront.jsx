import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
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
} from "lucide-react";

export function productPath(product) {
  const slug =
    String(product?.name || "product")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "product";
  return `/product/${slug}-${product.id}`;
}
import { useStore } from "../context/StoreContext";
import { apiFetch, money, PAYMENT_LABELS } from "../api";
import { ProductVisual } from "../components/Layout";
import { Seo } from "../components/Seo";

export function SectionTitle({ eyebrow, title, sub, link }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-[10px] font-extrabold tracking-[2px] text-vibe">{eyebrow}</p>
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
        {sub && <p className="mt-2 text-sm text-[#777]">{sub}</p>}
      </div>
      {link && (
        <Link
          to="/shop"
          className="rounded-lg border border-[#e8e1ee] px-4 py-3 text-xs font-extrabold transition hover:border-vibe hover:text-vibe"
        >
          VIEW ALL
        </Link>
      )}
    </div>
  );
}

export function PageIntro({ crumb, title, sub }) {
  return (
    <div className="bg-[#f8f4fc] px-5 py-12 sm:px-8">
      <div className="mx-auto max-w-[1200px]">
        <p className="mb-4 text-[11px] text-[#8c8495]">{crumb}</p>
        <p className="text-[10px] font-extrabold tracking-[2px] text-vibe">
          FIND YOUR NEXT FAVOURITE
        </p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          {title}
        </h1>
        {sub && <p className="mt-3 text-sm text-[#777]">{sub}</p>}
      </div>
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
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#eee8f3] bg-white transition hover:shadow-sm">
      <div className={`relative grid h-44 place-items-center sm:h-56 ${p.color}`}>
        <Link to={productPath(p)} className="grid place-items-center">
          <ProductVisual product={p} />
        </Link>

        <span className="absolute left-3 top-3 rounded-full bg-lime px-2.5 py-1 text-[9px] font-extrabold text-ink">
          {p.tag}
        </span>

        {soldOut ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-ink/85 px-2.5 py-1 text-[9px] font-extrabold text-white">
            SOLD OUT
          </span>
        ) : (
          lowStock && (
            <span className="absolute bottom-3 left-3 rounded-full bg-amber-500 px-2.5 py-1 text-[9px] font-extrabold text-white">
              ONLY {p.stock} LEFT
            </span>
          )
        )}

        <button
          onClick={() => toggleWish(p.id)}
          aria-label="Toggle wishlist"
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white shadow-sm transition hover:brightness-95"
        >
          {wishlist.includes(p.id) ? (
            <Heart size={17} fill="#8A2BE2" color="#8A2BE2" />
          ) : (
            <Heart size={17} />
          )}
        </button>
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="mb-2 flex items-center gap-1 text-[10px] text-amber-600">
          <Star size={11} fill="currentColor" /> {p.rating}
          <span className="text-[#999]">
            · {p.reviews_count ? `${p.reviews_count} review${p.reviews_count > 1 ? "s" : ""}` : "VIBE favourite"}
          </span>
        </div>

        <Link to={productPath(p)} className="block text-sm font-bold transition hover:text-vibe">
          {p.name}
        </Link>

        <div className="mt-2 flex items-center gap-2">
          <b className="text-sm">{money(p.price)}</b>
          {p.was > p.price && (
            <span className="text-xs text-[#aaa] line-through">{money(p.was)}</span>
          )}
        </div>

        <button
          onClick={() => add(p)}
          disabled={soldOut}
          className="mt-auto pt-4"
        >
          <span
            className={`block w-full rounded-lg py-3 text-[10px] font-extrabold tracking-wide transition ${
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

export function Home() {
  const { products } = useStore();
  const showcase = products.slice(0, 4);

  return (
    <main>
      <section className="gradient-vibe overflow-hidden rounded-b-[28px] text-white">
        <div className="mx-auto grid min-h-[520px] max-w-[1200px] items-center gap-6 px-5 py-12 md:grid-cols-[1.05fr_.95fr] md:px-8">
          <div className="relative z-10">
            <p className="text-[11px] font-extrabold tracking-[2px] text-lime">
              CURATED FOR THE NOW
            </p>
            <h1 className="mt-4 max-w-[650px] font-display text-5xl font-extrabold leading-[1.02] tracking-[-2px] sm:text-7xl">
              Everyday things.
              <br />
              <span className="text-lime">Extraordinary</span>
              <br />
              vibes.
            </h1>
            <p className="mt-6 max-w-md text-sm leading-7 text-purple-100 sm:text-base">
              Discover clever finds for the spaces, routines and little moments that make life yours.
            </p>
            <Link
              to="/shop"
              className="mt-8 inline-flex items-center gap-3 rounded-lg bg-lime px-6 py-4 text-xs font-extrabold text-ink transition hover:brightness-95"
            >
              EXPLORE THE DROP
            </Link>
            <p className="mt-7 text-[11px] text-purple-100">
              Home essentials · Kitchen finds · Everyday upgrades
            </p>
          </div>

          <div className="relative mx-auto grid h-[330px] w-full max-w-[500px] place-items-center sm:h-[420px]">
            <div className="hero-orb absolute h-64 w-64 rounded-full sm:h-80 sm:w-80" />
            <span className="product-shadow absolute z-10 -rotate-12 text-[125px] sm:text-[160px]">
              💡
            </span>
            <span className="product-shadow absolute right-[4%] top-[4%] rotate-12 text-[95px] sm:text-[115px]">
              🏺
            </span>
            <span className="product-shadow absolute bottom-[2%] left-[3%] rotate-12 text-[76px] sm:text-[90px]">
              🥤
            </span>
            <span className="absolute left-[15%] top-[12%] h-6 w-6 rounded-full border border-white/50 bg-white/20" />
            <span className="absolute bottom-[20%] right-[7%] h-10 w-10 rounded-full border border-white/50 bg-white/20" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
        <SectionTitle
          eyebrow="THE GOOD STUFF"
          title="Shop by your vibe"
          sub="Little upgrades, big everyday energy."
          link
        />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {[
            ["Kitchen & Dining", "Make room for good taste", "🍳", "bg-[#F3EFD9]", "Kitchen"],
            ["Home Decor", "Your space, your rules", "🪴", "bg-[#EFF5D5]", "Home Decor"],
            ["Everyday Essentials", "Small things, sorted", "🗂️", "bg-[#E9E4FF]", "Everyday Essentials"],
            ["Accessories", "Carry your vibe", "🎧", "bg-[#FCE8F4]", "Accessories"],
          ].map(([t, s, e, c, cat]) => (
            <Link
              to={`/shop?category=${encodeURIComponent(cat)}`}
              key={t}
              className={`${c} flex min-h-40 flex-col justify-between rounded-2xl p-4 transition hover:shadow-sm sm:min-h-48 sm:p-6`}
            >
              <div>
                <b className="font-display text-sm sm:text-base">{t}</b>
                <p className="mt-1 text-[10px] text-[#777]">{s}</p>
              </div>
              <span className="self-end text-5xl sm:text-6xl">{e}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-[#fbf9fd] py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <SectionTitle
            eyebrow="TRENDING RIGHT NOW"
            title="Current favourites"
            sub="Good finds that just make sense."
            link
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {showcase.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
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
            className="rounded-lg bg-lime px-6 py-4 text-xs font-extrabold text-ink"
          >
            DISCOVER THE EDIT
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 pb-12 sm:px-8">
        <SectionTitle eyebrow="WHY VIBE?" title="Good energy, built in." />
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
  const [params, setParams] = useSearchParams();
  const selected = params.get("category") || "All products";
  const [sort, setSort] = useState("featured");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const PAGE_SIZE = 12;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const buildUrl = (pageNum) => {
    const q = new URLSearchParams({ page: String(pageNum), limit: String(PAGE_SIZE), sort });
    if (selected !== "All products") q.set("category", selected);
    if (debouncedQuery) q.set("search", debouncedQuery);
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
  }, [selected, sort, debouncedQuery]);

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

  return (
    <>
      <PageIntro
        crumb="HOME / SHOP"
        title={selected === "All products" ? "Shop all products" : selected}
        sub="Useful little upgrades for every corner of your everyday."
      />
      <main className="mx-auto max-w-[1200px] px-5 py-12 sm:px-8">
        <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-2">
            {["All products", "Kitchen", "Home Decor", "Everyday Essentials", "Accessories"].map(
              (c) => (
                <button
                  key={c}
                  onClick={() => setParams(c === "All products" ? {} : { category: c })}
                  className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                    selected === c
                      ? "border-vibe bg-vibe text-white"
                      : "border-[#e8e1ee] hover:border-vibe"
                  }`}
                >
                  {c}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products..."
              id="shop-search-input"
              maxLength={120}
              className="min-w-[170px] flex-1 rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe sm:w-52"
            />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
            >
              <option value="featured">Featured</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
              <option value="rating">Top rated</option>
            </select>
          </div>
        </div>

        <p className="mb-5 text-xs text-[#777]">{total} products</p>

        {loadingProducts ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl bg-[#eee8f3]" />
            ))}
          </div>
        ) : list.length ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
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
  const id = String(slugAndId || "").replace(/^.*-/, "");
  const { products, add, toggleWish, wishlist, user, refreshProducts, notify } = useStore();
  const [detail, setDetail] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);

  const [reviewForm, setReviewForm] = useState({ rating: 5, title: "", comment: "" });
  const [reviewSort, setReviewSort] = useState("newest");
  const [reviewFilterStar, setReviewFilterStar] = useState(0);
  const [eligibility, setEligibility] = useState(null);
  const [submittingReview, setSubmittingReview] = useState(false);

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
  }, [id]);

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
      <main className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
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
        title={`${p.name} — VIBE.pk`}
        description={p.description || `${p.name} at VIBE.pk`}
        canonical={canonicalUrl}
        image={p.image_url}
        type="product"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: p.name,
          description: p.description || "",
          image: p.image_url ? [p.image_url] : [],
          sku: p.sku,
          offers: {
            "@type": "Offer",
            priceCurrency: "PKR",
            price: p.price,
            availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
        }}
      />
    <main className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8">
      <p className="mb-8 text-xs text-[#888]">
        <Link to="/" className="hover:text-vibe">HOME</Link> /{" "}
        <Link to={`/shop?category=${encodeURIComponent(p.category)}`} className="hover:text-vibe">
          {p.category.toUpperCase()}
        </Link>{" "}
        / {p.name.toUpperCase()}
      </p>

      <div className="grid gap-10 md:grid-cols-2">
        <div
          className={`group grid min-h-[360px] place-items-center rounded-3xl sm:min-h-[500px] ${p.color}`}
        >
          <ProductVisual
            product={p}
            sizeClass="text-[150px] sm:text-[200px]"
            imgClass="h-72 w-72 object-contain sm:h-96 sm:w-96"
          />
        </div>

        <div className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-lime px-3 py-1 text-[10px] font-extrabold text-ink">
              {p.tag}
            </span>
            <span className="text-[11px] font-semibold text-[#8c8495]">SKU: {p.sku}</span>
          </div>

          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
            {p.name}
          </h1>

          <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-600">
            <Star size={14} fill="currentColor" /> <b>{p.rating}</b> / 5{" "}
            <span className="text-[#999]">
              · {reviews.length || p.reviews_count || 0} verified community{" "}
              {(reviews.length || p.reviews_count || 0) === 1 ? "review" : "reviews"}
            </span>
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <b className="text-2xl">{money(p.price)}</b>
            {p.was > p.price && (
              <span className="text-sm text-[#aaa] line-through">{money(p.was)}</span>
            )}
            {savePct > 0 && (
              <span className="rounded-full bg-lime px-3 py-1 text-[10px] font-extrabold">
                SAVE {savePct}%
              </span>
            )}
          </div>

          <div className="mt-4">
            {soldOut ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
                Out of stock
              </span>
            ) : p.stock <= 5 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                Hurry — only {p.stock} left in stock!
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                In stock ({p.stock} available) · Ready to dispatch
              </span>
            )}
          </div>

          <p className="mt-6 text-sm leading-7 text-[#68636e]">{p.description}</p>

          <div className="mt-7 flex items-center gap-3">
            <div className="flex items-center rounded-lg border border-[#e8e1ee]">
              <button
                className="p-3 disabled:opacity-40"
                disabled={soldOut || qty <= 1}
                onClick={() => setQty(Math.max(1, qty - 1))}
                aria-label="Decrease quantity"
              >
                <Minus size={14} />
              </button>
              <span className="min-w-8 text-center text-sm font-bold">{qty}</span>
              <button
                className="p-3 disabled:opacity-40"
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
              className="flex-1 rounded-lg bg-vibe px-5 py-4 text-xs font-extrabold text-white transition hover:bg-indigo disabled:cursor-not-allowed disabled:bg-[#ccc]"
            >
              {soldOut ? "SOLD OUT" : "ADD TO BAG"}
            </button>

            <button
              onClick={() => toggleWish(p.id)}
              className="rounded-lg border border-[#e8e1ee] p-4 transition hover:border-vibe"
              aria-label="Save to wishlist"
            >
              <Heart
                size={18}
                fill={wishlist.includes(p.id) ? "#8A2BE2" : "none"}
                color={wishlist.includes(p.id) ? "#8A2BE2" : "currentColor"}
              />
            </button>
          </div>

          <div className="mt-8 grid gap-4 border-t border-[#eee8f3] pt-6 text-xs text-[#6b6572] sm:grid-cols-3">
            <span className="flex items-center gap-2">
              <Truck size={17} className="text-vibe" /> Delivery across Pakistan
            </span>
            <span className="flex items-center gap-2">
              <RotateCcw size={17} className="text-vibe" /> 7-day easy returns
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck size={17} className="text-vibe" /> COD & Secure Wallets
            </span>
          </div>
        </div>
      </div>

      {/* Customer Reviews */}
      <section className="mt-16 grid gap-10 border-t border-[#eee8f3] pt-12 lg:grid-cols-[1.2fr_.8fr]">
        <div>
          <SectionTitle
            eyebrow="COMMUNITY CHECK"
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

      <section className="py-16">
        <SectionTitle eyebrow="MORE TO LOVE" title="You may also vibe with" />
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {products
            .filter((x) => x.id !== p.id)
            .slice(0, 4)
            .map((x) => (
              <ProductCard key={x.id} p={x} />
            ))}
        </div>
      </section>
    </main>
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
      <PageIntro
        crumb="HOME / SAVED ITEMS"
        title="Your wishlist"
        sub="Save the things you love for later."
      />
      <main className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8">
        {list.length ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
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
  const { cart, updateQty, remove, appliedPromo, setAppliedPromo, notify } = useStore();
  const [promoInput, setPromoInput] = useState(appliedPromo?.code || "");
  const [checkingPromo, setCheckingPromo] = useState(false);

  const subtotal = cart.reduce((s, x) => s + x.price * x.qty, 0);
  const promoEligible = Boolean(appliedPromo && subtotal >= appliedPromo.min_order);
  const freeShipByPromo = Boolean(promoEligible && appliedPromo.free_shipping);
  const delivery = subtotal === 0 || subtotal >= 3000 || freeShipByPromo ? 0 : 250;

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

  const total = Math.max(0, subtotal - discount) + delivery;
  const freeDeliveryRemaining = freeShipByPromo ? 0 : Math.max(0, 3000 - subtotal);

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
      <PageIntro
        crumb="HOME / YOUR BAG"
        title="Your shopping bag"
        sub="All your good finds, in one place."
      />
      <main className="mx-auto grid max-w-[1200px] gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_370px]">
        {cart.length === 0 ? (
          <div className="lg:col-span-2">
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

            <aside className="h-fit rounded-2xl border border-[#eee8f3] p-6">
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

              <div className="mt-6 flex justify-between text-sm text-[#68636e]">
                <span>Subtotal</span>
                <b className="text-ink">{money(subtotal)}</b>
              </div>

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
  const { cart, clearCart, user, appliedPromo, refreshProducts, notify } = useStore();
  const navigate = useNavigate();

  const nameParts = (user?.name || "").trim().split(" ");
  const [form, setForm] = useState({
    first_name: nameParts[0] || "",
    last_name: nameParts.slice(1).join(" ") || "",
    email: user?.email || "",
    phone: user?.phone || "",
    street_address: user?.address || "",
    city: user?.city || "Karachi",
    postal_code: "",
    notes: "",
  });

  useEffect(() => {
    if (user) {
      const parts = (user.name || "").trim().split(" ");
      setForm((prev) => ({
        ...prev,
        first_name: prev.first_name || parts[0] || "",
        last_name: prev.last_name || parts.slice(1).join(" ") || "",
        email: prev.email || user.email || "",
        phone: prev.phone || user.phone || "",
        street_address: prev.street_address || user.address || "",
        city: prev.city || user.city || "Karachi",
      }));
    }
  }, [user]);

  const [payment, setPayment] = useState("cod");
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
  const delivery = cart.length === 0 || freeShipByPromo ? 0 : Number(shippingQuote.fee ?? (subtotal >= 3000 ? 0 : 250));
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
  const total = Math.max(0, subtotal - discount) + delivery;

  // One idempotency key per checkout attempt: double clicks / network retries re-use it,
  // so the server returns the same order instead of creating a duplicate.
  const idemRef = useRef({ sig: "", key: "" });
  const submittingRef = useRef(false);

  const sendCodOtp = async () => {
    if (!form.phone.trim()) {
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
      notify("Verification code sent to your phone.", "success");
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
      const orderBody = {
        ...form,
        payment_method: payment,
        payment_reference: paymentRef,
        cod_verification_token: payment === "cod" ? codToken : "",
        promo_code: appliedPromo?.code && (discount > 0 || appliedPromo.free_shipping) ? appliedPromo.code : "",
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
      <PageIntro
        crumb="HOME / CHECKOUT"
        title="Checkout"
        sub="You're just a few details away from your new favourite things."
      />
      <main className="mx-auto grid max-w-[1200px] gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[1.2fr_.8fr]">
        <form onSubmit={submit} className="space-y-7">
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] px-4 py-3 text-xs">
              <span>Have a VIBE.pk account? Sign in to pre-fill details & save your order history.</span>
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
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+92 300 1234567"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold sm:col-span-2">
                Street address <span className="text-vibe">*</span>
                <input
                  required
                  value={form.street_address}
                  onChange={(e) => setForm({ ...form, street_address: e.target.value })}
                  placeholder="House #, Street, Sector / Block"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold">
                City <span className="text-vibe">*</span>
                <input
                  required
                  list="pk-cities"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Karachi, Lahore, Islamabad..."
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
                <datalist id="pk-cities">
                  <option value="Karachi" />
                  <option value="Lahore" />
                  <option value="Islamabad" />
                  <option value="Rawalpindi" />
                  <option value="Faisalabad" />
                  <option value="Multan" />
                  <option value="Peshawar" />
                  <option value="Quetta" />
                  <option value="Sialkot" />
                </datalist>
              </label>

              <label className="block text-xs font-bold">
                Postal code
                <input
                  value={form.postal_code}
                  onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                  placeholder="Optional (e.g. 75500)"
                  className="mt-2 w-full rounded-lg border border-[#e8e1ee] px-4 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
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
                ...(import.meta.env.VITE_ENABLE_ONLINE_PAYMENTS === "true"
                  ? [
                      ["safepay", "Safepay (Card / Bank / Wallet)", "Instant online checkout via Safepay — verified automatically by webhook."],
                      ["jazzcash", "JazzCash Mobile Wallet", "Pay online via JazzCash gateway or enter TID below."],
                      ["easypaisa", "Easypaisa Mobile Wallet", "Pay online via Easypaisa gateway or enter TID below."],
                    ]
                  : []),
                ...(import.meta.env.VITE_ENABLE_BANK_TRANSFER === "true"
                  ? [["bank", "Bank Transfer (IBFT / Raast)", "Meezan Bank IBAN: PK36MEZN0002340108423000 · Title: VIBE.PK"]]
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

            {payment === "cod" && (
              <div className="mt-4 rounded-xl border border-[#e8e1ee] bg-[#fbf9fd] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-ink">
                      COD Phone Verification
                    </p>
                    <p className="text-[11px] text-[#68636e]">
                      Verify {form.phone || "your phone"} to prevent fake COD orders.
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
