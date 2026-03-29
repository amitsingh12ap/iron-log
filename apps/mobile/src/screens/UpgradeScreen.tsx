import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  Modal, ActivityIndicator, SafeAreaView,
} from "react-native";
import { WebView } from "react-native-webview";
import { usePayment } from "../hooks/usePayment";

const A    = "#C8FF00";
const GOLD = "#FFB800";
const BG   = "#060606";
const S1   = "#0F0F0F";
const S2   = "#171717";
const BR   = "#222222";
const OK   = "#22c55e";

interface Plan {
  key: string;
  name: string;
  sub: string;
  price: string;
  period: string;
  badge: string;
  badgeCol: string;
  col: string;
  features: string[];
  eq?: string;
}

const PLANS: Plan[] = [
  { key:"iron_monthly",   name:"IRON PRO",    sub:"Monthly", price:"₹499",   period:"/month", badge:"POPULAR",  badgeCol:A,    col:A,
    features:["Unlimited AI Coach","No ads","Advanced analytics","Unlimited plans"] },
  { key:"iron_yearly",    name:"IRON PRO",    sub:"Yearly",  price:"₹3,999", period:"/year",  badge:"SAVE 33%", badgeCol:OK,   col:A,    eq:"₹333/mo",
    features:["Everything in Monthly","4 months free","Priority support"] },
  { key:"trainer_monthly",name:"TRAINER PRO", sub:"Monthly", price:"₹2,999", period:"/month", badge:"B2B",      badgeCol:GOLD, col:GOLD,
    features:["50 client slots","Sell your plans (70%)","Revenue dashboard"] },
  { key:"trainer_yearly", name:"TRAINER PRO", sub:"Yearly",  price:"₹24,999",period:"/year",  badge:"SAVE 30%", badgeCol:OK,   col:GOLD, eq:"₹2,083/mo",
    features:["Everything in Monthly","3 months free","Account manager"] },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  onSuccess: (tier: string) => void;
}

