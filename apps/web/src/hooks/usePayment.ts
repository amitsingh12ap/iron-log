"use client";

import { useState, useCallback } from "react";

type PaymentStatus = "idle" | "creating" | "checkout" | "verifying" | "success" | "failed";

interface UsePaymentOptions {
  onSuccess?: (tier?: string) => void;
  onError?: (err: string) => void;
}

export function usePayment({ onSuccess, onError }: UsePaymentOptions = {}) {
  const [status, setStatus] = useState<PaymentStatus>("idle");
  const [error, setError]   = useState<string | null>(null);

  /** Subscribe to Iron Pro or Trainer Pro */
  const subscribe = useCallback(async (planKey: string) => {
    setStatus("creating");
    setError(null);

    try {
      // 1. Create Razorpay subscription on server
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "subscription", planKey }),
      });
      const { subscriptionId, razorpayKeyId, error: serverErr } = await res.json();
      if (serverErr) throw new Error(serverErr);

      // 2. Open Razorpay checkout
      setStatus("checkout");
      await openRazorpayCheckout({
        key: razorpayKeyId,
        subscription_id: subscriptionId,
        name: "Iron Log",
        description: planKey.replace("_", " ").toUpperCase(),
        image: "/logo.png",
        handler: async (response: RazorpayResponse) => {
          setStatus("verifying");
          // 3. Verify on server
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "subscription", planKey, ...response }),
          });
          const { success, tier, error: verifyErr } = await verifyRes.json();
          if (!success || verifyErr) throw new Error(verifyErr || "Verification failed");
          setStatus("success");
          onSuccess?.(tier);
        },
        modal: {
          ondismiss: () => setStatus("idle"),
        },
      });

    } catch (err: any) {
      const msg = err.message || "Payment failed";
      setStatus("failed");
      setError(msg);
      onError?.(msg);
    }
  }, [onSuccess, onError]);

  /** One-time purchase for marketplace plan */
  const purchasePlan = useCallback(async (marketplacePlanId: string, amountPaise: number, planName: string) => {
    setStatus("creating");
    setError(null);

    try {
      // 1. Create order
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "marketplace", marketplacePlanId, amountPaise }),
      });
      const { orderId, amount, currency, razorpayKeyId, error: serverErr } = await res.json();
      if (serverErr) throw new Error(serverErr);

      // 2. Checkout
      setStatus("checkout");
      await openRazorpayCheckout({
        key: razorpayKeyId,
        order_id: orderId,
        amount,
        currency,
        name: "Iron Log",
        description: planName,
        image: "/logo.png",
        handler: async (response: RazorpayResponse) => {
          setStatus("verifying");
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "marketplace", marketplace_plan_id: marketplacePlanId, ...response }),
          });
          const { success, error: verifyErr } = await verifyRes.json();
          if (!success || verifyErr) throw new Error(verifyErr || "Verification failed");
          setStatus("success");
          onSuccess?.();
        },
        modal: {
          ondismiss: () => setStatus("idle"),
        },
      });

    } catch (err: any) {
      const msg = err.message || "Purchase failed";
      setStatus("failed");
      setError(msg);
      onError?.(msg);
    }
  }, [onSuccess, onError]);

  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
  }, []);

  return { status, error, subscribe, purchasePlan, reset };
}

// ── RAZORPAY CHECKOUT HELPER ───────────────────────────────────────
interface RazorpayOptions {
  key: string;
  subscription_id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  name: string;
  description: string;
  image?: string;
  handler: (response: RazorpayResponse) => Promise<void>;
  modal?: { ondismiss?: () => void };
}

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_subscription_id?: string;
  razorpay_order_id?: string;
  razorpay_signature: string;
}

function openRazorpayCheckout(options: RazorpayOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    // Dynamically load Razorpay script if not already loaded
    const loadScript = () => new Promise<void>((res) => {
      if ((window as any).Razorpay) { res(); return; }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => res();
      document.head.appendChild(script);
    });

    loadScript().then(() => {
      const rzp = new (window as any).Razorpay({
        ...options,
        handler: async (response: RazorpayResponse) => {
          try { await options.handler(response); resolve(); }
          catch (err) { reject(err); }
        },
      });
      rzp.on("payment.failed", (response: any) => {
        reject(new Error(response.error?.description || "Payment failed"));
      });
      rzp.open();
    });
  });
}
