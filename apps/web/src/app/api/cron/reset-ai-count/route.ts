import { createServiceClient } from "@/lib/supabase/server";
import { NextRequest } from "next/server";

/**
 * Called on the 1st of each month via Vercel Cron.
 * Resets ai_messages_this_month for all users.
 *
 * Schedule in vercel.json:
 *   { "path": "/api/cron/reset-ai-count", "schedule": "0 0 1 * *" }
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Forbidden", { status: 403 });
  }

  const supabase = createServiceClient();
  const { error } = await supabase.rpc("reset_ai_message_counts");

  if (error) {
    console.error("AI count reset failed:", error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }

  console.log("✅ AI message counts reset for all users");
  return Response.json({ success: true, timestamp: new Date().toISOString() });
}
