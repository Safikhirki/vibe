import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Search,
  Heart,
  ShoppingBag,
  Menu,
  X,
  User,
  LayoutDashboard,
  Instagram,
  Facebook,
  PackageSearch,
} from "lucide-react";
import { useStore } from "../context/StoreContext";
import { apiFetch } from "../api";

export function ProductVisual({ product, sizeClass = "text-[76px] sm:text-[92px]", imgClass = "h-36 w-36 object-contain" }) {
  if (product?.image_url) {
    return (
      <img
        src={product.image_url}
        alt={product.name}
        className={`product-shadow transition duration-300 group-hover:scale-105 ${imgClass}`}
      />
    );
  }
  return (
    <span className={`product-shadow select-none transition duration-300 group-hover:scale-110 ${sizeClass}`}>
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
  const { cart, wishlist, user } = useStore();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  const links = [
    ["Shop All", "/shop"],
    ["Home & Living", "/shop?category=Home%20Decor"],
    ["Kitchen", "/shop?category=Kitchen"],
    ["Accessories", "/shop?category=Accessories"],
  ];

  const bagCount = cart.reduce((s, x) => s + x.qty, 0);

  return (
    <>
      <div className="gradient-vibe py-2.5 text-center text-[11px] font-bold tracking-wide text-white sm:text-xs">
        FREE DELIVERY ON ORDERS ABOVE RS. 3,000 <span className="mx-2 text-lime">✦</span> SHOP SMART. LIVE VIBE.
      </div>

      <header className="sticky top-0 z-40 border-b border-[#eee8f3] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-5 px-4 sm:px-6">
          <button
            className="md:hidden"
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
            id="mobile-menu-toggle"
          >
            {open ? <X /> : <Menu />}
          </button>

          <Link
            to="/"
            className="font-display text-[34px] font-extrabold tracking-[-2.5px] text-vibe"
          >
            vibe<span className="text-indigo">.</span>
          </Link>

          <nav className="hidden flex-1 items-center justify-center gap-7 text-[13px] font-bold md:flex">
            {links.map(([title, url]) => {
              const active =
                url === "/shop"
                  ? location.pathname === "/shop" && !location.search
                  : location.pathname + location.search === url;
              return (
                <Link
                  key={title}
                  to={url}
                  className={active ? "text-vibe" : "hover:text-vibe"}
                >
                  {title}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-4">
            {user?.role === "admin" && (
              <NavLink
                to="/admin"
                id="nav-admin-link"
                className={({ isActive }) =>
                  `hidden items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold transition sm:inline-flex ${
                    isActive
                      ? "bg-vibe text-white"
                      : "bg-[#f3ebff] text-vibe hover:bg-vibe hover:text-white"
                  }`
                }
              >
                <LayoutDashboard size={12} /> ADMIN
              </NavLink>
            )}

            <Link
              to="/shop"
              className="hidden sm:block"
              aria-label="Search products"
            >
              <Search size={19} />
            </Link>

            <Link
              to="/account"
              id="nav-account-link"
              className="relative hover:text-vibe"
              aria-label="Account"
              title={user ? user.name : "Account & Orders"}
            >
              <User size={20} />
              {user && (
                <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-vibe" />
              )}
            </Link>

            <Link to="/wishlist" className="relative" aria-label="Wishlist">
              <Heart size={20} />
              {wishlist.length > 0 && (
                <b className="absolute -right-2 -top-2 rounded-full bg-lime px-1.5 text-[10px]">
                  {wishlist.length}
                </b>
              )}
            </Link>

            <Link to="/cart" id="nav-cart-link" className="relative" aria-label="Shopping bag">
              <ShoppingBag size={20} />
              {bagCount > 0 && (
                <b className="absolute -right-2 -top-2 rounded-full bg-lime px-1.5 text-[10px]">
                  {bagCount}
                </b>
              )}
            </Link>
          </div>
        </div>

        {open && (
          <nav className="flex flex-col gap-4 border-t border-[#eee8f3] bg-white px-6 py-5 text-sm font-bold md:hidden">
            {links.map(([t, u]) => (
              <Link onClick={() => setOpen(false)} to={u} key={t}>
                {t}
              </Link>
            ))}
            <Link onClick={() => setOpen(false)} to="/account" className="text-vibe">
              {user ? `My Account (${user.name})` : "Sign In / Register"}
            </Link>
            {user?.role === "admin" && (
              <Link onClick={() => setOpen(false)} to="/admin" className="flex items-center gap-2 text-indigo">
                <LayoutDashboard size={16} /> Admin Dashboard
              </Link>
            )}
          </nav>
        )}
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
            vibe<span className="text-lime">.</span>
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
            <a href="mailto:hello@vibe.pk" className="hover:text-white">
              hello@vibe.pk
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
        © 2026 VIBE.pk. All vibes reserved. <span className="mx-2">·</span> Nationwide Delivery Across Pakistan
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
