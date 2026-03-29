import crypto from "crypto";
import { createClient } from "@/lib/supabase/server";
import { NextRequest } from "next/server";

/**
 * Called from the client after Razorpay checkout completes.
 * Verifies the payment signature and upgrades the user.
 */
export async function POST(req: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const body = await req.json() as {
    type: "subscription" | "marketplace";
    // Subscription fields
    razorpay_subscription_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    planKey?: string;
    // Marketplace fields
    razorpay_order_id?: string;
    marketplace_plan_id?: string;
  };

  try {
    if (body.type === "subscription") {
      const { razorpay_subscription_id, razorpay_payment_id, razorpay_signature, planKey } = body;
      if (!razorpay_subscription_id || !razorpay_payment_id || !razorpay_signature) {
        return Response.json({ error: "Missing signature fields" }, { status: 400 });
      }

      // Verify HMAC signature
      const payload = `${razorpay_payment_id}|${razorpay_subscription_id}`;
      const expected = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update(payload)
        .digest("hex");

      if (expected !== razorpay_signature) {
        return Response.json({ error: "Invalid signature" }, { status: 400 });
      }

      // Determine tier from plan key
      const tier = planKey?.startsWith("trainer") ? "trainer_pro" : "iron_pro";
      const now = new Date();
      const periodEnd = planKey?.includes("yearly")
        ? new Date(now.setFullYear(now.getFullYear() + 1))
        : new Date(now.setMonth(now.getMonth() + 1));

      // Upsert subscription record
      await supabase.from("subscriptions").upsert({
        user_id: user.id,
        razorpay_sub_id: razorpay_subscription_id,
        plan_key: planKey,
        tier,
        status: "active",
        current_period_start: new Date().toISOString(),
        current_period_end: periodEnd.toISOString(),
      }, { onConflict: "razorpay_sub_id" });

      // Upgrade profile
      await supabase
        .from("profiles")
        .update({
          subscription_tier: tier,
          is_trainer: tier === "trainer_pro",
        })
        .eq("id", user.id);

      return Response.json({ success: true, tier });
    }

    if (body.type === "marketplace") {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, marketplace_plan_id } = body;
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return Response.json({ error: "Missing signature fields" }, { status: 400 });
      }

      // Verify HMAC
      const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
      const expected = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update(payload)
        .digest("hex");

      if (expected !== razorpay_signature) {
        return Response.json({ error: "Invalid signature" }, { status: 400 });
      }

      // Update purchase record to captured
      await supabase
        .from("purchases")
        .update({
          razorpay_payment_id,
          status: "captured",
        })
        .eq("razorpay_order_id", razorpay_order_id)
        .eq("user_id", user.id);

      // Increment marketplace plan downloads
      if (marketplace_plan_id) {
        await supabase.rpc("increment_plan_downloads", { plan_id: marketplace_plan_id });
      }

      return Response.json({ success: true });
    }

    return Response.json({ error: "Invalid type" }, { status: 400 });

  } catch (err: any) {
    console.error("Payment verify error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
