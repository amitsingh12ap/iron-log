import React, { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, SafeAreaView,
} from "react-native";
import { router } from "expo-router";
import { supabase } from "../lib/supabase";
import { registerForPushNotifications } from "../lib/notifications";

const A    = "#C8FF00";
const GOLD = "#FFB800";
const BG   = "#060606";
const S1   = "#0F0F0F";
const S2   = "#171717";
const BR   = "#222222";

interface Profile {
  full_name: string;
  subscription_tier: "free" | "iron_pro" | "trainer_pro";
  streak_days: number;
  ai_messages_this_month: number;
}

interface Session {
  id: string;
  completed_at: string;
  duration_minutes: number;
  total_volume_kg: number;
}

export default function DashboardScreen() {
  const [profile,   setProfile]   = useState<Profile | null>(null);
  const [sessions,  setSessions]  = useState<Session[]>([]);
  const [refreshing,setRefreshing]= useState(false);

  const load = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace("/(auth)/login"); return; }

    const [{ data: p }, { data: s }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("workout_sessions")
        .select("id,completed_at,duration_minutes,total_volume_kg")
        .eq("user_id", user.id)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: false })
        .limit(10),
    ]);
    if (p) setProfile(p as Profile);
    if (s) setSessions(s as Session[]);
  };

  useEffect(() => {
    load();
    registerForPushNotifications().catch(console.warn);
  }, []);

  const isPro  = profile?.subscription_tier !== "free";
  const totalVol = sessions.reduce((s, w) => s + (w.total_volume_kg || 0), 0);

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-IN", { day:"numeric", month:"short" });

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={A} />}
      >
        {/* Header */}
        <View style={styles.topRow}>
          <View>
            <Text style={styles.greeting}>IRON LOG</Text>
            <Text style={styles.name}>{profile?.full_name?.split(" ")[0] || "Athlete"} 👋</Text>
          </View>
          {isPro
            ? <View style={styles.proBadge}><Text style={styles.proBadgeText}>PRO</Text></View>
            : <TouchableOpacity onPress={() => router.push("/(app)/upgrade")} style={styles.upgradeBtn}>
                <Text style={styles.upgradeBtnText}>UPGRADE →</Text>
              </TouchableOpacity>
          }
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          {[
            { l:"SESSIONS",  v:sessions.length },
            { l:"VOLUME",    v:`${(totalVol/1000).toFixed(1)}t` },
            { l:"STREAK",    v:`${profile?.streak_days || 0}🔥` },
          ].map(s => (
            <View key={s.l} style={styles.statCard}>
              <Text style={styles.statVal}>{s.v}</Text>
              <Text style={styles.statLbl}>{s.l}</Text>
            </View>
          ))}
        </View>

        {/* AI Coach CTA */}
        <TouchableOpacity
          style={styles.aiCard}
          onPress={() => router.push("/(app)/ai-coach")}
          activeOpacity={0.85}
        >
          <View>
            <Text style={styles.aiLbl}>AI COACH</Text>
            {!isPro && (
              <Text style={styles.aiLimit}>
                {5 - (profile?.ai_messages_this_month || 0)} free messages left
              </Text>
            )}
            <Text style={styles.aiCta}>Ask your coach anything →</Text>
          </View>
          <Text style={styles.aiEmoji}>🤖</Text>
        </TouchableOpacity>

        {/* Quick actions */}
        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => router.push("/(app)/plans")}>
            <Text style={styles.actionIcon}>📋</Text>
            <Text style={styles.actionText}>My Plans</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => router.push("/(app)/explore")}>
            <Text style={styles.actionIcon}>🛒</Text>
            <Text style={styles.actionText}>Explore</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => router.push("/(app)/progress")}>
            <Text style={styles.actionIcon}>📈</Text>
            <Text style={styles.actionText}>Progress</Text>
          </TouchableOpacity>
          {profile?.subscription_tier === "trainer_pro" && (
            <TouchableOpacity style={styles.actionBtn} onPress={() => router.push("/(app)/trainer")}>
              <Text style={styles.actionIcon}>🏆</Text>
              <Text style={styles.actionText}>Clients</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Start workout */}
        <TouchableOpacity
          style={styles.startBtn}
          onPress={() => router.push("/(app)/workout")}
          activeOpacity={0.85}
        >
          <Text style={styles.startBtnText}>START WORKOUT ⚡</Text>
        </TouchableOpacity>

        {/* Recent sessions */}
        {sessions.length > 0 && (
          <View>
            <Text style={styles.sectionTitle}>RECENT WORKOUTS</Text>
            {sessions.slice(0, 5).map(s => (
              <View key={s.id} style={styles.sessionCard}>
                <View>
                  <Text style={styles.sessionDate}>{fmtDate(s.completed_at)}</Text>
                  <Text style={styles.sessionMeta}>
                    {s.duration_minutes}min · {(s.total_volume_kg / 1000).toFixed(1)}t
                  </Text>
                </View>
                <Text style={styles.sessionVol}>{s.duration_minutes}m</Text>
              </View>
            ))}
          </View>
        )}

        {/* Pro upsell if free */}
        {!isPro && (
          <TouchableOpacity
            style={styles.upsellCard}
            onPress={() => router.push("/(app)/upgrade")}
            activeOpacity={0.85}
          >
            <Text style={styles.upsellTop}>IRON PRO · from ₹499/month</Text>
            <Text style={styles.upsellTitle}>Unlock everything →</Text>
            <Text style={styles.upsellSub}>Unlimited AI · No ads · Advanced analytics</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:          { flex:1, backgroundColor:BG },
  scroll:        { padding:20, paddingBottom:40 },
  topRow:        { flexDirection:"row", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 },
  greeting:      { fontSize:10, letterSpacing:3, color:"#2a2a2a", fontWeight:"700" },
  name:          { fontSize:26, fontWeight:"900", color:"#fff", marginTop:2 },
  proBadge:      { backgroundColor:GOLD, paddingHorizontal:10, paddingVertical:4, borderRadius:4 },
  proBadgeText:  { fontSize:11, fontWeight:"900", letterSpacing:1.5, color:"#000" },
  upgradeBtn:    { borderWidth:1, borderColor:`${GOLD}40`, borderRadius:6, paddingHorizontal:12, paddingVertical:5 },
  upgradeBtnText:{ fontSize:12, fontWeight:"800", letterSpacing:1.5, color:GOLD },
  statsRow:      { flexDirection:"row", gap:10, marginBottom:16 },
  statCard:      { flex:1, backgroundColor:S1, borderWidth:1, borderColor:BR, borderRadius:10, padding:14 },
  statVal:       { fontSize:20, fontWeight:"900", color:"#fff", lineHeight:24 },
  statLbl:       { fontSize:9, letterSpacing:2, color:"#444", marginTop:4, fontWeight:"700" },
  aiCard:        { backgroundColor:"#0a0a0a", borderWidth:1, borderColor:`${A}25`, borderRadius:12, padding:18, flexDirection:"row", justifyContent:"space-between", alignItems:"center", marginBottom:16 },
  aiLbl:         { fontSize:9, letterSpacing:2.5, color:A, fontWeight:"700", marginBottom:2 },
  aiLimit:       { fontSize:11, color:"#333", marginBottom:4 },
  aiCta:         { fontSize:18, fontWeight:"900", color:"#fff" },
  aiEmoji:       { fontSize:28 },
  actionsRow:    { flexDirection:"row", gap:10, marginBottom:16 },
  actionBtn:     { flex:1, backgroundColor:S2, borderWidth:1, borderColor:BR, borderRadius:10, padding:12, alignItems:"center", gap:6 },
  actionIcon:    { fontSize:22 },
  actionText:    { fontSize:11, fontWeight:"700", letterSpacing:0.5, color:"#666" },
  startBtn:      { backgroundColor:A, borderRadius:12, padding:18, alignItems:"center", marginBottom:24 },
  startBtnText:  { fontSize:16, fontWeight:"900", letterSpacing:2.5, color:"#000" },
  sectionTitle:  { fontSize:10, letterSpacing:2.5, color:"#2a2a2a", fontWeight:"700", marginBottom:12 },
  sessionCard:   { backgroundColor:S1, borderWidth:1, borderColor:BR, borderRadius:10, padding:14, flexDirection:"row", justifyContent:"space-between", alignItems:"center", marginBottom:8 },
  sessionDate:   { fontSize:16, fontWeight:"800", color:"#fff" },
  sessionMeta:   { fontSize:11, color:"#444", marginTop:2 },
  sessionVol:    { fontSize:16, fontWeight:"900", color:A },
  upsellCard:    { backgroundColor:"#0d0d0d", borderWidth:1, borderColor:`${GOLD}30`, borderRadius:12, padding:20, marginTop:8 },
  upsellTop:     { fontSize:10, letterSpacing:2, color:GOLD, fontWeight:"700", marginBottom:4 },
  upsellTitle:   { fontSize:24, fontWeight:"900", color:"#fff", marginBottom:4 },
  upsellSub:     { fontSize:13, color:"#555" },
});
