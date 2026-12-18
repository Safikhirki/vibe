import { useCallback, useEffect, useRef, useState } from "react";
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
  X,
  Lock,
  TrendingUp,
  Mail,
  ShieldCheck,
  History,
  Truck,
  Download,
  UploadCloud,
  ChevronDown,
  ChevronUp,
  Eye,
  Boxes,
  Bell,
  MessageSquare,
  Plug,
  Send,
  Copy,
  CheckCircle2,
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
import { RichTextEditor } from "../components/RichTextEditor";
import { ProviderLogo } from "../components/ProviderLogo";

const EMPTY_PRODUCT = {
  name: "",
  sku: "",
  category: "Home Decor",
  price: 2499,
  was: 2499,
  basePrice: 2499,
  discountType: "",
  discountValue: "",
  stock: 15,
  emoji: "✨",
  image_url: "",
  tag: "NEW DROP",
  color: "bg-[#F1E7FF]",
  description: "",
  meta_title: "",
  meta_description: "",
  meta_keywords: "",
  featured: true,
  active: true,
};

const EMPTY_BUCKET = {
  name: "",
  description: "",
  bundle_price: "",
  delivery_fee: "",
  badge_tag: "BUNDLE DEAL",
  color: "bg-[#F1E7FF]",
  active: true,
  featured: true,
  items: [], // [{ product_id, quantity }]
};

function computePricingFromDraft(draft) {
  const base = Math.max(0, Math.round(Number(draft?.basePrice ?? draft?.price ?? 0)));
  const type = draft?.discountType || "";
  const val = Number(draft?.discountValue || 0);
  if (type === "percent" && val > 0 && base > 0) {
    const pct = Math.min(99, val);
    const finalPrice = Math.max(1, Math.round(base * (1 - pct / 100)));
    return { basePrice: base, finalPrice, was: base, savings: base - finalPrice, pct: Math.round(pct) };
  }
  if (type === "fixed" && val > 0 && base > 0) {
    const off = Math.min(Math.max(0, base - 1), Math.round(val));
    const finalPrice = Math.max(1, base - off);
    const pct = base > 0 ? Math.round((off / base) * 100) : 0;
    return { basePrice: base, finalPrice, was: base, savings: off, pct };
  }
  return { basePrice: base, finalPrice: base, was: base, savings: 0, pct: 0 };
}

function formatAuditDiff(changes) {
  if (!changes || typeof changes !== "object") return [];
  const entries = [];
  for (const [k, v] of Object.entries(changes)) {
    if (v && typeof v === "object" && "from" in v && "to" in v) {
      entries.push(`${k}: ${String(v.from)} → ${String(v.to)}`);
    } else if (v !== undefined && v !== null && typeof v !== "object") {
      entries.push(`${k}: ${String(v)}`);
    }
  }
  return entries;
}

function trustBadgeClass(tier) {
  if (tier === "trusted") return "bg-emerald-100 text-emerald-800";
  if (tier === "high_risk") return "bg-rose-100 text-rose-700";
  if (tier === "watch") return "bg-amber-100 text-amber-800";
  return "bg-[#f3eef8] text-[#5c5663]";
}