export default function UpgradeScreen({ visible, onClose, onSuccess }: Props) {
  const [selected, setSelected] = useState("iron_monthly");

  const { status, checkoutUrl, subscribe, handleWebViewNav, reset } = usePayment({
    onSuccess: (tier) => { reset(); onSuccess(tier || "iron_pro"); },
    onError:   (msg) => console.error("Payment error:", msg),
  });

  const plan = PLANS.find(p => p.key === selected)!;

  if (status === "checkout" && checkoutUrl) {
    return (
      <Modal visible animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
          <View style={styles.wvHeader}>
            <TouchableOpacity onPress={() => { reset(); }} style={styles.wvBack}>
              <Text style={styles.wvBackText}>✕ Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.wvTitle}>Secure Checkout</Text>
            <View style={{ width: 70 }} />
          </View>
          <WebView
            source={{ uri: checkoutUrl }}
            onNavigationStateChange={nav => handleWebViewNav(nav.url)}
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loading}>
                <ActivityIndicator color={A} size="large" />
              </View>
            )}
          />
        </SafeAreaView>
      </Modal>
    );
  }

  if (status === "verifying") {
    return (
      <Modal visible animationType="fade" transparent>
        <View style={styles.verifyOverlay}>
          <ActivityIndicator color={A} size="large" />
          <Text style={styles.verifyText}>Verifying payment...</Text>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
        <View style={styles.header}>
          <Text style={styles.heading}>Upgrade to <Text style={{ color: GOLD }}>PRO</Text></Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.closeBtn}>✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          {PLANS.map(p => (
            <TouchableOpacity key={p.key} onPress={() => setSelected(p.key)} activeOpacity={0.85}>
              <View style={[styles.planCard, selected === p.key && { borderColor: p.col }]}>
                {selected === p.key && <View style={[styles.planBar, { backgroundColor: p.col }]} />}
                <View style={styles.planTop}>
                  <View>
                    <View style={styles.badgeRow}>
                      <View style={[styles.badge, { backgroundColor: p.badgeCol }]}>
                        <Text style={styles.badgeText}>{p.badge}</Text>
                      </View>
                      {p.eq && <Text style={styles.eqText}>{p.eq}</Text>}
                    </View>
                    <Text style={styles.planSub}>{p.sub.toUpperCase()}</Text>
                    <View style={styles.priceRow}>
                      <Text style={[styles.price, { color: selected === p.key ? "#fff" : "#888" }]}>{p.price}</Text>
                      <Text style={styles.period}>{p.period}</Text>
                    </View>
                  </View>
                  <View style={[styles.radio, { borderColor: selected === p.key ? p.col : BR }]}>
                    {selected === p.key && <View style={[styles.radioDot, { backgroundColor: p.col }]} />}
                  </View>
                </View>
                <View style={styles.features}>
                  {p.features.map(f => (
                    <View key={f} style={styles.featureRow}>
                      <Text style={[styles.featureCheck, { color: p.col }]}>✓</Text>
                      <Text style={[styles.featureText, { color: selected === p.key ? "#888" : "#444" }]}>{f}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </TouchableOpacity>
          ))}

          {/* Trust */}
          <View style={styles.trustRow}>
            {["🔒 SSL","✓ PCI-DSS","↺ Cancel anytime"].map(t => (
              <Text key={t} style={styles.trustText}>{t}</Text>
            ))}
          </View>

          {/* CTA */}
          <TouchableOpacity
            style={[styles.cta, { backgroundColor: plan.col === GOLD ? GOLD : A }]}
            onPress={() => subscribe(selected)}
            disabled={status === "creating"}
          >
            {status === "creating"
              ? <ActivityIndicator color="#000" />
              : <Text style={styles.ctaText}>PAY {plan.price} SECURELY →</Text>
            }
          </TouchableOpacity>
          <Text style={styles.gst}>Prices include 18% GST · Powered by Razorpay</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header:      { flexDirection:"row", justifyContent:"space-between", alignItems:"center", padding:20, paddingTop:4, borderBottomWidth:1, borderColor:BR },
  heading:     { fontSize:26, fontWeight:"900", color:"#fff" },
  closeBtn:    { fontSize:20, color:"#555", fontWeight:"700" },
  planCard:    { backgroundColor:S1, borderWidth:1, borderColor:BR, borderRadius:12, marginBottom:12, overflow:"hidden" },
  planBar:     { height:3 },
  planTop:     { flexDirection:"row", justifyContent:"space-between", alignItems:"flex-start", padding:16, paddingBottom:10 },
  badgeRow:    { flexDirection:"row", alignItems:"center", gap:8, marginBottom:6 },
  badge:       { paddingHorizontal:8, paddingVertical:2, borderRadius:2 },
  badgeText:   { fontSize:9, fontWeight:"900", letterSpacing:1.5, color:"#000" },
  eqText:      { fontSize:11, color:"#444" },
  planSub:     { fontSize:10, letterSpacing:2.5, color:"#444", marginBottom:4 },
  priceRow:    { flexDirection:"row", alignItems:"baseline", gap:3 },
  price:       { fontSize:26, fontWeight:"900", fontFamily:"System" },
  period:      { fontSize:12, color:"#555" },
  radio:       { width:22, height:22, borderRadius:11, borderWidth:2, alignItems:"center", justifyContent:"center" },
  radioDot:    { width:8, height:8, borderRadius:4 },
  features:    { paddingHorizontal:16, paddingBottom:14 },
  featureRow:  { flexDirection:"row", alignItems:"center", gap:8, marginBottom:6 },
  featureCheck:{ fontSize:11, fontWeight:"700" },
  featureText: { fontSize:13, fontWeight:"600" },
  trustRow:    { flexDirection:"row", justifyContent:"center", gap:16, marginVertical:16, flexWrap:"wrap" },
  trustText:   { fontSize:11, color:"#2a2a2a" },
  cta:         { borderRadius:12, padding:16, alignItems:"center", marginBottom:8 },
  ctaText:     { fontSize:15, fontWeight:"900", letterSpacing:2, color:"#000" },
  gst:         { fontSize:11, color:"#2a2a2a", textAlign:"center" },
  wvHeader:    { flexDirection:"row", alignItems:"center", justifyContent:"space-between", padding:16, borderBottomWidth:1, borderColor:BR },
  wvBack:      { padding:4 },
  wvBackText:  { color:"#666", fontWeight:"700", fontSize:14 },
  wvTitle:     { color:"#fff", fontWeight:"700", fontSize:15 },
  loading:     { position:"absolute", inset:0, alignItems:"center", justifyContent:"center", backgroundColor:BG },
  verifyOverlay:{ flex:1, backgroundColor:"#000000CC", alignItems:"center", justifyContent:"center", gap:16 },
  verifyText:  { color:"#fff", fontSize:16, fontWeight:"700" },
});
