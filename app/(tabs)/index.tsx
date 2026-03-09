import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Platform,
  Animated,
  TouchableOpacity,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialCommunityIcons, Feather } from "@expo/vector-icons";
import { useTheme, useThemeMode } from "@/constants/theme";
import Colors from "@/constants/colors";
import { guides } from "@/constants/guides";
import { spots } from "@/constants/spots";
import { GuideGridCard, GUIDE_GRID_GAP } from "@/components/GuideCard";
import { useSubscription, isGuideFree } from "@/lib/revenuecat";
import PaywallModal from "@/components/PaywallModal";
import { usePassport } from "@/contexts/PassportContext";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import Svg, { Circle } from "react-native-svg";

function PassportProgress() {
  const theme = useTheme();
  const { isDark } = useThemeMode();
  const { visitCount, unlockedAchievements } = usePassport();
  const totalSpots = spots.length;
  const progress = totalSpots > 0 ? visitCount / totalSpots : 0;

  const size = 44;
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <TouchableOpacity
      onPress={() => router.push("/(tabs)/passport")}
      activeOpacity={0.7}
      style={[
        passportStyles.container,
        {
          backgroundColor: isDark ? "#1B263B" : "#FFFFFF",
          borderColor: isDark ? "#2A3A52" : "#E8EEF0",
        },
      ]}
    >
      <View style={passportStyles.ringWrap}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={isDark ? "#2A3A52" : "#E8EEF0"}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={theme.tint}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={`${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={passportStyles.ringCenter}>
          <Feather name="award" size={18} color={theme.tint} />
        </View>
      </View>
      <View style={passportStyles.info}>
        <Text style={[passportStyles.label, { color: theme.text }]}>
          Island Passport
        </Text>
        <Text style={[passportStyles.stats, { color: theme.textSecondary }]}>
          {visitCount}/{totalSpots} stamps
          {unlockedAchievements.length > 0
            ? ` \u00B7 ${unlockedAchievements.length} badge${unlockedAchievements.length !== 1 ? "s" : ""}`
            : ""}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={theme.textSecondary} />
    </TouchableOpacity>
  );
}

const passportStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  ringWrap: {
    width: 44,
    height: 44,
    marginRight: 12,
    position: "relative",
  },
  ringCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
  },
  stats: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
});

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const glowAnim = useRef(new Animated.Value(0)).current;
  const { isSubscribed } = useSubscription();
  const [showPaywall, setShowPaywall] = useState(false);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: false,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 2000,
          useNativeDriver: false,
        }),
      ])
    ).start();
  }, [glowAnim]);

  const pillOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.09, 0.25],
  });

  const pillScale = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.03],
  });

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  return (
    <LinearGradient
      colors={theme.backgroundGradient}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: topPadding + 16, paddingBottom: bottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={[styles.greeting, { color: theme.textSecondary }]}>
                Aloha! Welcome to
              </Text>
              <Text style={[styles.title, { color: theme.tint }]}>
                Aina Adventures
              </Text>
              {!isSubscribed && (
                <UsageBadge theme={theme} />
              )}
            </View>
            <Animated.View
              style={[
                styles.locationBadge,
                {
                  backgroundColor: glowAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [theme.accent + "16", theme.accent + "40"],
                  }),
                  transform: [{ scale: pillScale }],
                  borderColor: theme.accent + "30",
                  borderWidth: 1,
                },
              ]}
            >
              <Text style={{ fontSize: 14 }}>🌴</Text>
              <Ionicons
                name="location"
                size={14}
                color={theme.accent}
              />
              <Text
                style={[styles.locationText, { color: theme.accent }]}
              >
                O'ahu
              </Text>
            </Animated.View>
          </View>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Choose your AI Island Guide
          </Text>
        </View>

        <PassportProgress />

        <View style={[styles.grid, { gap: GUIDE_GRID_GAP }]}>
          {guides.map((guide) => {
            const locked = !isSubscribed && !isGuideFree(guide.id);
            return (
              <GuideGridCard
                key={guide.id}
                guide={guide}
                locked={locked}
                onLockedPress={() => setShowPaywall(true)}
                onChat={() =>
                  router.push({
                    pathname: "/chat/[guideId]",
                    params: { guideId: guide.id, mode: "text" },
                  })
                }
                onTalk={() =>
                  router.push({
                    pathname: "/chat/[guideId]",
                    params: { guideId: guide.id, mode: "voice" },
                  })
                }
              />
            );
          })}
        </View>
      </ScrollView>
      <PaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />
    </LinearGradient>
  );
}

function UsageBadge({ theme }: { theme: any }) {
  const usageQuery = useQuery<{ used: number; limit: number; remaining: number }>({
    queryKey: ["/api/usage"],
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const used = usageQuery.data?.used ?? 0;
  const limit = usageQuery.data?.limit ?? 20;
  const remaining = usageQuery.data?.remaining ?? 20;

  if (limit < 0) return null;

  const isLow = remaining <= 5;
  const isOut = remaining <= 0;

  return (
    <View style={[usageStyles.container, { backgroundColor: isOut ? "#FF525220" : isLow ? "#FF980020" : theme.surface + "80" }]}>
      <Ionicons
        name={isOut ? "alert-circle" : "chatbubble-ellipses"}
        size={13}
        color={isOut ? "#FF5252" : isLow ? "#FF9800" : Colors.shared.ocean}
      />
      <Text style={[usageStyles.text, { color: isOut ? "#FF5252" : isLow ? "#FF9800" : theme.textSecondary }]}>
        {isOut ? "Daily limit reached" : `${remaining} messages left today`}
      </Text>
    </View>
  );
}

const usageStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    alignSelf: "flex-start",
    marginTop: 6,
  },
  text: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  header: {
    marginBottom: 20,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  greeting: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginBottom: 4,
  },
  title: {
    fontSize: 32,
    fontFamily: "Pacifico_400Regular",
  },
  locationBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
    marginTop: 4,
  },
  locationText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  subtitle: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
});
