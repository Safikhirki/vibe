import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "../api";

const INITIAL_PRODUCTS = [
  { id: 1, sku: "VB-HD-001", name: "Aura LED Desk Lamp", category: "Home Decor", price: 2999, was: 3999, stock: 24, emoji: "💡", tag: "BEST PRICE", rating: 4.9, description: "A sculptural glow-up for your desk, bedside or reading corner. Minimal design, warm lighting and a compact footprint.", color: "bg-[#F1E7FF]", featured: 1, active: 1 },
  { id: 2, sku: "VB-KT-002", name: "Air Fryer 3.5L", category: "Kitchen", price: 18999, was: 21999, stock: 9, emoji: "🍟", tag: "HOT PICK", rating: 4.8, description: "Crispy favourites with less oil. A compact everyday kitchen essential with easy controls and a generous basket.", color: "bg-[#F4F2DF]", featured: 1, active: 1 },
  { id: 3, sku: "VB-HD-003", name: "Mini Ceramic Vase", category: "Home Decor", price: 1499, was: 1899, stock: 32, emoji: "🏺", tag: "JUST DROPPED", rating: 4.7, description: "A playful statement piece for shelves, desks and coffee tables. Looks good solo or styled with your favourite stems.", color: "bg-[#FCEAF4]", featured: 1, active: 1 },
  { id: 4, sku: "VB-EE-004", name: "Flexi Desk Organizer", category: "Everyday Essentials", price: 1999, was: 2499, stock: 18, emoji: "🗃️", tag: "VIBE PICK", rating: 4.8, description: "Give your everyday setup a reset. Smart compartments keep stationery, tech and little essentials in their place.", color: "bg-[#EAF2E1]", featured: 1, active: 1 },
  { id: 5, sku: "VB-KT-005", name: "Airtight Storage Jars", category: "Kitchen", price: 2499, was: 2999, stock: 15, emoji: "🫙", tag: "SET OF 3", rating: 4.6, description: "Keep pantry staples fresh and your kitchen looking effortlessly organised with this clean, stackable jar set.", color: "bg-[#E8F0F8]", featured: 0, active: 1 },
  { id: 6, sku: "VB-AC-006", name: "Hydro Smart Bottle", category: "Accessories", price: 2199, was: 2799, stock: 4, emoji: "🥤", tag: "TRENDING", rating: 4.9, description: "A reusable bottle made for busy days, study sessions and everywhere in between. Easy to carry and easy to love.", color: "bg-[#E5E9FF]", featured: 1, active: 1 },
  { id: 7, sku: "VB-HD-007", name: "Cloud Cushion", category: "Home Decor", price: 1799, was: 2199, stock: 21, emoji: "☁️", tag: "SOFT TOUCH", rating: 4.7, description: "Add a soft pop of comfort to your room, reading nook or favourite chair.", color: "bg-[#F8E9E2]", featured: 0, active: 1 },
  { id: 8, sku: "VB-AC-008", name: "Portable Mini Fan", category: "Accessories", price: 1299, was: 1599, stock: 3, emoji: "🌀", tag: "UNDER 1500", rating: 4.5, description: "Pocket-friendly refreshment for commutes, campus days and your desk setup.", color: "bg-[#E7F4F2]", featured: 0, active: 1 },
];

const StoreContext = createContext(null);

const USE_DEMO_FALLBACK = import.meta.env.VITE_ENABLE_DEMO_FALLBACK === "true";

