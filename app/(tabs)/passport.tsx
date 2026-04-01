import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Platform,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons, Feather, MaterialIcons } from "@expo/vector-icons";
import { useTheme, useThemeMode } from "@/constants/theme";
import { spots, spotCategories } from "@/constants/spots";
import { usePassport, Achievement } from "@/contexts/PassportContext";
import { useState, useMemo, useEffect } from "react";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  withSequence,
  withDelay,
  Easing,
} from "react-native-reanimated";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const STAMP_COLUMNS = 4;
const STAMP_GAP = 12;
const STAMP_PADDING = 20;
const STAMP_SIZE = (SCREEN_WIDTH - STAMP_PADDING * 2 - STAMP_GAP * (STAMP_COLUMNS - 1)) / STAMP_COLUMNS;

const FILTER_PILLS = [
  { key: "all", label: "All" },
  { key: "Beach", label: "Beaches" },
  { key: "Hike", label: "Hikes" },
  { key: "Botanical Garden", label: "Gardens" },
  { key: "Scenic Drive", label: "Drives" },
  { key: "Historical", label: "Historical" },
];

const TYPE_COLORS: Record<string, string> = {
  Beach: "#48CAE4",
  Hike: "#2D9F6F",
  "Botanical Garden": "#FF6B35",
  "Scenic Drive": "#FFD60A",
  Historical: "#E88BA5",
};

const TYPE_ICONS: Record<string, string> = {
  Beach: "palm-tree",
  Hike: "mountain-outline",
  "Botanical Garden": "sprout",
  "Scenic Drive": "road-variant",
  Historical: "crown",
};

function StampItem({ spot, visited }: { spot: typeof spots[0]; visited: boolean }) {
  const { isDark } = useThemeMode();
  const theme = useTheme();
  const color = TYPE_COLORS[spot.type] || "#999";
  const iconName = TYPE_ICONS[spot.type] || "map-marker";

  const stampScale = useSharedValue(visited ? 1 : 0.95);
  const glowOpacity = useSharedValue(0);

  useEffect(() => {
    if (visited) {
      stampScale.value = withSequence(
        withTiming(0.7, { duration: 0 }),
        withSpring(1.15, { damping: 6, stiffness: 200 }),
        withSpring(1, { damping: 10, stiffness: 150 })
      );
      glowOpacity.value = withSequence(
        withTiming(0.6, { duration: 200 }),
        withDelay(600, withTiming(0, { duration: 500 }))
      );
    }
  }, [visited]);

  const animatedCircleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: stampScale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  return (
    <View style={[stampStyles.container, { width: STAMP_SIZE }]}>
      <Animated.View style={animatedCircleStyle}>
        <View
          style={[
            stampStyles.circle,
            visited
              ? { backgroundColor: color + "20", borderColor: color, borderWidth: 2.5 }
              : { backgroundColor: isDark ? "#1B263B" : "#E8EEF0", borderColor: isDark ? "#2A3A52" : "#D0D5DD", borderWidth: 1.5 },
          ]}
        >
          {visited && (
            <Animated.View
              style={[
                stampStyles.glow,
                { backgroundColor: color },
                glowStyle,
              ]}
            />
          )}
          {visited ? (
            <MaterialCommunityIcons name={iconName as any} size={24} color={color} />
          ) : (
            <Feather name="lock" size={18} color={isDark ? "#4A5568" : "#B2BEC3"} />
          )}
        </View>
      </Animated.View>
      <Text
        style={[
          stampStyles.name,
          {
            color: visited ? theme.text : (isDark ? "#4A5568" : "#B2BEC3"),
          },
        ]}
        numberOfLines={2}
      >
        {spot.name.replace(/\s*\(.*?\)\s*/g, "").replace(/\s*\/.*$/g, "")}
      </Text>
    </View>
  );
}

const stampStyles = StyleSheet.create({
  container: {
    alignItems: "center",
    marginBottom: 16,
  },
  circle: {
    width: STAMP_SIZE - 16,
    height: STAMP_SIZE - 16,
    borderRadius: (STAMP_SIZE - 16) / 2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: (STAMP_SIZE - 16) / 2,
  },
  name: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 13,
  },
});

