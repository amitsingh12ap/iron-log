import Razorpay from "razorpay";
import { createClient } from "@/lib/supabase/server";
import { NextRequest } from "next/server";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

// Map plan keys to Razorpay plan IDs from env
const PLAN_MAP: Record<string, string> = {
  iron_monthly:    process.env.RAZORPAY_PLAN_IRON_MONTHLY!,
  iron_yearly:     process.env.RAZORPAY_PLAN_IRON_YEARLY!,
  trainer_monthly: process.env.RAZORPAY_PLAN_TRAINER_MONTHLY!,
  trainer_yearly:  process.env.RAZORPAY_PLAN_TRAINER_YEARLY!,
};

export async function POST(req: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const body = await req.json() as {
    type: "subscription" | "marketplace";
    planKey?: string;         // for subscriptions: iron_monthly | iron_yearly | trainer_monthly | trainer_yearly
    marketplacePlanId?: string;
    amountPaise?: number;     // for marketplace one-time purchases
  };

  try {
    if (body.type === "subscription") {
      if (!body.planKey || !PLAN_MAP[body.planKey]) {
        return Response.json({ error: "Invalid plan key" }, { status: 400 });
      }

      // Get or create Razorpay customer contact
      const { data: profile } = await supabase
        .from("profiles")
        .select("razorpay_customer_id, email, full_name")
        .eq("id", user.id)
        .single();

      let contactId = profile?.razorpay_customer_id;
      if (!contactId) {
        // Razorpay doesn't have a "customer" object for subscriptions —
        // contact is optional but good practice for reconciliation.
        // For now we just store user email reference.
        contactId = user.id; // use our own UUID as reference
        await supabase
          .from("profiles")
          .update({ razorpay_customer_id: contactId })
          .eq("id", user.id);
      }

      // Create Razorpay subscription
      const subscription = await razorpay.subscriptions.create({
        plan_id: PLAN_MAP[body.planKey],
        total_count: body.planKey.includes("yearly") ? 10 : 120, // years or months
        quantity: 1,
        notify_info: {
          notify_phone: "",
          notify_email: profile?.email || user.email || "",
        },
        notes: {
          user_id: user.id,
          plan_key: body.planKey,
        },
      });

      return Response.json({
        subscriptionId: subscription.id,
        razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      });
    }

    if (body.type === "marketplace") {
      if (!body.amountPaise || !body.marketplacePlanId) {
        return Response.json({ error: "Missing amount or plan ID" }, { status: 400 });
      }

      // Create one-time order
      const order = await razorpay.orders.create({
        amount: body.amountPaise,
        currency: "INR",
        receipt: `mkt_${user.id.slice(0, 8)}_${Date.now()}`,
        notes: {
          user_id: user.id,
          marketplace_plan_id: body.marketplacePlanId,
          type: "marketplace",
        },
      });

      // Pre-create purchase record as pending
      await supabase.from("purchases").insert({
        user_id: user.id,
        marketplace_plan_id: body.marketplacePlanId,
        razorpay_order_id: order.id,
        amount_paise: body.amountPaise,
        status: "pending",
      });

      return Response.json({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      });
    }

    return Response.json({ error: "Invalid payment type" }, { status: 400 });

  } catch (err: any) {
    console.error("Razorpay create error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
