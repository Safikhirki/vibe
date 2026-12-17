import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { apiFetch, money } from "../api";
import { useStore } from "../context/StoreContext";

export function GatewaySandboxPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useStore();
  const gateway = (params.get("gateway") || "safepay").toUpperCase();
  const orderNumber = params.get("order") || "";
  const sessionId = params.get("session") || "";
  const amount = Number(params.get("amount") || 0);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const confirmSandboxWebhook = async () => {
    setLoading(true);
    try {
      await apiFetch("/api/payments/sandbox/complete", {
        method: "POST",
        body: {
          gateway: gateway.toLowerCase(),
          order_number: orderNumber,
          session_id: sessionId,
        },
      });
      setDone(true);
      notify(`Payment verified via ${gateway} webhook!`, "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <div className="rounded-3xl border border-[#eee8f3] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#fbf9fd] text-vibe">
          {done ? <CheckCircle2 size={28} /> : <ShieldCheck size={28} />}
        </div>
        <p className="mt-4 text-[11px] font-extrabold tracking-[2px] text-vibe">
          {gateway} SANDBOX GATEWAY
        </p>
        <h1 className="mt-2 font-display text-2xl font-extrabold">
          {done ? "Payment Confirmed" : `Pay ${money(amount)}`}
        </h1>
        <p className="mt-2 text-xs text-[#68636e]">
          Order <b className="text-ink">{orderNumber}</b> · Session{" "}
          <span className="font-mono text-[11px]">{sessionId}</span>
        </p>

        {!done ? (
          <div className="mt-6 space-y-3">
            <p className="rounded-xl bg-[#fbf9fd] p-3 text-[11px] text-[#68636e]">
              Development sandbox: clicking below sends an HMAC-SHA256 signed webhook
              to <code>/api/payments/webhook/{gateway.toLowerCase()}</code>.
            </p>
            <button
              disabled={loading}
              onClick={confirmSandboxWebhook}
              className="w-full rounded-xl bg-vibe py-3.5 text-xs font-extrabold text-white transition hover:bg-indigo disabled:opacity-50"
            >
              {loading ? "VERIFYING WEBHOOK..." : `PAY ${money(amount)} VIA ${gateway}`}
            </button>
            <button
              onClick={() => navigate("/account")}
              className="w-full rounded-xl border border-[#e8e1ee] py-3 text-xs font-bold text-[#68636e] hover:border-vibe"
            >
              Cancel & Return to Account
            </button>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to={`/invoice/${orderNumber}`}
              className="rounded-xl bg-ink px-5 py-3 text-xs font-extrabold text-lime"
            >
              VIEW INVOICE
            </Link>
            <Link
              to="/account"
              className="rounded-xl border border-[#e8e1ee] px-5 py-3 text-xs font-extrabold"
            >
              MY ORDERS
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