function AchievementCard({ achievement }: { achievement: Achievement }) {
  const theme = useTheme();
  const { isDark } = useThemeMode();
  const progress = achievement.requirement > 0 ? achievement.progress / achievement.requirement : 0;

  const categoryColors: Record<string, string> = {
    milestone: "#FFD60A",
    category: "#48CAE4",
    fun: "#E88BA5",
  };
  const accentColor = categoryColors[achievement.category] || "#999";

  return (
    <View
      style={[
        achStyles.card,
        {
          backgroundColor: isDark ? "#1B263B" : "#FFFFFF",
          borderColor: achievement.unlocked ? accentColor + "60" : (isDark ? "#2A3A52" : "#E8EEF0"),
          opacity: achievement.unlocked ? 1 : 0.6,
        },
      ]}
    >
      <View
        style={[
          achStyles.iconWrap,
          {
            backgroundColor: achievement.unlocked ? accentColor + "20" : (isDark ? "#0D1B2A" : "#F0F0F0"),
          },
        ]}
      >
        <MaterialCommunityIcons
          name={achievement.icon as any}
          size={22}
          color={achievement.unlocked ? accentColor : (isDark ? "#4A5568" : "#B2BEC3")}
        />
      </View>
      <View style={achStyles.info}>
        <Text style={[achStyles.title, { color: theme.text }]}>{achievement.title}</Text>
        <Text style={[achStyles.desc, { color: theme.textSecondary }]}>{achievement.description}</Text>
        <View style={achStyles.progressRow}>
          <View style={[achStyles.progressBg, { backgroundColor: isDark ? "#0D1B2A" : "#F0F0F0" }]}>
            <View
              style={[
                achStyles.progressFill,
                {
                  backgroundColor: achievement.unlocked ? accentColor : accentColor + "60",
                  width: `${Math.min(progress * 100, 100)}%` as any,
                },
              ]}
            />
          </View>
          <Text style={[achStyles.progressText, { color: theme.textSecondary }]}>
            {achievement.progress}/{achievement.requirement}
          </Text>
        </View>
      </View>
      {achievement.unlocked && (
        <MaterialCommunityIcons name="check-circle" size={20} color={accentColor} style={{ marginLeft: 4 }} />
      )}
    </View>
  );
}

const achStyles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
  },
  desc: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginBottom: 6,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  progressBg: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: 5,
    borderRadius: 3,
  },
  progressText: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    minWidth: 28,
  },
});

export default function PassportScreen() {
  const theme = useTheme();
  const { isDark } = useThemeMode();
  const insets = useSafeAreaInsets();
  const { visitedSpots, visitCount, allAchievements, unlockedAchievements } = usePassport();
  const [activeFilter, setActiveFilter] = useState("all");

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  const filteredSpots = useMemo(() => {
    if (activeFilter === "all") return spots;
    return spots.filter((s) => s.type === activeFilter);
  }, [activeFilter]);

  const totalSpots = spots.length;
  const progressPercent = totalSpots > 0 ? (visitCount / totalSpots) * 100 : 0;

  return (
    <LinearGradient colors={theme.backgroundGradient} style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: topPadding + 16, paddingBottom: bottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: theme.tint }]}>Island Passport</Text>
          <View style={styles.progressHeader}>
            <Text style={[styles.progressCount, { color: theme.text }]}>
              {visitCount}{" "}
              <Text style={{ color: theme.textSecondary, fontSize: 16, fontFamily: "Inter_400Regular" }}>
                / {totalSpots} stamps
              </Text>
            </Text>
            <View style={[styles.badgeCount, { backgroundColor: theme.accent + "20" }]}>
              <MaterialCommunityIcons name="trophy" size={14} color={theme.accent} />
              <Text style={[styles.badgeCountText, { color: theme.accent }]}>
                {unlockedAchievements.length}
              </Text>
            </View>
          </View>
          <View style={[styles.progressBarBg, { backgroundColor: isDark ? "#1B263B" : "#E8EEF0" }]}>
            <Animated.View
              style={[
                styles.progressBarFill,
                {
                  backgroundColor: theme.tint,
                  width: `${progressPercent}%` as any,
                },
              ]}
            />
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          style={styles.filterScroll}
        >
          {FILTER_PILLS.map((pill) => {
            const active = activeFilter === pill.key;
            return (
              <TouchableOpacity
                key={pill.key}
                onPress={() => setActiveFilter(pill.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.tint : (isDark ? "#1B263B" : "#FFFFFF"),
                    borderColor: active ? theme.tint : (isDark ? "#2A3A52" : "#E8EEF0"),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? "#FFFFFF" : theme.textSecondary },
                  ]}
                >
                  {pill.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.stampsGrid}>
          {filteredSpots.map((spot) => (
            <StampItem
              key={spot.id}
              spot={spot}
              visited={visitedSpots.has(spot.id)}
            />
          ))}
        </View>

        <View style={styles.achievementsSection}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Achievements</Text>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            {unlockedAchievements.length} of {allAchievements.length} unlocked
          </Text>
          {allAchievements.map((ach) => (
            <AchievementCard key={ach.id} achievement={ach} />
          ))}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: STAMP_PADDING,
  },
  header: {
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Pacifico_400Regular",
    marginBottom: 8,
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  progressCount: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  badgeCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeCountText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressBarFill: {
    height: 6,
    borderRadius: 3,
  },
  filterScroll: {
    marginBottom: 16,
    marginHorizontal: -STAMP_PADDING,
  },
  filterRow: {
    paddingHorizontal: STAMP_PADDING,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  stampsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: STAMP_GAP,
  },
  achievementsSection: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 2,
  },
  sectionSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
  },
});
