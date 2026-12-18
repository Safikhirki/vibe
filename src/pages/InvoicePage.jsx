import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { apiFetch, money, PAYMENT_LABELS } from "../api";

export function InvoicePage() {
  const { orderNumber } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [contactInput, setContactInput] = useState(
    location.state?.contact ||
      searchParams.get("email") ||
      searchParams.get("phone") ||
      ""
  );

  const loadInvoice = async (contact = contactInput) => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (contact) {
        if (contact.includes("@")) qs.set("email", contact.trim());
        else qs.set("phone", contact.trim());
      }
      const query = qs.toString() ? `?${qs.toString()}` : "";
      const data = await apiFetch(
        `/api/orders/${encodeURIComponent(orderNumber)}/invoice${query}`
      );
      setInvoice(data.invoice);
    } catch (err) {
      setError(err.message || "Could not load invoice.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoice();
  }, [orderNumber]);

  useEffect(() => {
    if (invoice?.order_number) {
      document.title = `Invoice ${invoice.order_number} — Vibe It`;
    }
  }, [invoice?.order_number]);

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-14 text-center text-sm text-[#68636e]">
        Loading invoice...
      </main>
    );
  }

  if (error || !invoice) {
    return (
      <main className="mx-auto max-w-lg px-5 py-14">
        <div className="rounded-2xl border border-[#eee8f3] bg-white p-6 text-center">
          <h1 className="font-display text-2xl font-bold">Invoice Verification</h1>
          <p className="mt-2 text-xs text-[#68636e]">
            {error || "Enter the email or phone used at checkout to view this invoice."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadInvoice(contactInput);
            }}
            className="mt-4 flex gap-2"
          >
            <input
              required
              value={contactInput}
              onChange={(e) => setContactInput(e.target.value)}
              placeholder="Checkout email or phone"
              className="flex-1 rounded-lg border border-[#e8e1ee] px-3 py-2 text-sm outline-none focus:border-vibe"
            />
            <button className="rounded-lg bg-vibe px-4 py-2 text-xs font-extrabold text-white">
              VIEW
            </button>
          </form>
        </div>
      </main>
    );
  }

  const shipFrom = invoice.ship_from || {
    name: "Vibe It Retail",
    address: "Gulberg III, Main Boulevard",
    city: "Lahore, Pakistan",
    phone: "+92 300 8423000",
    email: invoice.store_email || "hello@vibeit.pk",
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/account"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#68636e] hover:text-ink"
        >
          Back to Account
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-xs font-extrabold text-lime transition hover:bg-vibe hover:text-white"
        >
          <Printer size={15} /> PRINT / SAVE PDF
        </button>
      </div>

      <div className="rounded-2xl border border-[#e8e1ee] bg-white p-8 shadow-sm print:border-none print:p-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eee8f3] pb-6">
          <div>
            <img src="/brand/logo-color.png" alt="Vibe It" className="h-9 w-auto object-contain" />
            <p className="mt-1 text-xs text-[#68636e]">Vibe It Retail · hello@vibeit.pk</p>
          </div>
          <div className="text-right text-xs">
            <p className="text-[11px] font-extrabold tracking-widest text-[#888]">
              TAX / ORDER INVOICE
            </p>
            <p className="mt-1 font-display text-lg font-extrabold text-ink">
              {invoice.order_number}
            </p>
            <p className="text-[#68636e]">Date: {invoice.created_at}</p>
            <p className="mt-1 uppercase font-bold text-vibe">
              Status: {invoice.status}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 border-b border-[#eee8f3] pb-6 text-xs sm:grid-cols-2">
          <div>
            <p className="font-extrabold uppercase tracking-wider text-[#888]">
              Billed & Shipped To
            </p>
            <p className="mt-2 font-bold text-sm text-ink">
              {invoice.first_name} {invoice.last_name}
            </p>
            <p className="mt-1 text-[#68636e]">{invoice.street_address}</p>
            <p className="text-[#68636e]">
              {invoice.city} {invoice.postal_code}
            </p>
            <p className="mt-1 text-[#68636e]">{invoice.phone}</p>
            <p className="text-[#68636e]">{invoice.email}</p>
          </div>
          <div className="sm:text-right">
            <p className="font-extrabold uppercase tracking-wider text-[#888]">
              Payment & Fulfillment
            </p>
            <p className="mt-2 font-bold text-ink">
              {PAYMENT_LABELS[invoice.payment_method] || invoice.payment_method}
            </p>
            <p className="mt-1 text-[#68636e]">
              Payment Status:{" "}
              <b className="uppercase text-ink">{invoice.payment_status}</b>
            </p>
            {invoice.payment_reference && (
              <p className="text-[#68636e]">Ref: {invoice.payment_reference}</p>
            )}
            {invoice.courier_name && (
              <p className="mt-2 text-[#68636e]">
                Courier: <b className="text-ink">{invoice.courier_name}</b>
              </p>
            )}
            {invoice.tracking_number && (
              <p className="text-[#68636e]">
                Tracking #: <b className="text-ink">{invoice.tracking_number}</b>
              </p>
            )}

            <div className="mt-4 border-t border-[#f0eaf6] pt-3">
              <p className="font-extrabold uppercase tracking-wider text-[#888]">
                Ship From / Returns
              </p>
              <p className="mt-1.5 font-bold text-ink">{shipFrom.name}</p>
              <p className="text-[#68636e]">{shipFrom.address}</p>
              <p className="text-[#68636e]">{shipFrom.city}</p>
              <p className="mt-0.5 text-[#68636e]">{shipFrom.phone}</p>
              <p className="text-[#68636e]">{shipFrom.email}</p>
            </div>
          </div>
        </div>

        <table className="mt-6 w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#eee8f3] text-[11px] uppercase tracking-wider text-[#888]">
              <th className="py-2">Item</th>
              <th className="py-2 text-right">Unit Price</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((it) => (
              <tr key={it.id} className="border-b border-[#f5f1f8]">
                <td className="py-3 font-semibold text-ink">
                  {it.product_name}
                  {it.product_sku && (
                    <span className="ml-2 text-[10px] text-[#888]">
                      ({it.product_sku})
                    </span>
                  )}
                </td>
                <td className="py-3 text-right">{money(it.unit_price)}</td>
                <td className="py-3 text-right">{it.qty}</td>
                <td className="py-3 text-right font-bold">{money(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 ml-auto max-w-xs space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#68636e]">Subtotal</span>
            <b>{money(invoice.subtotal)}</b>
          </div>
          {invoice.discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount ({invoice.promo_code})</span>
              <b>- {money(invoice.discount)}</b>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#68636e]">Delivery Fee</span>
            <b>{invoice.delivery_fee === 0 ? "FREE" : money(invoice.delivery_fee)}</b>
          </div>
          <div className="flex justify-between border-t border-[#eee8f3] pt-3 text-base font-extrabold text-ink">
            <span>Total Paid / Due</span>
            <span>{money(invoice.total)}</span>
          </div>
        </div>

        <p className="mt-10 border-t border-[#eee8f3] pt-4 text-center text-[11px] text-[#888]">
          Thank you for shopping with Vibe It — computer-generated invoice.
        </p>
      </div>
    </main>
  );
}