export function StoreProvider({ children }) {
  const [products, setProducts] = useState(USE_DEMO_FALLBACK ? INITIAL_PRODUCTS : []);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("vibe_cart") || "[]");
    } catch {
      return [];
    }
  });
  const [wishlist, setWishlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("vibe_wishlist") || "[]");
    } catch {
      return [];
    }
  });
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [buckets, setBuckets] = useState([]);
  const [appliedBuckets, setAppliedBuckets] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("vibe_buckets") || "[]");
    } catch {
      return [];
    }
  });
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, tone = "dark") => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshBuckets = useCallback(async () => {
    try {
      const data = await apiFetch("/api/buckets");
      if (Array.isArray(data.buckets)) {
        setBuckets(data.buckets);
      }
    } catch (err) {
      console.error("Failed to fetch buckets:", err);
    }
  }, []);

  const refreshProducts = useCallback(async () => {
    try {
      setLoadingProducts(true);
      setProductsError("");
      const data = await apiFetch("/api/products?limit=48");
      if (Array.isArray(data.products)) {
        setProducts(
          data.products.length > 0
            ? data.products
            : USE_DEMO_FALLBACK
            ? INITIAL_PRODUCTS
            : []
        );
      }
    } catch (err) {
      console.error("Failed to fetch products:", err);
      setProductsError(err?.message || "Could not load products right now.");
      if (!USE_DEMO_FALLBACK) setProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch("/api/auth/me");
      setUser(data.user || null);
      return data.user || null;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refreshProducts();
    refreshBuckets();
  }, [refreshProducts, refreshBuckets]);

  // Restore session from HttpOnly cookies (with transparent refresh fallback in apiFetch)
  useEffect(() => {
    refreshUser().finally(() => setAuthLoading(false));
  }, [refreshUser]);

  // Sync cart prices/stock with latest DB products
  useEffect(() => {
    if (!products.length || !cart.length) return;
    let changed = false;
    const synced = cart
      .map((item) => {
        const fresh = products.find((p) => p.id === item.id);
        if (!fresh) return item;
        const maxQty = fresh.stock > 0 ? Math.min(item.qty, fresh.stock) : 0;
        if (
          fresh.price !== item.price ||
          fresh.name !== item.name ||
          fresh.stock !== item.stock ||
          maxQty !== item.qty
        ) {
          changed = true;
          return { ...fresh, qty: maxQty };
        }
        return item;
      })
      .filter((x) => x.qty > 0);

    if (changed) {
      setCart(synced);
      localStorage.setItem("vibe_cart", JSON.stringify(synced));
    }
  }, [products]);

  const persistCart = (next) => {
    setCart(next);
    localStorage.setItem("vibe_cart", JSON.stringify(next));
  };

  const persistBuckets = (next) => {
    setAppliedBuckets(next);
    localStorage.setItem("vibe_buckets", JSON.stringify(next));
  };

  // Automatically sync appliedBuckets against live server buckets & drop any whose items left the bag
  useEffect(() => {
    if (!appliedBuckets.length) return;
    const liveById = buckets.length ? new Map(buckets.map((b) => [b.id, b])) : null;
    const qtyByProd = new Map();
    for (const item of cart) {
      qtyByProd.set(item.id, (qtyByProd.get(item.id) || 0) + Number(item.qty || 0));
    }
    let changed = false;
    const remaining = [];
    for (const b of appliedBuckets) {
      const live = liveById ? liveById.get(b.id) : null;
      if (liveById && !live) {
        changed = true;
        continue;
      }
      const source = live || b;
      const reqItems = Array.isArray(source.items) ? source.items : [];
      if (!reqItems.length) {
        changed = true;
        continue;
      }
      const canFulfill = reqItems.every((ri) => {
        const pid = Number(ri.product_id);
        const need = Number(ri.quantity || 1);
        return (qtyByProd.get(pid) || 0) >= need;
      });
      if (!canFulfill) {
        changed = true;
        continue;
      }
      for (const ri of reqItems) {
        const pid = Number(ri.product_id);
        const need = Number(ri.quantity || 1);
        qtyByProd.set(pid, (qtyByProd.get(pid) || 0) - need);
      }
      const nextSavings = Number(source.savings ?? b.savings ?? 0);
      const nextBundlePrice = Number(source.bundle_price ?? b.bundle_price ?? 0);
      const nextOriginalTotal = Number(source.original_total ?? b.original_total ?? 0);
      const nextDeliveryFee =
        source.delivery_fee === null || source.delivery_fee === undefined
          ? null
          : Number(source.delivery_fee);
      if (
        live &&
        (nextSavings !== Number(b.savings) ||
          nextBundlePrice !== Number(b.bundle_price) ||
          nextOriginalTotal !== Number(b.original_total) ||
          nextDeliveryFee !==
            (b.delivery_fee === null || b.delivery_fee === undefined
              ? null
              : Number(b.delivery_fee)) ||
          source.name !== b.name)
      ) {
        changed = true;
      }
      remaining.push({
        id: source.id,
        name: source.name,
        bundle_price: nextBundlePrice,
        original_total: nextOriginalTotal,
        savings: nextSavings,
        delivery_fee: nextDeliveryFee,
        items: reqItems.map((it) => ({
          product_id: it.product_id,
          name: it.name,
          quantity: Number(it.quantity || 1),
        })),
      });
    }
    if (changed || remaining.length !== appliedBuckets.length) {
      persistBuckets(remaining);
    }
  }, [cart, buckets, appliedBuckets]);

  const persistWish = (next) => {
    setWishlist(next);
    if (!user) localStorage.setItem("vibe_wishlist", JSON.stringify(next));
  };

  // Sync wishlist with the server once signed in: merge the browser (guest) wishlist, then adopt server state.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        let local = [];
        try {
          local = JSON.parse(localStorage.getItem("vibe_wishlist") || "[]");
        } catch {}
        const ids = Array.isArray(local)
          ? local.filter((x) => Number.isInteger(x) && x > 0).slice(0, 200)
          : [];
        const data = ids.length
          ? await apiFetch("/api/wishlist/merge", { method: "POST", body: { product_ids: ids } })
          : await apiFetch("/api/wishlist");
        if (cancelled) return;
        setWishlist(data.product_ids || []);
        localStorage.removeItem("vibe_wishlist");
      } catch (err) {
        console.error("Wishlist sync failed:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const add = (product, qty = 1) => {
    const live = products.find((p) => p.id === product.id) || product;
    if (live.stock <= 0) {
      notify(`"${live.name}" is currently out of stock.`, "error");
      return;
    }
    const found = cart.find((x) => x.id === live.id);
    const currentQty = found ? found.qty : 0;
    if (currentQty + qty > live.stock) {
      notify(`Only ${live.stock} unit(s) of "${live.name}" available in stock.`, "error");
      const capped = live.stock;
      if (capped <= currentQty) return;
      persistCart(
        found
          ? cart.map((x) => (x.id === live.id ? { ...live, qty: capped } : x))
          : [...cart, { ...live, qty: capped }]
      );
      return;
    }
    persistCart(
      found
        ? cart.map((x) => (x.id === live.id ? { ...live, qty: x.qty + qty } : x))
        : [...cart, { ...live, qty }]
    );
    notify(`Added ${live.name} to your bag ✨`, "success");
  };

  const addBucket = (bucket) => {
    if (!bucket || !Array.isArray(bucket.items) || !bucket.items.length) return;
    // Check stock for all items in the bucket first
    const nextCart = cart.map((c) => ({ ...c }));
    for (const ri of bucket.items) {
      const live = products.find((p) => p.id === ri.product_id) || ri;
      const needQty = Number(ri.quantity || 1);
      if (Number(live.stock || 0) <= 0) {
        notify(`"${live.name}" in this bucket is out of stock.`, "error");
        return;
      }
      const existing = nextCart.find((x) => x.id === live.id);
      const currentQty = existing ? existing.qty : 0;
      if (currentQty + needQty > Number(live.stock || 0)) {
        notify(`Not enough stock for "${live.name}" (${live.stock} left).`, "error");
        return;
      }
      if (existing) {
        existing.qty += needQty;
      } else {
        nextCart.push({ ...live, qty: needQty });
      }
    }
    persistCart(nextCart);
    const alreadyIds = appliedBuckets.filter((b) => b.id === bucket.id);
    if (alreadyIds.length === 0) {
      persistBuckets([
        ...appliedBuckets,
        {
          id: bucket.id,
          name: bucket.name,
          bundle_price: Number(bucket.bundle_price),
          original_total: Number(bucket.original_total),
          savings: Number(bucket.savings),
          delivery_fee: bucket.delivery_fee === null || bucket.delivery_fee === undefined ? null : Number(bucket.delivery_fee),
          items: bucket.items.map((it) => ({
            product_id: it.product_id,
            name: it.name,
            quantity: Number(it.quantity || 1),
          })),
        },
      ]);
    }
    notify(`Added "${bucket.name}" bucket — saving Rs. ${Number(bucket.savings || 0).toLocaleString()}!`, "success");
  };

  const removeBucket = (bucketId) => {
    persistBuckets(appliedBuckets.filter((b) => b.id !== bucketId));
    notify("Removed bucket deal from bag");
  };

  const toggleWish = async (id) => {
    const exists = wishlist.includes(id);
    const next = exists ? wishlist.filter((x) => x !== id) : [...wishlist, id];
    persistWish(next);
    notify(exists ? "Removed from wishlist" : "Saved to your wishlist ♡");
    if (user) {
      try {
        const data = await apiFetch(`/api/wishlist/${id}`, {
          method: exists ? "DELETE" : "PUT",
        });
        setWishlist(data.product_ids || next);
      } catch {
        setWishlist(wishlist);
        notify("Could not update your wishlist. Please try again.", "error");
      }
    }
  };

  const updateQty = (id, delta) => {
    const live = products.find((p) => p.id === id);
    const target = cart.find((x) => x.id === id);
    if (!target) return;
    const nextQty = target.qty + delta;
    if (live && nextQty > live.stock) {
      notify(`Only ${live.stock} unit(s) available in stock.`, "error");
      return;
    }
    persistCart(
      cart.map((x) => (x.id === id ? { ...x, qty: nextQty } : x)).filter((x) => x.qty > 0)
    );
  };

  const remove = (id) => {
    persistCart(cart.filter((x) => x.id !== id));
    notify("Removed item from bag");
  };

  const clearCart = () => {
    persistCart([]);
    persistBuckets([]);
    setAppliedPromo(null);
  };

  const login = async (email, password) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    if (data.requires2fa || data.requires2faSetup) {
      return data;
    }
    setUser(data.user);
    notify(`Welcome back, ${data.user.name.split(" ")[0]}!`, "success");
    return data;
  };

  const completeTwoFactorLogin = async (challengeToken, code) => {
    const data = await apiFetch("/api/auth/2fa/verify-login", {
      method: "POST",
      body: { challengeToken, code },
    });
    setUser(data.user);
    notify(`Signed in with 2FA, ${data.user.name.split(" ")[0]}!`, "success");
    return data;
  };

  const initTwoFactorBootstrap = async (setupToken) => {
    return apiFetch("/api/auth/2fa/bootstrap-init", {
      method: "POST",
      body: { setupToken },
    });
  };

  const confirmTwoFactorBootstrap = async (setupToken, code) => {
    const data = await apiFetch("/api/auth/2fa/bootstrap-confirm", {
      method: "POST",
      body: { setupToken, code },
    });
    setUser(data.user);
    notify("Two-factor authentication enabled!", "success");
    return data;
  };

  const register = async (payload) => {
    const data = await apiFetch("/api/auth/register", {
      method: "POST",
      body: payload,
    });
    setUser(data.user);
    notify(
      `Welcome to Vibe It, ${data.user.name.split(" ")[0]}! Check your email to verify your account.`,
      "success"
    );
    return data.user;
  };

  const updateProfile = async (payload) => {
    const data = await apiFetch("/api/auth/me", {
      method: "PATCH",
      body: payload,
    });
    setUser(data.user);
    notify("Profile details saved!", "success");
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch("/api/auth/logout", {
        method: "POST",
        body: {},
      });
    } catch {}
    setUser(null);
    setWishlist([]);
    notify("Signed out of your account.");
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        loadingProducts,
        productsError,
        refreshProducts,
        user,
        setUser,
        refreshUser,
        authLoading,
        login,
        completeTwoFactorLogin,
        initTwoFactorBootstrap,
        confirmTwoFactorBootstrap,
        register,
        updateProfile,
        logout,
        cart,
        wishlist,
        add,
        toggleWish,
        updateQty,
        remove,
        clearCart,
        appliedPromo,
        setAppliedPromo,
        buckets,
        refreshBuckets,
        appliedBuckets,
        addBucket,
        removeBucket,
        toast,
        notify,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);
