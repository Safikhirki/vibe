import { ADDRESS_PATTERN_HINT, validateAddressPattern } from "../constants/addressPattern";
import { PAKISTAN_CITIES } from "../constants/pakistanCities";
import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  LogOut,
  Package,
  LayoutDashboard,
  CheckCircle2,
  XCircle,
  Search,
  Mail,
  ShieldCheck,
  AlertCircle,
  CreditCard,
  Lock,
  Trash2,
  Plus,
} from "lucide-react";
import { useStore } from "../context/StoreContext";
import { apiFetch, money, PAYMENT_LABELS, STATUS_STYLES } from "../api";

const PAKISTAN_PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Azad Jammu & Kashmir",
  "Gilgit-Baltistan",
];

function parseAddressParts(raw) {
  const str = String(raw || "").trim();
  if (!str) return { house: "", street: "", province: "Punjab" };
  const parts = str.split(",").map((s) => s.trim()).filter(Boolean);
  const last = parts[parts.length - 1] || "";
  if (PAKISTAN_PROVINCES.includes(last)) {
    const rest = parts.slice(0, -1);
    return {
      house: rest[0] || "",
      street: rest.slice(1).join(", ") || "",
      province: last,
    };
  }
  return {
    house: parts[0] || "",
    street: parts.slice(1).join(", ") || "",
    province: "Punjab",
  };
}

function joinAddressParts({ house, street, province }) {
  return [String(house || "").trim(), String(street || "").trim(), String(province || "").trim()]
    .filter(Boolean)
    .join(", ");
}

