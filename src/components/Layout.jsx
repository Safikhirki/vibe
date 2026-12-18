import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "./BrandLogo";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Heart,
  ShoppingBag,
  User,
  LayoutDashboard,
  Instagram,
  Facebook,
  PackageSearch,
  Search,
  SlidersHorizontal,
  Check,
  LogOut,
  Settings,
  ChevronRight,
} from "lucide-react";

export const SORT_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "low", label: "Price: low to high" },
  { value: "high", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
];
import { useStore } from "../context/StoreContext";
import { apiFetch, money } from "../api";

function itemProductPath(product) {
  const slug =
    String(product?.name || "product")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "product";
  return `/product/${slug}-${product.id}`;
}

export function ProductVisual({ product, sizeClass = "text-[76px] sm:text-[92px]", imgClass = "h-36 w-36 object-contain" }) {
  if (product?.image_url) {
    return (
      <img
        src={product.image_url}
        alt={product.name}
        className={`product-shadow transition duration-300 group-hover:scale-[1.02] ${imgClass}`}
      />
    );
  }
  return (
    <span className={`product-shadow select-none transition duration-300 group-hover:scale-[1.03] ${sizeClass}`}>
      {product?.emoji || "✨"}
    </span>
  );
}

export function ToastBanner() {
  const { toast } = useStore();
  if (!toast) return null;
  const toneStyles =
    toast.tone === "error"
      ? "bg-rose-600 text-white"
      : toast.tone === "success"
      ? "bg-ink text-white border border-lime/40"
      : "bg-ink text-white";

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-[fadeIn_.2s_ease-out]">
      <div className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-bold shadow-xl ${toneStyles}`}>
        <span className="h-2 w-2 rounded-full bg-lime" />
        <span>{toast.message}</span>
      </div>
    </div>
  );
}

export function Header() {
  const { cart, wishlist, user, products, logout } = useStore();
  const [notificationsList, setNotificationsList] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = async () => {
    try {
      const data = await apiFetch("/api/notifications");
      setNotificationsList(Array.isArray(data?.notifications) ? data.notifications : []);
      setUnreadCount(Number(data?.unread_count || 0));
    } catch {
      // silent background polling
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") loadNotifications();
    }, 30000);
    return () => clearInterval(timer);
  }, [user?.id]);

  const handleOpenNotification = async (n) => {
    setOpenMenu(null);
    if (user && !n.is_read) {
      try {
        await apiFetch(`/api/notifications/${n.id}/read`, { method: "POST" });
        setNotificationsList((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore read error on navigation
      }
    }
    if (n.link_url) {
      if (/^https?:\/\//i.test(n.link_url)) {
        window.open(n.link_url, "_blank", "noopener,noreferrer");
      } else {
        navigate(n.link_url);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    setMarkingAll(true);
    try {
      await apiFetch("/api/notifications/read-all", { method: "POST" });
      setNotificationsList((prev) => prev.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    } finally {
      setMarkingAll(false);
    }
  };
  const [pastHero, setPastHero] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [typedPlaceholder, setTypedPlaceholder] = useState("");
  const [sortOpen, setSortOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const menuTimerRef = useRef(null);
  const sortRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === "/";
  const isAdmin = location.pathname.startsWith("/admin");
  const isProductDetail = location.pathname.startsWith("/product/");
  const showSortFilter = location.pathname === "/shop";
  const activeSort = new URLSearchParams(location.search).get("sort") || "featured";

  const showMenu = (name) => {
    if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
    setOpenMenu(name);
  };

  const hideMenu = () => {
    if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
    menuTimerRef.current = setTimeout(() => setOpenMenu(null), 160);
  };

  useEffect(() => {
    return () => {
      if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isAdmin) {
      setPastHero(false);
      return;
    }
    const onScroll = () => {
      const threshold = isHome ? window.innerHeight * 0.72 : 40;
      setPastHero(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [location.pathname, isHome, isAdmin]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (sortRef.current && !sortRef.current.contains(e.target)) {
        setSortOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const bagCount = cart.reduce((s, x) => s + x.qty, 0);
  const isTransparentHeader = isHome;
  const lightLogo = isTransparentHeader && !pastHero;
  const showGlassSearch = !isAdmin && pastHero;

  useEffect(() => {
    if (!showGlassSearch || searchText) {
      setTypedPlaceholder("");
      return;
    }
    const target = "Search your vibe";
    let idx = 0;
    let deleting = false;
    let timer;
    const tick = () => {
      if (!deleting) {
        idx += 1;
        setTypedPlaceholder(target.slice(0, idx));
        if (idx >= target.length) {
          deleting = true;
          timer = setTimeout(tick, 1800);
          return;
        }
        timer = setTimeout(tick, 90);
      } else {
        idx -= 1;
        setTypedPlaceholder(target.slice(0, idx));
        if (idx <= 0) {
          deleting = false;
          timer = setTimeout(tick, 450);
          return;
        }
        timer = setTimeout(tick, 50);
      }
    };
    timer = setTimeout(tick, 150);
    return () => clearTimeout(timer);
  }, [showGlassSearch, searchText]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setSearchText(params.get("search") || "");
    setSortOpen(false);
  }, [location.pathname, location.search]);

  const userInitial = user?.name ? user.name.trim().charAt(0).toUpperCase() : "";

  const handleHeaderSearch = (e) => {
    e.preventDefault();
    const next = new URLSearchParams();
    const q = searchText.trim();
    const cat = new URLSearchParams(location.search).get("category");
    if (cat) next.set("category", cat);
    if (q) next.set("search", q);
    if (activeSort && activeSort !== "featured") next.set("sort", activeSort);
    const qs = next.toString();
    navigate(qs ? `/shop?${qs}` : "/shop");
  };

  const handleSelectSort = (val) => {
    setSortOpen(false);
    const next = new URLSearchParams(location.pathname === "/shop" ? location.search : "");
    const q = searchText.trim();
    if (q) next.set("search", q);
    if (val === "featured") next.delete("sort");
    else next.set("sort", val);
    const qs = next.toString();
    navigate(qs ? `/shop?${qs}` : "/shop");
  };

  const wishPreview = wishlist
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean)
    .slice(0, 3);
  const cartPreview = cart.slice(0, 3);
  const bagSubtotal = cart.reduce((s, x) => s + x.price * x.qty, 0);

  return (
    <>
      {!isHome && !isAdmin && (
        <div
          className={`gradient-vibe py-2 text-center text-[11px] font-bold tracking-wide text-white sm:text-xs ${
            isProductDetail ? "hidden md:block" : ""
          }`}
        >
          FREE DELIVERY ON ORDERS ABOVE RS. 3,000 <span className="mx-2 text-lime">✦</span> SHOP SMART. LIVE VIBE.
        </div>
      )}

      <header
        className={`${
          isTransparentHeader ? "fixed left-0 right-0 top-0" : "sticky top-0"
        } ${
          isProductDetail ? "hidden md:block" : ""
        } z-40 transition-colors duration-300 ${
          isAdmin
            ? "border-b border-[#eee8f3] bg-white/95 backdrop-blur"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className={`mx-auto flex h-[76px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 ${isAdmin ? "max-w-[1520px] sm:px-8" : "max-w-[1320px]"}`}>
          {isAdmin ? (
            <>
              <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                <Link
                  to="/"
                  className="font-display text-[30px] font-extrabold tracking-[-2.5px] text-vibe sm:text-[34px]"
                >
                  <BrandLogo variant="color" className="h-8 w-auto sm:h-9" />
                </Link>
                <span className="whitespace-nowrap rounded-lg border border-vibe/25 bg-[#f3ebff] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-vibe sm:text-[11px]">
                  Admin Panel
                </span>
              </div>

              <div className="hidden min-w-0 flex-1 justify-center px-4 md:flex">
                <form
                  onSubmit={handleHeaderSearch}
                  className="flex w-full max-w-[420px] items-center gap-2 rounded-full border border-[#e8e1ee] bg-[#fbf9fd] py-2 pl-4 pr-4 text-ink transition focus-within:border-vibe focus-within:bg-white focus-within:shadow-sm"
                >
                  <Search size={16} className="shrink-0 text-vibe" />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search products or store..."
                    aria-label="Search store"
                    className="min-w-0 flex-1 bg-transparent text-xs font-medium text-ink placeholder-[#8c8495] outline-none sm:text-sm"
                  />
                </form>
              </div>
            </>
          ) : (
            <div className="relative flex min-w-0 flex-1 items-center">
              <Link
                to="/"
                aria-hidden={showGlassSearch}
                tabIndex={showGlassSearch ? -1 : 0}
                className={`font-display text-[32px] font-extrabold tracking-[-2.5px] transition-all duration-300 sm:text-[34px] ${
                  lightLogo ? "text-white drop-shadow-sm" : "text-vibe"
                } ${
                  showGlassSearch
                    ? "pointer-events-none -translate-y-2 scale-95 opacity-0"
                    : "translate-y-0 scale-100 opacity-100"
                }`}
              >
                <BrandLogo variant={lightLogo ? "white" : "color"} className="h-8 w-auto sm:h-9" />
              </Link>

              <form
                ref={sortRef}
                onSubmit={handleHeaderSearch}
                aria-hidden={!showGlassSearch}
                className={`absolute left-0 flex w-full max-w-[320px] items-center gap-2 rounded-full border border-white/60 bg-white/75 py-1.5 pl-3.5 ${
                  showSortFilter ? "pr-1.5" : "pr-3.5"
                } text-ink shadow-[0_8px_28px_rgba(10,10,10,0.12)] backdrop-blur-xl transition-all duration-300 sm:max-w-[380px] ${
                  showGlassSearch
                    ? "translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none translate-y-2 scale-95 opacity-0"
                }`}
              >
                <Search size={16} className="shrink-0 text-vibe" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={typedPlaceholder}
                  aria-label="Search your vibe"
                  tabIndex={showGlassSearch ? 0 : -1}
                  className="min-w-0 flex-1 bg-transparent py-1 text-xs font-medium text-ink placeholder-[#7a7185] outline-none sm:text-sm"
                />
                {showSortFilter && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSortOpen((o) => !o)}
                      tabIndex={showGlassSearch ? 0 : -1}
                      aria-label="Filter and sort"
                      aria-expanded={sortOpen}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${
                        sortOpen || activeSort !== "featured"
                          ? "bg-vibe text-white"
                          : "text-[#5c5663] hover:bg-[#f3ebff] hover:text-vibe"
                      }`}
                    >
                      <SlidersHorizontal size={14} />
                    </button>

                    {sortOpen && showGlassSearch && (
                      <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-52 overflow-hidden rounded-2xl border border-[#e8e1ee] bg-white p-1.5 shadow-[0_14px_34px_rgba(10,10,10,0.16)]">
                        {SORT_OPTIONS.map((opt) => {
                          const active = activeSort === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleSelectSort(opt.value)}
                              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                                active
                                  ? "bg-[#f3ebff] text-vibe"
                                  : "text-ink hover:bg-[#fbf9fd]"
                              }`}
                            >
                              <span>{opt.label}</span>
                              {active && <Check size={14} className="shrink-0 text-vibe" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </form>
            </div>
          )}

          <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
            {user?.role === "admin" && !isAdmin && (
              <NavLink
                to="/admin"
                id="nav-admin-link"
                className={({ isActive }) =>
                  `hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-extrabold tracking-wide transition sm:inline-flex ${
                    isActive
                      ? "bg-lime text-ink"
                      : lightLogo
                      ? "bg-white/15 text-white backdrop-blur hover:bg-white hover:text-ink"
                      : "bg-[#f3ebff] text-vibe hover:bg-vibe hover:text-white"
                  }`
                }
              >
                <LayoutDashboard size={12} /> ADMIN
              </NavLink>
            )}

            <div
              className="relative flex items-center gap-0.5 rounded-full border border-black/5 bg-white p-1 text-ink shadow-[0_8px_24px_rgba(10,10,10,0.12)]"
              onMouseLeave={hideMenu}
            >
              <div onMouseEnter={() => { showMenu("notifications"); loadNotifications(); }}>
                <button
                  type="button"
                  onClick={() => {
                    if (openMenu === "notifications") setOpenMenu(null);
                    else { showMenu("notifications"); loadNotifications(); }
                  }}
                  className={`relative grid h-9 w-9 place-items-center rounded-full transition duration-150 active:scale-95 ${
                    openMenu === "notifications"
                      ? "bg-[#f3ebff] text-vibe"
                      : "hover:bg-[#f3ebff] hover:text-vibe"
                  }`}
                  aria-label="Notifications"
                >
                  <Bell size={18} />
                  {unreadCount > 0 && (
                    <b className="absolute right-0 top-0 grid h-4 min-w-[16px] place-items-center rounded-full bg-vibe px-1 text-[9px] font-extrabold text-white shadow-sm">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </b>
                  )}
                </button>
              </div>

              <div onMouseEnter={() => showMenu("wishlist")}>
                <Link
                  to="/wishlist"
                  onClick={() => setOpenMenu(null)}
                  className={`relative grid h-9 w-9 place-items-center rounded-full transition duration-150 active:scale-95 ${
                    openMenu === "wishlist"
                      ? "bg-[#f3ebff] text-vibe"
                      : "hover:bg-[#f3ebff] hover:text-vibe"
                  }`}
                  aria-label="Wishlist"
                >
                  <Heart size={18} />
                  {wishlist.length > 0 && (
                    <b className="absolute right-0 top-0 grid h-4 min-w-[16px] place-items-center rounded-full bg-lime px-1 text-[9px] font-extrabold text-ink">
                      {wishlist.length}
                    </b>
                  )}
                </Link>
              </div>

              <div onMouseEnter={() => showMenu("cart")}>
                <Link
                  to="/cart"
                  id="nav-cart-link"
                  onClick={() => setOpenMenu(null)}
                  className={`relative grid h-9 w-9 place-items-center rounded-full transition duration-150 active:scale-95 ${
                    openMenu === "cart"
                      ? "bg-[#f3ebff] text-vibe"
                      : "hover:bg-[#f3ebff] hover:text-vibe"
                  }`}
                  aria-label="Shopping bag"
                >
                  <ShoppingBag size={18} />
                  {bagCount > 0 && (
                    <b className="absolute right-0 top-0 grid h-4 min-w-[16px] place-items-center rounded-full bg-lime px-1 text-[9px] font-extrabold text-ink">
                      {bagCount}
                    </b>
                  )}
                </Link>
              </div>

              <div onMouseEnter={() => showMenu("account")}>
                <Link
                  to="/account"
                  id="nav-account-link"
                  onClick={() => setOpenMenu(null)}
                  className={`relative grid h-9 w-9 place-items-center rounded-full transition duration-150 active:scale-95 ${
                    openMenu === "account"
                      ? "bg-[#f3ebff] text-vibe"
                      : "hover:bg-[#f3ebff] hover:text-vibe"
                  }`}
                  aria-label="Account"
                >
                  {user && userInitial ? (
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[10px] font-extrabold text-lime transition">
                      {userInitial}
                    </span>
                  ) : (
                    <User size={18} />
                  )}
                </Link>
              </div>

              {openMenu && (
                <div
                  onMouseEnter={() => showMenu(openMenu)}
                  className="absolute right-0 top-full z-50 pt-2.5"
                >
                  {openMenu === "notifications" && (
                    <div className="relative flex w-[320px] flex-col overflow-hidden rounded-2xl border border-[#e8e1ee] bg-white text-ink shadow-[0_18px_40px_rgba(10,10,10,0.16)] sm:w-[360px]">
                      <div className="flex items-center justify-between border-b border-[#f0eaf5] px-4 py-3">
                        <b className="text-xs font-extrabold">Notifications</b>
                        <span className="rounded-full bg-[#f3ebff] px-2 py-0.5 text-[10px] font-bold text-vibe">
                          {unreadCount} new
                        </span>
                      </div>
                      <div className="max-h-[340px] divide-y divide-[#f3edf8] overflow-y-auto">
                        {notificationsList.length === 0 ? (
                          <p className="px-4 py-8 text-center text-xs text-[#777]">
                            No notifications yet.
                          </p>
                        ) : (
                          notificationsList.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleOpenNotification(n)}
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#faf7fd] ${
                                !n.is_read ? "bg-[#f6f0ff]/70" : "bg-white"
                              }`}
                            >
                              {n.image_url ? (
                                <img
                                  src={n.image_url}
                                  alt=""
                                  className="h-11 w-11 shrink-0 rounded-xl border border-[#eee8f3] object-cover"
                                />
                              ) : (
                                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f3ebff] text-vibe">
                                  <Bell size={16} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="line-clamp-1 text-xs font-extrabold text-ink">
                                    {n.title}
                                  </p>
                                  {!n.is_read && (
                                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-vibe" />
                                  )}
                                </div>
                                {n.body && (
                                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[#68636e]">
                                    {n.body}
                                  </p>
                                )}
                                <p className="mt-1 text-[10px] font-medium text-[#999]">
                                  {n.type === "question_reply" ? "Q&A Reply" : "Announcement"} ·{" "}
                                  {new Date(n.created_at).toLocaleDateString("en-PK", {
                                    day: "numeric",
                                    month: "short",
                                  })}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      {user && unreadCount > 0 && (
                        <button
                          type="button"
                          disabled={markingAll}
                          onClick={handleMarkAllRead}
                          className="border-t border-[#f0eaf5] bg-[#fbf9fd] px-4 py-2.5 text-center text-[11px] font-extrabold text-vibe transition hover:bg-[#f3ebff] disabled:opacity-60"
                        >
                          {markingAll ? "Marking..." : "Mark all as read"}
                        </button>
                      )}
                    </div>
                  )}

                  {openMenu === "wishlist" && (
                    <div className="relative w-[300px] overflow-hidden rounded-2xl border border-[#e8e1ee] bg-white p-3.5 text-ink shadow-[0_18px_40px_rgba(10,10,10,0.16)] sm:w-[340px]">
                      <div className="mb-3 flex items-center justify-between">
                        <b className="text-xs font-extrabold">Wishlist</b>
                        <span className="rounded-full bg-[#f3ebff] px-2 py-0.5 text-[10px] font-bold text-vibe">
                          {wishlist.length} saved
                        </span>
                      </div>
                      {wishPreview.length ? (
                        <div className="relative pb-9">
                          <div className="grid grid-cols-3 gap-2">
                            {wishPreview.map((p) => (
                              <Link
                                key={p.id}
                                to={itemProductPath(p)}
                                onClick={() => setOpenMenu(null)}
                                className="group flex flex-col overflow-hidden rounded-xl border border-[#eee8f3] bg-white p-1.5 transition hover:border-vibe"
                              >
                                <div className={`grid aspect-square w-full place-items-center rounded-lg ${p.color || "bg-[#fbf9fd]"}`}>
                                  {p.image_url ? (
                                    <img src={p.image_url} alt={p.name} className="h-12 w-12 object-contain transition group-hover:scale-105" />
                                  ) : (
                                    <span className="text-2xl transition group-hover:scale-105">{p.emoji || "✨"}</span>
                                  )}
                                </div>
                                <span className="mt-1.5 line-clamp-1 text-[10px] font-bold text-ink">
                                  {p.name}
                                </span>
                                <span className="text-[10px] font-extrabold text-vibe">
                                  {money(p.price)}
                                </span>
                              </Link>
                            ))}
                          </div>
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-16 items-end justify-center bg-gradient-to-t from-white via-white/90 to-transparent">
                            <Link
                              to="/wishlist"
                              onClick={() => setOpenMenu(null)}
                              className="pointer-events-auto rounded-full border border-[#e8e1ee] bg-white px-5 py-1.5 text-[11px] font-extrabold text-ink shadow-sm transition hover:border-vibe hover:text-vibe"
                            >
                              See More
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <div className="py-5 text-center">
                          <p className="text-xs text-[#777]">Your wishlist is empty.</p>
                          <Link
                            to="/shop"
                            onClick={() => setOpenMenu(null)}
                            className="mt-3 inline-flex rounded-full bg-ink px-4 py-2 text-[10px] font-extrabold text-white transition hover:bg-vibe"
                          >
                            Explore Products
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {openMenu === "cart" && (
                    <div className="relative w-[300px] overflow-hidden rounded-2xl border border-[#e8e1ee] bg-white p-3.5 text-ink shadow-[0_18px_40px_rgba(10,10,10,0.16)] sm:w-[340px]">
                      <div className="mb-3 flex items-center justify-between">
                        <b className="text-xs font-extrabold">Shopping Bag ({bagCount})</b>
                        {bagSubtotal > 0 && (
                          <span className="text-[11px] font-extrabold text-vibe">
                            {money(bagSubtotal)}
                          </span>
                        )}
                      </div>
                      {cartPreview.length ? (
                        <div className="relative pb-10">
                          <div className="grid grid-cols-3 gap-2">
                            {cartPreview.map((p) => (
                              <Link
                                key={p.id}
                                to={itemProductPath(p)}
                                onClick={() => setOpenMenu(null)}
                                className="group flex flex-col overflow-hidden rounded-xl border border-[#eee8f3] bg-white p-1.5 transition hover:border-vibe"
                              >
                                <div className={`grid aspect-square w-full place-items-center rounded-lg ${p.color || "bg-[#fbf9fd]"}`}>
                                  {p.image_url ? (
                                    <img src={p.image_url} alt={p.name} className="h-12 w-12 object-contain transition group-hover:scale-105" />
                                  ) : (
                                    <span className="text-2xl transition group-hover:scale-105">{p.emoji || "✨"}</span>
                                  )}
                                </div>
                                <span className="mt-1.5 line-clamp-1 text-[10px] font-bold text-ink">
                                  {p.name}
                                </span>
                                <span className="text-[10px] font-extrabold text-vibe">
                                  {p.qty} × {money(p.price)}
                                </span>
                              </Link>
                            ))}
                          </div>
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-16 items-end justify-center gap-2 bg-gradient-to-t from-white via-white/90 to-transparent">
                            <Link
                              to="/cart"
                              onClick={() => setOpenMenu(null)}
                              className="pointer-events-auto rounded-full border border-[#e8e1ee] bg-white px-4 py-1.5 text-[11px] font-extrabold text-ink shadow-sm transition hover:border-vibe hover:text-vibe"
                            >
                              See More
                            </Link>
                            <Link
                              to="/checkout"
                              onClick={() => setOpenMenu(null)}
                              className="pointer-events-auto rounded-full bg-vibe px-4 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-indigo"
                            >
                              Checkout
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <div className="py-5 text-center">
                          <p className="text-xs text-[#777]">Your bag is empty.</p>
                          <Link
                            to="/shop"
                            onClick={() => setOpenMenu(null)}
                            className="mt-3 inline-flex rounded-full bg-ink px-4 py-2 text-[10px] font-extrabold text-white transition hover:bg-vibe"
                          >
                            Start Shopping
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {openMenu === "account" && (
                    <div className="w-[248px] overflow-hidden rounded-2xl border border-[#e8e1ee] bg-white p-2 text-ink shadow-[0_18px_40px_rgba(10,10,10,0.16)]">
                      {user ? (
                        <div className="mb-1.5 flex items-center gap-2.5 border-b border-[#eee8f3] px-2.5 pb-2.5 pt-1.5">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-extrabold text-lime">
                            {userInitial || "U"}
                          </span>
                          <div className="min-w-0">
                            <b className="block truncate text-xs font-extrabold text-ink">{user.name}</b>
                            <span className="block truncate text-[10px] text-[#777]">{user.email}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="mb-1.5 border-b border-[#eee8f3] px-2.5 pb-2.5 pt-1.5">
                          <b className="block text-xs font-extrabold text-ink">Welcome to VIBE</b>
                          <p className="mt-0.5 text-[10px] text-[#777]">Sign in for orders &amp; saved details.</p>
                          <Link
                            to="/account"
                            onClick={() => setOpenMenu(null)}
                            className="mt-2 inline-flex w-full items-center justify-center rounded-full bg-vibe py-2 text-[11px] font-extrabold text-white transition hover:bg-indigo"
                          >
                            Sign In / Register
                          </Link>
                        </div>
                      )}

                      <div className="grid gap-0.5 text-xs font-bold">
                        <Link
                          to="/account"
                          onClick={() => setOpenMenu(null)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-[#f3ebff] hover:text-vibe"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Settings size={14} /> Profile &amp; Settings
                          </span>
                          <ChevronRight size={13} className="text-[#aaa]" />
                        </Link>
                        <Link
                          to="/track"
                          onClick={() => setOpenMenu(null)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-[#f3ebff] hover:text-vibe"
                        >
                          <span className="inline-flex items-center gap-2">
                            <PackageSearch size={14} /> Track Order
                          </span>
                          <ChevronRight size={13} className="text-[#aaa]" />
                        </Link>
                        <Link
                          to="/wishlist"
                          onClick={() => setOpenMenu(null)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-[#f3ebff] hover:text-vibe"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Heart size={14} /> My Wishlist
                          </span>
                          <ChevronRight size={13} className="text-[#aaa]" />
                        </Link>
                        <Link
                          to="/cart"
                          onClick={() => setOpenMenu(null)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-[#f3ebff] hover:text-vibe"
                        >
                          <span className="inline-flex items-center gap-2">
                            <ShoppingBag size={14} /> Shopping Bag
                          </span>
                          <ChevronRight size={13} className="text-[#aaa]" />
                        </Link>
                        {user?.role === "admin" && (
                          <Link
                            to="/admin"
                            onClick={() => setOpenMenu(null)}
                            className="flex items-center justify-between rounded-xl px-2.5 py-2 text-vibe transition hover:bg-[#f3ebff]"
                          >
                            <span className="inline-flex items-center gap-2">
                              <LayoutDashboard size={14} /> Admin Panel
                            </span>
                            <ChevronRight size={13} />
                          </Link>
                        )}
                        {user && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenu(null);
                              logout();
                            }}
                            className="mt-1 flex w-full items-center gap-2 border-t border-[#eee8f3] px-2.5 pb-1.5 pt-2.5 text-left text-rose-600 transition hover:text-rose-700"
                          >
                            <LogOut size={14} /> Sign Out
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

export function Footer() {
  const { notify, user } = useStore();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/newsletter", {
        method: "POST",
        body: { email },
      });
      notify(res.message || "Thanks for joining the VIBE list!", "success");
      setEmail("");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="mt-20 bg-[#0d0813] text-white">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link to="/" className="font-display text-4xl font-extrabold tracking-[-3px]">
            <BrandLogo variant="white" className="h-9 w-auto" />
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-7 text-[#bdb5c7]">
            Everyday things. Extraordinary vibes. Little upgrades for the way you live across Pakistan.
          </p>
          <div className="mt-5 flex gap-4 text-[#cfc5d8]">
            <Instagram size={20} />
            <Facebook size={20} />
          </div>
        </div>

        <div>
          <h4 className="text-xs font-extrabold tracking-widest">EXPLORE</h4>
          <div className="mt-5 grid gap-3 text-sm text-[#bdb5c7]">
            <Link to="/shop" className="hover:text-white">Shop all</Link>
            <Link to="/shop?category=Kitchen" className="hover:text-white">Kitchen</Link>
            <Link to="/shop?category=Home%20Decor" className="hover:text-white">Home decor</Link>
            <Link to="/shop?category=Accessories" className="hover:text-white">Accessories</Link>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-extrabold tracking-widest">CUSTOMER CARE</h4>
          <div className="mt-5 grid gap-3 text-sm text-[#bdb5c7]">
            <Link to="/track" className="flex items-center gap-1.5 hover:text-white">
              <PackageSearch size={15} /> Track your order
            </Link>
            <Link to="/account" className="hover:text-white">
              {user ? "My account & orders" : "Sign in / Create account"}
            </Link>
            <Link to="/admin" className="hover:text-lime">
              Admin portal
            </Link>
            <a href="mailto:hello@vibeit.pk" className="hover:text-white">
              hello@vibeit.pk
            </a>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-extrabold tracking-widest">GET THE VIBE</h4>
          <p className="mt-4 text-sm text-[#bdb5c7]">
            Fresh finds, new drops and exclusive promo codes.
          </p>
          <form className="mt-4 flex" onSubmit={handleSubscribe}>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email"
              className="min-w-0 flex-1 rounded-l-lg bg-white px-3 py-3 text-sm text-ink outline-none"
            />
            <button
              disabled={submitting}
              className="rounded-r-lg bg-lime px-4 text-xs font-extrabold text-ink transition hover:brightness-95 disabled:opacity-60"
            >
              {submitting ? "..." : "JOIN"}
            </button>
          </form>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 text-center text-xs text-[#aaa]">
        © 2026 Vibe It. All vibes reserved. <span className="mx-2">·</span> Nationwide Delivery Across Pakistan
        <div className="mt-3 flex flex-wrap justify-center gap-4">
          <Link to="/privacy" className="hover:text-white">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-white">Terms</Link>
          <Link to="/returns" className="hover:text-white">Returns</Link>
          <Link to="/cookies" className="hover:text-white">Cookie Notice</Link>
        </div>
      </div>
    </footer>
  );
}
