import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, XCircle, Package, MapPin, ShieldCheck } from "lucide-react";
import { apiFetch } from "../api";
import { BrandLogo } from "../components/BrandLogo";

export function OrderConfirmPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [note, setNote] = useState("");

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
    setSubmitting(decision);
    setError("");
    try {
      const res = await apiFetch(`/api/confirmations/${encodeURIComponent(token || "")}/respond`, {
        method: "POST",
        body: { decision, note: note.trim() },
      });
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

            {data.status === "pending" ? (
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
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <CheckCircle2 size={28} className="mx-auto text-emerald-600" />
                <p className="mt-2 text-sm font-extrabold text-emerald-900">
                  Dispatch Confirmed
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Thank you! Your order {data.order_number} is confirmed for courier dispatch.
                </p>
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
