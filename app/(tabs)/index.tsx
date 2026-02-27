import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Platform,
  useColorScheme,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { guides } from "@/constants/guides";
import { GuideGridCard, GUIDE_GRID_GAP } from "@/components/GuideCard";

export default function HomeScreen() {
  const theme = useTheme();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  return (
    <LinearGradient
      colors={colors.backgroundGradient}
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
            </View>
            <View
              style={[
                styles.locationBadge,
                { backgroundColor: theme.accent + "18" },
              ]}
            >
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
            </View>
          </View>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Choose your island guide
          </Text>
        </View>

        <View style={[styles.grid, { gap: GUIDE_GRID_GAP }]}>
          {guides.map((guide) => (
            <GuideGridCard
              key={guide.id}
              guide={guide}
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
