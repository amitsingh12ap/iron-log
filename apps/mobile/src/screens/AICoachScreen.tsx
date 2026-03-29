import React, { useState, useRef, useCallback } from "react";
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
  SafeAreaView,
} from "react-native";
import { router } from "expo-router";

const A  = "#C8FF00";
const BG = "#060606";
const S1 = "#0F0F0F";
const S2 = "#171717";
const BR = "#222222";

const API_URL = process.env.EXPO_PUBLIC_API_URL!;
const FREE_LIMIT = 5;

interface Message { role: "user" | "assistant"; content: string; }

interface Props {
  isPro: boolean;
  msgsUsed: number;
  planContext: string;
}

const QUICK = [
  "Improve my bench press",
  "Optimise rest times",
  "Progressive overload plan",
  "Recovery tips",
];

export default function AICoachScreen({ isPro, msgsUsed: initialUsed, planContext }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [msgsUsed, setMsgsUsed] = useState(initialUsed);
  const listRef = useRef<FlatList>(null);
  const abortRef = useRef<AbortController | null>(null);

  const canSend = isPro || msgsUsed < FREE_LIMIT;

  const send = useCallback(async (text: string) => {
    if (!text.trim() || loading || !canSend) return;
    const userMsg: Message = { role: "user", content: text.trim() };
    const newMessages = [...messages, userMsg];
    setMessages([...newMessages, { role: "assistant", content: "" }]);
    setInput("");
    setLoading(true);
    setMsgsUsed(m => m + 1);

    abortRef.current = new AbortController();

    try {
      const res = await fetch(`${API_URL}/api/ai-coach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, planContext }),
        signal: abortRef.current.signal,
      });

      if (res.status === 429) {
        setMessages(newMessages);
        router.push("/(app)/upgrade");
        return;
      }

      // Parse SSE stream
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6);
          if (data === "[DONE]") break;
          try {
            const { text } = JSON.parse(data) as { text: string };
            accumulated += text;
            setMessages(prev => {
              const updated = [...prev];
              updated[updated.length - 1] = { role: "assistant", content: accumulated };
              return updated;
            });
          } catch {}
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "assistant", content: "Connection error. Try again." };
          return updated;
        });
      }
    } finally {
      setLoading(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages, loading, canSend, planContext]);

  const renderItem = ({ item }: { item: Message }) => (
    <View style={[styles.bubble, item.role === "user" ? styles.userBubble : styles.aiBubble]}>
      <Text style={[styles.bubbleText, item.role === "user" ? styles.userBubbleText : styles.aiBubbleText]}>
        {item.content || (loading && item.role === "assistant" ? "▌" : "")}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.back}>
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>AI COACH</Text>
            <Text style={styles.subtitle}>Powered by Claude</Text>
          </View>
          {!isPro && (
            <View style={styles.counter}>
              <Text style={[styles.counterNum, msgsUsed >= FREE_LIMIT && { color:"#FF3D00" }]}>
                {FREE_LIMIT - msgsUsed}
              </Text>
              <Text style={styles.counterLbl}>left</Text>
            </View>
          )}
        </View>

        {/* Limit banner */}
        {!isPro && msgsUsed >= FREE_LIMIT && (
          <TouchableOpacity style={styles.limitBanner} onPress={() => router.push("/(app)/upgrade")}>
            <Text style={styles.limitBannerText}>Monthly limit reached — Upgrade for unlimited AI coaching →</Text>
          </TouchableOpacity>
        )}

        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(_, i) => String(i)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={messages.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>🤖</Text>
              <Text style={styles.emptyTitle}>Your AI Coach</Text>
              <Text style={styles.emptySub}>Ask anything about your training, form, nutrition, or recovery.</Text>
              <View style={styles.quickWrap}>
                {QUICK.map(q => (
                  <TouchableOpacity key={q} style={styles.quickBtn} onPress={() => send(q)}>
                    <Text style={styles.quickText}>{q}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}
        />

        {/* Input */}
        <View style={styles.inputRow}>
          <TextInput
            style={[styles.input, !canSend && { color:"#333" }]}
            placeholder={canSend ? "Ask your coach..." : "Upgrade to continue"}
            placeholderTextColor="#333"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => send(input)}
            multiline
            editable={canSend && !loading}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!canSend || loading) && { backgroundColor:"#1a1a1a" }]}
            onPress={() => send(input)}
            disabled={!canSend || loading}
          >
            {loading
              ? <ActivityIndicator color={A} size="small" />
              : <Text style={[styles.sendIcon, (!canSend || loading) && { color:"#333" }]}>→</Text>
            }
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:           { flex:1, backgroundColor:BG },
  header:         { flexDirection:"row", alignItems:"center", padding:16, borderBottomWidth:1, borderColor:BR, gap:12 },
  back:           { padding:4 },
  backText:       { color:"#666", fontSize:22, fontWeight:"700" },
  title:          { fontSize:18, fontWeight:"900", color:"#fff", letterSpacing:1 },
  subtitle:       { fontSize:11, color:"#333", letterSpacing:.3 },
  counter:        { marginLeft:"auto", alignItems:"center" },
  counterNum:     { fontSize:22, fontWeight:"900", color:A, lineHeight:26 },
  counterLbl:     { fontSize:9, letterSpacing:1.5, color:"#333", fontWeight:"700" },
  limitBanner:    { backgroundColor:"#1a0a00", padding:12, borderBottomWidth:1, borderColor:"#FF3D00" },
  limitBannerText:{ color:"#FF3D00", fontSize:12, textAlign:"center", fontWeight:"700" },
  list:           { padding:16, paddingBottom:8 },
  bubble:         { maxWidth:"88%", marginBottom:12, padding:14, borderRadius:14 },
  userBubble:     { alignSelf:"flex-end", backgroundColor:A, borderBottomRightRadius:3 },
  aiBubble:       { alignSelf:"flex-start", backgroundColor:S2, borderWidth:1, borderColor:BR, borderBottomLeftRadius:3 },
  bubbleText:     { fontSize:14, lineHeight:22 },
  userBubbleText: { color:"#000", fontWeight:"600" },
  aiBubbleText:   { color:"#ccc" },
  empty:          { alignItems:"center", paddingVertical:40, paddingHorizontal:16 },
  emptyEmoji:     { fontSize:44, marginBottom:14 },
  emptyTitle:     { fontSize:24, fontWeight:"900", color:"#fff", marginBottom:6 },
  emptySub:       { fontSize:14, color:"#555", textAlign:"center", lineHeight:20, marginBottom:24 },
  quickWrap:      { flexDirection:"row", flexWrap:"wrap", gap:8, justifyContent:"center" },
  quickBtn:       { backgroundColor:S2, borderWidth:1, borderColor:BR, borderRadius:20, paddingHorizontal:14, paddingVertical:8 },
  quickText:      { fontSize:12, color:"#777", fontWeight:"600" },
  inputRow:       { flexDirection:"row", alignItems:"flex-end", padding:12, borderTopWidth:1, borderColor:BR, gap:10 },
  input:          { flex:1, backgroundColor:S2, borderWidth:1, borderColor:BR, borderRadius:24, paddingHorizontal:16, paddingVertical:10, color:"#fff", fontSize:14, maxHeight:100 },
  sendBtn:        { width:44, height:44, borderRadius:22, backgroundColor:A, alignItems:"center", justifyContent:"center", flexShrink:0 },
  sendIcon:       { fontSize:20, fontWeight:"900", color:"#000" },
});