export function AccountPage() {
  const {
    user,
    setUser,
    authLoading,
    login,
    completeTwoFactorLogin,
    initTwoFactorBootstrap,
    confirmTwoFactorBootstrap,
    register,
    updateProfile,
    logout,
    notify,
  } = useStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const verifyTokenParam = searchParams.get("verify_token") || "";
  const resetTokenParam = searchParams.get("reset_token") || "";

  const [mode, setMode] = useState("login"); // login | register | forgot | 2fa | 2fa-setup
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    city: "Karachi",
    address: "",
  });
  const [authAddr, setAuthAddr] = useState({ house: "", street: "", province: "Sindh" });
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSentMsg, setForgotSentMsg] = useState("");
  const [resetPasswordInput, setResetPasswordInput] = useState("");

  // 2FA challenge / mandatory setup state
  const [challengeToken, setChallengeToken] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [setupQr, setSetupQr] = useState(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [backupCodesModal, setBackupCodesModal] = useState(null);

  const [busy, setBusy] = useState(false);
  const [verifyingBanner, setVerifyingBanner] = useState("");
  const [resendingVerify, setResendingVerify] = useState(false);

  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [requestOrder, setRequestOrder] = useState(null);
  const [requestType, setRequestType] = useState("refund");
  const [requestReason, setRequestReason] = useState("");
  const [requestLoading, setRequestLoading] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: "",
    phone: "",
    city: "",
    address: "",
  });
  const [profileAddr, setProfileAddr] = useState({ house: "", street: "", province: "Punjab" });

  const [savedCards, setSavedCards] = useState([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [showAddCard, setShowAddCard] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const [cardForm, setCardForm] = useState({
    cardholder_name: "",
    card_number: "",
    exp_month: "",
    exp_year: "",
    cvv: "",
    is_default: true,
  });

  const fetchMyOrders = () => {
    setLoadingOrders(true);
    apiFetch("/api/orders/mine")
      .then((d) => setOrders(d.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoadingOrders(false));
  };

  const fetchMyCards = () => {
    setLoadingCards(true);
    apiFetch("/api/account/cards")
      .then((d) => setSavedCards(d.cards || []))
      .catch(() => setSavedCards([]))
      .finally(() => setLoadingCards(false));
  };

  const handleAddCard = async (e) => {
    e.preventDefault();
    setCardBusy(true);
    try {
      await apiFetch("/api/account/cards", {
        method: "POST",
        body: {
          cardholder_name: cardForm.cardholder_name,
          card_number: cardForm.card_number,
          exp_month: Number(cardForm.exp_month),
          exp_year: Number(cardForm.exp_year),
          cvv: cardForm.cvv,
          is_default: cardForm.is_default,
        },
      });
      notify("Card encrypted and saved to your account.", "success");
      setCardForm({
        cardholder_name: user?.name || "",
        card_number: "",
        exp_month: "",
        exp_year: "",
        cvv: "",
        is_default: false,
      });
      setShowAddCard(false);
      fetchMyCards();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setCardBusy(false);
    }
  };

  const handleSetDefaultCard = async (cardId) => {
    try {
      await apiFetch(`/api/account/cards/${cardId}/default`, { method: "PATCH", body: {} });
      notify("Default card updated.", "success");
      fetchMyCards();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteCard = async (card) => {
    if (!window.confirm(`Remove ${card.brand} ending in ${card.last4}?`)) return;
    try {
      await apiFetch(`/api/account/cards/${card.id}`, { method: "DELETE" });
      notify("Saved card removed.", "success");
      fetchMyCards();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCancelOrder = async (order) => {
    if (!window.confirm(`Cancel order ${order.order_number}?`)) return;
    try {
      await apiFetch(`/api/orders/${encodeURIComponent(order.order_number)}/cancel`, {
        method: "POST",
        body: { reason: "Cancelled by customer from My Orders" },
      });
      notify(`Order ${order.order_number} cancelled.`, "success");
      fetchMyOrders();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handlePayOnline = async (order) => {
    try {
      const data = await apiFetch("/api/payments/session", {
        method: "POST",
        body: { order_number: order.order_number },
      });
      if (data.payment_session?.checkoutUrl) {
        window.location.href = data.payment_session.checkoutUrl;
      } else if (data.already_paid) {
        notify("Order is already paid.", "info");
        fetchMyOrders();
      }
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleOrderRequestSubmit = async (e) => {
    e.preventDefault();
    if (!requestOrder) return;
    setRequestLoading(true);
    try {
      await apiFetch(
        `/api/orders/${encodeURIComponent(requestOrder.order_number)}/requests`,
        {
          method: "POST",
          body: { request_type: requestType, reason: requestReason.trim() },
        }
      );
      notify(`${requestType.toUpperCase()} request submitted for ${requestOrder.order_number}.`, "success");
      setRequestOrder(null);
      setRequestReason("");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setRequestLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || "",
        phone: user.phone || "",
        city: user.city || "",
        address: user.address || "",
      });
      setProfileAddr(parseAddressParts(user.address));
      setCardForm((prev) => ({ ...prev, cardholder_name: prev.cardholder_name || user.name || "" }));
      fetchMyOrders();
      fetchMyCards();
    }
  }, [user?.id, user?.email_verified]);

  // Automatically consume ?verify_token=... when opened from verification email
  useEffect(() => {
    if (!verifyTokenParam) return;
    let active = true;
    setVerifyingBanner("Verifying your email address...");
    apiFetch("/api/auth/verify-email", {
      method: "POST",
      body: { token: verifyTokenParam },
    })
      .then((data) => {
        if (!active) return;
        if (data.user && user && user.id === data.user.id) {
          setUser(data.user);
        }
        setVerifyingBanner(
          data.message || "Your email address has been verified!"
        );
        notify("Email verified! Past orders are now linked.", "success");
      })
      .catch((err) => {
        if (!active) return;
        setVerifyingBanner("");
        notify(err.message, "error");
      })
      .finally(() => {
        if (!active) return;
        const next = new URLSearchParams(searchParams);
        next.delete("verify_token");
        setSearchParams(next, { replace: true });
      });

    return () => {
      active = false;
    };
  }, [verifyTokenParam]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const res = await login(authForm.email, authForm.password);
        if (res.requires2fa) {
          setChallengeToken(res.challengeToken);
          setTwoFactorCode("");
          setMode("2fa");
          return;
        }
        if (res.requires2faSetup) {
          setSetupToken(res.setupToken);
          const initData = await initTwoFactorBootstrap(res.setupToken);
          setSetupQr(initData);
          setTwoFactorCode("");
          setMode("2fa-setup");
          return;
        }
        if (res.user?.role === "admin") {
          navigate("/admin");
        }
      } else if (mode === "register") {
        const cleanPhone = String(authForm.phone || "").trim();
        if (cleanPhone) {
          const digits = cleanPhone.replace(/\D/g, "");
          if (digits.length < 10 || digits.length > 13) {
            notify("Please enter a valid Pakistani phone number (e.g. +92 300 1234567).", "error");
            setBusy(false);
            return;
          }
        }
        const hasAddrInput = Boolean(authAddr.house.trim() || authAddr.street.trim());
        const joinedAddr = hasAddrInput ? joinAddressParts(authAddr) : "";
        if (hasAddrInput) {
          const addrCheck = validateAddressPattern(joinedAddr);
          if (!addrCheck.valid && addrCheck.level === "error") {
            notify(addrCheck.missing[0] || "Please enter a valid delivery address.", "error");
            setBusy(false);
            return;
          }
        }
        await register({
          ...authForm,
          phone: cleanPhone,
          address: joinedAddr,
        });
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setForgotSentMsg("");
    try {
      const res = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        body: { email: forgotEmail },
      });
      setForgotSentMsg(res.message);
      notify("Check your email for reset instructions.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: { token: resetTokenParam, password: resetPasswordInput },
      });
      notify(res.message || "Password updated!", "success");
      setResetPasswordInput("");
      const next = new URLSearchParams(searchParams);
      next.delete("reset_token");
      setSearchParams(next, { replace: true });
      setMode("login");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handle2faLoginVerify = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await completeTwoFactorLogin(challengeToken, twoFactorCode);
      if (res.user?.role === "admin") {
        navigate("/admin");
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handle2faBootstrapConfirm = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await confirmTwoFactorBootstrap(setupToken, twoFactorCode);
      if (res.backupCodes?.length) {
        setBackupCodesModal(res.backupCodes);
      } else if (res.user?.role === "admin") {
        navigate("/admin");
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerify(true);
    try {
      const res = await apiFetch("/api/auth/resend-verification", {
        method: "POST",
        body: {},
      });
      notify(res.message || "Verification link sent!", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setResendingVerify(false);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    const cleanPhone = String(profileForm.phone || "").trim();
    if (cleanPhone) {
      const digits = cleanPhone.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 13) {
        notify("Please enter a valid Pakistani phone number (10-13 digits).", "error");
        return;
      }
    }
    const hasAddrInput = Boolean(profileAddr.house.trim() || profileAddr.street.trim());
    const joinedAddr = hasAddrInput ? joinAddressParts(profileAddr) : "";
    if (hasAddrInput) {
      const addrCheck = validateAddressPattern(joinedAddr);
      if (!addrCheck.valid && addrCheck.level === "error") {
        notify(addrCheck.missing[0] || "Please enter a valid delivery address.", "error");
        return;
      }
    }
    setBusy(true);
    try {
      await updateProfile({
        ...profileForm,
        phone: cleanPhone,
        address: joinedAddr,
      });
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return <div className="py-24 text-center text-sm text-[#777]">Loading account...</div>;
  }

  // Backup codes modal right after mandatory 2FA setup
  if (backupCodesModal) {
    return (
      <main className="mx-auto max-w-md px-5 py-14">
        <div className="rounded-3xl border border-[#eee8f3] bg-white p-7 shadow-sm">
          <p className="text-[10px] font-extrabold tracking-widest text-vibe">
            SAVE YOUR RECOVERY CODES
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold">
            Two-Factor Backup Codes
          </h1>
          <p className="mt-2 text-xs leading-5 text-[#68636e]">
            Store these one-time recovery codes in a safe password manager. Each code can be used once if you lose access to your authenticator app.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#fbf9fd] p-4 font-mono text-xs font-bold">
            {backupCodesModal.map((c) => (
              <div key={c} className="rounded bg-white px-2.5 py-1.5 text-center shadow-2xs">
                {c}
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              setBackupCodesModal(null);
              if (user?.role === "admin") navigate("/admin");
            }}
            className="mt-5 w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo"
          >
            I HAVE SAVED THESE CODES
          </button>
        </div>
      </main>
    );
  }

  // Password reset view (?reset_token=...)
  if (resetTokenParam) {
    return (
      <>
        <main className="mx-auto max-w-md px-5 py-12">
          <form
            onSubmit={handleResetPasswordSubmit}
            className="space-y-4 rounded-3xl border border-[#eee8f3] bg-white p-7 shadow-sm"
          >
            <label className="block text-xs font-bold">
              New password *
              <input
                required
                type="password"
                minLength={10}
                maxLength={128}
                value={resetPasswordInput}
                onChange={(e) => setResetPasswordInput(e.target.value)}
                placeholder="At least 10 characters"
                className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
              />
            </label>
            <button
              disabled={busy}
              className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
            >
              {busy ? "UPDATING..." : "UPDATE PASSWORD"}
            </button>
          </form>
        </main>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <main className="mx-auto max-w-md px-5 py-12">
          {verifyingBanner && (
            <div className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-800">
              <CheckCircle2 size={16} /> {verifyingBanner}
            </div>
          )}

          <div className="rounded-3xl border border-[#eee8f3] bg-white p-7 shadow-sm">
            {mode === "2fa" ? (
              <form onSubmit={handle2faLoginVerify} className="space-y-4">
                <div className="flex items-center gap-2 text-vibe">
                  <ShieldCheck size={20} />
                  <h2 className="font-display text-lg font-extrabold">
                    Authenticator Code
                  </h2>
                </div>
                <p className="text-xs leading-5 text-[#68636e]">
                  Enter the 6-digit code from your authenticator app (or a one-time backup code) to finish signing in.
                </p>
                <label className="block text-xs font-bold">
                  6-digit code or backup code
                  <input
                    required
                    autoFocus
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value)}
                    placeholder="123456"
                    className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-center font-mono text-base tracking-widest outline-none focus:border-vibe"
                  />
                </label>
                <button
                  disabled={busy}
                  className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                >
                  {busy ? "VERIFYING..." : "VERIFY & SIGN IN"}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className="w-full text-center text-xs font-bold text-[#777] hover:text-ink"
                >
                  Back to sign in
                </button>
              </form>
            ) : mode === "2fa-setup" && setupQr ? (
              <form onSubmit={handle2faBootstrapConfirm} className="space-y-4">
                <p className="text-[10px] font-extrabold tracking-widest text-vibe">
                  REQUIRED IN PRODUCTION
                </p>
                <h2 className="font-display text-lg font-extrabold">
                  Set up Admin Two-Factor Auth
                </h2>
                <p className="text-xs leading-5 text-[#68636e]">
                  Scan this QR code in Google Authenticator, Authy, or 1Password, then enter the 6-digit verification code.
                </p>
                <div className="flex flex-col items-center rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-4">
                  <img
                    src={setupQr.qrDataUrl}
                    alt="TOTP QR Code"
                    className="h-44 w-44 rounded-xl bg-white p-2"
                  />
                  <p className="mt-3 text-[11px] text-[#777]">Manual key:</p>
                  <code className="mt-1 select-all rounded bg-white px-2.5 py-1 font-mono text-xs font-bold">
                    {setupQr.manualKey}
                  </code>
                </div>
                <label className="block text-xs font-bold">
                  6-digit code from app *
                  <input
                    required
                    pattern="\d{6}"
                    maxLength={6}
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-center font-mono text-base tracking-widest outline-none focus:border-vibe"
                  />
                </label>
                <button
                  disabled={busy}
                  className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                >
                  {busy ? "ACTIVATING 2FA..." : "ENABLE 2FA & CONTINUE"}
                </button>
              </form>
            ) : mode === "forgot" ? (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <h2 className="font-display text-lg font-extrabold">
                  Forgot your password?
                </h2>
                <p className="text-xs leading-5 text-[#68636e]">
                  Enter your account email address and we will send you a 30-minute link to reset your password.
                </p>
                {forgotSentMsg && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
                    {forgotSentMsg}
                  </div>
                )}
                <label className="block text-xs font-bold">
                  Email address *
                  <input
                    required
                    type="email"
                    maxLength={254}
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
                  />
                </label>
                <button
                  disabled={busy}
                  className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                >
                  {busy ? "SENDING..." : "SEND RESET LINK"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotSentMsg("");
                    setMode("login");
                  }}
                  className="w-full text-center text-xs font-bold text-[#777] hover:text-ink"
                >
                  Back to sign in
                </button>
              </form>
            ) : (
              <>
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
                        maxLength={100}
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
                      maxLength={254}
                      value={authForm.email}
                      onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                      placeholder="you@example.com"
                      className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
                    />
                  </label>

                  <label className="block text-xs font-bold">
                    <span className="flex items-center justify-between">
                      <span>Password *</span>
                      {mode === "login" && (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(authForm.email);
                            setMode("forgot");
                          }}
                          className="text-[11px] font-bold text-vibe hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </span>
                    <input
                      required
                      type="password"
                      minLength={mode === "register" ? 10 : 1}
                      maxLength={128}
                      value={authForm.password}
                      onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                      placeholder="••••••••••"
                      className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-3 text-sm font-normal outline-none focus:border-vibe"
                    />
                    {mode === "register" && (
                      <span className="mt-1 block text-[11px] font-normal text-[#777]">
                        Minimum 10 characters; avoid common or predictable passwords.
                      </span>
                    )}
                  </label>

                  {mode === "register" && (
                    <>
                      <label className="block text-xs font-bold">
                        Phone
                        <input
                          maxLength={30}
                          value={authForm.phone}
                          onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                          placeholder="+92 300 1234567"
                          className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                        />
                      </label>

                      <div className="space-y-3 border-t border-[#eee8f3] pt-4">
                        <div>
                          <p className="text-xs font-extrabold text-ink">Shipping Address</p>
                          <p className="mt-1 text-[11px] font-medium text-[#7c7386]">
                            {ADDRESS_PATTERN_HINT}
                          </p>
                          {(authAddr.house || authAddr.street) && (() => {
                            const check = validateAddressPattern(joinAddressParts(authAddr));
                            if (!check.valid) {
                              return (
                                <p
                                  className={`mt-1 text-[10px] font-bold ${
                                    check.level === "error" ? "text-red-600" : "text-amber-600"
                                  }`}
                                >
                                  {check.level === "error" ? "Invalid: " : "Tip — add: "}
                                  {check.missing.join(" · ")}
                                </p>
                              );
                            }
                            return (
                              <div className="mt-1 space-y-0.5 text-[10px] font-bold">
                                <p className="text-emerald-600">
                                  ✓ {check.styleLabel} — verified for faster courier delivery.
                                </p>
                                {check.warnings?.map((w) => (
                                  <p key={w} className="text-amber-600">
                                    {w}
                                  </p>
                                ))}
                              </div>
                            );
                          })()}
                        </div>

                        <label className="block text-xs font-bold">
                          House #
                          <input
                            maxLength={80}
                            value={authAddr.house}
                            onChange={(e) => {
                              const next = { ...authAddr, house: e.target.value };
                              setAuthAddr(next);
                              setAuthForm({ ...authForm, address: joinAddressParts(next) });
                            }}
                            placeholder="House #"
                            className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                          />
                        </label>

                        <label className="block text-xs font-bold">
                          Street
                          <input
                            maxLength={140}
                            value={authAddr.street}
                            onChange={(e) => {
                              const next = { ...authAddr, street: e.target.value };
                              setAuthAddr(next);
                              setAuthForm({ ...authForm, address: joinAddressParts(next) });
                            }}
                            placeholder="Street / Sector / Block"
                            className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                          />
                        </label>

                        <label className="block text-xs font-bold">
                          City
                          <select
                            value={authForm.city || ""}
                            onChange={(e) => setAuthForm({ ...authForm, city: e.target.value })}
                            className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                          >
                            <option value="">Select city</option>
                            {PAKISTAN_CITIES.map((city) => (
                              <option key={city} value={city}>
                                {city}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block text-xs font-bold">
                          Province
                          <select
                            value={authAddr.province}
                            onChange={(e) => {
                              const next = { ...authAddr, province: e.target.value };
                              setAuthAddr(next);
                              setAuthForm({ ...authForm, address: joinAddressParts(next) });
                            }}
                            className="mt-1.5 w-full rounded-lg border border-[#e8e1ee] bg-white px-3.5 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                          >
                            {PAKISTAN_PROVINCES.map((prov) => (
                              <option key={prov} value={prov}>
                                {prov}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </>
                  )}

                  <button
                    disabled={busy}
                    className="w-full rounded-lg bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                  >
                    {busy ? "PLEASE WAIT..." : mode === "login" ? "SIGN IN" : "CREATE ACCOUNT"}
                  </button>
                </form>
              </>
            )}
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <main className="mx-auto grid max-w-[1200px] gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-5">
          {!user.email_verified ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-extrabold">
                <AlertCircle size={15} /> Verify your email address
              </div>
              <p className="mt-1.5 leading-5 text-amber-800">
                Verify <b>{user.email}</b> to link any previous guest orders and enable account recovery.
              </p>
              <button
                type="button"
                disabled={resendingVerify}
                onClick={handleResendVerification}
                className="mt-3 rounded-lg bg-amber-900 px-3.5 py-2 text-[11px] font-extrabold text-white transition hover:bg-ink disabled:opacity-50"
              >
                {resendingVerify ? "SENDING..." : "RESEND VERIFICATION EMAIL"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
              <CheckCircle2 size={15} /> Email verified ({user.email})
            </div>
          )}

          {user.role === "admin" && (
            <Link
              to="/admin"
              className="gradient-vibe flex items-center justify-between rounded-2xl p-5 text-white shadow-sm transition hover:brightness-105"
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
            <h2 className="font-display text-lg font-bold">Saved shipment profile</h2>
            <p className="mt-1 text-[11px] font-medium text-[#7c7386]">
              {ADDRESS_PATTERN_HINT}
            </p>
            {(profileAddr.house || profileAddr.street) && (() => {
              const check = validateAddressPattern(joinAddressParts(profileAddr));
              if (!check.valid) {
                return (
                  <p
                    className={`mt-1 text-[10px] font-bold ${
                      check.level === "error" ? "text-red-600" : "text-amber-600"
                    }`}
                  >
                    {check.level === "error" ? "Invalid: " : "Tip — add: "}
                    {check.missing.join(" · ")}
                  </p>
                );
              }
              return (
                <div className="mt-1 space-y-0.5 text-[10px] font-bold">
                  <p className="text-emerald-600">
                    ✓ {check.styleLabel} — verified for faster courier delivery.
                  </p>
                  {check.warnings?.map((w) => (
                    <p key={w} className="text-amber-600">
                      {w}
                    </p>
                  ))}
                </div>
              );
            })()}
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-bold">
                Full name
                <input
                  required
                  maxLength={100}
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                Phone
                <input
                  maxLength={30}
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  placeholder="+92 300 0000000"
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                City
                <select
                  value={profileForm.city || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                >
                  <option value="">Select city</option>
                  {(profileForm.city && !PAKISTAN_CITIES.includes(profileForm.city)
                    ? [profileForm.city, ...PAKISTAN_CITIES]
                    : PAKISTAN_CITIES
                  ).map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold">
                House #
                <input
                  maxLength={80}
                  value={profileAddr.house}
                  onChange={(e) => {
                    const next = { ...profileAddr, house: e.target.value };
                    setProfileAddr(next);
                    setProfileForm({ ...profileForm, address: joinAddressParts(next) });
                  }}
                  placeholder="House #"
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                Street
                <input
                  maxLength={140}
                  value={profileAddr.street}
                  onChange={(e) => {
                    const next = { ...profileAddr, street: e.target.value };
                    setProfileAddr(next);
                    setProfileForm({ ...profileForm, address: joinAddressParts(next) });
                  }}
                  placeholder="Street / Sector / Block"
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                />
              </label>
              <label className="block text-xs font-bold">
                Province
                <select
                  value={profileAddr.province}
                  onChange={(e) => {
                    const next = { ...profileAddr, province: e.target.value };
                    setProfileAddr(next);
                    setProfileForm({ ...profileForm, address: joinAddressParts(next) });
                  }}
                  className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-vibe"
                >
                  {PAKISTAN_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={busy}
                className="w-full rounded-lg bg-ink py-3 text-xs font-extrabold text-white transition hover:bg-vibe"
              >
                SAVE DETAILS
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#eee8f3] bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                <CreditCard size={18} className="text-vibe" /> Saved cards
              </h2>
              <button
                type="button"
                onClick={() => setShowAddCard((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e8e1ee] px-2.5 py-1.5 text-[11px] font-extrabold text-vibe transition hover:border-vibe"
              >
                <Plus size={13} /> {showAddCard ? "CLOSE" : "ADD CARD"}
              </button>
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#68636e]">
              <Lock size={12} className="shrink-0 text-emerald-600" />
              AES-256 encrypted. Only visible in your account; store staff only see the last 4 digits.
            </p>

            {showAddCard && (
              <form onSubmit={handleAddCard} className="mt-4 space-y-3 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] p-4">
                <label className="block text-xs font-bold">
                  Cardholder name *
                  <input
                    required
                    maxLength={80}
                    value={cardForm.cardholder_name}
                    onChange={(e) => setCardForm({ ...cardForm, cardholder_name: e.target.value })}
                    placeholder="Ayesha Khan"
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-vibe"
                  />
                </label>
                <label className="block text-xs font-bold">
                  Debit / Credit card number *
                  <input
                    required
                    inputMode="numeric"
                    maxLength={23}
                    value={cardForm.card_number}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 19);
                      const spaced = digits.replace(/(.{4})/g, "$1 ").trim();
                      setCardForm({ ...cardForm, card_number: spaced });
                    }}
                    placeholder="4242 4242 4242 4242"
                    className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-2 font-mono text-sm font-normal outline-none focus:border-vibe"
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block text-xs font-bold">
                    MM *
                    <input
                      required
                      inputMode="numeric"
                      maxLength={2}
                      value={cardForm.exp_month}
                      onChange={(e) => setCardForm({ ...cardForm, exp_month: e.target.value.replace(/\D/g, "").slice(0, 2) })}
                      placeholder="12"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-2 text-center font-mono text-sm font-normal outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    YYYY *
                    <input
                      required
                      inputMode="numeric"
                      maxLength={4}
                      value={cardForm.exp_year}
                      onChange={(e) => setCardForm({ ...cardForm, exp_year: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                      placeholder="2029"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-2 text-center font-mono text-sm font-normal outline-none focus:border-vibe"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    CVV
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={cardForm.cvv}
                      onChange={(e) => setCardForm({ ...cardForm, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                      placeholder="•••"
                      className="mt-1 w-full rounded-lg border border-[#e8e1ee] bg-white px-2.5 py-2 text-center font-mono text-sm font-normal outline-none focus:border-vibe"
                    />
                  </label>
                </div>
                <p className="text-[10px] text-[#7c7386]">
                  CVV is checked only and is never stored on our servers.
                </p>
                <button
                  disabled={cardBusy}
                  className="w-full rounded-lg bg-vibe py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
                >
                  {cardBusy ? "ENCRYPTING & SAVING..." : "SAVE ENCRYPTED CARD"}
                </button>
              </form>
            )}

            <div className="mt-4 space-y-2.5">
              {loadingCards ? (
                <p className="text-xs text-[#777]">Loading saved cards...</p>
              ) : savedCards.length === 0 ? (
                <p className="rounded-xl bg-[#fbf9fd] p-3.5 text-xs text-[#777]">
                  No cards saved yet. Add a debit or credit card to store it securely with AES-256 encryption.
                </p>
              ) : (
                savedCards.map((card) => (
                  <div
                    key={card.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#eee8f3] bg-[#fbf9fd] p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <b className="text-xs text-ink">{card.brand}</b>
                        <span className="font-mono text-xs font-bold text-[#4e4756]">
                          {card.masked_number}
                        </span>
                        {card.is_default && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800">
                            DEFAULT
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#68636e]">
                        {card.cardholder_name} · Exp {String(card.exp_month).padStart(2, "0")}/{card.exp_year}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!card.is_default && (
                        <button
                          type="button"
                          onClick={() => handleSetDefaultCard(card.id)}
                          className="rounded-md border border-[#e8e1ee] bg-white px-2 py-1 text-[10px] font-bold text-[#5c5663] hover:border-vibe hover:text-vibe"
                        >
                          Set default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteCard(card)}
                        aria-label={`Remove card ending in ${card.last4}`}
                        className="rounded-md p-1.5 text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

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

                    <div className="flex flex-wrap items-center gap-2">
                      <b className="mr-1 text-base">{money(o.total)}</b>
                      {["safepay", "jazzcash", "easypaisa"].includes(o.payment_method) &&
                        o.payment_status === "pending" &&
                        o.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => handlePayOnline(o)}
                            className="rounded-lg bg-ink px-3 py-2 text-[11px] font-extrabold text-lime transition hover:bg-vibe hover:text-white"
                          >
                            PAY NOW
                          </button>
                        )}
                      {["pending", "confirmed"].includes(o.status) && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(o)}
                          className="rounded-lg border border-rose-200 px-3 py-2 text-[11px] font-extrabold text-rose-700 transition hover:bg-rose-50"
                        >
                          CANCEL
                        </button>
                      )}
                      {["processing", "shipped", "delivered"].includes(o.status) &&
                        o.payment_status !== "refunded" && (
                          <button
                            type="button"
                            onClick={() => {
                              setRequestOrder(o);
                              setRequestType(o.status === "delivered" ? "refund" : "cancel");
                              setRequestReason("");
                            }}
                            className="rounded-lg border border-[#e8e1ee] px-3 py-2 text-[11px] font-extrabold text-[#68636e] transition hover:border-vibe hover:text-vibe"
                          >
                            REQUEST {o.status === "delivered" ? "REFUND" : "CANCEL"}
                          </button>
                        )}
                      <Link
                        to={`/invoice/${o.order_number}`}
                        state={{ contact: o.email || user.email }}
                        className="rounded-lg border border-[#e8e1ee] px-3 py-2 text-[11px] font-extrabold transition hover:border-vibe hover:text-vibe"
                      >
                        INVOICE
                      </Link>
                      <Link
                        to={`/track/${o.order_number}`}
                        state={{ contact: o.email || user.email }}
                        className="rounded-lg border border-[#e8e1ee] px-3 py-2 text-[11px] font-extrabold transition hover:border-vibe hover:text-vibe"
                      >
                        TRACK
                      </Link>
                    </div>
                  </div>

                  {(o.courier_name || o.tracking_number || o.payment_status === "refunded") && (
                    <div className="mt-3 flex flex-wrap gap-3 rounded-xl bg-[#fbf9fd] px-3.5 py-2.5 text-[11px] text-[#5c5663]">
                      {o.courier_name && (
                        <span>
                          Courier: <b className="text-ink">{o.courier_name}</b>
                        </span>
                      )}
                      {o.tracking_number && (
                        <span>
                          Tracking #: <b className="text-vibe">{o.tracking_number}</b>
                        </span>
                      )}
                      {o.tracking_url && (
                        <a
                          href={o.tracking_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-vibe underline"
                        >
                          Courier Link
                        </a>
                      )}
                      {o.payment_status === "refunded" && (
                        <span className="font-bold text-emerald-700">
                          Refunded {money(o.refund_amount || o.total)}
                        </span>
                      )}
                    </div>
                  )}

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

          {requestOrder && (
            <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
              <form
                onSubmit={handleOrderRequestSubmit}
                className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              >
                <h3 className="font-display text-lg font-bold">
                  Request {requestType === "refund" ? "Refund" : "Cancellation"} ·{" "}
                  {requestOrder.order_number}
                </h3>
                <p className="mt-1 text-xs text-[#68636e]">
                  Tell our team why you are requesting a {requestType}. We'll review it promptly.
                </p>
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Describe the reason (e.g. wrong size, damaged item, changed mind)..."
                  className="mt-4 w-full rounded-xl border border-[#e8e1ee] p-3 text-xs outline-none focus:border-vibe"
                />
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRequestOrder(null)}
                    className="rounded-lg border border-[#e8e1ee] px-4 py-2 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={requestLoading}
                    className="rounded-lg bg-vibe px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                  >
                    {requestLoading ? "SUBMITTING..." : "SUBMIT REQUEST"}
                  </button>
                </div>
              </form>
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
  const location = useLocation();
  const { user } = useStore();

  const initialContact = location.state?.contact || user?.email || "";
  const [query, setQuery] = useState(orderNumber || "");
  const [contact, setContact] = useState(initialContact);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const lookup = async (num, contactValue) => {
    const cleanNum = String(num || "").trim().toUpperCase();
    const cleanContact = String(contactValue || "").trim();
    if (!cleanNum || !cleanContact) return;
    setLoading(true);
    setError("");
    try {
      const paramName = cleanContact.includes("@") ? "email" : "phone";
      const qs = new URLSearchParams({ [paramName]: cleanContact }).toString();
      const data = await apiFetch(
        `/api/orders/track/${encodeURIComponent(cleanNum)}?${qs}`
      );
      setOrder(data.order);
    } catch (err) {
      setOrder(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const passedContact = location.state?.contact || user?.email || "";
    if (orderNumber) {
      setQuery(orderNumber.toUpperCase());
      if (passedContact) {
        setContact(passedContact);
        lookup(orderNumber, passedContact);
      }
    }
  }, [orderNumber, location.state?.contact, user?.email]);

  const stepIndex = order ? STEPS.indexOf(order.status) : -1;

  return (
    <>
      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(query, contact);
          }}
          className="flex flex-col gap-3 rounded-2xl border border-[#eee8f3] bg-white p-4 shadow-xs sm:flex-row"
        >
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-3.5 text-[#999]" />
            <input
              required
              maxLength={40}
              value={query}
              onChange={(e) => setQuery(e.target.value.toUpperCase())}
              placeholder="Order number (e.g. VIBE-1002)"
              className="w-full rounded-xl border border-[#e8e1ee] py-3 pl-10 pr-4 text-sm font-bold uppercase outline-none focus:border-vibe"
            />
          </div>
          <div className="relative flex-1">
            <Mail size={16} className="absolute left-3.5 top-3.5 text-[#999]" />
            <input
              required
              maxLength={254}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Checkout email or phone"
              className="w-full rounded-xl border border-[#e8e1ee] py-3 pl-10 pr-4 text-sm outline-none focus:border-vibe"
            />
          </div>
          <button
            disabled={loading}
            className="rounded-xl bg-vibe px-6 py-3 text-xs font-extrabold text-white transition hover:bg-indigo"
          >
            {loading ? "SEARCHING..." : "TRACK ORDER"}
          </button>
        </form>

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
                  Placed {order.created_at} · Delivering to {order.city}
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
                <h4 className="font-display text-sm font-bold">Dispatch destination</h4>
                <p className="mt-2 text-[#5c5663]">
                  City: <b className="text-ink">{order.city}</b>
                  <br />
                  {order.courier_name && (
                    <>
                      Courier: <b className="text-ink">{order.courier_name}</b>
                      <br />
                    </>
                  )}
                  {order.tracking_number && (
                    <>
                      Tracking #: <b className="text-vibe">{order.tracking_number}</b>
                      <br />
                    </>
                  )}
                  {order.tracking_url && (
                    <>
                      <a
                        href={order.tracking_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-vibe underline"
                      >
                        Track on Courier Website
                      </a>
                      <br />
                    </>
                  )}
                  Full street address & contact details are hidden for your privacy.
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
                {order.items.map((it, idx) => (
                  <div key={`${it.product_id}-${idx}`} className="flex justify-between">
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

            {Array.isArray(order.timeline) && order.timeline.length > 0 && (
              <div className="mt-6 rounded-2xl border border-[#eee8f3] bg-white p-5">
                <h4 className="mb-4 font-display text-sm font-bold">Order timeline</h4>
                <ol className="space-y-3 border-l-2 border-[#eee8f3] pl-4">
                  {order.timeline.map((ev, idx) => (
                    <li key={ev.id || idx} className="relative text-xs">
                      <span className="absolute -left-[23px] top-1 h-2.5 w-2.5 rounded-full bg-vibe" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <b className="uppercase text-ink">{ev.status}</b>
                        <span className="text-[11px] text-[#8c8495]">
                          {String(ev.created_at).slice(0, 19).replace("T", " ")}
                        </span>
                      </div>
                      {ev.note && <p className="mt-0.5 text-[#5c5663]">{ev.note}</p>}
                      {(ev.courier_name || ev.tracking_number) && (
                        <p className="mt-0.5 text-[11px] text-vibe">
                          {[ev.courier_name, ev.tracking_number].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}
