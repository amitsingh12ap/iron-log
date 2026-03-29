import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from "react-native";
import { router } from "expo-router";
import { supabase } from "../lib/supabase";

const A    = "#C8FF00";
const BG   = "#060606";
const S2   = "#171717";
const BR   = "#222222";

export default function AuthScreen() {
  const [mode, setMode]       = useState<"login" | "signup">("login");
  const [email, setEmail]     = useState("");
  const [password, setPassword] = useState("");
  const [name, setName]       = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuth = async () => {
    if (!email || !password) { Alert.alert("Error", "Email and password required"); return; }
    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        if (!name.trim()) { Alert.alert("Error", "Full name required"); return; }
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: name } },
        });
        if (error) throw error;
        Alert.alert("Check your email", "We sent a confirmation link.");
        return;
      }
      router.replace("/(app)/dashboard");
    } catch (err: any) {
      Alert.alert("Auth error", err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google" });
    if (error) Alert.alert("Error", error.message);
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Logo */}
        <View style={styles.logoRow}>
          <Text style={styles.logoIcon}>⚡</Text>
          <Text style={styles.logoText}>IRON LOG</Text>
        </View>

        <Text style={styles.heading}>{mode === "login" ? "Welcome back." : "Join Iron Log."}</Text>
        <Text style={styles.sub}>AI-powered training. Free forever.</Text>

        {/* Tab */}
        <View style={styles.tabRow}>
          {(["login", "signup"] as const).map(m => (
            <TouchableOpacity key={m} style={[styles.tab, mode === m && styles.tabActive]} onPress={() => setMode(m)}>
              <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>{m === "login" ? "LOG IN" : "SIGN UP"}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Fields */}
        {mode === "signup" && (
          <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor="#333"
            value={name} onChangeText={setName} autoCapitalize="words" />
        )}
        <TextInput style={styles.input} placeholder="Email" placeholderTextColor="#333"
          value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <TextInput style={styles.input} placeholder="Password" placeholderTextColor="#333"
          value={password} onChangeText={setPassword} secureTextEntry />

        {/* Submit */}
        <TouchableOpacity style={styles.btn} onPress={handleAuth} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#000" />
            : <Text style={styles.btnText}>{mode === "login" ? "LOG IN →" : "CREATE ACCOUNT →"}</Text>
          }
        </TouchableOpacity>

        {/* Divider */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or continue with</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Google */}
        <TouchableOpacity style={styles.googleBtn} onPress={handleGoogle}>
          <Text style={styles.googleText}>G  Continue with Google</Text>
        </TouchableOpacity>

        <Text style={styles.legal}>
          By continuing you agree to our Terms of Service and Privacy Policy.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:        { flex: 1, backgroundColor: BG },
  scroll:      { padding: 24, paddingTop: 60, paddingBottom: 40 },
  logoRow:     { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 40 },
  logoIcon:    { fontSize: 22 },
  logoText:    { fontFamily: "System", fontWeight: "900", fontSize: 16, letterSpacing: 4, color: "#fff" },
  heading:     { fontSize: 36, fontWeight: "900", color: "#fff", lineHeight: 40, marginBottom: 6 },
  sub:         { fontSize: 14, color: "#444", marginBottom: 32 },
  tabRow:      { flexDirection: "row", backgroundColor: S2, borderRadius: 10, padding: 4, marginBottom: 24 },
  tab:         { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 7 },
  tabActive:   { backgroundColor: "#0F0F0F", borderWidth: 1, borderColor: BR },
  tabText:     { fontSize: 13, fontWeight: "700", letterSpacing: 1.5, color: "#555" },
  tabTextActive: { color: "#fff" },
  input:       { backgroundColor: S2, borderWidth: 1, borderColor: BR, borderRadius: 10, padding: 14, color: "#fff", fontSize: 15, marginBottom: 12, fontFamily: "System" },
  btn:         { backgroundColor: A, borderRadius: 10, padding: 16, alignItems: "center", marginTop: 4, marginBottom: 20 },
  btnText:     { fontSize: 16, fontWeight: "900", letterSpacing: 2.5, color: "#000" },
  dividerRow:  { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: BR },
  dividerText: { fontSize: 12, color: "#333", letterSpacing: 0.5 },
  googleBtn:   { borderWidth: 1, borderColor: BR, borderRadius: 10, padding: 14, alignItems: "center", marginBottom: 24 },
  googleText:  { fontSize: 15, fontWeight: "600", color: "#888", letterSpacing: 0.5 },
  legal:       { fontSize: 11, color: "#222", textAlign: "center", lineHeight: 16 },
});
