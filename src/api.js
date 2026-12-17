// Clean up any legacy Phase 1 token from localStorage; sessions now use HttpOnly cookies exclusively.
try {
  localStorage.removeItem("vibe_token");
} catch {}

const CSRF_COOKIE_NAME = "vibe_csrf";

function readCookie(name) {
  if (typeof document === "undefined" || !document.cookie) return "";
  const pairs = document.cookie.split(";");
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    const key = pair.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(pair.slice(eq + 1).trim());
      } catch {
        return pair.slice(eq + 1).trim();
      }
    }
  }
  return "";
}

let csrfInitPromise = null;

async function ensureCsrfToken(forceRefresh = false) {
  const existing = !forceRefresh ? readCookie(CSRF_COOKIE_NAME) : "";
  if (existing) return existing;

  if (!csrfInitPromise) {
    csrfInitPromise = fetch("/api/auth/csrf", {
      method: "GET",
      credentials: "include",
    })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => d.csrfToken || readCookie(CSRF_COOKIE_NAME) || "")
      .finally(() => {
        csrfInitPromise = null;
      });
  }
  return csrfInitPromise;
}

const NO_REFRESH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/refresh",
  "/api/auth/logout",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/auth/2fa/verify-login",
  "/api/auth/2fa/bootstrap-init",
  "/api/auth/2fa/bootstrap-confirm",
]);

let refreshPromise = null;

async function tryRefreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const csrf = await ensureCsrfToken();
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
        body: "{}",
      });
      return res.ok;
    })()
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch(path, options = {}, _retried = false) {
  const method = String(options.method || "GET").toUpperCase();
  const isMutating = !["GET", "HEAD", "OPTIONS"].includes(method);
  const isFormData =
    typeof FormData !== "undefined" &&
    options.body !== undefined &&
    options.body instanceof FormData;

  let csrfToken = "";
  if (isMutating) {
    csrfToken = await ensureCsrfToken();
  }

  const headers = {
    ...(options.body !== undefined && !isFormData ? { "Content-Type": "application/json" } : {}),
    ...(isMutating && csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    method,
    credentials: "include",
    headers,
    body:
      options.body !== undefined && typeof options.body !== "string" && !isFormData
        ? JSON.stringify(options.body)
        : options.body,
  });

  const cleanPath = String(path).split("?")[0];
  const data = await res.json().catch(() => ({}));

  if (
    res.status === 403 &&
    data?.code === "CSRF_INVALID" &&
    isMutating &&
    !_retried
  ) {
    await ensureCsrfToken(true);
    return apiFetch(path, options, true);
  }

  if (res.status === 401 && !_retried && !NO_REFRESH_PATHS.has(cleanPath)) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiFetch(path, options, true);
    }
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

export const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-PK")}`;

export const CATEGORIES = [
  "Home Decor",
  "Kitchen",
  "Everyday Essentials",
  "Accessories",
];

export const COLOR_SWATCHES = [
  { label: "Lavender Glow", value: "bg-[#F1E7FF]" },
  { label: "Warm Cream", value: "bg-[#F4F2DF]" },
  { label: "Blush Pink", value: "bg-[#FCEAF4]" },
  { label: "Matcha Mist", value: "bg-[#EAF2E1]" },
  { label: "Sky Tint", value: "bg-[#E8F0F8]" },
  { label: "Periwinkle", value: "bg-[#E5E9FF]" },
  { label: "Peach Cloud", value: "bg-[#F8E9E2]" },
  { label: "Mint Breeze", value: "bg-[#E7F4F2]" },
];

export const STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  confirmed: "bg-blue-100 text-blue-800 border-blue-200",
  processing: "bg-purple-100 text-purple-800 border-purple-200",
  shipped: "bg-indigo-100 text-indigo-800 border-indigo-200",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelled: "bg-rose-100 text-rose-800 border-rose-200",
};

export const PAYMENT_LABELS = {
  cod: "Cash on Delivery (COD)",
  safepay: "Safepay (Card / Bank / Wallet)",
  jazzcash: "JazzCash Wallet",
  easypaisa: "Easypaisa Wallet",
  bank: "Bank Transfer (IBFT / Raast)",
};
