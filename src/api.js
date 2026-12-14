const TOKEN_KEY = "vibe_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
    body:
      options.body && typeof options.body !== "string"
        ? JSON.stringify(options.body)
        : options.body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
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
  jazzcash: "JazzCash Wallet",
  easypaisa: "Easypaisa Wallet",
  bank: "Bank Transfer (IBFT / Raast)",
};
