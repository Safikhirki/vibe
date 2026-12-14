import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Users,
  Tag,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Search,
  ExternalLink,
  X,
  Lock,
  TrendingUp,
  Mail,
} from "lucide-react";
import { useStore } from "../context/StoreContext";
import {
  apiFetch,
  money,
  CATEGORIES,
  COLOR_SWATCHES,
  STATUS_STYLES,
  PAYMENT_LABELS,
} from "../api";

const EMPTY_PRODUCT = {
  name: "",
  sku: "",
  category: "Home Decor",
  price: 2499,
  was: 2999,
  stock: 15,
  emoji: "✨",
  image_url: "",
  tag: "NEW DROP",
  color: "bg-[#F1E7FF]",
  description: "",
  featured: true,
  active: true,
};

export function AdminDashboard() {
  const { user, authLoading, login, refreshProducts, notify } = useStore();
  const [tab, setTab] = useState("overview");

  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [adminProducts, setAdminProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [promos, setPromos] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [prodSearch, setProdSearch] = useState("");
  const [expandedOrder, setExpandedOrder] = useState(null);

  // Product modal
  const [editingProduct, setEditingProduct] = useState(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Promo form
  const [promoForm, setPromoForm] = useState({
    code: "",
    type: "percent",
    value: 10,
    min_order: 2000,
  });

  // Admin gate login
  const [loginEmail, setLoginEmail] = useState("admin@vibe.pk");
  const [loginPass, setLoginPass] = useState("VibeAdmin123!");
  const [loggingIn, setLoggingIn] = useState(false);

  const loadAll = useCallback(async () => {
    if (user?.role !== "admin") return;
    setLoading(true);
    try {
      const [s, o, p, c, pr, sub] = await Promise.all([
        apiFetch("/api/admin/stats"),
        apiFetch("/api/admin/orders"),
        apiFetch("/api/admin/products"),
        apiFetch("/api/admin/customers"),
        apiFetch("/api/admin/promos"),
        apiFetch("/api/admin/subscribers"),
      ]);
      setStats(s);
      setOrders(o.orders || []);
      setAdminProducts(p.products || []);
      setCustomers(c.customers || []);
      setPromos(pr.promos || []);
      setSubscribers(sub.subscribers || []);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    if (user?.role === "admin") {
      loadAll();
    }
  }, [user, loadAll]);

  if (authLoading) {
    return <div className="py-24 text-center text-sm text-[#777]">Checking credentials...</div>;
  }

  if (!user || user.role !== "admin") {
    const handleGateLogin = async (e) => {
      e.preventDefault();
      setLoggingIn(true);
      try {
        const u = await login(loginEmail, loginPass);
        if (u.role !== "admin") {
          notify("This account does not have Admin permissions.", "error");
        }
      } catch (err) {
        notify(err.message, "error");
      } finally {
        setLoggingIn(false);
      }
    };

    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <div className="rounded-3xl border border-[#eee8f3] bg-white p-8 shadow-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f3ebff] text-vibe">
            <Lock size={22} />
          </div>
          <h1 className="mt-4 text-center font-display text-2xl font-extrabold">
            VIBE.pk Admin Portal
          </h1>
          <p className="mt-2 text-center text-xs leading-5 text-[#777]">
            Sign in with an administrator account to manage inventory, fulfill orders, and configure promo codes.
          </p>

          <form onSubmit={handleGateLogin} className="mt-6 space-y-4">
            <label className="block text-xs font-bold">
              Admin Email
              <input
                required
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
              />
            </label>
            <label className="block text-xs font-bold">
              Password
              <input
                required
                type="password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
              />
            </label>
            <button
              disabled={loggingIn}
              id="admin-gate-submit"
              className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo"
            >
              {loggingIn ? "SIGNING IN..." : "SIGN IN TO ADMIN DASHBOARD →"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // Handlers
  const handleOrderUpdate = async (orderId, patch) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        body: patch,
      });
      notify("Order updated", "success");
      loadAll();
      refreshProducts();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleQuickStock = async (prodId, delta) => {
    try {
      await apiFetch(`/api/admin/products/${prodId}/stock`, {
        method: "PATCH",
        body: { delta },
      });
      loadAll();
      refreshProducts();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const openNewProduct = () => {
    setEditingProduct({ ...EMPTY_PRODUCT });
    setProductModalOpen(true);
  };

  const openEditProduct = (p) => {
    setEditingProduct({
      ...p,
      featured: Boolean(p.featured),
      active: Boolean(p.active),
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      if (editingProduct.id) {
        await apiFetch(`/api/admin/products/${editingProduct.id}`, {
          method: "PUT",
          body: editingProduct,
        });
        notify(`Updated "${editingProduct.name}"`, "success");
      } else {
        await apiFetch("/api/admin/products", {
          method: "POST",
          body: editingProduct,
        });
        notify(`Added "${editingProduct.name}" to catalog!`, "success");
      }
      setProductModalOpen(false);
      setEditingProduct(null);
      loadAll();
      refreshProducts();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (p) => {
    if (!window.confirm(`Delete "${p.name}" permanently from catalog?`)) return;
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: "DELETE" });
      notify(`Deleted "${p.name}"`);
      loadAll();
      refreshProducts();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/promos", {
        method: "POST",
        body: promoForm,
      });
      setPromoForm({ code: "", type: "percent", value: 10, min_order: 2000 });
      notify("Promo code created!", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleTogglePromo = async (promo) => {
    try {
      await apiFetch(`/api/admin/promos/${promo.id}`, {
        method: "PATCH",
        body: { active: !promo.active },
      });
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeletePromo = async (promo) => {
    try {
      await apiFetch(`/api/admin/promos/${promo.id}`, { method: "DELETE" });
      notify(`Deleted promo ${promo.code}`);
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const filteredOrders = orders.filter((o) => {
    const statusOk = orderStatusFilter === "all" || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const searchOk =
      !q ||
      o.order_number.toLowerCase().includes(q) ||
      `${o.first_name} ${o.last_name}`.toLowerCase().includes(q) ||
      o.city.toLowerCase().includes(q) ||
      o.email.toLowerCase().includes(q) ||
      o.phone.toLowerCase().includes(q);
    return statusOk && searchOk;
  });

  const filteredProducts = adminProducts.filter((p) => {
    const q = prodSearch.trim().toLowerCase();
    return (
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const kpis = stats?.kpis || {};

  return (
    <div className="min-h-screen bg-[#fbf9fd]">
      {/* Admin Top Header */}
      <div className="border-b border-[#eee8f3] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-7 sm:px-8">
          <div>
            <p className="text-[10px] font-extrabold tracking-[2px] text-vibe">
              STORE OPERATIONS · PAKISTAN
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">
              VIBE.pk Control Center
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-xs font-bold transition hover:border-vibe"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
            <button
              onClick={() => {
                setTab("products");
                openNewProduct();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-vibe px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo"
            >
              <Plus size={15} /> NEW PRODUCT
            </button>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2.5 text-xs font-extrabold text-lime"
            >
              VIEW STORE <ExternalLink size={13} />
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-[1200px] gap-1 overflow-x-auto px-5 sm:px-8">
          {[
            ["overview", "Overview", LayoutDashboard],
            ["orders", `Orders (${orders.length})`, ShoppingBag],
            ["products", `Products & Stock (${adminProducts.length})`, Package],
            ["promos", `Promos & Customers`, Users],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              id={`admin-tab-${key}`}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3.5 text-xs font-extrabold transition ${
                tab === key
                  ? "border-vibe text-vibe"
                  : "border-transparent text-[#68636e] hover:text-ink"
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      <main className="mx-auto max-w-[1200px] px-5 py-8 sm:px-8">
        {/* ================= OVERVIEW TAB ================= */}
        {tab === "overview" && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#eee8f3] bg-white p-5">
                <p className="text-[10px] font-extrabold tracking-widest text-[#8c8495]">
                  GROSS REVENUE
                </p>
                <b className="mt-2 block font-display text-2xl font-extrabold">
                  {money(kpis.totalRevenue)}
                </b>
                <p className="mt-1.5 text-xs text-emerald-700">
                  {money(kpis.paidRevenue)} collected / paid
                </p>
              </div>

              <div className="rounded-2xl border border-[#eee8f3] bg-white p-5">
                <p className="text-[10px] font-extrabold tracking-widest text-[#8c8495]">
                  TOTAL ORDERS
                </p>
                <b className="mt-2 block font-display text-2xl font-extrabold">
                  {kpis.totalOrders || 0}
                </b>
                <p className="mt-1.5 text-xs text-vibe">
                  {kpis.activeOrders || 0} active · {kpis.deliveredOrders || 0} delivered
                </p>
              </div>

              <div className="rounded-2xl border border-[#eee8f3] bg-white p-5">
                <p className="text-[10px] font-extrabold tracking-widest text-[#8c8495]">
                  AVG. ORDER VALUE
                </p>
                <b className="mt-2 block font-display text-2xl font-extrabold">
                  {money(kpis.avgOrderValue)}
                </b>
                <p className="mt-1.5 text-xs text-[#777]">
                  {kpis.customersCount || 0} customers · {kpis.subscribersCount || 0} subscribers
                </p>
              </div>

              <div className="rounded-2xl border border-[#eee8f3] bg-white p-5">
                <p className="text-[10px] font-extrabold tracking-widest text-[#8c8495]">
                  INVENTORY HEALTH
                </p>
                <b className="mt-2 block font-display text-2xl font-extrabold">
                  {money(kpis.inventoryValue)}
                </b>
                <p className="mt-1.5 text-xs text-amber-700">
                  {kpis.lowStockCount || 0} low stock · {kpis.outOfStockCount || 0} sold out
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
              {/* Category Performance */}
              <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">Category performance</h2>
                  <TrendingUp size={17} className="text-vibe" />
                </div>
                <div className="mt-5 space-y-4">
                  {(stats?.categoryBreakdown || []).map((cat) => {
                    const maxRev = Math.max(
                      1,
                      ...(stats?.categoryBreakdown || []).map((x) => x.revenue)
                    );
                    const pct = Math.max(6, Math.round((cat.revenue / maxRev) * 100));
                    return (
                      <div key={cat.category}>
                        <div className="flex items-center justify-between text-xs">
                          <b>{cat.category}</b>
                          <span className="text-[#68636e]">
                            {cat.products} {cat.products === 1 ? "SKU" : "SKUs"} · {cat.unitsInStock} in stock ·{" "}
                            <b className="text-ink">{money(cat.revenue)}</b>
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-[#f3eef8]">
                          <div
                            className="h-full rounded-full bg-vibe"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Low Stock Alerts */}
              <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">Low-stock alerts</h2>
                  <AlertTriangle size={17} className="text-amber-500" />
                </div>
                {(stats?.lowStockProducts || []).length === 0 ? (
                  <p className="mt-5 text-xs text-[#777]">
                    All products are well stocked above 5 units.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {stats.lowStockProducts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#eee8f3] p-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">{p.emoji}</span>
                          <div>
                            <b className="block">{p.name}</b>
                            <span
                              className={
                                p.stock === 0
                                  ? "font-bold text-rose-600"
                                  : "font-bold text-amber-700"
                              }
                            >
                              {p.stock === 0 ? "Out of stock" : `Only ${p.stock} left`}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => handleQuickStock(p.id, 10)}
                          className="rounded-lg bg-[#f3ebff] px-3 py-1.5 text-[11px] font-extrabold text-vibe transition hover:bg-vibe hover:text-white"
                        >
                          +10 Restock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Orders */}
            <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Recent orders</h2>
                <button
                  onClick={() => setTab("orders")}
                  className="text-xs font-extrabold text-vibe hover:underline"
                >
                  Manage all orders →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#eee8f3] text-[10px] font-extrabold tracking-wider text-[#8c8495]">
                      <th className="pb-3">ORDER</th>
                      <th className="pb-3">CUSTOMER</th>
                      <th className="pb-3">CITY</th>
                      <th className="pb-3">TOTAL</th>
                      <th className="pb-3">PAYMENT</th>
                      <th className="pb-3">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee8f3]">
                    {(stats?.recentOrders || []).map((o) => (
                      <tr key={o.id}>
                        <td className="py-3.5 font-extrabold">{o.order_number}</td>
                        <td className="py-3.5">
                          {o.first_name} {o.last_name}
                        </td>
                        <td className="py-3.5 text-[#68636e]">{o.city}</td>
                        <td className="py-3.5 font-bold">{money(o.total)}</td>
                        <td className="py-3.5 uppercase text-[#68636e]">
                          {o.payment_method} · {o.payment_status}
                        </td>
                        <td className="py-3.5">
                          <select
                            value={o.status}
                            onChange={(e) =>
                              handleOrderUpdate(o.id, { status: e.target.value })
                            }
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold uppercase outline-none ${
                              STATUS_STYLES[o.status] || ""
                            }`}
                          >
                            {["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"].map(
                              (st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              )
                            )}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= ORDERS TAB ================= */}
        {tab === "orders" && (
          <div className="space-y-5">
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#eee8f3] bg-white p-4 lg:flex-row lg:items-center">
              <div className="flex flex-wrap gap-1.5">
                {["all", "pending", "confirmed", "processing", "shipped", "delivered", "cancelled"].map(
                  (st) => (
                    <button
                      key={st}
                      onClick={() => setOrderStatusFilter(st)}
                      className={`rounded-full px-3.5 py-1.5 text-[11px] font-extrabold uppercase transition ${
                        orderStatusFilter === st
                          ? "bg-vibe text-white"
                          : "bg-[#f8f4fc] text-[#68636e] hover:text-ink"
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>

              <div className="relative">
                <Search size={14} className="absolute left-3 top-2.5 text-[#999]" />
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order #, customer, city..."
                  className="w-full rounded-lg border border-[#e8e1ee] py-2 pl-8 pr-3 text-xs outline-none focus:border-vibe lg:w-64"
                />
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-[#eee8f3] bg-white p-12 text-center text-sm text-[#777]">
                No matching orders found.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((o) => {
                  const isOpen = expandedOrder === o.id;
                  return (
                    <div
                      key={o.id}
                      className="rounded-2xl border border-[#eee8f3] bg-white p-5 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <b className="font-display text-base">{o.order_number}</b>
                            <span className="text-xs font-bold">
                              {o.first_name} {o.last_name}
                            </span>
                            <span className="rounded bg-[#f8f4fc] px-2 py-0.5 text-[11px] font-semibold text-[#68636e]">
                              {o.city}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#777]">
                            {o.created_at} · {o.phone} · {o.email}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="mr-2 text-right">
                            <b className="block text-sm">{money(o.total)}</b>
                            <span className="text-[10px] uppercase text-[#777]">
                              {o.payment_method}
                              {o.payment_reference ? ` (${o.payment_reference})` : ""}
                            </span>
                          </div>

                          <select
                            aria-label="Payment status"
                            value={o.payment_status}
                            onChange={(e) =>
                              handleOrderUpdate(o.id, { payment_status: e.target.value })
                            }
                            className="rounded-lg border border-[#e8e1ee] px-2.5 py-1.5 text-[11px] font-bold uppercase outline-none focus:border-vibe"
                          >
                            <option value="pending">Pay: Pending</option>
                            <option value="paid">Pay: Paid</option>
                            <option value="refunded">Pay: Refunded</option>
                          </select>

                          <select
                            aria-label="Fulfillment status"
                            value={o.status}
                            onChange={(e) =>
                              handleOrderUpdate(o.id, { status: e.target.value })
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold uppercase outline-none ${
                              STATUS_STYLES[o.status] || ""
                            }`}
                          >
                            {["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"].map(
                              (st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              )
                            )}
                          </select>

                          <button
                            onClick={() => setExpandedOrder(isOpen ? null : o.id)}
                            className="rounded-lg border border-[#e8e1ee] px-3 py-1.5 text-[11px] font-bold hover:border-vibe"
                          >
                            {isOpen ? "Hide" : "Details"}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="mt-4 grid gap-4 border-t border-[#eee8f3] pt-4 text-xs sm:grid-cols-2">
                          <div>
                            <b className="text-[11px] uppercase text-[#8c8495]">Delivery Address</b>
                            <p className="mt-1 leading-5 text-[#5c5663]">
                              {o.street_address}, {o.city} {o.postal_code}
                              {o.notes && (
                                <span className="mt-1 block italic text-vibe">
                                  Note: "{o.notes}"
                                </span>
                              )}
                            </p>
                            <p className="mt-2 text-[#68636e]">
                              Payment: <b>{PAYMENT_LABELS[o.payment_method]}</b>
                              {o.payment_reference && ` · Ref: ${o.payment_reference}`}
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#fbf9fd] p-3.5">
                            <b className="text-[11px] uppercase text-[#8c8495]">Line Items</b>
                            <div className="mt-2 space-y-1.5">
                              {o.items.map((it) => (
                                <div key={it.id} className="flex justify-between">
                                  <span>
                                    {it.product_emoji} {it.product_name} × {it.qty}
                                  </span>
                                  <b>{money(it.line_total)}</b>
                                </div>
                              ))}
                            </div>
                            <div className="mt-2.5 border-t border-[#eee8f3] pt-2 text-[11px]">
                              {o.discount > 0 && (
                                <div className="flex justify-between text-emerald-700">
                                  <span>Promo ({o.promo_code})</span>
                                  <span>- {money(o.discount)}</span>
                                </div>
                              )}
                              <div className="flex justify-between">
                                <span>Delivery</span>
                                <span>
                                  {o.delivery_fee === 0 ? "FREE" : money(o.delivery_fee)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= PRODUCTS & INVENTORY TAB ================= */}
        {tab === "products" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eee8f3] bg-white p-4">
              <div className="relative flex-1 sm:max-w-xs">
                <Search size={14} className="absolute left-3 top-2.5 text-[#999]" />
                <input
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Search SKU, name, category..."
                  className="w-full rounded-lg border border-[#e8e1ee] py-2 pl-8 pr-3 text-xs outline-none focus:border-vibe"
                />
              </div>

              <button
                onClick={openNewProduct}
                id="admin-add-product-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-vibe px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo"
              >
                <Plus size={15} /> ADD PRODUCT
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#eee8f3] bg-white">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#eee8f3] bg-[#fbf9fd] text-[10px] font-extrabold tracking-wider text-[#8c8495]">
                    <th className="px-4 py-3.5">PRODUCT</th>
                    <th className="px-4 py-3.5">SKU / CATEGORY</th>
                    <th className="px-4 py-3.5">PRICE</th>
                    <th className="px-4 py-3.5">STOCK</th>
                    <th className="px-4 py-3.5">VISIBILITY</th>
                    <th className="px-4 py-3.5 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee8f3]">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-[#fbf9fd]/60">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl ${p.color}`}
                          >
                            {p.image_url ? (
                              <img
                                src={p.image_url}
                                alt={p.name}
                                className="h-8 w-8 object-contain"
                              />
                            ) : (
                              p.emoji
                            )}
                          </div>
                          <div>
                            <b className="block text-sm">{p.name}</b>
                            <span className="rounded bg-lime px-1.5 py-0.5 text-[9px] font-extrabold">
                              {p.tag}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <b className="block">{p.sku}</b>
                        <span className="text-[#777]">{p.category}</span>
                      </td>

                      <td className="px-4 py-3.5">
                        <b className="block">{money(p.price)}</b>
                        {p.was > p.price && (
                          <span className="text-[11px] text-[#aaa] line-through">
                            {money(p.was)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8e1ee] bg-white px-2 py-1">
                          <button
                            onClick={() => handleQuickStock(p.id, -1)}
                            className="px-1.5 font-extrabold hover:text-vibe"
                          >
                            −
                          </button>
                          <b
                            className={`min-w-6 text-center ${
                              p.stock === 0
                                ? "text-rose-600"
                                : p.stock <= 5
                                ? "text-amber-600"
                                : "text-ink"
                            }`}
                          >
                            {p.stock}
                          </b>
                          <button
                            onClick={() => handleQuickStock(p.id, 1)}
                            className="px-1.5 font-extrabold hover:text-vibe"
                          >
                            +
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                            p.active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {p.active ? "ACTIVE" : "HIDDEN"}
                        </span>
                        {Boolean(p.featured) && (
                          <span className="ml-1.5 rounded-full bg-[#f3ebff] px-2 py-0.5 text-[10px] font-bold text-vibe">
                            Featured
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditProduct(p)}
                            className="rounded-lg border border-[#e8e1ee] p-2 hover:border-vibe hover:text-vibe"
                            title="Edit product"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(p)}
                            className="rounded-lg border border-[#e8e1ee] p-2 hover:border-rose-300 hover:text-rose-600"
                            title="Delete product"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= PROMOS & CUSTOMERS TAB ================= */}
        {tab === "promos" && (
          <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
            {/* Promo Codes */}
            <div className="space-y-5">
              <form
                onSubmit={handleCreatePromo}
                className="rounded-2xl border border-[#eee8f3] bg-white p-6"
              >
                <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                  <Tag size={18} className="text-vibe" /> Create promo code
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold">
                    Code *
                    <input
                      required
                      value={promoForm.code}
                      onChange={(e) =>
                        setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })
                      }
                      placeholder="EID20"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs font-bold uppercase outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Discount Type
                    <select
                      value={promoForm.type}
                      onChange={(e) => setPromoForm({ ...promoForm, type: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    >
                      <option value="percent">Percentage (%)</option>
                      <option value="fixed">Fixed PKR (Rs.)</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold">
                    Value ({promoForm.type === "percent" ? "%" : "Rs."})
                    <input
                      required
                      type="number"
                      min={1}
                      value={promoForm.value}
                      onChange={(e) =>
                        setPromoForm({ ...promoForm, value: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Min. Order (Rs.)
                    <input
                      type="number"
                      min={0}
                      value={promoForm.min_order}
                      onChange={(e) =>
                        setPromoForm({ ...promoForm, min_order: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                </div>
                <button className="mt-4 w-full rounded-lg bg-vibe py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo">
                  ADD PROMO CODE
                </button>
              </form>

              <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
                <h3 className="font-display text-base font-bold">Active & saved promo codes</h3>
                <div className="mt-4 space-y-2.5">
                  {promos.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex items-center justify-between rounded-xl border border-[#eee8f3] p-3 text-xs"
                    >
                      <div>
                        <b className="font-display text-sm text-vibe">{pr.code}</b>
                        <p className="text-[11px] text-[#777]">
                          {pr.type === "percent" ? `${pr.value}% off` : `${money(pr.value)} off`} ·
                          Min {money(pr.min_order)} · Used {pr.usage_count}×
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleTogglePromo(pr)}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                            pr.active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {pr.active ? "ACTIVE" : "PAUSED"}
                        </button>
                        <button
                          onClick={() => handleDeletePromo(pr)}
                          className="text-[#999] hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Customers & Subscribers */}
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
                <h2 className="font-display text-lg font-bold">
                  Registered accounts ({customers.length})
                </h2>
                <div className="mt-4 divide-y divide-[#eee8f3]">
                  {customers.map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <b className="text-sm">{c.name}</b>
                        {c.role === "admin" && (
                          <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-[9px] font-extrabold text-lime">
                            ADMIN
                          </span>
                        )}
                        <p className="text-[#777]">
                          {c.email} {c.city ? `· ${c.city}` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <b className="block">{money(c.total_spent)}</b>
                        <span className="text-[11px] text-[#777]">
                          {c.orders_count} order{c.orders_count === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
                <h3 className="flex items-center gap-2 font-display text-base font-bold">
                  <Mail size={16} className="text-vibe" /> Newsletter subscribers (
                  {subscribers.length})
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {subscribers.map((s) => (
                    <span
                      key={s.id}
                      className="rounded-full bg-[#f8f4fc] px-3 py-1 text-xs font-medium text-[#5c5663]"
                    >
                      {s.email}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================= ADD / EDIT PRODUCT MODAL ================= */}
      {productModalOpen && editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-[#eee8f3] pb-4">
              <h2 className="font-display text-xl font-extrabold">
                {editingProduct.id ? "Edit product" : "Add new product"}
              </h2>
              <button
                onClick={() => setProductModalOpen(false)}
                className="rounded-full p-1.5 hover:bg-[#f8f4fc]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-5 space-y-4">
              {/* Live mini preview */}
              <div className="flex items-center gap-4 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-3.5">
                <div
                  className={`grid h-16 w-16 shrink-0 place-items-center rounded-xl text-3xl ${editingProduct.color}`}
                >
                  {editingProduct.image_url ? (
                    <img
                      src={editingProduct.image_url}
                      alt="Preview"
                      className="h-12 w-12 object-contain"
                    />
                  ) : (
                    editingProduct.emoji || "✨"
                  )}
                </div>
                <div className="text-xs">
                  <span className="rounded-full bg-lime px-2 py-0.5 text-[9px] font-extrabold">
                    {editingProduct.tag || "NEW"}
                  </span>
                  <b className="mt-1 block text-sm">
                    {editingProduct.name || "Product Title"}
                  </b>
                  <span className="text-[#68636e]">
                    {money(editingProduct.price)} · {editingProduct.stock} in stock
                  </span>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="block text-xs font-bold sm:col-span-2">
                  Product name *
                  <input
                    required
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    placeholder="e.g. Matcha Ceramic Mug"
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Category
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, category: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold">
                  SKU (auto if blank)
                  <input
                    value={editingProduct.sku}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        sku: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="VB-KT-009"
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs uppercase outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Sale Price (PKR) *
                  <input
                    required
                    type="number"
                    min={1}
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        price: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Compare-at Price (PKR)
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.was}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        was: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Stock quantity *
                  <input
                    required
                    type="number"
                    min={0}
                    value={editingProduct.stock}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        stock: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Badge Tag
                  <input
                    value={editingProduct.tag}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        tag: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="JUST DROPPED"
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs uppercase outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Emoji Icon
                  <input
                    value={editingProduct.emoji}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, emoji: e.target.value })
                    }
                    placeholder="🍵"
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm outline-none focus:border-vibe"
                  />
                </label>

                <label className="block text-xs font-bold">
                  Product Image URL (optional)
                  <input
                    value={editingProduct.image_url || ""}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, image_url: e.target.value })
                    }
                    placeholder="https://..."
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs font-normal outline-none focus:border-vibe"
                  />
                </label>
              </div>

              <div>
                <p className="text-xs font-bold">Card backdrop tone</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() =>
                        setEditingProduct({ ...editingProduct, color: sw.value })
                      }
                      className={`h-8 w-8 rounded-full border-2 transition ${sw.value} ${
                        editingProduct.color === sw.value
                          ? "scale-110 border-vibe"
                          : "border-black/10"
                      }`}
                      title={sw.label}
                    />
                  ))}
                </div>
              </div>

              <label className="block text-xs font-bold">
                Description
                <textarea
                  rows={3}
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      description: e.target.value,
                    })
                  }
                  placeholder="Describe why shoppers will love this item..."
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs font-normal outline-none focus:border-vibe"
                />
              </label>

              <div className="flex flex-wrap gap-5 text-xs font-bold">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.featured)}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        featured: e.target.checked,
                      })
                    }
                  />
                  Feature on Homepage
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.active)}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        active: e.target.checked,
                      })
                    }
                  />
                  Active / Visible in Storefront
                </label>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#eee8f3] pt-4">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-lg border border-[#e8e1ee] px-5 py-2.5 text-xs font-bold"
                >
                  CANCEL
                </button>
                <button
                  disabled={savingProduct}
                  className="rounded-lg bg-vibe px-6 py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo"
                >
                  {savingProduct
                    ? "SAVING..."
                    : editingProduct.id
                    ? "SAVE CHANGES"
                    : "CREATE PRODUCT"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
