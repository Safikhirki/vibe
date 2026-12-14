import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, getToken, setToken } from "../api";

const INITIAL_PRODUCTS = [
  { id: 1, sku: "VB-HD-001", name: "Aura LED Desk Lamp", category: "Home Decor", price: 2999, was: 3999, stock: 24, emoji: "💡", tag: "BESTSELLER", rating: 4.9, description: "A sculptural glow-up for your desk, bedside or reading corner. Minimal design, warm lighting and a compact footprint.", color: "bg-[#F1E7FF]", featured: 1, active: 1 },
  { id: 2, sku: "VB-KT-002", name: "Air Fryer 3.5L", category: "Kitchen", price: 18999, was: 21999, stock: 9, emoji: "🍟", tag: "HOT PICK", rating: 4.8, description: "Crispy favourites with less oil. A compact everyday kitchen essential with easy controls and a generous basket.", color: "bg-[#F4F2DF]", featured: 1, active: 1 },
  { id: 3, sku: "VB-HD-003", name: "Mini Ceramic Vase", category: "Home Decor", price: 1499, was: 1899, stock: 32, emoji: "🏺", tag: "JUST DROPPED", rating: 4.7, description: "A playful statement piece for shelves, desks and coffee tables. Looks good solo or styled with your favourite stems.", color: "bg-[#FCEAF4]", featured: 1, active: 1 },
  { id: 4, sku: "VB-EE-004", name: "Flexi Desk Organizer", category: "Everyday Essentials", price: 1999, was: 2499, stock: 18, emoji: "🗃️", tag: "VIBE PICK", rating: 4.8, description: "Give your everyday setup a reset. Smart compartments keep stationery, tech and little essentials in their place.", color: "bg-[#EAF2E1]", featured: 1, active: 1 },
  { id: 5, sku: "VB-KT-005", name: "Airtight Storage Jars", category: "Kitchen", price: 2499, was: 2999, stock: 15, emoji: "🫙", tag: "SET OF 3", rating: 4.6, description: "Keep pantry staples fresh and your kitchen looking effortlessly organised with this clean, stackable jar set.", color: "bg-[#E8F0F8]", featured: 0, active: 1 },
  { id: 6, sku: "VB-AC-006", name: "Hydro Smart Bottle", category: "Accessories", price: 2199, was: 2799, stock: 4, emoji: "🥤", tag: "TRENDING", rating: 4.9, description: "A reusable bottle made for busy days, study sessions and everywhere in between. Easy to carry and easy to love.", color: "bg-[#E5E9FF]", featured: 1, active: 1 },
  { id: 7, sku: "VB-HD-007", name: "Cloud Cushion", category: "Home Decor", price: 1799, was: 2199, stock: 21, emoji: "☁️", tag: "SOFT TOUCH", rating: 4.7, description: "Add a soft pop of comfort to your room, reading nook or favourite chair.", color: "bg-[#F8E9E2]", featured: 0, active: 1 },
  { id: 8, sku: "VB-AC-008", name: "Portable Mini Fan", category: "Accessories", price: 1299, was: 1599, stock: 3, emoji: "🌀", tag: "UNDER 1500", rating: 4.5, description: "Pocket-friendly refreshment for commutes, campus days and your desk setup.", color: "bg-[#E7F4F2]", featured: 0, active: 1 },
];

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [products, setProducts] = useState(INITIAL_PRODUCTS);
  const [loadingProducts, setLoadingProducts] = useState(false);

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
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, tone = "dark") => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshProducts = useCallback(async () => {
    try {
      setLoadingProducts(true);
      const data = await apiFetch("/api/products");
      setProducts(data.products || []);
    } catch (err) {
      console.error("Failed to fetch products:", err);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  // Restore user session if token exists
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }
    apiFetch("/api/auth/me")
      .then((data) => {
        if (data.user) setUser(data.user);
        else setToken("");
      })
      .catch(() => setToken(""))
      .finally(() => setAuthLoading(false));
  }, []);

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

  const persistWish = (next) => {
    setWishlist(next);
    localStorage.setItem("vibe_wishlist", JSON.stringify(next));
  };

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

  const toggleWish = (id) => {
    const exists = wishlist.includes(id);
    persistWish(exists ? wishlist.filter((x) => x !== id) : [...wishlist, id]);
    notify(exists ? "Removed from wishlist" : "Saved to your wishlist ♡");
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
    setAppliedPromo(null);
  };

  const login = async (email, password) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
    notify(`Welcome back, ${data.user.name.split(" ")[0]}!`, "success");
    return data.user;
  };

  const register = async (payload) => {
    const data = await apiFetch("/api/auth/register", {
      method: "POST",
      body: payload,
    });
    setToken(data.token);
    setUser(data.user);
    notify(`Welcome to VIBE.pk, ${data.user.name.split(" ")[0]}!`, "success");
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

  const logout = () => {
    setToken("");
    setUser(null);
    notify("Signed out of your account.");
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        loadingProducts,
        refreshProducts,
        user,
        authLoading,
        login,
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
        toast,
        notify,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);
