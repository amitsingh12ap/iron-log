import { useState, useCallback } from "react";

const API_URL = process.env.EXPO_PUBLIC_API_URL!;

type PaymentStatus = "idle" | "creating" | "checkout" | "verifying" | "success" | "failed";

interface UsePaymentOptions {
  onSuccess?: (tier?: string) => void;
  onError?: (msg: string) => void;
}

export function usePayment({ onSuccess, onError }: UsePaymentOptions = {}) {
  const [status, setStatus]         = useState<PaymentStatus>("idle");
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [error, setError]           = useState<string | null>(null);

  /** Subscribe to Iron Pro or Trainer Pro */
  const subscribe = useCallback(async (planKey: string) => {
    setStatus("creating");
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/payments/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "subscription", planKey }),
      });
      const { subscriptionId, razorpayKeyId, error: e } = await res.json();
      if (e) throw new Error(e);

      // Build hosted checkout URL (Razorpay Standard Checkout via WebView)
      const params = new URLSearchParams({
        key: razorpayKeyId,
        subscription_id: subscriptionId,
        name: "Iron Log",
        description: planKey.replace("_", " ").toUpperCase(),
        callback_url: `${API_URL}/api/payments/verify`,
        cancel_url: `${API_URL}/payment-cancelled`,
      });
      setCheckoutUrl(`https://api.razorpay.com/v1/checkout/embedded?${params}`);
      setStatus("checkout");
    } catch (err: any) {
      setStatus("failed");
      setError(err.message);
      onError?.(err.message);
    }
  }, [onSuccess, onError]);

  /** One-time marketplace purchase */
  const purchasePlan = useCallback(async (
    marketplacePlanId: string,
    amountPaise: number,
    planName: string
  ) => {
    setStatus("creating");
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/payments/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "marketplace", marketplacePlanId, amountPaise }),
      });
      const { orderId, razorpayKeyId, error: e } = await res.json();
      if (e) throw new Error(e);

      const params = new URLSearchParams({
        key: razorpayKeyId,
        order_id: orderId,
        name: "Iron Log",
        description: planName,
        callback_url: `${API_URL}/api/payments/verify`,
        cancel_url: `${API_URL}/payment-cancelled`,
      });
      setCheckoutUrl(`https://api.razorpay.com/v1/checkout/embedded?${params}`);
      setStatus("checkout");
    } catch (err: any) {
      setStatus("failed");
      setError(err.message);
      onError?.(err.message);
    }
  }, [onSuccess, onError]);

  /** Call from WebView navigation handler when payment completes */
  const handleWebViewNav = useCallback(async (url: string) => {
    if (url.includes("/payment-cancelled")) {
      setStatus("idle");
      setCheckoutUrl(null);
      return;
    }
    if (url.includes("razorpay_payment_id")) {
      setStatus("verifying");
      setCheckoutUrl(null);
      // Parse params from redirect URL
      const params = new URL(url).searchParams;
      const body = {
        type: params.get("subscription_id") ? "subscription" : "marketplace",
        razorpay_payment_id: params.get("razorpay_payment_id"),
        razorpay_subscription_id: params.get("razorpay_subscription_id"),
        razorpay_order_id: params.get("razorpay_order_id"),
        razorpay_signature: params.get("razorpay_signature"),
      };
      try {
        const res = await fetch(`${API_URL}/api/payments/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const { success, tier } = await res.json();
        if (success) { setStatus("success"); onSuccess?.(tier); }
        else throw new Error("Verification failed");
      } catch (err: any) {
        setStatus("failed");
        setError(err.message);
        onError?.(err.message);
      }
    }
  }, [onSuccess, onError]);

  const reset = useCallback(() => { setStatus("idle"); setError(null); setCheckoutUrl(null); }, []);

  return { status, error, checkoutUrl, subscribe, purchasePlan, handleWebViewNav, reset };
}
