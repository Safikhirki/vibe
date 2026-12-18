import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, Package, MapPin, ShieldCheck } from "lucide-react";
import { apiFetch } from "../api";
import { BrandLogo } from "../components/BrandLogo";
import { validateAddressPattern } from "../constants/addressPattern";

export function OrderConfirmPage() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [note, setNote] = useState("");
  const [showCancelPrompt, setShowCancelPrompt] = useState(
    searchParams.get("intent") === "cancel"
  );
  const [dispatchedMessage, setDispatchedMessage] = useState("");
  const [showAddressForm, setShowAddressForm] = useState(searchParams.get("intent") === "address");
  const [addressDraft, setAddressDraft] = useState("");
  const [addressSuccess, setAddressSuccess] = useState("");
  const [showConcernBanner, setShowConcernBanner] = useState(searchParams.get("intent") === "concern");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch(`/api/confirmations/${encodeURIComponent(token || "")}`);
        if (active) setData(res.confirmation || null);
      } catch (err) {
        if (active) setError(err.message || "Confirmation link is invalid or expired.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleRespond = async (decision) => {
    if (decision === "update_address") {
      const check = validateAddressPattern(addressDraft.trim());
      if (!check.valid && check.level === "error") {
        setError(check.missing[0] || "Please enter a valid delivery address.");
        return;
      }
    }
    setSubmitting(decision);
    setError("");
    try {
      const res = await apiFetch(`/api/confirmations/${encodeURIComponent(token || "")}/respond`, {
        method: "POST",
        body:
          decision === "update_address"
            ? { decision, address: addressDraft.trim() }
            : { decision, note: note.trim() },
      });
      setShowConcernBanner(false);
      if (res.already_dispatched) {
        setDispatchedMessage(
          res.message || `Your order ${data?.order_number || ""} is already dispatched.`
        );
        setShowCancelPrompt(false);
      } else if (res.kept) {
        setShowCancelPrompt(false);
      } else if (res.address_updated) {
        setShowAddressForm(false);
        setAddressSuccess("Delivery address updated and our team has been notified.");
        setData((prev) => ({
          ...prev,
          shipping_address: res.shipping_address || addressDraft.trim(),
        }));
      }
      setData((prev) => ({
        ...prev,
        status: res.status,
        order_status: res.order_status,
        responded_at: new Date().toISOString(),
      }));
    } catch (err) {
      setError(err.message || "Could not submit your response.");
    } finally {
      setSubmitting("");
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-lg px-5 py-16 text-center text-sm text-[#68636e]">
        Loading order confirmation...
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <div className="rounded-3xl border border-[#eee8f3] bg-white p-7 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <BrandLogo variant="color" className="h-9 w-auto" />
          <h1 className="mt-4 font-display text-2xl font-extrabold text-ink">
            Order Dispatch Confirmation
          </h1>
          <p className="mt-1 text-xs text-[#68636e]">
            Please confirm or cancel dispatch for your Vibe It order.
          </p>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        {!data ? (
          <div className="mt-6 text-center">
            <Link
              to="/"
              className="inline-flex rounded-xl bg-vibe px-5 py-2.5 text-xs font-extrabold text-white"
            >
              Back to Store
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-[#eee8f3] bg-[#fbf9fd] p-4 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#68636e]">
                  <Package size={14} className="text-vibe" /> Order #
                </span>
                <b className="font-display text-sm text-ink">{data.order_number}</b>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#68636e]">Total Amount</span>
                <b className="text-ink">
                  Rs. {Number(data.total || 0).toLocaleString("en-US")} PKR
                </b>
              </div>
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#68636e] shrink-0">
                  <MapPin size={14} className="text-vibe" /> Address
                </span>
                <span className="text-right text-[#444]">
                  {data.shipping_address}
                  {data.city ? `, ${data.city}` : ""}
                </span>
              </div>
            </div>

            {addressSuccess && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-bold text-emerald-700">
                {addressSuccess}
              </p>
            )}

            {data.status === "expired" ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
                <Package size={28} className="mx-auto text-amber-600" />
                <p className="mt-2 text-sm font-extrabold text-amber-900">
                  Confirmation Link Expired
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  A newer link was sent for order {data.order_number}. Please open the latest WhatsApp message link to confirm, update your address, or cancel.
                </p>
              </div>
            ) : ["shipped", "delivered"].includes(data.order_status) || dispatchedMessage ? (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-center">
                <Package size={28} className="mx-auto text-sky-600" />
                <p className="mt-2 text-sm font-extrabold text-sky-900">
                  {data.order_status === "delivered"
                    ? "Order Already Delivered"
                    : "Order Already Dispatched"}
                </p>
                <p className="mt-1 text-xs text-sky-800">
                  {dispatchedMessage ||
                    (data.order_status === "delivered"
                      ? `Your order ${data.order_number} has already been delivered.`
                      : `Your order ${data.order_number} is already dispatched and on its way to you.`)}
                </p>
              </div>
            ) : showConcernBanner && data.status !== "cancelled" ? (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-center">
                <p className="text-sm font-extrabold text-indigo-950">
                  Do you have some concern with order {data.order_number}?
                </p>
                <p className="mt-1 text-xs text-indigo-800">
                  Select an option below to update your shipping address or cancel your order.
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowConcernBanner(false);
                      setAddressDraft(data.shipping_address || "");
                      setShowAddressForm(true);
                    }}
                    className="rounded-xl bg-vibe px-3 py-2.5 text-xs font-extrabold text-white hover:bg-indigo"
                  >
                    Change Shipping Address
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowConcernBanner(false);
                      setShowCancelPrompt(true);
                    }}
                    className="rounded-xl border border-red-200 bg-white px-3 py-2.5 text-xs font-extrabold text-red-700 hover:bg-red-50"
                  >
                    Cancel My Order
                  </button>
                </div>
              </div>
            ) : showAddressForm && data.status !== "cancelled" ? (
              <div className="space-y-3 rounded-2xl border border-[#e8e1ee] bg-[#fbf9fd] p-4">
                <label className="block text-xs font-extrabold text-ink">
                  Updated delivery address
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={addressDraft}
                  onChange={(e) => setAddressDraft(e.target.value)}
                  placeholder="House/Flat #, Street/Block, Area/Society, Landmark"
                  className="w-full rounded-xl border border-[#e4dce9] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                />
                {addressDraft.trim() && (() => {
                  const check = validateAddressPattern(addressDraft);
                  return (
                    <p className={`text-[10px] font-bold ${check.valid ? "text-emerald-600" : check.level === "error" ? "text-red-600" : "text-amber-600"}`}>
                      {check.valid ? `✓ ${check.styleLabel}` : check.missing.join(" · ")}
                    </p>
                  );
                })()}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={Boolean(submitting) || !addressDraft.trim()}
                    onClick={() => handleRespond("update_address")}
                    className="flex-1 rounded-xl bg-vibe py-2.5 text-xs font-extrabold text-white hover:bg-indigo disabled:opacity-50"
                  >
                    {submitting === "update_address" ? "Saving..." : "Save Address"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddressForm(false)}
                    className="rounded-xl border border-[#e8e1ee] px-4 py-2.5 text-xs font-bold text-[#68636e]"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : showCancelPrompt && data.status !== "cancelled" ? (
              <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="text-center">
                  <p className="text-sm font-extrabold text-amber-950">
                    Do you want to cancel your order?
                  </p>
                  <p className="mt-1 text-xs text-amber-800">
                    Order {data.order_number} has not been dispatched yet. Choose an option below:
                  </p>
                </div>
                <input
                  type="text"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional reason for cancelling"
                  className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-vibe"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={Boolean(submitting)}
                    onClick={() => handleRespond("cancel")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-xs font-extrabold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    <XCircle size={16} />
                    {submitting === "cancel" ? "Cancelling..." : "Cancel Order"}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(submitting)}
                    onClick={() => handleRespond("keep")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
                  >
                    <CheckCircle2 size={16} />
                    {submitting === "keep" ? "Keeping..." : "Keep Order"}
                  </button>
                </div>
              </div>
            ) : data.status === "pending" ? (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-extrabold text-[#555]">
                    Optional note / updated landmark
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Call before delivery or updated landmark"
                    className="w-full rounded-xl border border-[#e4dce9] px-3.5 py-2.5 text-xs outline-none focus:border-vibe"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={Boolean(submitting)}
                    onClick={() => handleRespond("confirm")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 size={16} />
                    {submitting === "confirm" ? "Confirming..." : "Confirm Dispatch"}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(submitting)}
                    onClick={() => handleRespond("cancel")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-extrabold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                  >
                    <XCircle size={16} />
                    {submitting === "cancel" ? "Cancelling..." : "Cancel Order"}
                  </button>
                </div>
                <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#888]">
                  <ShieldCheck size={13} /> Cancelling immediately stops dispatch and alerts our team.
                </p>
              </>
            ) : data.status === "confirmed" ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                  <CheckCircle2 size={28} className="mx-auto text-emerald-600" />
                  <p className="mt-2 text-sm font-extrabold text-emerald-900">
                    Dispatch Confirmed
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    Thank you! Your order {data.order_number} is confirmed for courier dispatch.
                  </p>
                </div>
                {showAddressForm ? (
                  <div className="space-y-2 rounded-2xl border border-[#e8e1ee] bg-[#fbf9fd] p-4">
                    <label className="block text-[11px] font-extrabold text-ink">
                      Updated delivery address
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={addressDraft}
                      onChange={(e) => setAddressDraft(e.target.value)}
                      placeholder="House/Flat #, Street/Block, Area/Society, Landmark"
                      className="w-full rounded-xl border border-[#e4dce9] bg-white px-3 py-2 text-xs outline-none focus:border-vibe"
                    />
                    {addressDraft.trim() && (() => {
                      const check = validateAddressPattern(addressDraft);
                      return (
                        <p className={`text-[10px] font-bold ${check.valid ? "text-emerald-600" : check.level === "error" ? "text-red-600" : "text-amber-600"}`}>
                          {check.valid ? `✓ ${check.styleLabel}` : check.missing.join(" · ")}
                        </p>
                      );
                    })()}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={Boolean(submitting) || !addressDraft.trim()}
                        onClick={() => handleRespond("update_address")}
                        className="flex-1 rounded-xl bg-vibe py-2 text-[11px] font-extrabold text-white hover:bg-indigo disabled:opacity-50"
                      >
                        {submitting === "update_address" ? "Saving..." : "Save Address"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddressForm(false)}
                        className="rounded-xl border border-[#e8e1ee] px-3 py-2 text-[11px] font-bold text-[#68636e]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddressDraft(data.shipping_address || "");
                        setShowAddressForm(true);
                      }}
                      className="w-full rounded-xl border border-[#e8e1ee] py-2.5 text-[11px] font-bold text-[#4e4756] transition hover:border-vibe hover:text-vibe"
                    >
                      Update Address
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelPrompt(true)}
                      className="w-full rounded-xl border border-[#e8e1ee] py-2.5 text-[11px] font-bold text-[#68636e] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      Need to cancel?
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
                <XCircle size={28} className="mx-auto text-red-600" />
                <p className="mt-2 text-sm font-extrabold text-red-900">
                  Order Cancelled
                </p>
                <p className="mt-1 text-xs text-red-700">
                  Dispatch has been cancelled and our admin team has been notified immediately.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
