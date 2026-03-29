import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { NextRequest } from "next/server";

export const runtime = "edge";

const FREE_LIMIT = 5;

export async function POST(req: NextRequest) {
  const supabase = createClient();

  // Auth check
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Fetch profile for tier + message count
  const { data: profile } = await supabase
    .from("profiles")
    .select("subscription_tier, ai_messages_this_month")
    .eq("id", user.id)
    .single();

  if (!profile) return new Response("Profile not found", { status: 404 });

  // Enforce free tier limit
  const isFree = profile.subscription_tier === "free";
  const msgCount = profile.ai_messages_this_month ?? 0;

  if (isFree && msgCount >= FREE_LIMIT) {
    return new Response(
      JSON.stringify({ error: "limit_reached", limit: FREE_LIMIT, used: msgCount }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  const { messages, planContext } = await req.json() as {
    messages: Array<{ role: "user" | "assistant"; content: string }>;
    planContext: string;
  };

  // Increment message count before streaming (atomic)
  await supabase
    .from("profiles")
    .update({ ai_messages_this_month: msgCount + 1 })
    .eq("id", user.id);

  // Stream from Claude
  const client = new Anthropic();
  const stream = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    stream: true,
    system: `You are an expert strength & conditioning coach for Iron Log, an AI-powered fitness app.
The user's current training context:
${planContext || "No plan context provided."}

Guidelines:
- Be concise, direct, and motivating
- Reference specifics from their plan when relevant
- Give actionable advice, not generic platitudes
- Keep responses under 200 words unless detail is explicitly requested`,
    messages,
  });

  // Return as Server-Sent Events stream
  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      for await (const chunk of stream) {
        if (
          chunk.type === "content_block_delta" &&
          chunk.delta.type === "text_delta"
        ) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`));
        }
      }
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Messages-Used": String(msgCount + 1),
      "X-Messages-Limit": String(isFree ? FREE_LIMIT : "unlimited"),
    },
  });
}
