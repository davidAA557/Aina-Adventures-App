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
  const { offerings, purchase, restore, isPurchasing, isRestoring } = useSubscription();
  const [showConfirm, setShowConfirm] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<any>(null);

  const currentOffering = offerings?.current;
  const packageToPurchase = currentOffering?.availablePackages[0];
  const price = packageToPurchase?.product.priceString || "$9.99";

  const premiumGuides = guides.filter((g) => g.id !== "pono");

  const handlePurchase = async () => {
    if (!packageToPurchase) return;
    setSelectedPackage(packageToPurchase);
    setShowConfirm(true);
  };

  const confirmPurchase = async () => {
    if (!selectedPackage) return;
    setShowConfirm(false);
    try {
      await purchase(selectedPackage);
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
              Get the full Aina Adventures experience
            </Text>
          </LinearGradient>

          <View style={styles.features}>
            <FeatureRow icon="people" text="3 additional AI guides with unique personalities" color={theme.text} />
            <FeatureRow icon="chatbubbles" text="Unlimited text & voice conversations" color={theme.text} />
            <FeatureRow icon="navigate" text="Personalized en-route guide commentary" color={theme.text} />
            <FeatureRow icon="sparkles" text="AI-powered trip planning" color={theme.text} />
          </View>

          <Pressable
            style={[styles.purchaseBtn, (isPurchasing || isRestoring) && styles.btnDisabled]}
            onPress={handlePurchase}
            disabled={isPurchasing || isRestoring}
          >
            {isPurchasing ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <Text style={styles.purchaseBtnText}>Unlock for {price}</Text>
                <Text style={styles.purchaseBtnSub}>One-time purchase</Text>
              </>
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
              Confirm Purchase
            </Text>
            <Text style={[styles.confirmText, { color: theme.textSecondary }]}>
              Unlock all AI guides for {price}?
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
                <Text style={styles.confirmBuyText}>Purchase</Text>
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
    maxHeight: "90%",
  },
  closeBtn: {
    alignSelf: "flex-end",
    padding: 16,
    marginRight: -8,
  },
  heroSection: {
    alignItems: "center",
    paddingVertical: 24,
    borderRadius: 16,
    marginBottom: 20,
    gap: 8,
  },
  avatarRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: "#FFF",
    marginHorizontal: -6,
  },
  heroTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
  },
  heroSubtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  features: {
    gap: 14,
    marginBottom: 24,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  featureText: {
    fontSize: 15,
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
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  purchaseBtnSub: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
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