export function AdminDashboard() {
  const {
    user,
    setUser,
    authLoading,
    login,
    completeTwoFactorLogin,
    initTwoFactorBootstrap,
    confirmTwoFactorBootstrap,
    refreshProducts,
    notify,
  } = useStore();
  const [tab, setTab] = useState("overview");

  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [adminProducts, setAdminProducts] = useState([]);
  const [buckets, setBuckets] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [promos, setPromos] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dummyBusy, setDummyBusy] = useState("");

  // Bucket form state
  const [bucketForm, setBucketForm] = useState(EMPTY_BUCKET);
  const [editingBucketId, setEditingBucketId] = useState(null);
  const [bucketProdSearch, setBucketProdSearch] = useState("");
  const [savingBucket, setSavingBucket] = useState(false);

  // Filters
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [prodSearch, setProdSearch] = useState("");
  const [auditEntityFilter, setAuditEntityFilter] = useState("all");
  const [expandedOrder, setExpandedOrder] = useState(null);

  // Product modal
  const [editingProduct, setEditingProduct] = useState(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [galleryDragging, setGalleryDragging] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState("card");
  const [variantDraft, setVariantDraft] = useState({
    sku: "",
    size: "",
    color: "",
    price: 0,
    stock: 0,
  });

  // Promo form
  const [promoForm, setPromoForm] = useState({
    code: "",
    type: "percent",
    value: 10,
    min_order: 2000,
    max_discount_amount: "",
    usage_limit: "",
    per_user_limit: 1,
    starts_at: "",
    expires_at: "",
    first_order_only: false,
    free_shipping: false,
    description: "",
  });
  const [reviews, setReviews] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [pushList, setPushList] = useState([]);
  const [pushForm, setPushForm] = useState({ title: "", body: "", image_url: "", link_url: "" });
  const [sendingPush, setSendingPush] = useState(false);
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [messageFilter, setMessageFilter] = useState("all");
  const [orderRequests, setOrderRequests] = useState([]);
  const [shippingRates, setShippingRates] = useState([]);
  const [courierDrafts, setCourierDrafts] = useState({});
  const [rateForm, setRateForm] = useState({
    city: "",
    min_weight_grams: 0,
    max_weight_grams: 3000,
    base_fee: 200,
    free_above_amount: 3000,
    estimated_days: "2-4 business days",
  });

  // Admin gate login & 2FA state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [gateStep, setGateStep] = useState("credentials"); // credentials | 2fa | 2fa-setup
  const [gateChallengeToken, setGateChallengeToken] = useState("");
  const [gateSetupToken, setGateSetupToken] = useState("");
  const [gateSetupQr, setGateSetupQr] = useState(null);
  const [gateOtpCode, setGateOtpCode] = useState("");

  // Dashboard 2FA enrollment / disable & backup codes modal
  const [twoFactorSetupData, setTwoFactorSetupData] = useState(null);
  const [twoFactorConfirmCode, setTwoFactorConfirmCode] = useState("");
  const [disable2faForm, setDisable2faForm] = useState({ password: "", code: "" });
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [backupCodesModal, setBackupCodesModal] = useState(null);

  // Centralized API / Integrations Hub & WhatsApp Confirmation state
  const [integrations, setIntegrations] = useState([]);
  const [integrationDrafts, setIntegrationDrafts] = useState({});
  const [integrationBusy, setIntegrationBusy] = useState({});
  const [integrationTestResults, setIntegrationTestResults] = useState({});
  const [confirmBusyId, setConfirmBusyId] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);
  const [selectedProviderKey, setSelectedProviderKey] = useState("jazzcash");
  const [integrationsLastSync, setIntegrationsLastSync] = useState(null);
  const [toggleGuard, setToggleGuard] = useState(null);
  const toggleTimerRef = useRef(null);
  const [simReplyInput, setSimReplyInput] = useState("");
  const [simReplyResult, setSimReplyResult] = useState(null);
  const [simReplyBusy, setSimReplyBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (toggleTimerRef.current) clearTimeout(toggleTimerRef.current);
    };
  }, []);

  const loadAll = useCallback(async () => {
    if (user?.role !== "admin") return;
    setLoading(true);
    try {
      const [s, o, p, c, pr, sub, al, rv, orq, sr, bk, qs, nt, integ] = await Promise.all([
        apiFetch("/api/admin/stats"),
        apiFetch("/api/admin/orders"),
        apiFetch("/api/admin/products"),
        apiFetch("/api/admin/customers"),
        apiFetch("/api/admin/promos"),
        apiFetch("/api/admin/subscribers"),
        apiFetch("/api/admin/audit-logs?limit=50"),
        apiFetch("/api/admin/reviews"),
        apiFetch("/api/admin/order-requests"),
        apiFetch("/api/admin/shipping-rates"),
        apiFetch("/api/admin/buckets"),
        apiFetch("/api/admin/questions"),
        apiFetch("/api/admin/notifications"),
        apiFetch("/api/admin/integrations").catch(() => ({ integrations: [] })),
      ]);
      setStats(s);
      setOrders(o.orders || []);
      setAdminProducts(p.products || []);
      setCustomers(c.customers || []);
      setPromos(pr.promos || []);
      setSubscribers(sub.subscribers || []);
      setAuditLogs(al.logs || []);
      setReviews(rv.reviews || []);
      setOrderRequests(orq.requests || []);
      setShippingRates(sr.rates || []);
      setBuckets(bk.buckets || []);
      setQuestions(qs.questions || []);
      setPushList(nt?.notifications || []);
      setIntegrations(integ?.integrations || []);
      setIntegrationsLastSync(new Date());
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

  // Real-time status polling while API Hub tab is active
  useEffect(() => {
    if (user?.role !== "admin" || tab !== "integrations") return;
    let cancelled = false;
    const syncStatus = async () => {
      try {
        const data = await apiFetch("/api/admin/integrations");
        if (!cancelled && Array.isArray(data?.integrations)) {
          setIntegrations(data.integrations);
          setIntegrationsLastSync(new Date());
        }
      } catch {
        // Keep current state silently on transient network blip
      }
    };
    const timer = setInterval(syncStatus, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, tab]);

  if (authLoading) {
    return <div className="py-24 text-center text-sm text-[#777]">Checking credentials...</div>;
  }

  if (!user || user.role !== "admin") {
    const handleGateLogin = async (e) => {
      e.preventDefault();
      setLoggingIn(true);
      try {
        const res = await login(loginEmail, loginPass);
        if (res.requires2fa) {
          setGateChallengeToken(res.challengeToken);
          setGateOtpCode("");
          setGateStep("2fa");
          return;
        }
        if (res.requires2faSetup) {
          setGateSetupToken(res.setupToken);
          const qrInfo = await initTwoFactorBootstrap(res.setupToken);
          setGateSetupQr(qrInfo);
          setGateOtpCode("");
          setGateStep("2fa-setup");
          return;
        }
        if (res.user && res.user.role !== "admin") {
          notify("This account does not have Admin permissions.", "error");
        }
      } catch (err) {
        notify(err.message, "error");
      } finally {
        setLoggingIn(false);
      }
    };

    const handleGate2faVerify = async (e) => {
      e.preventDefault();
      setLoggingIn(true);
      try {
        await completeTwoFactorLogin(gateChallengeToken, gateOtpCode);
      } catch (err) {
        notify(err.message, "error");
      } finally {
        setLoggingIn(false);
      }
    };

    const handleGate2faSetupConfirm = async (e) => {
      e.preventDefault();
      setLoggingIn(true);
      try {
        const res = await confirmTwoFactorBootstrap(gateSetupToken, gateOtpCode);
        if (res.backupCodes?.length) {
          setBackupCodesModal(res.backupCodes);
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
          <div className="flex flex-col items-center gap-3">
            <img src="/brand/logo-color.png" alt="Vibe It" className="h-9 w-auto object-contain" />
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f3ebff] text-vibe">
              {gateStep === "credentials" ? <Lock size={20} /> : <ShieldCheck size={20} />}
            </div>
          </div>
          <h1 className="mt-4 text-center font-display text-2xl font-extrabold">
            {gateStep === "2fa"
              ? "Two-Factor Verification"
              : gateStep === "2fa-setup"
              ? "Set Up Admin 2FA"
              : "Vibe It Admin Portal"}
          </h1>
          <p className="mt-2 text-center text-xs leading-5 text-[#777]">
            {gateStep === "2fa"
              ? "Enter the 6-digit code from your authenticator app or a recovery backup code."
              : gateStep === "2fa-setup"
              ? "Two-factor authentication is required for administrators in production. Scan the QR code below to activate."
              : "Sign in with an administrator account to manage inventory, fulfill orders, and configure promo codes."}
          </p>

          {gateStep === "2fa" ? (
            <form onSubmit={handleGate2faVerify} className="mt-6 space-y-4">
              <label className="block text-xs font-bold">
                6-Digit Authenticator or Backup Code
                <input
                  required
                  autoFocus
                  value={gateOtpCode}
                  onChange={(e) => setGateOtpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-center font-mono text-base tracking-widest outline-none focus:border-vibe"
                />
              </label>
              <button
                disabled={loggingIn}
                className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo"
              >
                {loggingIn ? "VERIFYING..." : "VERIFY & OPEN DASHBOARD"}
              </button>
              <button
                type="button"
                onClick={() => setGateStep("credentials")}
                className="w-full text-center text-xs font-bold text-[#777] hover:text-ink"
              >
                Back to sign in
              </button>
            </form>
          ) : gateStep === "2fa-setup" && gateSetupQr ? (
            <form onSubmit={handleGate2faSetupConfirm} className="mt-6 space-y-4">
              <div className="flex flex-col items-center rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-4">
                <img
                  src={gateSetupQr.qrDataUrl}
                  alt="Admin TOTP QR Code"
                  className="h-44 w-44 rounded-xl bg-white p-2"
                />
                <span className="mt-2 text-[11px] text-[#777]">Manual setup key:</span>
                <code className="mt-1 select-all rounded bg-white px-2.5 py-1 font-mono text-xs font-bold">
                  {gateSetupQr.manualKey}
                </code>
              </div>
              <label className="block text-xs font-bold">
                6-Digit Verification Code *
                <input
                  required
                  pattern="\d{6}"
                  maxLength={6}
                  value={gateOtpCode}
                  onChange={(e) => setGateOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-center font-mono text-base tracking-widest outline-none focus:border-vibe"
                />
              </label>
              <button
                disabled={loggingIn}
                className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo"
              >
                {loggingIn ? "ACTIVATING..." : "ENABLE 2FA & SIGN IN"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleGateLogin} className="mt-6 space-y-4">
              <label className="block text-xs font-bold">
                Admin Email
                <input
                  required
                  type="email"
                  autoComplete="username"
                  placeholder="admin@yourdomain.com"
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
                  autoComplete="current-password"
                  placeholder="••••••••••"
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
                {loggingIn ? "SIGNING IN..." : "SIGN IN TO ADMIN DASHBOARD"}
              </button>
            </form>
          )}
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
    setEditingProduct({
      ...EMPTY_PRODUCT,
      basePrice: EMPTY_PRODUCT.price,
      discountType: "",
      discountValue: "",
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p) => {
    const price = Number(p.price || 0);
    const was = Number(p.was || price);
    const hasDiscount = was > price;
    setEditingProduct({
      ...p,
      basePrice: hasDiscount ? was : price,
      discountType: hasDiscount ? "fixed" : "",
      discountValue: hasDiscount ? was - price : "",
      featured: Boolean(p.featured),
      active: Boolean(p.active),
    });
    setProductModalOpen(true);
  };

  const handleUploadImages = async (files) => {
    if (!editingProduct?.id || !files?.length) return;
    setUploadingImages(true);
    try {
      const form = new FormData();
      [...files].slice(0, 5).forEach((file) => form.append("images", file));
      const res = await apiFetch(`/api/admin/products/${editingProduct.id}/images`, {
        method: "POST",
        body: form,
      });
      setEditingProduct((prev) => ({
        ...prev,
        images: [...(prev.images || []), ...(res.images || [])],
      }));
      notify("Images uploaded", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleDeleteImage = async (imageId) => {
    try {
      await apiFetch(
        `/api/admin/products/${editingProduct.id}/images/${imageId}`,
        { method: "DELETE" }
      );
      setEditingProduct((prev) => ({
        ...prev,
        images: (prev.images || []).filter((image) => image.id !== imageId),
      }));
      notify("Image deleted", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCreateVariant = async () => {
    if (!editingProduct?.id) return;
    try {
      const res = await apiFetch(
        `/api/admin/products/${editingProduct.id}/variants`,
        { method: "POST", body: variantDraft }
      );
      setEditingProduct((prev) => ({
        ...prev,
        variants: [...(prev.variants || []), res.variant],
      }));
      setVariantDraft({ sku: "", size: "", color: "", price: 0, stock: 0 });
      notify("Variant created", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteVariant = async (variantId) => {
    try {
      await apiFetch(
        `/api/admin/products/${editingProduct.id}/variants/${variantId}`,
        { method: "DELETE" }
      );
      setEditingProduct((prev) => ({
        ...prev,
        variants: (prev.variants || []).filter((variant) => variant.id !== variantId),
      }));
      notify("Variant deleted", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };


  const getIntegrationDraft = (item) => {
    const existing = integrationDrafts[item.provider_key];
    if (existing) return existing;
    return {
      enabled: Boolean(item.enabled),
      mode: item.mode === "live" ? "live" : "simulation",
      config: { ...(item.config || {}) },
      secrets: {},
    };
  };

  const updateIntegrationDraft = (item, updater) => {
    setIntegrationDrafts((prev) => {
      const current = prev[item.provider_key] || {
        enabled: Boolean(item.enabled),
        mode: item.mode === "live" ? "live" : "simulation",
        config: { ...(item.config || {}) },
        secrets: {},
      };
      return {
        ...prev,
        [item.provider_key]: updater(current),
      };
    });
  };

  const hasRequiredCredentials = (item, draft) => {
    if (item?.env_configured) return true;
    const requiredFields = (item?.fields || []).filter((f) => !f.optional);
    if (!requiredFields.length) return true;
    return requiredFields.every((f) =>
      f.secret
        ? Boolean(item?.secret_flags?.[f.key] || String(draft?.secrets?.[f.key] || "").trim())
        : Boolean(String(draft?.config?.[f.key] || "").trim())
    );
  };

  const handleSaveIntegration = async (item, override = {}) => {
    const draft = getIntegrationDraft(item);
    const nextEnabled = override.enabled !== undefined ? override.enabled : draft.enabled;
    const nextMode = override.mode !== undefined ? override.mode : draft.mode;
    setIntegrationBusy((prev) => ({ ...prev, [item.provider_key]: "save" }));
    try {
      const data = await apiFetch(`/api/admin/integrations/${item.provider_key}`, {
        method: "PUT",
        body: {
          enabled: nextEnabled,
          mode: nextMode,
          config: draft.config,
          secrets: draft.secrets,
        },
      });
      setIntegrations((prev) =>
        prev.map((row) =>
          row.provider_key === item.provider_key ? data.integration : row
        )
      );
      setIntegrationDrafts((prev) => ({
        ...prev,
        [item.provider_key]: {
          enabled: Boolean(data.integration.enabled),
          mode: data.integration.mode === "live" ? "live" : "simulation",
          config: { ...(data.integration.config || {}) },
          secrets: {},
        },
      }));
      notify(`${item.display_name} configuration saved.`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIntegrationBusy((prev) => ({ ...prev, [item.provider_key]: null }));
    }
  };

  const handleClearIntegrationSecrets = async (item) => {
    setIntegrationBusy((prev) => ({ ...prev, [item.provider_key]: "clear" }));
    try {
      const data = await apiFetch(`/api/admin/integrations/${item.provider_key}`, {
        method: "PUT",
        body: {
          enabled: false,
          mode: "simulation",
          config: getIntegrationDraft(item).config,
          secrets: {},
          clear_secrets: true,
        },
      });
      setIntegrations((prev) =>
        prev.map((row) =>
          row.provider_key === item.provider_key ? data.integration : row
        )
      );
      setIntegrationDrafts((prev) => ({
        ...prev,
        [item.provider_key]: {
          enabled: false,
          mode: "simulation",
          config: { ...(data.integration.config || {}) },
          secrets: {},
        },
      }));
      notify(`${item.display_name} saved secrets cleared and reset to Simulation mode.`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIntegrationBusy((prev) => ({ ...prev, [item.provider_key]: null }));
    }
  };

  const handleTestIntegration = async (item) => {
    setIntegrationBusy((prev) => ({ ...prev, [item.provider_key]: "test" }));
    try {
      const result = await apiFetch(`/api/admin/integrations/${item.provider_key}/test`, {
        method: "POST",
      });
      setIntegrationTestResults((prev) => ({
        ...prev,
        [item.provider_key]: result,
      }));
      if (result.ok) {
        notify(result.message || `${item.display_name} is ready.`);
      } else {
        notify(result.message || `${item.display_name} needs configuration.`, "error");
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIntegrationBusy((prev) => ({ ...prev, [item.provider_key]: null }));
    }
  };

  const handleSendOrderConfirmation = async (order) => {
    setConfirmBusyId(order.id);
    try {
      const data = await apiFetch(`/api/admin/orders/${order.id}/send-confirmation`, {
        method: "POST",
      });
      const fullName = `${order.first_name || ""} ${order.last_name || ""}`.trim() || "Customer";
      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id
            ? {
                ...row,
                latest_confirmation: {
                  status: "pending",
                  delivery_mode: data.mode || "simulation",
                  customer_note: "",
                  created_at: new Date().toISOString(),
                },
              }
            : row
        )
      );
      setSimReplyInput("");
      setSimReplyResult(null);
      setConfirmModal({
        orderId: order.id,
        orderNumber: order.order_number,
        customerName: fullName,
        phone: order.phone,
        mode: data.mode || "simulation",
        confirmUrl: data.confirm_url,
        messagePreview: data.confirmation?.message_preview || "",
      });
      notify(
        `WhatsApp confirmation prepared (${(data.mode || "simulation").toUpperCase()}) for ${order.order_number}.`
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setConfirmBusyId(null);
    }
  };

  const handleSimulateReply = async () => {
    if (!confirmModal?.orderId || !simReplyInput.trim()) return;
    setSimReplyBusy(true);
    try {
      const data = await apiFetch(`/api/admin/orders/${confirmModal.orderId}/simulate-reply`, {
        method: "POST",
        body: { message: simReplyInput.trim() },
      });
      setSimReplyResult(data);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSimReplyBusy(false);
    }
  };

    const handleCopyText = async (value, label = "Link") => {
    try {
      await navigator.clipboard.writeText(value);
      notify(`${label} copied to clipboard.`);
    } catch {
      notify("Could not copy automatically. Please copy manually.", "error");
    }
  };

  const handleSendPush = async (e) => {
    e.preventDefault();
    if (pushForm.title.trim().length < 2) {
      return notify("Title must be at least 2 characters.", "error");
    }
    setSendingPush(true);
    try {
      const data = await apiFetch("/api/admin/notifications", {
        method: "POST",
        body: {
          title: pushForm.title.trim(),
          body: pushForm.body.trim(),
          image_url: pushForm.image_url.trim(),
          link_url: pushForm.link_url.trim(),
        },
      });
      if (data?.notification) {
        setPushList((prev) => [data.notification, ...prev]);
      }
      setPushForm({ title: "", body: "", image_url: "", link_url: "" });
      notify("Push notification sent to all shoppers!", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSendingPush(false);
    }
  };

  const handleDeletePush = async (id) => {
    try {
      await apiFetch(`/api/admin/notifications/${id}`, { method: "DELETE" });
      setPushList((prev) => prev.filter((item) => item.id !== id));
      notify("Push notification deleted.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const { finalPrice, was } = computePricingFromDraft(editingProduct);
      const payload = {
        name: String(editingProduct.name || "").trim(),
        ...(String(editingProduct.sku || "").trim()
          ? { sku: String(editingProduct.sku || "").trim() }
          : {}),
        category: String(editingProduct.category || "Home Decor").trim(),
        description: String(editingProduct.description || "").trim(),
        meta_title: String(editingProduct.meta_title || "").trim(),
        meta_description: String(editingProduct.meta_description || "").trim(),
        meta_keywords: String(editingProduct.meta_keywords || "").trim(),
        price: finalPrice,
        was,
        stock: Math.floor(Number(editingProduct.stock ?? 0)),
        emoji: String(editingProduct.emoji || "✨").trim() || "✨",
        image_url: String(editingProduct.image_url || "").trim(),
        tag: String(editingProduct.tag || "NEW DROP").trim(),
        color: String(editingProduct.color || "bg-[#F1E7FF]").trim(),
        featured: Boolean(editingProduct.featured),
        active: Boolean(editingProduct.active),
      };

      if (editingProduct.id) {
        await apiFetch(`/api/admin/products/${editingProduct.id}`, {
          method: "PUT",
          body: payload,
        });
        notify(`Updated "${payload.name}"`, "success");
      } else {
        await apiFetch("/api/admin/products", {
          method: "POST",
          body: payload,
        });
        notify(`Added "${payload.name}" to catalog!`, "success");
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

  const handleImportDummyProducts = async () => {
    setDummyBusy("import");
    try {
      const res = await apiFetch("/api/admin/dummy-products/import", {
        method: "POST",
        body: {},
      });
      const added = Number(res.imported || 0);
      const reactivated = Number(res.reactivated || 0);
      if (added === 0 && reactivated === 0) {
        notify("All dummy products are already imported.", "info");
      } else {
        notify(
          `Imported ${added} dummy product${added === 1 ? "" : "s"}${
            reactivated ? ` (${reactivated} reactivated)` : ""
          } across ${res.categories || 12} categories!`,
          "success"
        );
      }
      await Promise.all([loadAll(), refreshProducts()]);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setDummyBusy("");
    }
  };

  const handleRemoveDummyProducts = async () => {
    if (!window.confirm("Remove all imported dummy products (SKU: VIBE-DMY-*)?")) {
      return;
    }
    setDummyBusy("remove");
    try {
      const res = await apiFetch("/api/admin/dummy-products", {
        method: "DELETE",
      });
      const removed = Number(res.removed || 0);
      const archived = Number(res.archived || 0);
      if (removed === 0 && archived === 0) {
        notify("No dummy products found to remove.", "info");
      } else {
        notify(
          `Removed ${removed} dummy product${removed === 1 ? "" : "s"}${
            archived ? ` (${archived} archived because of past orders)` : ""
          }.`,
          "success"
        );
      }
      await Promise.all([loadAll(), refreshProducts()]);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setDummyBusy("");
    }
  };

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/promos", {
        method: "POST",
        body: {
          code: String(promoForm.code || "").trim(),
          type: promoForm.type,
          value: Math.round(Number(promoForm.value)),
          min_order: Math.round(Number(promoForm.min_order || 0)),
          max_discount_amount:
            promoForm.max_discount_amount === ""
              ? null
              : Math.round(Number(promoForm.max_discount_amount)),
          usage_limit: promoForm.usage_limit === "" ? null : Math.round(Number(promoForm.usage_limit)),
          per_user_limit: Math.max(1, Math.round(Number(promoForm.per_user_limit || 1))),
          starts_at: promoForm.starts_at ? new Date(promoForm.starts_at).toISOString() : null,
          expires_at: promoForm.expires_at ? new Date(promoForm.expires_at).toISOString() : null,
          first_order_only: Boolean(promoForm.first_order_only),
          free_shipping: Boolean(promoForm.free_shipping),
          description: String(promoForm.description || "").trim(),
        },
      });
      setPromoForm({
        code: "",
        type: "percent",
        value: 10,
        min_order: 2000,
        max_discount_amount: "",
        usage_limit: "",
        per_user_limit: 1,
        starts_at: "",
        expires_at: "",
        first_order_only: false,
        free_shipping: false,
        description: "",
      });
      notify("Promo code created!", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const moderateReview = async (id, status) => {
    try {
      await apiFetch(`/api/admin/reviews/${id}`, { method: "PATCH", body: { status } });
      notify(`Review ${status}`, "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleSaveQuestionAnswer = async (q, nextStatus) => {
    const draft = answerDrafts[q.id] !== undefined ? answerDrafts[q.id] : q.answer || "";
    try {
      await apiFetch(`/api/admin/questions/${q.id}`, {
        method: "PATCH",
        body: {
          answer: draft.trim(),
          ...(nextStatus ? { status: nextStatus } : {}),
        },
      });
      notify(nextStatus ? `Question marked ${nextStatus}` : "Reply saved!", "success");
      setAnswerDrafts((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteQuestion = async (id) => {
    if (!window.confirm("Delete this customer question permanently?")) return;
    try {
      await apiFetch(`/api/admin/questions/${id}`, { method: "DELETE" });
      notify("Question deleted", "success");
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

  // Bucket handlers
  const resetBucketForm = () => {
    setBucketForm(EMPTY_BUCKET);
    setEditingBucketId(null);
    setBucketProdSearch("");
  };

  const openEditBucket = (b) => {
    setEditingBucketId(b.id);
    setBucketForm({
      name: b.name || "",
      description: b.description || "",
      bundle_price: b.bundle_price ?? "",
      delivery_fee: b.delivery_fee === null || b.delivery_fee === undefined ? "" : b.delivery_fee,
      badge_tag: b.badge_tag || "BUNDLE DEAL",
      color: b.color || "bg-[#F1E7FF]",
      active: Boolean(b.active),
      featured: Boolean(b.featured),
      items: (b.items || []).map((it) => ({
        product_id: Number(it.product_id),
        quantity: Number(it.quantity) || 1,
      })),
    });
  };

  const toggleBucketProduct = (product) => {
    setBucketForm((prev) => {
      const exists = prev.items.some((x) => Number(x.product_id) === Number(product.id));
      if (exists) {
        return {
          ...prev,
          items: prev.items.filter((x) => Number(x.product_id) !== Number(product.id)),
        };
      }
      return {
        ...prev,
        items: [...prev.items, { product_id: Number(product.id), quantity: 1 }],
      };
    });
  };

  const updateBucketItemQty = (productId, delta) => {
    setBucketForm((prev) => ({
      ...prev,
      items: prev.items
        .map((x) =>
          Number(x.product_id) === Number(productId)
            ? { ...x, quantity: Math.max(0, Number(x.quantity) + delta) }
            : x
        )
        .filter((x) => x.quantity > 0),
    }));
  };

  const handleSaveBucket = async (e) => {
    e.preventDefault();
    if (!bucketForm.name.trim()) {
      return notify("Bucket name is required.", "error");
    }
    if (bucketForm.items.length < 2) {
      return notify("Please select at least 2 products for a bucket.", "error");
    }
    const bundlePriceNum = Math.round(Number(bucketForm.bundle_price));
    if (!Number.isFinite(bundlePriceNum) || bundlePriceNum < 1) {
      return notify("Please enter a valid bundle price.", "error");
    }
    const deliveryFeePayload =
      bucketForm.delivery_fee === "" || bucketForm.delivery_fee === null
        ? null
        : Math.max(0, Math.round(Number(bucketForm.delivery_fee)));

    setSavingBucket(true);
    try {
      const payload = {
        name: bucketForm.name.trim(),
        description: bucketForm.description.trim(),
        bundle_price: bundlePriceNum,
        delivery_fee: deliveryFeePayload,
        badge_tag: String(bucketForm.badge_tag || "").trim() || "BUNDLE DEAL",
        color: bucketForm.color || "bg-[#F1E7FF]",
        active: Boolean(bucketForm.active),
        featured: Boolean(bucketForm.featured),
        items: bucketForm.items.map((x) => ({
          product_id: Number(x.product_id),
          quantity: Math.max(1, Math.round(Number(x.quantity) || 1)),
        })),
      };

      if (editingBucketId) {
        await apiFetch(`/api/admin/buckets/${editingBucketId}`, {
          method: "PUT",
          body: payload,
        });
        notify(`Updated bucket "${payload.name}"`, "success");
      } else {
        await apiFetch("/api/admin/buckets", {
          method: "POST",
          body: payload,
        });
        notify(`Created bucket "${payload.name}"!`, "success");
      }
      resetBucketForm();
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSavingBucket(false);
    }
  };

  const handleToggleBucket = async (b) => {
    try {
      await apiFetch(`/api/admin/buckets/${b.id}`, {
        method: "PUT",
        body: {
          name: b.name,
          description: b.description || "",
          bundle_price: Number(b.bundle_price),
          delivery_fee: b.delivery_fee === null || b.delivery_fee === undefined ? null : Number(b.delivery_fee),
          badge_tag: b.badge_tag || "BUNDLE DEAL",
          color: b.color || "bg-[#F1E7FF]",
          active: !b.active,
          featured: Boolean(b.featured),
          items: (b.items || []).map((it) => ({
            product_id: Number(it.product_id),
            quantity: Number(it.quantity) || 1,
          })),
        },
      });
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteBucket = async (b) => {
    if (!window.confirm(`Delete bucket "${b.name}" permanently?`)) return;
    try {
      await apiFetch(`/api/admin/buckets/${b.id}`, { method: "DELETE" });
      notify(`Deleted bucket "${b.name}"`);
      if (editingBucketId === b.id) resetBucketForm();
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleStart2faSetup = async () => {
    setTwoFactorBusy(true);
    try {
      const data = await apiFetch("/api/auth/2fa/setup", {
        method: "POST",
        body: {},
      });
      setTwoFactorSetupData(data);
      setTwoFactorConfirmCode("");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleConfirm2faEnable = async (e) => {
    e.preventDefault();
    setTwoFactorBusy(true);
    try {
      const data = await apiFetch("/api/auth/2fa/enable", {
        method: "POST",
        body: { code: twoFactorConfirmCode },
      });
      setUser(data.user);
      setTwoFactorSetupData(null);
      setTwoFactorConfirmCode("");
      if (data.backupCodes?.length) {
        setBackupCodesModal(data.backupCodes);
      }
      notify("Two-factor authentication enabled!", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisable2fa = async (e) => {
    e.preventDefault();
    setTwoFactorBusy(true);
    try {
      const data = await apiFetch("/api/auth/2fa/disable", {
        method: "POST",
        body: disable2faForm,
      });
      setUser(data.user);
      setDisable2faForm({ password: "", code: "" });
      notify("Two-factor authentication disabled.", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setTwoFactorBusy(false);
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

  const filteredAuditLogs = auditLogs.filter(
    (log) => auditEntityFilter === "all" || log.entity_type === auditEntityFilter
  );

  const kpis = stats?.kpis || {};
  const dummyCount = adminProducts.filter(
    (p) => String(p.sku || "").startsWith("VIBE-DMY-") && p.active
  ).length;

  return (
    <div className="min-h-screen bg-[#fbf9fd]">
      {/* Admin Top Header */}
      <div className="border-b border-[#eee8f3] bg-white">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-4 px-5 py-7 sm:px-8">
          <div className="flex items-center gap-3.5">
            <img
              src="/brand/logo-gradient-square.png"
              alt="Vibe It"
              className="h-12 w-12 shrink-0 rounded-2xl object-cover shadow-sm"
            />
            <div>
              <p className="text-[10px] font-extrabold tracking-[2px] text-vibe">
                STORE OPERATIONS · PAKISTAN
              </p>
              <h1 className="mt-0.5 font-display text-3xl font-extrabold tracking-tight">
                Vibe It Control Center
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleImportDummyProducts}
              disabled={Boolean(dummyBusy) || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-vibe/25 bg-[#f6efff] px-3.5 py-2.5 text-xs font-extrabold text-vibe transition hover:bg-vibe hover:text-white disabled:opacity-50"
            >
              <Download size={14} className={dummyBusy === "import" ? "animate-bounce" : ""} />
              {dummyBusy === "import" ? "Importing..." : "Import Dummy Products"}
            </button>
            <button
              type="button"
              onClick={handleRemoveDummyProducts}
              disabled={Boolean(dummyBusy) || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
            >
              <Trash2 size={14} />
              {dummyBusy === "remove"
                ? "Removing..."
                : `Remove Dummy Products${dummyCount ? ` (${dummyCount})` : ""}`}
            </button>
            <button
              type="button"
              onClick={() => setTab("messages")}
              className={`relative inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "messages"
                  ? "border-vibe bg-vibe text-white"
                  : "border-[#e8e1ee] bg-white text-ink hover:border-vibe hover:text-vibe"
              }`}
              title="Customer Questions & Messages"
            >
              <MessageSquare size={14} />
              <span>Messages</span>
              {questions.filter((q) => !q.answer).length > 0 && (
                <span
                  className={`grid min-w-[18px] place-items-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                    tab === "messages"
                      ? "bg-lime text-ink"
                      : "bg-vibe text-white"
                  }`}
                >
                  {questions.filter((q) => !q.answer).length}
                </span>
              )}
            </button>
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
              VIEW STORE
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-[1520px] flex-wrap gap-1 px-5 sm:px-8">
          {[
            ["overview", "Overview", LayoutDashboard],
            ["orders", `Orders (${orders.length})`, ShoppingBag],
            ["products", `Products & Stock (${adminProducts.length})`, Package],
            ["buckets", `Buckets (${buckets.length})`, Boxes],
            [
              "messages",
              `Messages${questions.filter((q) => !q.answer).length ? ` (${questions.filter((q) => !q.answer).length})` : ""}`,
              MessageSquare,
            ],
            ["push", `Push Alerts${pushList.length ? ` (${pushList.length})` : ""}`, Bell],
            ["promos", `Promos & Customers`, Users],
            ["shipping", `Requests & Shipping`, Truck],
            ["integrations", "API Hub", Plug],
            ["audit", `Audit & Security (${auditLogs.length})`, ShieldCheck],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              id={`admin-tab-${key}`}
              onClick={() => setTab(key)}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-extrabold transition ${
                tab === key
                  ? "border-vibe text-vibe"
                  : "border-transparent text-[#68636e] hover:text-ink"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </div>

      <main className="mx-auto max-w-[1520px] px-5 py-8 sm:px-8">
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
                  Manage all orders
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

            <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                  <History size={18} className="text-vibe" /> Recent admin audit trail
                </h2>
                <button
                  onClick={() => setTab("audit")}
                  className="text-xs font-extrabold text-vibe hover:underline"
                >
                  View all logs & 2FA
                </button>
              </div>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#777]">
                  No admin actions recorded yet. Product, stock, order, and promo updates appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-[#eee8f3]">
                  {auditLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <span className="mr-2 rounded bg-[#f3ebff] px-2 py-0.5 font-mono text-[10px] font-extrabold text-vibe">
                          {log.action}
                        </span>
                        <b className="text-ink">{log.summary}</b>
                      </div>
                      <span className="text-[11px] text-[#777]">
                        {log.admin_email} · {String(log.created_at).slice(0, 19).replace("T", " ")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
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
                            {o.trust_score !== undefined && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${trustBadgeClass(
                                  o.risk_tier
                                )}`}
                                title="Customer Trust Score"
                              >
                                Score {o.trust_score}
                                {o.cod_blocked ? " · COD BLOCK" : ""}
                              </span>
                            )}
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

                          {o.latest_confirmation?.status && o.latest_confirmation.status !== "expired" && (
                            <span
                              title={o.latest_confirmation.customer_note || `WhatsApp confirmation: ${o.latest_confirmation.status}`}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold uppercase ${
                                o.latest_confirmation.status === "confirmed"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : o.latest_confirmation.status === "cancelled"
                                  ? "border-red-200 bg-red-50 text-red-700"
                                  : "border-amber-200 bg-amber-50 text-amber-700"
                              }`}
                            >
                              WA: {o.latest_confirmation.status}
                            </span>
                          )}

                          {o.status !== "cancelled" && o.status !== "delivered" && (
                            <button
                              type="button"
                              disabled={confirmBusyId === o.id}
                              onClick={() => handleSendOrderConfirmation(o)}
                              title="Send WhatsApp Confirm / Cancel Dispatch link"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <Send size={12} />
                              {confirmBusyId === o.id ? "Sending..." : "WhatsApp Confirm"}
                            </button>
                          )}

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
                              {o.webhook_verified && " · Webhook Verified"}
                              {o.cod_phone_verified && " · COD Phone OTP Verified"}
                              {o.latest_confirmation?.customer_note && (
                                <span className="mt-1 block italic text-emerald-700">
                                  WhatsApp reply note: "{o.latest_confirmation.customer_note}"
                                </span>
                              )}
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <input
                                value={courierDrafts[o.id]?.courier_name ?? o.courier_name ?? ""}
                                onChange={(e) =>
                                  setCourierDrafts((prev) => ({
                                    ...prev,
                                    [o.id]: {
                                      courier_name: e.target.value,
                                      tracking_number:
                                        prev[o.id]?.tracking_number ?? o.tracking_number ?? "",
                                    },
                                  }))
                                }
                                placeholder="Courier (TCS, Leopards...)"
                                className="w-40 rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-vibe"
                              />
                              <input
                                value={courierDrafts[o.id]?.tracking_number ?? o.tracking_number ?? ""}
                                onChange={(e) =>
                                  setCourierDrafts((prev) => ({
                                    ...prev,
                                    [o.id]: {
                                      courier_name:
                                        prev[o.id]?.courier_name ?? o.courier_name ?? "",
                                      tracking_number: e.target.value,
                                      status_note: prev[o.id]?.status_note ?? "",
                                    },
                                  }))
                                }
                                placeholder="Tracking #"
                                className="w-40 rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-vibe"
                              />
                              <input
                                value={courierDrafts[o.id]?.status_note ?? ""}
                                onChange={(e) =>
                                  setCourierDrafts((prev) => ({
                                    ...prev,
                                    [o.id]: {
                                      courier_name:
                                        prev[o.id]?.courier_name ?? o.courier_name ?? "",
                                      tracking_number:
                                        prev[o.id]?.tracking_number ?? o.tracking_number ?? "",
                                      status_note: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Timeline note (optional)"
                                className="w-48 rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-vibe"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const d = courierDrafts[o.id] || {};
                                    await apiFetch(`/api/admin/orders/${o.id}`, {
                                      method: "PATCH",
                                      body: {
                                        courier_name: d.courier_name ?? o.courier_name ?? "",
                                        tracking_number: d.tracking_number ?? o.tracking_number ?? "",
                                        ...(d.status_note?.trim()
                                          ? { status_note: d.status_note.trim() }
                                          : {}),
                                      },
                                    });
                                    setCourierDrafts((prev) => ({
                                      ...prev,
                                      [o.id]: { ...(prev[o.id] || {}), status_note: "" },
                                    }));
                                    notify("Courier tracking saved.", "success");
                                    loadAll();
                                  } catch (err) {
                                    notify(err.message, "error");
                                  }
                                }}
                                className="rounded-lg bg-ink px-3 py-1.5 text-[11px] font-bold text-lime hover:bg-vibe hover:text-white"
                              >
                                Save Tracking
                              </button>
                              <Link
                                to={`/invoice/${o.order_number}`}
                                className="rounded-lg border border-[#e8e1ee] px-3 py-1.5 text-[11px] font-bold hover:border-vibe"
                              >
                                Print Invoice
                              </Link>
                            </div>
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

        {/* ================= BUCKETS / BUNDLE PACKAGES TAB ================= */}
        {tab === "buckets" && (() => {
          const bq = bucketProdSearch.trim().toLowerCase();
          const availableProducts = adminProducts.filter((p) => {
            if (!p.active) return false;
            return (
              !bq ||
              String(p.name || "").toLowerCase().includes(bq) ||
              String(p.sku || "").toLowerCase().includes(bq) ||
              String(p.category || "").toLowerCase().includes(bq)
            );
          });
          const selectedItems = bucketForm.items
            .map((it) => {
              const prod = adminProducts.find((p) => Number(p.id) === Number(it.product_id));
              return prod ? { ...prod, quantity: Number(it.quantity) || 1 } : null;
            })
            .filter(Boolean);
          const originalTotal = selectedItems.reduce(
            (sum, it) => sum + Number(it.price || 0) * it.quantity,
            0
          );
          const bundlePriceNum = Math.max(0, Math.round(Number(bucketForm.bundle_price || 0)));
          const savings = bundlePriceNum > 0 ? Math.max(0, originalTotal - bundlePriceNum) : 0;
          const savingsPct =
            originalTotal > 0 && savings > 0 ? Math.round((savings / originalTotal) * 100) : 0;

          return (
            <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
              {/* Create / Edit Bucket Form */}
              <form
                onSubmit={handleSaveBucket}
                className="h-fit space-y-4 rounded-2xl border border-[#eee8f3] bg-white p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                    <Boxes size={18} className="text-vibe" />
                    {editingBucketId ? "Edit Value Bucket" : "Create Value Bucket"}
                  </h2>
                  {editingBucketId && (
                    <button
                      type="button"
                      onClick={resetBucketForm}
                      className="text-xs font-bold text-[#68636e] hover:text-ink"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold sm:col-span-2">
                    Bucket Name *
                    <input
                      required
                      value={bucketForm.name}
                      onChange={(e) => setBucketForm({ ...bucketForm, name: e.target.value })}
                      placeholder="e.g. Complete Kitchen Upgrade Bucket (4 Items)"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs font-normal outline-none focus:border-vibe"
                    />
                  </label>

                  <label className="block text-xs font-bold sm:col-span-2">
                    Short Description
                    <textarea
                      rows={2}
                      value={bucketForm.description}
                      onChange={(e) =>
                        setBucketForm({ ...bucketForm, description: e.target.value })
                      }
                      placeholder="Bundle 4 bestselling kitchen items and save Rs. 3,000 + reduced delivery."
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs font-normal outline-none focus:border-vibe"
                    />
                  </label>

                  <label className="block text-xs font-bold">
                    Bundle Price (PKR) *
                    <input
                      required
                      type="number"
                      min={1}
                      value={bucketForm.bundle_price}
                      onChange={(e) =>
                        setBucketForm({ ...bucketForm, bundle_price: e.target.value })
                      }
                      placeholder="e.g. 9000"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>

                  <label className="block text-xs font-bold">
                    Bucket Delivery Fee (Rs.)
                    <input
                      type="number"
                      min={0}
                      value={bucketForm.delivery_fee}
                      onChange={(e) =>
                        setBucketForm({ ...bucketForm, delivery_fee: e.target.value })
                      }
                      placeholder="0 = Free, blank = Standard"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>

                  <label className="block text-xs font-bold sm:col-span-2">
                    Badge Tag
                    <select
                      value={bucketForm.badge_tag || ""}
                      onChange={(e) =>
                        setBucketForm({ ...bucketForm, badge_tag: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 text-xs font-bold uppercase outline-none focus:border-vibe"
                    >
                      {[
                        "BUNDLE DEAL",
                        "VALUE BUCKET",
                        "BEST PRICE",
                        "HOT PICK",
                        "SAVE MORE",
                        "MEGA PACK",
                        "GIFT BUNDLE",
                      ].map((tg) => (
                        <option key={tg} value={tg}>
                          {tg}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <p className="text-xs font-bold">Card backdrop tone</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => setBucketForm({ ...bucketForm, color: sw.value })}
                        className={`h-7 w-7 rounded-full border-2 transition ${sw.value} ${
                          bucketForm.color === sw.value
                            ? "scale-110 border-vibe"
                            : "border-black/10"
                        }`}
                        title={sw.label}
                      />
                    ))}
                  </div>
                </div>

                {/* Live Pricing Summary */}
                <div className="rounded-xl border border-[#eee8f3] bg-[#fbf9fd] p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#68636e]">
                      Combined Original ({selectedItems.reduce((s, it) => s + it.quantity, 0)} units):{" "}
                      <b className="text-ink">{money(originalTotal)}</b>
                    </span>
                    <span className="font-extrabold text-emerald-700">
                      {savings > 0
                        ? `Save ${money(savings)} (-${savingsPct}%)`
                        : "Set bundle price below total for discount"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#777]">
                    Delivery:{" "}
                    <b>
                      {bucketForm.delivery_fee === "" || bucketForm.delivery_fee === null
                        ? "Standard Shipping Rate"
                        : Number(bucketForm.delivery_fee) === 0
                        ? "FREE Delivery"
                        : `Flat ${money(Number(bucketForm.delivery_fee))}`}
                    </b>
                  </p>
                </div>

                {/* Selected Products */}
                <div className="space-y-2 rounded-xl border border-[#eee8f3] p-3.5">
                  <p className="text-xs font-extrabold">
                    Selected Products ({selectedItems.length})
                  </p>
                  {selectedItems.length === 0 ? (
                    <p className="text-[11px] text-[#8c8495]">
                      Select 2 or more products from the picker below.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedItems.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#fbf9fd] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <b className="block truncate">
                              {it.emoji} {it.name}
                            </b>
                            <span className="text-[10px] text-[#777]">
                              {money(it.price)} each · Stock: {it.stock}
                            </span>
                          </div>
                          <div className="inline-flex items-center gap-1 rounded-lg border border-[#e8e1ee] bg-white px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateBucketItemQty(it.id, -1)}
                              className="px-1.5 font-extrabold hover:text-vibe"
                            >
                              −
                            </button>
                            <b className="min-w-5 text-center">{it.quantity}</b>
                            <button
                              type="button"
                              onClick={() => updateBucketItemQty(it.id, 1)}
                              className="px-1.5 font-extrabold hover:text-vibe"
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleBucketProduct(it)}
                            className="text-[#999] hover:text-rose-600"
                            title="Remove from bucket"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Searchable Multi-Product Picker */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-[#999]" />
                    <input
                      value={bucketProdSearch}
                      onChange={(e) => setBucketProdSearch(e.target.value)}
                      placeholder="Search products to add to bucket..."
                      className="w-full rounded-lg border border-[#e8e1ee] py-2 pl-8 pr-3 text-xs outline-none focus:border-vibe"
                    />
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-[#eee8f3] p-2">
                    {availableProducts.slice(0, 40).map((p) => {
                      const picked = bucketForm.items.some(
                        (x) => Number(x.product_id) === Number(p.id)
                      );
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleBucketProduct(p)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                            picked
                              ? "border-vibe bg-[#f3ebff]"
                              : "border-transparent hover:bg-[#fbf9fd]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="text-lg">{p.emoji}</span>
                            <div className="min-w-0">
                              <b className="block truncate">{p.name}</b>
                              <span className="text-[10px] text-[#777]">
                                {p.category} · {money(p.price)} · {p.stock} stock
                              </span>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              picked
                                ? "bg-vibe text-white"
                                : "bg-[#f0ebf5] text-[#5c5663]"
                            }`}
                          >
                            {picked ? "ADDED" : "+ ADD"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 text-xs font-bold">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(bucketForm.featured)}
                      onChange={(e) =>
                        setBucketForm({ ...bucketForm, featured: e.target.checked })
                      }
                    />
                    Featured
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(bucketForm.active)}
                      onChange={(e) =>
                        setBucketForm({ ...bucketForm, active: e.target.checked })
                      }
                    />
                    Active on Storefront
                  </label>
                </div>

                <button
                  disabled={savingBucket}
                  className="w-full rounded-lg bg-vibe py-3 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                >
                  {savingBucket
                    ? "SAVING..."
                    : editingBucketId
                    ? "UPDATE BUCKET"
                    : "CREATE VALUE BUCKET"}
                </button>
              </form>

              {/* Saved Buckets List */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
                  <h2 className="font-display text-lg font-bold">
                    Saved Value Buckets ({buckets.length})
                  </h2>
                  {buckets.length === 0 ? (
                    <p className="mt-4 text-xs text-[#777]">
                      No value buckets created yet. Bundle 3–7 products on the left to offer a
                      discounted package with lower or free delivery.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {buckets.map((b) => (
                        <div
                          key={b.id}
                          className="rounded-2xl border border-[#eee8f3] p-4 transition hover:border-vibe/40"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-lime px-2 py-0.5 text-[9px] font-extrabold text-ink">
                                  {b.badge_tag || "BUNDLE DEAL"}
                                </span>
                                {b.savings_pct > 0 && (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-extrabold text-emerald-800">
                                    -{b.savings_pct}%
                                  </span>
                                )}
                                {b.delivery_fee === 0 ? (
                                  <span className="rounded-full bg-[#f3ebff] px-2 py-0.5 text-[9px] font-extrabold text-vibe">
                                    FREE DELIVERY
                                  </span>
                                ) : b.delivery_fee != null ? (
                                  <span className="rounded-full bg-[#f3ebff] px-2 py-0.5 text-[9px] font-extrabold text-vibe">
                                    DELIVERY {money(b.delivery_fee)}
                                  </span>
                                ) : null}
                              </div>
                              <h3 className="mt-1.5 font-display text-base font-bold text-ink">
                                {b.name}
                              </h3>
                              {b.description && (
                                <p className="mt-0.5 text-xs text-[#68636e]">{b.description}</p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleBucket(b)}
                                className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                                  b.active
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                {b.active ? "ACTIVE" : "HIDDEN"}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditBucket(b)}
                                className="rounded-lg border border-[#e8e1ee] p-1.5 hover:border-vibe hover:text-vibe"
                                title="Edit bucket"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteBucket(b)}
                                className="rounded-lg border border-[#e8e1ee] p-1.5 hover:border-rose-300 hover:text-rose-600"
                                title="Delete bucket"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">
                            {(b.items || []).map((it) => (
                              <span
                                key={it.id || it.product_id}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#fbf9fd] px-2 py-1 text-[11px] text-[#4b4453]"
                              >
                                {it.emoji} {it.name}
                                {it.quantity > 1 ? ` ×${it.quantity}` : ""}
                              </span>
                            ))}
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[#eee8f3] pt-2.5 text-xs">
                            <div>
                              <b className="font-display text-sm text-vibe">
                                {money(b.bundle_price)}
                              </b>
                              {b.original_total > b.bundle_price && (
                                <span className="ml-2 text-[11px] text-[#aaa] line-through">
                                  {money(b.original_total)}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-emerald-700">
                              Saves {money(b.savings)} ({b.total_units || 0} units)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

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
                  <label className="block text-xs font-bold">
                    Total uses (blank = unlimited)
                    <input
                      type="number"
                      min={1}
                      value={promoForm.usage_limit}
                      onChange={(e) => setPromoForm({ ...promoForm, usage_limit: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Uses per customer
                    <input
                      type="number"
                      min={1}
                      value={promoForm.per_user_limit}
                      onChange={(e) => setPromoForm({ ...promoForm, per_user_limit: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Max discount cap (Rs., optional)
                    <input
                      type="number"
                      min={1}
                      value={promoForm.max_discount_amount}
                      onChange={(e) => setPromoForm({ ...promoForm, max_discount_amount: e.target.value })}
                      placeholder="e.g. 500"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Description (optional)
                    <input
                      value={promoForm.description}
                      onChange={(e) => setPromoForm({ ...promoForm, description: e.target.value })}
                      placeholder="Eid weekend special"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Starts at (optional)
                    <input
                      type="datetime-local"
                      value={promoForm.starts_at}
                      onChange={(e) => setPromoForm({ ...promoForm, starts_at: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Expires at (optional)
                    <input
                      type="datetime-local"
                      value={promoForm.expires_at}
                      onChange={(e) => setPromoForm({ ...promoForm, expires_at: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                    <label className="flex items-center gap-2 text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={Boolean(promoForm.first_order_only)}
                        onChange={(e) => setPromoForm({ ...promoForm, first_order_only: e.target.checked })}
                      />
                      First order only
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={Boolean(promoForm.free_shipping)}
                        onChange={(e) => setPromoForm({ ...promoForm, free_shipping: e.target.checked })}
                      />
                      Free shipping
                    </label>
                  </div>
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
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#eee8f3] p-3 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <b className="font-display text-sm text-vibe">{pr.code}</b>
                          {pr.first_order_only && (
                            <span className="rounded bg-[#f3ebff] px-1.5 py-0.5 text-[9px] font-extrabold text-vibe">
                              FIRST ORDER
                            </span>
                          )}
                          {pr.free_shipping && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800">
                              FREE SHIPPING
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#777]">
                          {pr.type === "percent" ? `${pr.value}% off` : `${money(pr.value)} off`}
                          {pr.max_discount_amount ? ` (cap ${money(pr.max_discount_amount)})` : ""} ·
                          Min {money(pr.min_order)} · Used {pr.usage_count}{pr.usage_limit ? `/${pr.usage_limit}` : ""}× · {pr.per_user_limit}/customer
                        </p>
                        {(pr.starts_at || pr.expires_at || (pr.category_ids?.length > 0) || (pr.product_ids?.length > 0)) && (
                          <p className="mt-0.5 text-[10px] text-[#8c8495]">
                            {pr.starts_at ? `From ${String(pr.starts_at).slice(0, 10)}` : ""}
                            {pr.starts_at && pr.expires_at ? " · " : ""}
                            {pr.expires_at ? `Expires ${String(pr.expires_at).slice(0, 10)}` : ""}
                            {pr.category_ids?.length ? ` · ${pr.category_ids.length} categories` : ""}
                            {pr.product_ids?.length ? ` · ${pr.product_ids.length} products` : ""}
                          </p>
                        )}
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
                <h3 className="font-display text-base font-bold">
                  Review moderation ({reviews.filter((r) => r.status === "pending").length} pending)
                </h3>
                <div className="mt-3 max-h-80 space-y-2 overflow-auto">
                  {reviews.length === 0 && (
                    <p className="text-xs text-[#777]">No reviews yet.</p>
                  )}
                  {reviews.map((r) => (
                    <div key={r.id} className="rounded-xl border border-[#eee8f3] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <b>
                          {r.product_name} · {"★".repeat(r.rating)}
                        </b>
                        <div className="flex items-center gap-1.5">
                          {Number(r.report_count) > 0 && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                              {r.report_count} REPORT{Number(r.report_count) === 1 ? "" : "S"}
                            </span>
                          )}
                          <span className="rounded-full bg-[#f8f4fc] px-2 py-0.5 text-[10px] font-extrabold">
                            {r.status.toUpperCase()}
                          </span>
                        </div>
                      </div>
                      {r.title && <p className="mt-1 font-bold text-ink">{r.title}</p>}
                      <p className="mt-1 text-[#5c5663]">{r.comment}</p>
                      <p className="mt-1 text-[11px] text-[#999]">
                        — {r.user_name}, {r.city} · Helpful: {r.helpful_count || 0}
                      </p>
                      <div className="mt-2 flex gap-2">
                        {r.status !== "approved" && (
                          <button
                            onClick={() => moderateReview(r.id, "approved")}
                            className="rounded bg-emerald-100 px-2 py-1 text-[10px] font-extrabold text-emerald-800"
                          >
                            APPROVE
                          </button>
                        )}
                        {r.status !== "hidden" && (
                          <button
                            onClick={() => moderateReview(r.id, "hidden")}
                            className="rounded bg-rose-100 px-2 py-1 text-[10px] font-extrabold text-rose-800"
                          >
                            HIDE
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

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
                        {c.trust_score !== undefined && c.role !== "admin" && (
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${trustBadgeClass(
                              c.risk_tier
                            )}`}
                          >
                            {c.trust_score} · {String(c.risk_tier || "neutral").replace("_", " ")}
                          </span>
                        )}
                        <p className="text-[#777]">
                          {c.email} {c.city ? `· ${c.city}` : ""}
                        </p>
                        {Array.isArray(c.saved_cards) && c.saved_cards.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {c.saved_cards.map((card, idx) => (
                              <span
                                key={`${c.id}-card-${idx}`}
                                className="inline-flex items-center rounded-md border border-[#e8e1ee] bg-[#faf8fc] px-2 py-0.5 text-[10px] font-bold text-[#4e4756]"
                                title="Encrypted card — only last 4 digits visible"
                              >
                                {card.brand} {card.masked_number}
                              </span>
                            ))}
                          </div>
                        )}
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

        {/* ================= MESSAGES / PRODUCT Q&A INBOX TAB ================= */}
        {tab === "push" && (
          <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
            <form
              onSubmit={handleSendPush}
              className="h-fit space-y-4 rounded-3xl border border-[#eee8f3] bg-white p-6 shadow-sm"
            >
              <div>
                <h2 className="font-display text-lg font-extrabold text-ink">
                  Send Push Notification
                </h2>
                <p className="mt-1 text-xs text-[#777]">
                  Appears live in every shopper&apos;s header notification bell dropdown.
                </p>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-extrabold text-[#555]">
                  Title *
                </label>
                <input
                  required
                  type="text"
                  maxLength={180}
                  value={pushForm.title}
                  onChange={(e) => setPushForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Flash Sale: 25% Off Desk Essentials!"
                  className="w-full rounded-xl border border-[#e4dce9] px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-extrabold text-[#555]">
                  Message
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={pushForm.body}
                  onChange={(e) => setPushForm((p) => ({ ...p, body: e.target.value }))}
                  placeholder="Limited time offer — free delivery on Value Buckets today."
                  className="w-full rounded-xl border border-[#e4dce9] px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-extrabold text-[#555]">
                  Image URL <span className="font-normal text-[#999]">(optional)</span>
                </label>
                <input
                  type="text"
                  value={pushForm.image_url}
                  onChange={(e) => setPushForm((p) => ({ ...p, image_url: e.target.value }))}
                  placeholder="/brand/logo-gradient-square.png or image URL"
                  className="w-full rounded-xl border border-[#e4dce9] px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                />
                {pushForm.image_url.trim() && (
                  <div className="mt-2 flex items-center gap-3 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] p-2.5">
                    <img
                      src={pushForm.image_url.trim()}
                      alt="Preview"
                      className="h-12 w-12 rounded-lg object-cover border border-[#e4dce9]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-ink">
                        {pushForm.title || "Notification Preview"}
                      </p>
                      <p className="line-clamp-2 text-[11px] text-[#68636e]">
                        {pushForm.body || "Your message will appear here."}
                      </p>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-extrabold text-[#555]">
                  Click Link <span className="font-normal text-[#999]">(optional)</span>
                </label>
                <input
                  type="text"
                  value={pushForm.link_url}
                  onChange={(e) => setPushForm((p) => ({ ...p, link_url: e.target.value }))}
                  placeholder="/shop or /product/..."
                  className="w-full rounded-xl border border-[#e4dce9] px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                />
              </div>
              <button
                type="submit"
                disabled={sendingPush}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-vibe px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:brightness-95 disabled:opacity-60"
              >
                <Bell size={14} />
                {sendingPush ? "Sending..." : "Send Push Notification"}
              </button>
            </form>

            <div className="rounded-3xl border border-[#eee8f3] bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-ink">
                  Sent Push Broadcasts
                </h2>
                <span className="rounded-full bg-[#f3ebff] px-2.5 py-1 text-[11px] font-extrabold text-vibe">
                  {pushList.length} total
                </span>
              </div>
              {pushList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#dfd6e8] bg-[#fbf9fd] p-8 text-center text-xs text-[#777]">
                  No push notifications sent yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {pushList.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-start gap-3.5 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-4"
                    >
                      {n.image_url ? (
                        <img
                          src={n.image_url}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-xl border border-[#e4dce9] object-cover"
                        />
                      ) : (
                        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#f3ebff] text-vibe">
                          <Bell size={20} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-extrabold text-ink">{n.title}</p>
                          <button
                            type="button"
                            onClick={() => handleDeletePush(n.id)}
                            className="rounded-lg border border-red-100 bg-white px-2.5 py-1 text-[10px] font-extrabold text-red-600 transition hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                        {n.body && (
                          <p className="mt-1 text-xs leading-5 text-[#555]">{n.body}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] font-bold text-[#888]">
                          <span>{n.read_count || 0} read</span>
                          {n.link_url && <span className="truncate text-vibe">{n.link_url}</span>}
                          <span>
                            {new Date(n.created_at).toLocaleDateString("en-PK", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "messages" && (() => {
          const unansweredCount = questions.filter((q) => !q.answer).length;
          const filtered = questions.filter((q) => {
            if (messageFilter === "unanswered") return !q.answer && q.status !== "hidden";
            if (messageFilter === "answered") return Boolean(q.answer) && q.status !== "hidden";
            if (messageFilter === "hidden") return q.status === "hidden";
            return true;
          });
          const slug = (name) =>
            String(name || "product").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eee8f3] bg-white p-5">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-xl font-extrabold">
                    <MessageSquare size={18} className="text-vibe" />
                    Customer Messages &amp; Questions
                  </h2>
                  <p className="mt-0.5 text-xs text-[#68636e]">
                    {unansweredCount} unanswered · {questions.length} total product question{questions.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ["all", `All (${questions.length})`],
                    ["unanswered", `Unanswered (${questions.filter((q) => !q.answer && q.status !== "hidden").length})`],
                    ["answered", `Answered (${questions.filter((q) => Boolean(q.answer) && q.status !== "hidden").length})`],
                    ["hidden", `Hidden (${questions.filter((q) => q.status === "hidden").length})`],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMessageFilter(k)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
                        messageFilter === k
                          ? "bg-vibe text-white"
                          : "bg-[#f6f1fb] text-[#5c5663] hover:text-ink"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-2xl border border-[#eee8f3] bg-white p-10 text-center text-xs text-[#777]">
                  No messages found for this filter.
                </div>
              ) : (
                <div className="space-y-4">
                  {filtered.map((q) => (
                    <div
                      key={q.id}
                      className={`rounded-2xl border bg-white p-5 shadow-2xs transition ${
                        !q.answer && q.status !== "hidden"
                          ? "border-vibe/40 ring-1 ring-vibe/10"
                          : "border-[#eee8f3]"
                      }`}
                    >
                      {/* Product Context Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f1ebf7] pb-3.5">
                        <Link
                          to={`/product/${slug(q.product_name)}-${q.product_id}`}
                          className="flex items-center gap-3 hover:opacity-85"
                        >
                          <div
                            className={`grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl ${
                              q.product_color || "bg-[#F1E7FF]"
                            }`}
                          >
                            {q.product_image_url ? (
                              <img
                                src={q.product_image_url}
                                alt={q.product_name}
                                className="h-full w-full object-contain p-1"
                              />
                            ) : (
                              <span className="text-2xl">{q.product_emoji || "✨"}</span>
                            )}
                          </div>
                          <div>
                            <p className="font-display text-sm font-extrabold text-ink">
                              {q.product_name}
                            </p>
                            <p className="text-[11px] text-[#777]">
                              {q.product_sku ? `SKU: ${q.product_sku} · ` : ""}Product #{q.product_id}
                            </p>
                          </div>
                        </Link>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                            q.status === "hidden"
                              ? "bg-rose-50 text-rose-700"
                              : q.answer
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {q.status === "hidden" ? "Hidden" : q.answer ? "Answered" : "Needs Reply"}
                        </span>
                      </div>

                      {/* Sender + Question Body */}
                      <div className="mt-3.5 rounded-xl bg-[#fbf9fd] p-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <b className="text-ink">{q.asker_name}</b>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              q.is_registered
                                ? "bg-[#efe4ff] text-vibe"
                                : "bg-gray-100 text-[#68636e]"
                            }`}
                          >
                            {q.is_registered ? "Registered User" : "Guest"}
                          </span>
                          {q.asker_email && (
                            <span className="text-[11px] text-[#68636e]">{q.asker_email}</span>
                          )}
                          <span className="ml-auto text-[11px] text-[#8a8293]">
                            {q.created_at}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-ink">{q.question}</p>
                      </div>

                      {/* Admin Reply Composer */}
                      <div className="mt-3.5">
                        <textarea
                          rows={2}
                          value={answerDrafts[q.id] !== undefined ? answerDrafts[q.id] : q.answer || ""}
                          onChange={(e) =>
                            setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Write your reply — this will show directly under this question on the product page..."
                          className="w-full rounded-xl border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                        />
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveQuestionAnswer(q)}
                            className="rounded-lg bg-vibe px-4 py-2 text-[11px] font-extrabold text-white transition hover:bg-indigo"
                          >
                            {q.answer ? "UPDATE REPLY" : "SEND REPLY"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveQuestionAnswer(
                                q,
                                q.status === "hidden" ? "published" : "hidden"
                              )
                            }
                            className="rounded-lg border border-[#e8e1ee] bg-white px-3.5 py-2 text-[11px] font-extrabold text-[#5c5663] transition hover:border-vibe"
                          >
                            {q.status === "hidden" ? "PUBLISH" : "HIDE"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="ml-auto rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-[11px] font-extrabold text-rose-700 transition hover:bg-rose-600 hover:text-white"
                          >
                            DELETE
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* ================= REQUESTS & SHIPPING RATES TAB ================= */}
        {tab === "shipping" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
              <h3 className="font-display text-lg font-bold">
                Cancel & Refund Requests ({orderRequests.length})
              </h3>
              {orderRequests.length === 0 ? (
                <p className="mt-4 text-xs text-[#777]">No customer cancel or refund requests.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {orderRequests.map((r) => (
                    <div key={r.id} className="rounded-xl border border-[#eee8f3] p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <b>
                          {r.order_number} · {r.request_type.toUpperCase()}
                        </b>
                        <span className="rounded-full bg-[#f8f4fc] px-2.5 py-0.5 text-[10px] font-bold uppercase text-vibe">
                          {r.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[#68636e]">
                        {r.customer_first_name} {r.customer_last_name} ({r.customer_email}) ·{" "}
                        {money(r.total_amount)}
                      </p>
                      <p className="mt-2 rounded-lg bg-[#fbf9fd] p-2 text-[#5c5663]">
                        "{r.reason}"
                      </p>
                      {r.status === "pending" && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/admin/order-requests/${r.id}`, {
                                  method: "PATCH",
                                  body: {
                                    status: "processed",
                                    refund_amount:
                                      r.request_type === "refund" ? Number(r.total_amount) : 0,
                                    restore_stock: true,
                                  },
                                });
                                notify("Request processed.", "success");
                                loadAll();
                              } catch (err) {
                                notify(err.message, "error");
                              }
                            }}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white"
                          >
                            {r.request_type === "refund" ? "Process Refund" : "Approve Cancel"}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/admin/order-requests/${r.id}`, {
                                  method: "PATCH",
                                  body: { status: "rejected" },
                                });
                                notify("Request rejected.", "info");
                                loadAll();
                              } catch (err) {
                                notify(err.message, "error");
                              }
                            }}
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-[11px] font-bold text-rose-700"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
              <h3 className="font-display text-lg font-bold">
                Configurable Shipping Rates ({shippingRates.length})
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch("/api/admin/shipping-rates", {
                      method: "POST",
                      body: {
                        city: rateForm.city,
                        min_weight_grams: Number(rateForm.min_weight_grams),
                        max_weight_grams: Number(rateForm.max_weight_grams),
                        base_fee: Number(rateForm.base_fee),
                        free_above_amount:
                          rateForm.free_above_amount === ""
                            ? null
                            : Number(rateForm.free_above_amount),
                        estimated_days: rateForm.estimated_days,
                      },
                    });
                    notify("Shipping rate added.", "success");
                    setRateForm({ ...rateForm, city: "" });
                    loadAll();
                  } catch (err) {
                    notify(err.message, "error");
                  }
                }}
                className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#fbf9fd] p-3.5 text-xs"
              >
                <input
                  required
                  value={rateForm.city}
                  onChange={(e) => setRateForm({ ...rateForm, city: e.target.value })}
                  placeholder="City (or * for default)"
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 outline-none focus:border-vibe"
                />
                <input
                  required
                  type="number"
                  min={0}
                  value={rateForm.base_fee}
                  onChange={(e) => setRateForm({ ...rateForm, base_fee: e.target.value })}
                  placeholder="Fee (PKR)"
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 outline-none focus:border-vibe"
                />
                <input
                  type="number"
                  min={0}
                  value={rateForm.min_weight_grams}
                  onChange={(e) => setRateForm({ ...rateForm, min_weight_grams: e.target.value })}
                  placeholder="Min weight (g)"
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 outline-none focus:border-vibe"
                />
                <input
                  type="number"
                  min={0}
                  value={rateForm.max_weight_grams}
                  onChange={(e) => setRateForm({ ...rateForm, max_weight_grams: e.target.value })}
                  placeholder="Max weight (g)"
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 outline-none focus:border-vibe"
                />
                <input
                  type="number"
                  min={0}
                  value={rateForm.free_above_amount}
                  onChange={(e) => setRateForm({ ...rateForm, free_above_amount: e.target.value })}
                  placeholder="Free above PKR (optional)"
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 outline-none focus:border-vibe"
                />
                <input
                  value={rateForm.estimated_days}
                  onChange={(e) => setRateForm({ ...rateForm, estimated_days: e.target.value })}
                  placeholder="Est. delivery days"
                  className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 outline-none focus:border-vibe"
                />
                <button className="col-span-2 rounded-lg bg-vibe py-2 text-xs font-extrabold text-white">
                  ADD SHIPPING RATE
                </button>
              </form>

              <div className="mt-4 space-y-2 text-xs">
                {shippingRates.map((sr) => (
                  <div
                    key={sr.id}
                    className="flex items-center justify-between rounded-xl border border-[#eee8f3] px-3.5 py-2.5"
                  >
                    <div>
                      <b>{sr.city === "*" ? "All Other Cities (*)" : sr.city}</b> ·{" "}
                      {money(sr.base_fee)}
                      <span className="ml-2 text-[11px] text-[#777]">
                        ({sr.min_weight_grams}g–{sr.max_weight_grams}g
                        {sr.free_above_amount != null
                          ? `, free ≥ ${money(sr.free_above_amount)}`
                          : ""}
                        )
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/admin/shipping-rates/${sr.id}`, {
                            method: "DELETE",
                          });
                          notify("Shipping rate deleted.", "info");
                          loadAll();
                        } catch (err) {
                          notify(err.message, "error");
                        }
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= AUDIT LOGS & ADMIN 2FA SECURITY TAB ================= */}
        {tab === "audit" && (
          <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
            <div className="h-fit rounded-2xl border border-[#eee8f3] bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                  <ShieldCheck size={19} className="text-vibe" /> Admin 2FA (TOTP)
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    user.totp_enabled
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {user.totp_enabled ? "ENABLED" : "NOT ENABLED"}
                </span>
              </div>

              <p className="mt-2 text-xs leading-5 text-[#68636e]">
                Protect store operations with an authenticator app (Google Authenticator, Authy, 1Password). Required for all administrators in production.
              </p>

              {!user.totp_enabled ? (
                twoFactorSetupData ? (
                  <form onSubmit={handleConfirm2faEnable} className="mt-4 space-y-4">
                    <div className="flex flex-col items-center rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-4">
                      <img
                        src={twoFactorSetupData.qrDataUrl}
                        alt="TOTP QR Code"
                        className="h-44 w-44 rounded-xl bg-white p-2"
                      />
                      <span className="mt-2 text-[11px] text-[#777]">Manual key:</span>
                      <code className="mt-1 select-all rounded bg-white px-2.5 py-1 font-mono text-xs font-bold">
                        {twoFactorSetupData.manualKey}
                      </code>
                    </div>

                    <label className="block text-xs font-bold">
                      Enter 6-digit code from app *
                      <input
                        required
                        pattern="\d{6}"
                        maxLength={6}
                        value={twoFactorConfirmCode}
                        onChange={(e) =>
                          setTwoFactorConfirmCode(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="000000"
                        className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-center font-mono text-base tracking-widest outline-none focus:border-vibe"
                      />
                    </label>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTwoFactorSetupData(null)}
                        className="flex-1 rounded-lg border border-[#e8e1ee] py-2.5 text-xs font-bold"
                      >
                        CANCEL
                      </button>
                      <button
                        disabled={twoFactorBusy}
                        className="flex-1 rounded-lg bg-vibe py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo"
                      >
                        {twoFactorBusy ? "VERIFYING..." : "ACTIVATE 2FA"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    disabled={twoFactorBusy}
                    onClick={handleStart2faSetup}
                    className="mt-5 w-full rounded-lg bg-vibe py-3 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                  >
                    {twoFactorBusy ? "GENERATING..." : "SET UP AUTHENTICATOR APP"}
                  </button>
                )
              ) : (
                <form onSubmit={handleDisable2fa} className="mt-5 space-y-3 border-t border-[#eee8f3] pt-4">
                  <p className="text-[11px] font-bold text-[#68636e]">
                    Disable 2FA (development only)
                  </p>
                  <input
                    required
                    type="password"
                    placeholder="Current password"
                    value={disable2faForm.password}
                    onChange={(e) =>
                      setDisable2faForm({ ...disable2faForm, password: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe"
                  />
                  <input
                    required
                    placeholder="6-digit 2FA or backup code"
                    value={disable2faForm.code}
                    onChange={(e) =>
                      setDisable2faForm({ ...disable2faForm, code: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 font-mono text-xs outline-none focus:border-vibe"
                  />
                  <button
                    disabled={twoFactorBusy}
                    className="w-full rounded-lg border border-rose-200 bg-rose-50 py-2.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100"
                  >
                    {twoFactorBusy ? "UPDATING..." : "DISABLE 2FA"}
                  </button>
                </form>
              )}
            </div>

            <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee8f3] pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold">
                    Admin Audit Logs ({filteredAuditLogs.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[#777]">
                    Immutable record of product price/stock updates, order status changes, promo edits, and security actions.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {["all", "product", "order", "promo", "account"].map((ent) => (
                    <button
                      key={ent}
                      type="button"
                      onClick={() => setAuditEntityFilter(ent)}
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase transition ${
                        auditEntityFilter === ent
                          ? "bg-vibe text-white"
                          : "bg-[#f8f4fc] text-[#68636e] hover:text-ink"
                      }`}
                    >
                      {ent}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#777]">
                  No audit log entries match this filter yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-[#eee8f3]">
                  {filteredAuditLogs.map((log) => {
                    const diffs = formatAuditDiff(log.changes);
                    return (
                      <div key={log.id} className="py-3.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-[#f3ebff] px-2 py-0.5 font-mono text-[10px] font-extrabold text-vibe">
                              {log.action}
                            </span>
                            <b className="text-ink">{log.summary}</b>
                          </div>
                          <span className="text-[11px] text-[#777]">
                            {String(log.created_at).slice(0, 19).replace("T", " ")}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#777]">
                          Actor: <b className="text-[#5c5663]">{log.admin_name || "Admin"}</b> ({log.admin_email})
                          {log.entity_id ? ` · ${log.entity_type} #${log.entity_id}` : ""}
                        </p>
                        {diffs.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {diffs.map((d, idx) => (
                              <span
                                key={idx}
                                className="rounded-md border border-[#eee8f3] bg-[#fbf9fd] px-2 py-0.5 font-mono text-[11px] text-[#4b4453]"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        {/* ================= API / INTEGRATIONS HUB TAB ================= */}
        {tab === "integrations" && (() => {
          const getProviderStatus = (item) => {
            if (!item?.enabled) {
              return {
                key: "disconnected",
                label: "Disconnected",
                shortLabel: "Disconnected",
                dot: "bg-slate-300",
                badge: "bg-slate-100 text-slate-600 border-slate-200",
                pulse: false,
              };
            }
            if (item.mode === "live") {
              if (item.configured) {
                return {
                  key: "connected_live",
                  label: "Connected · Live",
                  shortLabel: "Live",
                  dot: "bg-emerald-500",
                  badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
                  pulse: true,
                };
              }
              return {
                key: "incomplete",
                label: "Action Needed · Missing Keys",
                shortLabel: "Missing Keys",
                dot: "bg-rose-500",
                badge: "bg-rose-50 text-rose-700 border-rose-200",
                pulse: false,
              };
            }
            return {
              key: "simulation",
              label: "Connected · Simulation",
              shortLabel: "Simulation",
              dot: "bg-amber-400",
              badge: "bg-amber-50 text-amber-800 border-amber-200",
              pulse: false,
            };
          };

          const sections = [
            { category: "payment", title: "Payment Gateways" },
            { category: "courier", title: "Couriers & COD" },
            { category: "communication", title: "Communication" },
          ];

          const connectedCount = integrations.filter((i) => i.enabled).length;
          const liveCount = integrations.filter(
            (i) => i.enabled && i.mode === "live" && i.configured
          ).length;
          const disconnectedCount = Math.max(0, integrations.length - connectedCount);

          const activeItem =
            integrations.find((i) => i.provider_key === selectedProviderKey) ||
            integrations[0] ||
            null;

          return (
            <div className="space-y-5">
              {/* Compact Real-Time Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#eee8f3] bg-white px-5 py-4 shadow-2xs">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-ink">
                    <Plug size={18} className="text-vibe" /> API &amp; Integrations Hub
                  </h2>
                  <p className="mt-0.5 text-xs text-[#68636e]">
                    Select a provider on the left to attach API keys, switch mode, or test live connection.
                    {integrationsLastSync
                      ? ` · Synced ${integrationsLastSync.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    {liveCount} Live
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6dcf5] bg-[#f5f0fa] px-3 py-1 text-vibe">
                    {connectedCount} Connected
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-slate-600">
                    {disconnectedCount} Disconnected
                  </span>
                  <button
                    type="button"
                    onClick={loadAll}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e1ee] bg-white px-3 py-1 text-[#4e4756] transition hover:border-vibe hover:text-vibe disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Refresh
                  </button>
                </div>
              </div>

              {integrations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#dfd7e8] bg-white p-10 text-center text-xs text-[#68636e]">
                  No providers loaded yet. Make sure migrations 015 &amp; 016 have run, then click Refresh.
                </div>
              ) : (
                <div className="grid gap-5 lg:grid-cols-[290px_1fr] lg:items-start">
                  {/* LEFT VERTICAL NAVBAR WITH BRAND LOGOS */}
                  <aside className="rounded-2xl border border-[#eee8f3] bg-white p-3 shadow-2xs lg:sticky lg:top-6">
                    <div className="space-y-4">
                      {sections.map((section) => {
                        const items = integrations.filter(
                          (i) => i.category === section.category
                        );
                        if (items.length === 0) return null;
                        return (
                          <div key={section.category}>
                            <p className="px-2.5 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#8c8495]">
                              {section.title}
                            </p>
                            <div className="space-y-1">
                              {items.map((item) => {
                                const isActive =
                                  activeItem?.provider_key === item.provider_key;
                                const st = getProviderStatus(item);
                                return (
                                  <button
                                    key={item.provider_key}
                                    type="button"
                                    onClick={() => {
                                      if (toggleTimerRef.current) {
                                        clearTimeout(toggleTimerRef.current);
                                        toggleTimerRef.current = null;
                                      }
                                      setToggleGuard(null);
                                      setSelectedProviderKey(item.provider_key);
                                    }}
                                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                                      isActive
                                        ? "bg-[#f6efff] text-vibe ring-1 ring-vibe/25"
                                        : "text-ink hover:bg-[#faf8fc]"
                                    }`}
                                  >
                                    <ProviderLogo providerKey={item.provider_key} size="md" />
                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`truncate text-xs font-extrabold ${
                                          isActive ? "text-vibe" : "text-ink"
                                        }`}
                                      >
                                        {item.display_name}
                                      </p>
                                      <p className="mt-0.5 truncate text-[10px] font-semibold text-[#777]">
                                        {st.shortLabel}
                                      </p>
                                    </div>
                                    <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                                      {st.pulse && (
                                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                      )}
                                      <span
                                        className={`relative inline-flex h-2 w-2 rounded-full ${st.dot}`}
                                      />
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </aside>

                  {/* RIGHT PROVIDER CONFIGURATION PANEL */}
                  {activeItem && (() => {
                    const draft = getIntegrationDraft(activeItem);
                    const busy = integrationBusy[activeItem.provider_key];
                    const testRes = integrationTestResults[activeItem.provider_key];
                    const savedStatus = getProviderStatus(activeItem);
                    const hasUnsavedSecret = Object.values(draft.secrets || {}).some(
                      (v) => String(v || "").trim().length > 0
                    );
                    const isDirty =
                      hasUnsavedSecret ||
                      Boolean(draft.enabled) !== Boolean(activeItem.enabled) ||
                      draft.mode !== activeItem.mode ||
                      JSON.stringify(draft.config || {}) !==
                        JSON.stringify(activeItem.config || {});

                    return (
                      <section className="rounded-2xl border border-[#eee8f3] bg-white p-6 shadow-2xs sm:p-7">
                        {/* Provider Header & Real-Time Connection Status */}
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#f3eff7] pb-5">
                          <div className="flex items-start gap-3.5">
                            <ProviderLogo providerKey={activeItem.provider_key} size="lg" />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-xl font-extrabold text-ink">
                                  {activeItem.display_name}
                                </h3>
                                {activeItem.env_configured && (
                                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-sky-700">
                                    .env ready
                                  </span>
                                )}
                                {isDirty && (
                                  <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-extrabold text-vibe">
                                    Unsaved changes
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 max-w-xl text-xs leading-5 text-[#68636e]">
                                {activeItem.description}
                              </p>
                            </div>
                          </div>

                          <div
                            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-extrabold ${savedStatus.badge}`}
                          >
                            <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                              {savedStatus.pulse && (
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                              )}
                              <span
                                className={`relative inline-flex h-2 w-2 rounded-full ${savedStatus.dot}`}
                              />
                            </span>
                            {savedStatus.label}
                          </div>
                        </div>

                        {/* Connection Controls */}
                        <div className="mt-5 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={Boolean(draft.enabled)}
                                disabled={Boolean(busy)}
                                onClick={() => {
                                  if (toggleTimerRef.current) {
                                    clearTimeout(toggleTimerRef.current);
                                    toggleTimerRef.current = null;
                                  }
                                  setToggleGuard(null);
                                  if (draft.enabled) {
                                    updateIntegrationDraft(activeItem, (cur) => ({
                                      ...cur,
                                      enabled: false,
                                    }));
                                    handleSaveIntegration(activeItem, { enabled: false });
                                    return;
                                  }
                                  if (!hasRequiredCredentials(activeItem, draft)) {
                                    updateIntegrationDraft(activeItem, (cur) => ({
                                      ...cur,
                                      enabled: true,
                                    }));
                                    setToggleGuard({
                                      providerKey: activeItem.provider_key,
                                      message:
                                        "Please connect the required API credentials first.",
                                    });
                                    toggleTimerRef.current = setTimeout(() => {
                                      updateIntegrationDraft(activeItem, (cur) => ({
                                        ...cur,
                                        enabled: false,
                                      }));
                                      toggleTimerRef.current = null;
                                    }, 2800);
                                    return;
                                  }
                                  updateIntegrationDraft(activeItem, (cur) => ({
                                    ...cur,
                                    enabled: true,
                                  }));
                                  handleSaveIntegration(activeItem, { enabled: true });
                                }}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-vibe/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                                  draft.enabled ? "bg-emerald-500" : "bg-[#d7d0df]"
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                    draft.enabled ? "translate-x-6" : "translate-x-1"
                                  }`}
                                />
                              </button>
                              <div>
                                <span className="block text-xs font-extrabold text-ink">
                                  {draft.enabled ? "Provider Enabled" : "Provider Disabled"}
                                </span>
                                <span className="block text-[10px] text-[#777]">
                                  {hasRequiredCredentials(activeItem, draft)
                                    ? "Toggle to enable or disable this integration immediately."
                                    : "Connect required API credentials before enabling."}
                                </span>
                              </div>
                            </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-[#68636e]">Mode:</span>
                            <select
                              value={draft.mode}
                              onChange={(e) =>
                                updateIntegrationDraft(activeItem, (cur) => ({
                                  ...cur,
                                  mode:
                                    e.target.value === "live" ? "live" : "simulation",
                                }))
                              }
                              className="rounded-lg border border-[#e8e1ee] bg-white px-3 py-1.5 text-xs font-bold outline-none focus:border-vibe"
                            >
                              <option value="simulation">Simulation (Safe Testing)</option>
                              <option value="live">Live Production API</option>
                            </select>
                          </div>
                          </div>
                          {toggleGuard?.providerKey === activeItem.provider_key && (
                            <p className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                              <AlertTriangle size={13} className="shrink-0 text-amber-600" />
                              {toggleGuard.message}
                            </p>
                          )}
                        </div>

                        {/* API Key & Config Form */}
                        <div className="mt-6">
                          <p className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-[#8c8495]">
                            Credentials &amp; Configuration
                          </p>
                          <div className="grid gap-4 sm:grid-cols-2">
                            {(activeItem.fields || []).map((field) => {
                              const isSecret = Boolean(field.secret);
                              const hasSavedSecret = Boolean(
                                activeItem.secret_flags?.[field.key]
                              );
                              return (
                                <div key={field.key}>
                                  <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#4e4756]">
                                    <span>
                                      {field.label}
                                      {field.optional ? (
                                        <span className="ml-1 font-normal text-[#999]">
                                          (optional)
                                        </span>
                                      ) : null}
                                    </span>
                                    {isSecret && hasSavedSecret && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                        <CheckCircle2 size={10} /> Saved
                                      </span>
                                    )}
                                  </label>
                                  <input
                                    type={isSecret ? "password" : "text"}
                                    autoComplete="off"
                                    value={
                                      isSecret
                                        ? draft.secrets?.[field.key] || ""
                                        : draft.config?.[field.key] || ""
                                    }
                                    placeholder={
                                      isSecret && hasSavedSecret
                                        ? "•••••••• (encrypted & saved)"
                                        : field.placeholder || ""
                                    }
                                    onChange={(e) =>
                                      updateIntegrationDraft(activeItem, (cur) =>
                                        isSecret
                                          ? {
                                              ...cur,
                                              secrets: {
                                                ...(cur.secrets || {}),
                                                [field.key]: e.target.value,
                                              },
                                            }
                                          : {
                                              ...cur,
                                              config: {
                                                ...(cur.config || {}),
                                                [field.key]: e.target.value,
                                              },
                                            }
                                      )
                                    }
                                    className="w-full rounded-xl border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-xs outline-none transition focus:border-vibe"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {activeItem.provider_key === "meta_whatsapp" && (
                          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] px-4 py-3 text-xs text-[#5c5663]">
                            <span className="min-w-0 truncate">
                              <b className="text-ink">Webhook URL:</b>{" "}
                              {`${window.location.origin}/api/webhooks/whatsapp`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  `${window.location.origin}/api/webhooks/whatsapp`,
                                  "Webhook URL"
                                )
                              }
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-1 text-[11px] font-extrabold text-vibe hover:border-vibe"
                            >
                              <Copy size={12} /> Copy
                            </button>
                          </div>
                        )}

                        {testRes && (
                          <div
                            className={`mt-5 rounded-xl border px-4 py-3 text-xs font-semibold ${
                              testRes.ok
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {testRes.message}
                            {Array.isArray(testRes.missing) &&
                              testRes.missing.length > 0 && (
                                <span className="mt-1 block text-[11px] opacity-90">
                                  Missing: {testRes.missing.join(", ")}
                                </span>
                              )}
                          </div>
                        )}

                        {/* Security Notice + Action Bar */}
                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#f3eff7] pt-5">
                          <div className="text-[11px] text-[#8c8495]">
                            <p>AES-256-GCM encrypted at rest · Secrets masked after save</p>
                            <p className="mt-0.5">
                              {activeItem.updated_at
                                ? `Last updated: ${new Date(
                                    activeItem.updated_at
                                  ).toLocaleString()}`
                                : "Not configured yet"}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {Object.values(activeItem.secret_flags || {}).some(Boolean) && (
                              <button
                                type="button"
                                disabled={Boolean(busy)}
                                onClick={() => handleClearIntegrationSecrets(activeItem)}
                                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                              >
                                {busy === "clear" ? "CLEARING..." : "CLEAR KEYS"}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(busy)}
                              onClick={() => handleTestIntegration(activeItem)}
                              className="rounded-xl border border-[#e8e1ee] bg-white px-4 py-2 text-xs font-bold text-ink transition hover:border-vibe disabled:opacity-50"
                            >
                              {busy === "test" ? "TESTING..." : "TEST CONNECTION"}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busy)}
                              onClick={() => handleSaveIntegration(activeItem)}
                              className="rounded-xl bg-vibe px-5 py-2 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                            >
                              {busy === "save" ? "SAVING..." : "SAVE CHANGES"}
                            </button>
                          </div>
                        </div>
                      </section>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })()}
      </main>

      {/* ================= WHATSAPP CONFIRMATION LINK MODAL ================= */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-emerald-700">
                  <CheckCircle2 size={13} />
                  {confirmModal.mode === "live"
                    ? "WhatsApp Message Sent (Live)"
                    : "WhatsApp Confirmation Ready (Simulation)"}
                </p>
                <h2 className="mt-1 font-display text-xl font-extrabold">
                  Order {confirmModal.orderNumber}
                </h2>
                <p className="mt-1 text-xs text-[#68636e]">
                  {confirmModal.customerName} · {confirmModal.phone || "No phone"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="rounded-full p-1.5 text-[#777] hover:bg-[#f3eff7]"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {confirmModal.messagePreview && (
              <div className="mt-4 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-3.5 text-xs leading-5 text-[#4e4756] whitespace-pre-line">
                {confirmModal.messagePreview}
              </div>
            )}

            <div className="mt-4">
              <label className="mb-1 block text-[11px] font-bold text-[#68636e]">
                Customer Confirm / Cancel Dispatch Link
              </label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={confirmModal.confirmUrl}
                  className="flex-1 rounded-lg border border-[#e8e1ee] bg-[#faf8fc] px-3 py-2 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => handleCopyText(confirmModal.confirmUrl, "Confirmation link")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8e1ee] px-3 py-2 text-xs font-bold hover:border-vibe"
                >
                  <Copy size={13} /> Copy
                </button>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-[#eee8f3] bg-[#faf8fc] p-3.5">
              <label className="mb-1.5 block text-[11px] font-bold text-[#4e4756]">
                Test Customer Reply (Simulator)
              </label>
              <div className="flex items-center gap-2">
                <input
                  value={simReplyInput}
                  onChange={(e) => setSimReplyInput(e.target.value)}
                  placeholder='e.g. "mera address change kar do" or "cancel my order"'
                  className="flex-1 rounded-lg border border-[#e8e1ee] bg-white px-3 py-1.5 text-xs outline-none focus:border-vibe"
                />
                <button
                  type="button"
                  disabled={simReplyBusy || !simReplyInput.trim()}
                  onClick={handleSimulateReply}
                  className="rounded-lg bg-ink px-3 py-1.5 text-[11px] font-bold text-white hover:bg-vibe disabled:opacity-50"
                >
                  {simReplyBusy ? "..." : "TEST"}
                </button>
              </div>
              {simReplyResult && (
                <div className="mt-2.5 rounded-xl border border-[#e8e1ee] bg-white p-2.5 text-[11px]">
                  <p className="font-bold text-vibe">
                    Intent: <span className="uppercase">{simReplyResult.intent}</span>
                    {simReplyResult.classification?.ruleId
                      ? ` · Rule: ${simReplyResult.classification.ruleId}`
                      : ""}
                    {simReplyResult.classification?.negated ? " · Negation Guard Active" : ""}
                  </p>
                  {simReplyResult.reply?.message && (
                    <p className="mt-1 whitespace-pre-line text-[#4e4756]">
                      {simReplyResult.reply.message}
                    </p>
                  )}
                  {Array.isArray(simReplyResult.reply?.buttons) &&
                    simReplyResult.reply.buttons.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {simReplyResult.reply.buttons.map((b) => (
                          <span
                            key={b.id}
                            className="rounded-full bg-[#f5f0fa] px-2 py-0.5 text-[10px] font-bold text-vibe"
                          >
                            {b.title}
                          </span>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <a
                href={confirmModal.confirmUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
              >
                OPEN CUSTOMER PAGE
              </a>
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="rounded-lg bg-vibe px-5 py-2 text-xs font-extrabold text-white hover:bg-indigo"
              >
                DONE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2FA BACKUP CODES MODAL ================= */}
      {backupCodesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl">
            <p className="text-[10px] font-extrabold tracking-widest text-vibe">
              ONE-TIME RECOVERY CODES
            </p>
            <h2 className="mt-1.5 font-display text-xl font-extrabold">
              Save your 2FA backup codes
            </h2>
            <p className="mt-2 text-xs leading-5 text-[#68636e]">
              Store these 8 recovery codes safely. Each code works once if you lose your phone.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#fbf9fd] p-4 font-mono text-xs font-bold">
              {backupCodesModal.map((code) => (
                <div key={code} className="rounded bg-white px-2.5 py-1.5 text-center shadow-2xs">
                  {code}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setBackupCodesModal(null)}
              className="mt-5 w-full rounded-lg bg-vibe py-3 text-xs font-extrabold text-white transition hover:bg-indigo"
            >
              I HAVE SAVED THESE CODES
            </button>
          </div>
        </div>
      )}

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
              {/* Collapsible Live Placement Previews (Meta Ads style) */}
              {(() => {
                const pr = computePricingFromDraft(editingProduct);
                const imgUrl =
                  editingProduct.images?.[0]?.url || editingProduct.image_url || "";
                const displayName = editingProduct.name || "Product Title";
                const displayTag = String(editingProduct.tag || "").trim();
                const displayColor = editingProduct.color || "bg-[#F1E7FF]";
                const displayCat = editingProduct.category || "Home Decor";
                const stockNum = Number(editingProduct.stock || 0);
                const previewVisual = (cls = "h-12 w-12", emojiCls = "text-3xl") =>
                  imgUrl ? (
                    <img src={imgUrl} alt={displayName} className={`${cls} object-contain`} />
                  ) : (
                    <span className={emojiCls}>{editingProduct.emoji || "✨"}</span>
                  );

                return (
                  <div className="overflow-hidden rounded-2xl border border-[#eee8f3] bg-[#fbf9fd]">
                    <button
                      type="button"
                      onClick={() => setPreviewOpen((o) => !o)}
                      className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-[#f5effc]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div
                          className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl ${displayColor}`}
                        >
                          {previewVisual("h-10 w-10", "text-2xl")}
                        </div>
                        <div className="min-w-0 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {displayTag && (
                              <span className="rounded-full bg-lime px-2 py-0.5 text-[9px] font-extrabold text-ink">
                                {displayTag}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-vibe shadow-2xs">
                              <Eye size={10} /> Placements
                            </span>
                          </div>
                          <b className="mt-1 block truncate text-sm text-ink">{displayName}</b>
                          <span className="text-[#68636e]">
                            {pr.savings > 0 ? (
                              <>
                                <b className="text-ink">{money(pr.finalPrice)}</b>{" "}
                                <span className="text-[#aaa] line-through">{money(pr.basePrice)}</span>{" "}
                                <span className="font-bold text-emerald-700">(-{pr.pct}%)</span>
                              </>
                            ) : (
                              <b className="text-ink">{money(pr.finalPrice)}</b>
                            )}{" "}
                            · {stockNum} in stock
                          </span>
                        </div>
                      </div>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#5c5663] shadow-2xs">
                        {previewOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </span>
                    </button>

                    {previewOpen && (
                      <div className="border-t border-[#eee8f3] bg-white p-4">
                        <div className="mb-4 flex flex-wrap items-center gap-1.5">
                          {[
                            ["card", "Store Card"],
                            ["hero", "Hero Promo"],
                            ["mini", "Bag / Wishlist"],
                          ].map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setPreviewTab(key)}
                              className={`rounded-full px-3.5 py-1.5 text-[11px] font-extrabold transition ${
                                previewTab === key
                                  ? "bg-vibe text-white"
                                  : "bg-[#f8f4fc] text-[#68636e] hover:text-ink"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        {previewTab === "card" && (
                          <div className="flex justify-center">
                            <div className="w-56 overflow-hidden rounded-2xl border border-[#eee8f3] bg-white shadow-sm">
                              <div
                                className={`relative grid aspect-square place-items-center p-4 ${displayColor}`}
                              >
                                {displayTag && (
                                  <span className="absolute left-2.5 top-2.5 rounded-full bg-lime px-2 py-0.5 text-[9px] font-extrabold text-ink">
                                    {displayTag}
                                  </span>
                                )}
                                {pr.savings > 0 && (
                                  <span className="absolute right-2.5 top-2.5 rounded-full bg-white px-2 py-0.5 text-[9px] font-extrabold text-vibe shadow-sm">
                                    -{pr.pct}%
                                  </span>
                                )}
                                {previewVisual("h-28 w-28", "text-6xl")}
                              </div>
                              <div className="relative -mt-4 rounded-t-[20px] bg-white p-3">
                                <p className="text-[10px] text-amber-600">★ 4.9 · VIBE favourite</p>
                                <b className="mt-1 line-clamp-1 block text-xs font-bold text-ink">
                                  {displayName}
                                </b>
                                <div className="mt-1 flex items-center gap-1.5 text-xs">
                                  <b>{money(pr.finalPrice)}</b>
                                  {pr.savings > 0 && (
                                    <span className="text-[10px] text-[#aaa] line-through">
                                      {money(pr.basePrice)}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-2.5 rounded-lg bg-ink py-2 text-center text-[10px] font-extrabold text-white">
                                  {stockNum <= 0 ? "OUT OF STOCK" : "ADD TO BAG"}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {previewTab === "hero" && (
                          <div className="hero-canvas flex flex-col items-center justify-center rounded-2xl p-6 text-white">
                            <div className="flex items-center gap-3">
                              <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/15 p-1 backdrop-blur">
                                {previewVisual("h-9 w-9", "text-2xl")}
                                {(pr.savings > 0 || displayTag) && (
                                  <span className="absolute -left-2.5 -top-2 -rotate-12 rounded-md bg-lime px-1.5 py-0.5 text-[9px] font-extrabold text-ink shadow">
                                    {pr.savings > 0 ? `-${pr.pct}%` : displayTag}
                                  </span>
                                )}
                              </div>
                              <div>
                                <b className="block max-w-[180px] truncate text-sm font-extrabold">
                                  {displayName}
                                </b>
                                <span className="text-[11px] text-purple-100/80">{displayCat}</span>
                              </div>
                            </div>
                            <div className="mt-3 flex items-center gap-3 rounded-full bg-white p-1.5 pl-4 text-ink shadow-lg">
                              <div className="leading-tight">
                                <b className="block text-sm font-extrabold">{money(pr.finalPrice)}</b>
                                {pr.savings > 0 && (
                                  <span className="block text-[10px] text-[#888] line-through">
                                    {money(pr.basePrice)}
                                  </span>
                                )}
                              </div>
                              <span className="rounded-full bg-lime px-5 py-2 text-xs font-extrabold text-ink">
                                Shop Now
                              </span>
                            </div>
                          </div>
                        )}

                        {previewTab === "mini" && (
                          <div className="mx-auto flex max-w-xs items-center gap-3 rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-3">
                            <div
                              className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl ${displayColor}`}
                            >
                              {previewVisual("h-10 w-10", "text-2xl")}
                            </div>
                            <div className="min-w-0 flex-1 text-xs">
                              <b className="block truncate font-bold text-ink">{displayName}</b>
                              <span className="text-[11px] text-[#777]">{displayCat}</span>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <b className="text-vibe">{money(pr.finalPrice)}</b>
                                {pr.savings > 0 && (
                                  <span className="text-[10px] text-[#aaa] line-through">
                                    {money(pr.basePrice)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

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

                {(() => {
                  const pricing = computePricingFromDraft(editingProduct);
                  const dType = editingProduct.discountType || "";
                  const toggleDiscountType = (nextType) => {
                    setEditingProduct((prev) => {
                      const turningOff = prev.discountType === nextType;
                      return {
                        ...prev,
                        discountType: turningOff ? "" : nextType,
                        discountValue: turningOff ? "" : prev.discountValue,
                      };
                    });
                  };
                  return (
                    <>
                      <label className="block text-xs font-bold">
                        Selling Price (PKR) *
                        <input
                          required
                          type="number"
                          min={1}
                          value={editingProduct.basePrice ?? editingProduct.price}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              basePrice: Number(e.target.value),
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe"
                        />
                      </label>

                      <div className="block text-xs font-bold">
                        <div className="flex items-center justify-between gap-2">
                          <span>Discount (optional)</span>
                          <div className="inline-flex items-center rounded-lg border border-[#e8e1ee] bg-[#fbf9fd] p-0.5">
                            <button
                              type="button"
                              onClick={() => toggleDiscountType("percent")}
                              className={`rounded-md px-2.5 py-0.5 text-[10px] font-extrabold transition ${
                                dType === "percent"
                                  ? "bg-vibe text-white shadow-2xs"
                                  : "text-[#68636e] hover:text-ink"
                              }`}
                            >
                              %
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleDiscountType("fixed")}
                              className={`rounded-md px-2.5 py-0.5 text-[10px] font-extrabold transition ${
                                dType === "fixed"
                                  ? "bg-vibe text-white shadow-2xs"
                                  : "text-[#68636e] hover:text-ink"
                              }`}
                            >
                              Rs.
                            </button>
                          </div>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={dType === "percent" ? 99 : Math.max(0, pricing.basePrice - 1)}
                          value={dType ? editingProduct.discountValue ?? "" : ""}
                          disabled={!dType}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              discountValue: e.target.value === "" ? "" : Number(e.target.value),
                            })
                          }
                          placeholder={
                            dType === "percent"
                              ? "e.g. 21"
                              : dType === "fixed"
                              ? "e.g. 300"
                              : "Select % or Rs. to apply"
                          }
                          className={`mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-xs outline-none focus:border-vibe ${
                            !dType ? "cursor-not-allowed bg-[#f6f3fa] text-[#9b93a5]" : "bg-white"
                          }`}
                        />
                        <p className="mt-1.5 text-[11px] font-semibold">
                          {pricing.savings > 0 ? (
                            <span className="text-emerald-700">
                              Final Price: <b>{money(pricing.finalPrice)}</b>{" "}
                              <span className="text-[#8c8495]">
                                (was {money(pricing.basePrice)} · -{pricing.pct}% · Save {money(pricing.savings)})
                              </span>
                            </span>
                          ) : (
                            <span className="text-[#8c8495]">
                              No discount applied · Final Price: <b className="text-ink">{money(pricing.finalPrice)}</b>
                            </span>
                          )}
                        </p>
                      </div>
                    </>
                  );
                })()}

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
                  <select
                    value={editingProduct.tag || ""}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        tag: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-xs font-bold uppercase outline-none focus:border-vibe"
                  >
                    <option value="">No Badge</option>
                    {[
                      ...new Set(
                        [
                          "NEW DROP",
                          "TRENDING",
                          "BEST PRICE",
                          "TOP RATED",
                          "HOT PICK",
                          "VIBE PICK",
                          "JUST DROPPED",
                          "LIMITED",
                          "SALE",
                          "SET OF 3",
                          "SOFT TOUCH",
                          "UNDER 1500",
                          ...adminProducts.map((x) =>
                            String(x.tag || "").trim().toUpperCase()
                          ),
                          String(editingProduct.tag || "").trim().toUpperCase(),
                        ].filter(Boolean)
                      ),
                    ].map((tagVal) => (
                      <option key={tagVal} value={tagVal}>
                        {tagVal}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold sm:col-span-2">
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

              {editingProduct.id && (() => {
                const uploadedImages = editingProduct.images || [];
                const externalUrl = String(editingProduct.image_url || "").trim();
                const allGalleryItems = [
                  ...uploadedImages.map((img) => ({
                    key: `img-${img.id}`,
                    id: img.id,
                    url: img.url,
                    isUploaded: true,
                  })),
                  ...(externalUrl && !uploadedImages.some((img) => img.url === externalUrl)
                    ? [
                        {
                          key: "external-main",
                          id: null,
                          url: externalUrl,
                          isUploaded: false,
                        },
                      ]
                    : []),
                ];

                const onDropFiles = (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setGalleryDragging(false);
                  if (uploadingImages) return;
                  const dropped = [...(e.dataTransfer?.files || [])].filter((f) =>
                    f.type.startsWith("image/")
                  );
                  if (dropped.length) {
                    handleUploadImages(dropped);
                  } else {
                    notify("Please drop valid image files (JPG, PNG, WebP, GIF).", "error");
                  }
                };

                return (
                  <div className="space-y-3 rounded-2xl border border-[#eee8f3] bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-extrabold text-ink">Product gallery</p>
                        <span className="rounded-full bg-[#f3ebff] px-2 py-0.5 text-[10px] font-bold text-vibe">
                          {allGalleryItems.length} photo{allGalleryItems.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <label className="cursor-pointer rounded-full border border-[#e8e1ee] bg-white px-3.5 py-1.5 text-[10px] font-extrabold text-ink transition hover:border-vibe hover:text-vibe">
                        {uploadingImages ? "UPLOADING..." : "ADD IMAGES"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          multiple
                          disabled={uploadingImages}
                          className="hidden"
                          onChange={(e) => {
                            handleUploadImages(e.target.files);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>

                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!galleryDragging) setGalleryDragging(true);
                      }}
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setGalleryDragging(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setGalleryDragging(false);
                      }}
                      onDrop={onDropFiles}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
                        galleryDragging
                          ? "scale-[1.01] border-vibe bg-[#f3ebff]/80"
                          : "border-[#dfd6e8] bg-[#fbf9fd] hover:border-vibe/60 hover:bg-[#f7f2fc]"
                      } ${uploadingImages ? "pointer-events-none opacity-60" : ""}`}
                    >
                      <span
                        className={`grid h-10 w-10 place-items-center rounded-xl transition ${
                          galleryDragging
                            ? "bg-vibe text-white"
                            : "bg-white text-vibe shadow-sm"
                        }`}
                      >
                        <UploadCloud size={20} />
                      </span>
                      <p className="mt-2.5 text-xs font-extrabold text-ink">
                        {uploadingImages
                          ? "Uploading your images..."
                          : galleryDragging
                          ? "Drop images here to upload"
                          : "Drag & drop product images here"}
                      </p>
                      <p className="mt-1 text-[11px] text-[#777]">
                        or click to browse · JPG, PNG, WebP, GIF (up to 5 at once)
                      </p>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        multiple
                        disabled={uploadingImages}
                        className="hidden"
                        onChange={(e) => {
                          handleUploadImages(e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    {allGalleryItems.length > 0 ? (
                      <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
                        {allGalleryItems.map((image, idx) => (
                          <div
                            key={image.key}
                            className={`group relative aspect-square overflow-hidden rounded-2xl border border-[#eee8f3] p-2 transition hover:border-vibe/50 hover:shadow-sm ${
                              editingProduct.color || "bg-[#fbf9fd]"
                            }`}
                          >
                            <img
                              src={image.url}
                              alt={`${editingProduct.name || "Product"} ${idx + 1}`}
                              className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                            />
                            <span
                              className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold shadow-xs ${
                                idx === 0
                                  ? "bg-lime text-ink"
                                  : "bg-white/90 text-[#5c5663]"
                              }`}
                            >
                              {idx === 0 ? "COVER" : image.isUploaded ? `#${idx + 1}` : "URL"}
                            </span>
                            {image.isUploaded && (
                              <button
                                type="button"
                                onClick={() => handleDeleteImage(image.id)}
                                className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/95 text-rose-600 shadow-sm transition hover:bg-rose-600 hover:text-white"
                                aria-label="Delete image"
                                title="Delete image"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center text-[11px] text-[#8c8495]">
                        No pictures uploaded yet. Drop images above to build your gallery.
                      </p>
                    )}
                  </div>
                );
              })()}

              {editingProduct.id && (
                <div className="space-y-3 rounded-2xl border border-[#eee8f3] p-4">
                  <p className="text-xs font-bold">Variants</p>
                  {editingProduct.variants?.length ? (
                    <div className="space-y-2">
                      {editingProduct.variants.map((variant) => (
                        <div key={variant.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#fbf9fd] px-3 py-2 text-[11px]">
                          <span className="min-w-0 truncate">
                            <b>{variant.sku}</b>
                            {variant.size ? ` · ${variant.size}` : ""}
                            {variant.color ? ` · ${variant.color}` : ""}
                            {" "}· {money(variant.price)} · {variant.stock} in stock
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteVariant(variant.id)}
                            className="shrink-0 text-red-600"
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#777]">No variants yet.</p>
                  )}
                  <div className="grid gap-2 sm:grid-cols-5">
                    {[
                      ["sku", "SKU"],
                      ["size", "Size"],
                      ["color", "Color"],
                      ["price", "Price"],
                      ["stock", "Stock"],
                    ].map(([key, label]) => (
                      <input
                        key={key}
                        type={key === "price" || key === "stock" ? "number" : "text"}
                        min={key === "price" ? 1 : key === "stock" ? 0 : undefined}
                        value={variantDraft[key]}
                        onChange={(e) =>
                          setVariantDraft((prev) => ({
                            ...prev,
                            [key]:
                              key === "price" || key === "stock"
                                ? Number(e.target.value)
                                : e.target.value,
                          }))
                        }
                        placeholder={label}
                        className="rounded-lg border border-[#e8e1ee] px-2 py-2 text-[11px]"
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateVariant}
                    className="rounded-lg bg-vibe px-3 py-2 text-[11px] font-extrabold text-white"
                  >
                    ADD VARIANT
                  </button>
                </div>
              )}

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

              <div className="space-y-1.5">
                <p className="text-xs font-bold">Description</p>
                <RichTextEditor
                  value={editingProduct.description || ""}
                  onChange={(html) =>
                    setEditingProduct({
                      ...editingProduct,
                      description: html,
                    })
                  }
                />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-700">
                    SEO &amp; AI Search Metadata (Optional)
                  </p>
                  <span className="text-[10px] font-bold text-slate-400">
                    Google, Gemini, ChatGPT &amp; Claude catalogs
                  </span>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Meta Title <span className="text-slate-400 font-normal">(max 160)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={editingProduct.meta_title || ""}
                      onChange={(e) =>
                        setEditingProduct((prev) => ({ ...prev, meta_title: e.target.value }))
                      }
                      placeholder={`${editingProduct.name || "Product Name"} — Buy Online at Vibe It`}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Meta Keywords <span className="text-slate-400 font-normal">(comma-separated)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={editingProduct.meta_keywords || ""}
                      onChange={(e) =>
                        setEditingProduct((prev) => ({ ...prev, meta_keywords: e.target.value }))
                      }
                      placeholder="desk lamp, rechargeable lamp, pakistan, vibeit.pk"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-slate-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Meta Description <span className="text-slate-400 font-normal">(max 320)</span>
                  </label>
                  <textarea
                    rows={2}
                    maxLength={320}
                    value={editingProduct.meta_description || ""}
                    onChange={(e) =>
                      setEditingProduct((prev) => ({ ...prev, meta_description: e.target.value }))
                    }
                    placeholder="Concise plain-text summary for search snippets and AI shopping assistants."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-slate-400"
                  />
                </div>
              </div>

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
