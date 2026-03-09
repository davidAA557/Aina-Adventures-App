import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Modal,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSubscription } from "@/lib/revenuecat";
import { useTheme } from "@/constants/theme";
import { guides } from "@/constants/guides";
import Colors from "@/constants/colors";

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function PaywallModal({ visible, onClose, onSuccess }: PaywallModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { monthlyPackage, annualPackage, purchase, restore, isPurchasing, isRestoring } = useSubscription();
  const [selectedPlan, setSelectedPlan] = useState<"monthly" | "annual">("annual");
  const [showConfirm, setShowConfirm] = useState(false);

  const monthlyPrice = monthlyPackage?.product.priceString || "$6.99";
  const annualPrice = annualPackage?.product.priceString || "$59.99";

  const monthlyNum = monthlyPackage?.product.price || 6.99;
  const annualNum = annualPackage?.product.price || 59.99;
  const annualMonthly = (annualNum / 12).toFixed(2);
  const savingsPercent = Math.round((1 - annualNum / (monthlyNum * 12)) * 100);

  const premiumGuides = guides.filter((g) => g.id !== "pono");

  const handlePurchase = () => {
    setShowConfirm(true);
  };

  const confirmPurchase = async () => {
    setShowConfirm(false);
    const pkg = selectedPlan === "annual" ? annualPackage : monthlyPackage;
    if (!pkg) return;
    try {
      await purchase(pkg);
      onSuccess();
    } catch (e: any) {
      if (!e.userCancelled) {
        console.error("Purchase failed:", e);
      }
    }
  };

  const handleRestore = async () => {
    try {
      await restore();
      onSuccess();
    } catch {}
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={[styles.overlay, { paddingTop: topPad }]}>
        <View style={[styles.container, { backgroundColor: theme.background }]}>
          <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={16}>
            <Ionicons name="close" size={24} color={theme.textSecondary} />
          </Pressable>

          <LinearGradient
            colors={[Colors.shared.ocean + "20", Colors.shared.coral + "20"]}
            style={styles.heroSection}
          >
            <View style={styles.avatarRow}>
              {premiumGuides.map((g) => (
                <Image key={g.id} source={g.avatar} style={styles.avatar} />
              ))}
            </View>
            <Ionicons name="lock-open" size={28} color={Colors.shared.ocean} />
            <Text style={[styles.heroTitle, { color: theme.text }]}>
              Unlock All Guides
            </Text>
            <Text style={[styles.heroSubtitle, { color: theme.textSecondary }]}>
              Unlimited AI conversations with all 4 guides
            </Text>
          </LinearGradient>

          <View style={styles.planOptions}>
            <Pressable
              style={[
                styles.planCard,
                {
                  borderColor: selectedPlan === "annual" ? Colors.shared.ocean : theme.border,
                  backgroundColor: selectedPlan === "annual" ? Colors.shared.ocean + "10" : "transparent",
                },
              ]}
              onPress={() => setSelectedPlan("annual")}
            >
              {savingsPercent > 0 && (
                <View style={styles.saveBadge}>
                  <Text style={styles.saveBadgeText}>Save {savingsPercent}%</Text>
                </View>
              )}
              <View style={styles.planRadio}>
                <View style={[styles.radioOuter, { borderColor: selectedPlan === "annual" ? Colors.shared.ocean : theme.border }]}>
                  {selectedPlan === "annual" && <View style={[styles.radioInner, { backgroundColor: Colors.shared.ocean }]} />}
                </View>
              </View>
              <View style={styles.planInfo}>
                <Text style={[styles.planName, { color: theme.text }]}>Annual</Text>
                <Text style={[styles.planPrice, { color: theme.text }]}>{annualPrice}/year</Text>
                <Text style={[styles.planSub, { color: theme.textSecondary }]}>${annualMonthly}/mo</Text>
              </View>
            </Pressable>

            <Pressable
              style={[
                styles.planCard,
                {
                  borderColor: selectedPlan === "monthly" ? Colors.shared.ocean : theme.border,
                  backgroundColor: selectedPlan === "monthly" ? Colors.shared.ocean + "10" : "transparent",
                },
              ]}
              onPress={() => setSelectedPlan("monthly")}
            >
              <View style={styles.planRadio}>
                <View style={[styles.radioOuter, { borderColor: selectedPlan === "monthly" ? Colors.shared.ocean : theme.border }]}>
                  {selectedPlan === "monthly" && <View style={[styles.radioInner, { backgroundColor: Colors.shared.ocean }]} />}
                </View>
              </View>
              <View style={styles.planInfo}>
                <Text style={[styles.planName, { color: theme.text }]}>Monthly</Text>
                <Text style={[styles.planPrice, { color: theme.text }]}>{monthlyPrice}/month</Text>
              </View>
            </Pressable>
          </View>

          <View style={styles.features}>
            <FeatureRow icon="people" text="All 4 AI guides with unique personalities" color={theme.text} />
            <FeatureRow icon="chatbubbles" text="Unlimited daily messages" color={theme.text} />
            <FeatureRow icon="navigate" text="Personalized en-route commentary" color={theme.text} />
            <FeatureRow icon="sparkles" text="AI-powered trip planning" color={theme.text} />
          </View>

          <Pressable
            style={[styles.purchaseBtn, (isPurchasing || isRestoring || (!monthlyPackage && !annualPackage)) && styles.btnDisabled]}
            onPress={handlePurchase}
            disabled={isPurchasing || isRestoring || (selectedPlan === "annual" ? !annualPackage : !monthlyPackage)}
          >
            {isPurchasing ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.purchaseBtnText}>
                Subscribe {selectedPlan === "annual" ? annualPrice + "/yr" : monthlyPrice + "/mo"}
              </Text>
            )}
          </Pressable>

          <Pressable style={styles.restoreBtn} onPress={handleRestore} disabled={isRestoring}>
            {isRestoring ? (
              <ActivityIndicator color={Colors.shared.ocean} size="small" />
            ) : (
              <Text style={[styles.restoreBtnText, { color: Colors.shared.ocean }]}>
                Restore Purchase
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      <Modal visible={showConfirm} transparent animationType="fade">
        <View style={styles.confirmOverlay}>
          <View style={[styles.confirmBox, { backgroundColor: theme.surface }]}>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>
              Confirm Subscription
            </Text>
            <Text style={[styles.confirmText, { color: theme.textSecondary }]}>
              {selectedPlan === "annual"
                ? `Subscribe for ${annualPrice}/year?`
                : `Subscribe for ${monthlyPrice}/month?`}
            </Text>
            <View style={styles.confirmActions}>
              <Pressable
                style={[styles.confirmCancel, { borderColor: theme.border }]}
                onPress={() => setShowConfirm(false)}
              >
                <Text style={[styles.confirmCancelText, { color: theme.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable style={styles.confirmBuy} onPress={confirmPurchase}>
                <Text style={styles.confirmBuyText}>Subscribe</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

function FeatureRow({ icon, text, color }: { icon: string; text: string; color: string }) {
  return (
    <View style={styles.featureRow}>
      <Ionicons name={icon as any} size={20} color={Colors.shared.ocean} />
      <Text style={[styles.featureText, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  container: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingBottom: 40,
    maxHeight: "92%",
  },
  closeBtn: {
    alignSelf: "flex-end",
    padding: 16,
    marginRight: -8,
  },
  heroSection: {
    alignItems: "center",
    paddingVertical: 20,
    borderRadius: 16,
    marginBottom: 16,
    gap: 6,
  },
  avatarRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#FFF",
    marginHorizontal: -6,
  },
  heroTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  heroSubtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  planOptions: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  planCard: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  saveBadge: {
    position: "absolute",
    top: -10,
    right: 8,
    backgroundColor: Colors.shared.coral,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  saveBadgeText: {
    color: "#FFF",
    fontSize: 10,
    fontFamily: "Inter_700Bold",
  },
  planRadio: {},
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  planInfo: {
    flex: 1,
  },
  planName: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
  },
  planPrice: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginTop: 2,
  },
  planSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  features: {
    gap: 12,
    marginBottom: 20,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  featureText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  purchaseBtn: {
    backgroundColor: Colors.shared.ocean,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 12,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  purchaseBtnText: {
    color: "#FFF",
    fontSize: 17,
    fontFamily: "Inter_700Bold",
  },
  restoreBtn: {
    alignItems: "center",
    paddingVertical: 8,
  },
  restoreBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  confirmBox: {
    borderRadius: 16,
    padding: 24,
    width: "100%",
    maxWidth: 340,
    gap: 12,
  },
  confirmTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  confirmText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  confirmActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  confirmCancel: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  confirmCancelText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  confirmBuy: {
    flex: 1,
    backgroundColor: Colors.shared.ocean,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  confirmBuyText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
