import crypto from "crypto";
import { createServiceClient } from "@/lib/supabase/server";
import { NextRequest } from "next/server";

/**
 * Razorpay sends webhooks for:
 *   payment.captured           → marketplace purchase confirmed
 *   subscription.activated     → new subscription live
 *   subscription.charged       → recurring charge succeeded
 *   subscription.cancelled     → user cancelled
 *   subscription.completed     → all billing cycles done
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  // Verify webhook signature
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(rawBody)
    .digest("hex");

  if (expected !== signature) {
    console.warn("Razorpay webhook: invalid signature");
    return new Response("Invalid signature", { status: 400 });
  }

  const event = JSON.parse(rawBody) as {
    event: string;
    payload: {
      subscription?: { entity: RazorpaySubscription };
      payment?: { entity: RazorpayPayment };
    };
  };

  const supabase = createServiceClient();

  try {
    switch (event.event) {
      case "subscription.activated":
      case "subscription.charged": {
        const sub = event.payload.subscription!.entity;
        await handleSubscriptionUpdate(supabase, sub, "active");
        break;
      }

      case "subscription.cancelled":
      case "subscription.completed": {
        const sub = event.payload.subscription!.entity;
        await handleSubscriptionUpdate(supabase, sub, "cancelled");
        break;
      }

      case "payment.captured": {
        const payment = event.payload.payment!.entity;
        await handlePaymentCaptured(supabase, payment);
        break;
      }

      default:
        console.log(`Unhandled Razorpay event: ${event.event}`);
    }

    return Response.json({ received: true });
  } catch (err: any) {
    console.error("Webhook processing error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}

// ── HELPERS ───────────────────────────────────────────────────────

async function handleSubscriptionUpdate(
  supabase: ReturnType<typeof createServiceClient>,
  sub: RazorpaySubscription,
  newStatus: "active" | "cancelled"
) {
  const userId = sub.notes?.user_id as string;
  const planKey = sub.notes?.plan_key as string;
  if (!userId) { console.warn("No user_id in subscription notes"); return; }

  const tier = planKey?.startsWith("trainer") ? "trainer_pro" : "iron_pro";
  const isActive = newStatus === "active";

  await supabase.from("subscriptions").upsert({
    user_id: userId,
    razorpay_sub_id: sub.id,
    plan_key: planKey,
    tier,
    status: newStatus,
    current_period_start: sub.current_start ? new Date(sub.current_start * 1000).toISOString() : null,
    current_period_end:   sub.current_end   ? new Date(sub.current_end   * 1000).toISOString() : null,
  }, { onConflict: "razorpay_sub_id" });

  await supabase
    .from("profiles")
    .update({
      subscription_tier: isActive ? tier : "free",
      is_trainer: isActive && tier === "trainer_pro",
    })
    .eq("id", userId);

  // Send push notification
  if (!isActive) {
    await sendPushToUser(supabase, userId, {
      title: "Subscription Cancelled",
      body: "Your Iron Pro subscription has ended. Upgrade again anytime.",
      type: "payment",
    });
  }
}

async function handlePaymentCaptured(
  supabase: ReturnType<typeof createServiceClient>,
  payment: RazorpayPayment
) {
  const userId = payment.notes?.user_id as string;
  if (!userId) return;

  // Check if this is a marketplace purchase (has order_id)
  if (payment.order_id && payment.notes?.type === "marketplace") {
    await supabase
      .from("purchases")
      .update({ razorpay_payment_id: payment.id, status: "captured" })
      .eq("razorpay_order_id", payment.order_id);

    await sendPushToUser(supabase, userId, {
      title: "Purchase Complete! 🎉",
      body: "Your training plan has been unlocked and added to your library.",
      type: "payment",
    });
  }
}

async function sendPushToUser(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  notification: { title: string; body: string; type: string }
) {
  // Store notification in DB
  await supabase.from("notifications").insert({ user_id: userId, ...notification, read: false });

  // Get push tokens and send via Expo Push API
  const { data: tokens } = await supabase
    .from("push_tokens")
    .select("token")
    .eq("user_id", userId);

  if (!tokens?.length) return;

  // Send via Expo Push API (works for both iOS and Android)
  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      tokens.map(({ token }) => ({
        to: token,
        title: notification.title,
        body: notification.body,
        data: { type: notification.type },
        sound: "default",
      }))
    ),
  });
}

// ── TYPES ─────────────────────────────────────────────────────────
interface RazorpaySubscription {
  id: string;
  status: string;
  plan_id: string;
  current_start?: number;
  current_end?: number;
  notes?: Record<string, unknown>;
}

interface RazorpayPayment {
  id: string;
  order_id?: string;
  amount: number;
  currency: string;
  status: string;
  notes?: Record<string, unknown>;
}
