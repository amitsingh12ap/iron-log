"use client";

import { useState, useCallback, useRef } from "react";

export interface Message {
  role: "user" | "assistant";
  content: string;
}

interface UseAICoachOptions {
  planContext?: string;
  onLimitReached?: () => void;
}

export function useAICoach({ planContext = "", onLimitReached }: UseAICoachOptions = {}) {
  const [messages, setMessages]     = useState<Message[]>([]);
  const [isLoading, setIsLoading]   = useState(false);
  const [msgsUsed, setMsgsUsed]     = useState(0);
  const [msgsLimit, setMsgsLimit]   = useState<number | "unlimited">(5);
  const [error, setError]           = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (userText: string) => {
    if (!userText.trim() || isLoading) return;

    const userMessage: Message = { role: "user", content: userText };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setIsLoading(true);
    setError(null);

    // Optimistically add empty assistant message
    const assistantMsg: Message = { role: "assistant", content: "" };
    setMessages([...newMessages, assistantMsg]);

    abortRef.current = new AbortController();

    try {
      const res = await fetch("/api/ai-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, planContext }),
        signal: abortRef.current.signal,
      });

      if (res.status === 429) {
        setMessages(newMessages); // remove empty assistant msg
        onLimitReached?.();
        setError("Monthly message limit reached. Upgrade to Pro for unlimited coaching.");
        return;
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // Parse Server-Sent Events
      const used  = parseInt(res.headers.get("X-Messages-Used")  || "0");
      const limit = res.headers.get("X-Messages-Limit");
      setMsgsUsed(used);
      setMsgsLimit(limit === "unlimited" ? "unlimited" : parseInt(limit || "5"));

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6);
          if (data === "[DONE]") break;

          try {
            const parsed = JSON.parse(data) as { text: string };
            accumulated += parsed.text;

            // Update the last message (assistant) in-place
            setMessages(prev => {
              const updated = [...prev];
              updated[updated.length - 1] = { role: "assistant", content: accumulated };
              return updated;
            });
          } catch {}
        }
      }

    } catch (err: any) {
      if (err.name === "AbortError") return;
      console.error("AI Coach error:", err);
      setMessages(newMessages); // remove empty assistant msg
      setError("Connection error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [messages, isLoading, planContext, onLimitReached]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsLoading(false);
  }, []);

  const clearHistory = useCallback(() => {
    setMessages([]);
    setError(null);
  }, []);

  return {
    messages,
    isLoading,
    msgsUsed,
    msgsLimit,
    error,
    sendMessage,
    stopStreaming,
    clearHistory,
  };
}
