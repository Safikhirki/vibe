import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  LogOut,
  Package,
  LayoutDashboard,
  CheckCircle2,
  Truck,
  Clock,
  XCircle,
  Search,
  KeyRound,
} from "lucide-react";
import { useStore } from "../context/StoreContext";
import { apiFetch, money, PAYMENT_LABELS, STATUS_STYLES } from "../api";
import { PageIntro } from "./Storefront";

export function AccountPage() {
  const { user, authLoading, login, register, updateProfile, logout, notify } = useStore();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    city: "Karachi",
    address: "",
  });
  const [busy, setBusy] = useState(false);

  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: "",
    phone: "",
    city: "",
    address: "",
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || "",
        phone: user.phone || "",
        city: user.city || "",
        address: user.address || "",
      });
      setLoadingOrders(true);
      apiFetch("/api/orders/mine")
        .then((d) => setOrders(d.orders || []))
        .catch(() => setOrders([]))
        .finally(() => setLoadingOrders(false));
    }
  }, [user]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const loggedIn = await login(authForm.email, authForm.password);
        if (loggedIn.role === "admin") {
          navigate("/admin");
        }
      } else {
        await register(authForm);
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (email, password) => {
    setBusy(true);
    try {
      const loggedIn = await login(email, password);
      if (loggedIn.role === "admin") navigate("/admin");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile(profileForm);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return <div className="py-24 text-center text-sm text-[#777]">Loading account...</div>;
  }

  if (!user) {
    return (
      <>
        <PageIntro
          crumb="HOME / ACCOUNT"
          title={mode === "login" ? "Welcome back" : "Join the VIBE"}
          sub="Manage your orders, saved addresses and VIBE.pk account."
        />
        <main className="mx-auto max-w-md px-5 py-12">
          <div className="rounded-3xl border border-[#eee8f3] bg-white p-7 shadow-sm">
            <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#f8f4fc] p-1 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`rounded-lg py-2.5 transition ${
                  mode === "login" ? "bg-white text-vibe shadow-xs" : "text-[#777]"
                }`}
              >
                SIGN IN
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`rounded-lg py-2.5 transition ${
                  mode === "register" ? "bg-white text-vibe shadow-xs" : "text-[#777]"
                }`}
              >
                CREATE ACCOUNT
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {mode === "register" && (
                <label className="block text-xs font-bold">
                  Full name *
                  <input
                    required
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    placeholder="Ayesha Khan"
                    className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
                  />
                </label>
              )}

              <label className="block text-xs font-bold">
                Email address *
                <input
                  required
                  type="email"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              <label className="block text-xs font-bold">
                Password *
                <input
                  required
                  type="password"
                  minLength={6}
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>

              {mode === "register" && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-bold">
                      Phone
                      <input
                        value={authForm.phone}
                        onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                        placeholder="+92 300 1234567"
                        className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                      />
                    </label>
                    <label className="block text-xs font-bold">
                      City
                      <input
                        value={authForm.city}
                        onChange={(e) => setAuthForm({ ...authForm, city: e.target.value })}
                        placeholder="Karachi"
                        className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                      />
                    </label>
                  </div>
                  <label className="block text-xs font-bold">
                    Default delivery address
                    <input
                      value={authForm.address}
                      onChange={(e) => setAuthForm({ ...authForm, address: e.target.value })}
                      placeholder="House / Street / Block"
                      className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                    />
                  </label>
                </>
              )}

              <button
                disabled={busy}
                className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
              >
                {busy ? "PLEASE WAIT..." : mode === "login" ? "SIGN IN →" : "CREATE ACCOUNT →"}
              </button>
            </form>

            {/* Quick demo access */}
            <div className="mt-6 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-vibe">
                <KeyRound size={13} /> QUICK DEMO SIGN-IN
              </p>
              <p className="mt-1 text-[11px] text-[#777]">
                Test the Admin Dashboard or a Customer account in one click:
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  id="demo-admin-login-btn"
                  disabled={busy}
                  onClick={() => quickLogin("admin@vibe.pk", "VibeAdmin123!")}
                  className="rounded-lg bg-ink px-3 py-2.5 text-[11px] font-extrabold text-lime transition hover:bg-vibe hover:text-white"
                >
                  Admin Portal ↗
                </button>
                <button
                  type="button"
                  id="demo-customer-login-btn"
                  disabled={busy}
                  onClick={() => quickLogin("ayesha@example.com", "VibeUser123!")}
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-[11px] font-bold transition hover:border-vibe"
                >
                  Customer (Ayesha)
                </button>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <PageIntro
        crumb="HOME / MY ACCOUNT"
        title={`Hey, ${user.name.split(" ")[0]} ✨`}
        sub={`${user.email} · ${user.role === "admin" ? "Store Administrator" : "VIBE Community Member"}`}
      />
      <main className="mx-auto grid max-w-[1200px] gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-5">
          {user.role === "admin" && (
            <Link
              to="/admin"
              className="gradient-vibe flex items-center justify-between rounded-2xl p-5 text-white shadow-sm transition hover:-translate-y-0.5"
            >
              <div>
                <p className="text-[10px] font-extrabold tracking-widest text-lime">ADMIN ACCESS</p>
                <b className="mt-1 block font-display text-lg">Open Admin Dashboard</b>
              </div>
              <LayoutDashboard size={22} className="text-lime" />
            </Link>
          )}

          <form
            onSubmit={handleProfileSave}
            className="rounded-2xl border border-[#eee8f3] bg-white p-6"
          >
            <h2 className="font-display text-lg font-bold">Saved delivery profile</h2>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-bold">
                Full name
                <input
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                Phone
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  placeholder="+92 300 0000000"
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                City
                <input
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  placeholder="Karachi / Lahore / Islamabad"
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                Address
                <input
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  placeholder="Street & Sector / Block"
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <button
                disabled={busy}
                className="w-full rounded-lg bg-ink py-3 text-xs font-extrabold text-white transition hover:bg-vibe"
              >
                SAVE DETAILS
              </button>
            </div>
          </form>

          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#eee8f3] py-3 text-xs font-extrabold text-rose-600 transition hover:bg-rose-50"
          >
            <LogOut size={15} /> SIGN OUT
          </button>
        </aside>

        <section>
          <h2 className="mb-5 font-display text-2xl font-bold">
            Order history ({orders.length})
          </h2>

          {loadingOrders ? (
            <p className="text-sm text-[#777]">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-10 text-center">
              <Package size={36} className="mx-auto text-vibe" />
              <h3 className="mt-3 font-display text-xl font-bold">No orders yet</h3>
              <p className="mt-1 text-sm text-[#777]">
                Once you place an order, you can track every step right here.
              </p>
              <Link
                to="/shop"
                className="mt-5 inline-flex rounded-lg bg-vibe px-5 py-3 text-xs font-extrabold text-white"
              >
                START SHOPPING
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((o) => (
                <div key={o.id} className="rounded-2xl border border-[#eee8f3] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee8f3] pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <b className="font-display text-base">{o.order_number}</b>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            STATUS_STYLES[o.status] || "bg-gray-100"
                          }`}
                        >
                          {o.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#777]">
                        Placed {o.created_at} · {PAYMENT_LABELS[o.payment_method]} · {o.city}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <b className="text-base">{money(o.total)}</b>
                      <Link
                        to={`/track/${o.order_number}`}
                        className="rounded-lg border border-[#e8e1ee] px-3 py-2 text-[11px] font-extrabold transition hover:border-vibe hover:text-vibe"
                      >
                        TRACK ↗
                      </Link>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    {o.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between text-[#5c5663]">
                        <span>
                          {it.product_emoji} <b className="text-ink">{it.product_name}</b> × {it.qty}
                        </span>
                        <span>{money(it.line_total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}

const STEPS = ["pending", "confirmed", "processing", "shipped", "delivered"];
const STEP_LABELS = {
  pending: "Order Placed",
  confirmed: "Confirmed",
  processing: "Packing",
  shipped: "On the Way",
  delivered: "Delivered",
};

export function TrackOrderPage() {
  const { orderNumber } = useParams();
  const [query, setQuery] = useState(orderNumber || "");
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const lookup = async (num) => {
    const clean = String(num || "").trim();
    if (!clean) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch(`/api/orders/track/${encodeURIComponent(clean)}`);
      setOrder(data.order);
    } catch (err) {
      setOrder(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderNumber) {
      setQuery(orderNumber);
      lookup(orderNumber);
    }
  }, [orderNumber]);

  const stepIndex = order ? STEPS.indexOf(order.status) : -1;

  return (
    <>
      <PageIntro
        crumb="HOME / TRACK ORDER"
        title="Track your order"
        sub="Enter your VIBE order number (e.g. VIBE-1002) for real-time dispatch updates."
      />
      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(query);
          }}
          className="flex flex-col gap-3 rounded-2xl border border-[#eee8f3] bg-white p-4 shadow-xs sm:flex-row"
        >
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-3.5 text-[#999]" />
            <input
              required
              value={query}
              onChange={(e) => setQuery(e.target.value.toUpperCase())}
              placeholder="Enter order number, e.g. VIBE-1002"
              className="w-full rounded-xl border border-[#e8e1ee] py-3 pl-10 pr-4 text-sm font-bold uppercase outline-none focus:border-vibe"
            />
          </div>
          <button
            disabled={loading}
            className="rounded-xl bg-vibe px-6 py-3 text-xs font-extrabold text-white transition hover:bg-indigo"
          >
            {loading ? "SEARCHING..." : "TRACK ORDER"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#777]">
          <span>Sample orders:</span>
          {["VIBE-1001", "VIBE-1002", "VIBE-1003"].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                lookup(sample);
              }}
              className="rounded-full border border-[#e8e1ee] px-2.5 py-1 text-[11px] font-bold hover:border-vibe hover:text-vibe"
            >
              {sample}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {order && (
          <div className="mt-8 rounded-3xl border border-[#eee8f3] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eee8f3] pb-6">
              <div>
                <p className="text-[10px] font-extrabold tracking-[2px] text-vibe">LIVE STATUS</p>
                <h2 className="mt-1 font-display text-2xl font-extrabold">{order.order_number}</h2>
                <p className="mt-1 text-xs text-[#777]">
                  Ordered by {order.first_name} {order.last_name} · Delivering to {order.city}
                </p>
              </div>
              <span
                className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold uppercase ${
                  STATUS_STYLES[order.status] || "bg-gray-100"
                }`}
              >
                {order.status}
              </span>
            </div>

            {order.status === "cancelled" ? (
              <div className="my-6 flex items-center gap-3 rounded-2xl bg-rose-50 p-4 text-sm font-bold text-rose-700">
                <XCircle size={20} /> This order was cancelled.
              </div>
            ) : (
              <div className="my-8 grid grid-cols-5 gap-2">
                {STEPS.map((st, idx) => {
                  const done = idx <= stepIndex;
                  return (
                    <div key={st} className="text-center">
                      <div
                        className={`mx-auto grid h-9 w-9 place-items-center rounded-full text-xs font-extrabold transition ${
                          done ? "bg-vibe text-white" : "bg-[#f3eef8] text-[#9c93a6]"
                        }`}
                      >
                        {done ? <CheckCircle2 size={17} /> : idx + 1}
                      </div>
                      <p
                        className={`mt-2 text-[10px] font-bold sm:text-xs ${
                          done ? "text-ink" : "text-[#9c93a6]"
                        }`}
                      >
                        {STEP_LABELS[st]}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid gap-6 border-t border-[#eee8f3] pt-6 sm:grid-cols-2">
              <div className="text-xs leading-6">
                <h4 className="font-display text-sm font-bold">Shipping destination</h4>
                <p className="mt-2 text-[#5c5663]">
                  {order.first_name} {order.last_name}
                  <br />
                  {order.street_address}
                  <br />
                  {order.city} {order.postal_code}
                  <br />
                  {order.phone}
                </p>
              </div>
              <div className="text-xs leading-6">
                <h4 className="font-display text-sm font-bold">Payment summary</h4>
                <p className="mt-2 text-[#5c5663]">
                  Method: <b className="text-ink">{PAYMENT_LABELS[order.payment_method]}</b>
                  <br />
                  Payment status:{" "}
                  <b className="uppercase text-vibe">{order.payment_status}</b>
                  <br />
                  Placed on: {order.created_at}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl bg-[#fbf9fd] p-5 text-xs">
              <h4 className="mb-3 font-display text-sm font-bold">Items in shipment</h4>
              <div className="space-y-2.5">
                {order.items.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span>
                      {it.product_emoji} <b>{it.product_name}</b> × {it.qty}
                    </span>
                    <b>{money(it.line_total)}</b>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-1.5 border-t border-[#eee8f3] pt-3">
                <div className="flex justify-between text-[#68636e]">
                  <span>Subtotal</span>
                  <span>{money(order.subtotal)}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount ({order.promo_code})</span>
                    <span>- {money(order.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#68636e]">
                  <span>Delivery</span>
                  <span>{order.delivery_fee === 0 ? "FREE" : money(order.delivery_fee)}</span>
                </div>
                <div className="flex justify-between pt-2 text-sm font-extrabold">
                  <span>Total</span>
                  <span>{money(order.total)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
