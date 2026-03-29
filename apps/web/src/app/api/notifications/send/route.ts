import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest } from "next/server";

/** Register a push token for the current user */
export async function POST(req: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { token, platform } = await req.json() as {
    token: string;
    platform: "ios" | "android" | "web";
  };

  if (!token || !platform) {
    return Response.json({ error: "token and platform required" }, { status: 400 });
  }

  await supabase.from("push_tokens").upsert(
    { user_id: user.id, token, platform },
    { onConflict: "user_id,token" }
  );

  return Response.json({ registered: true });
}

/** Send a notification to a specific user (service-role, internal use) */
export async function PUT(req: NextRequest) {
  // Only callable from trusted internal services
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Forbidden", { status: 403 });
  }

  const { userId, title, body, type, data } = await req.json();
  const supabase = createServiceClient();

  // Store in notifications table
  await supabase.from("notifications").insert({ user_id: userId, title, body, type, data });

  // Get tokens and push
  const { data: tokens } = await supabase
    .from("push_tokens")
    .select("token")
    .eq("user_id", userId);

  if (!tokens?.length) return Response.json({ sent: 0 });

  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      tokens.map(({ token }) => ({
        to: token, title, body,
        data: { type, ...data },
        sound: "default",
        badge: 1,
      }))
    ),
  });

  const result = await response.json();
  return Response.json({ sent: tokens.length, result });
}
