import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { guides } from "@/constants/guides";
import { GuideCard } from "@/components/GuideCard";

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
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
              <Text style={[styles.title, { color: theme.text }]}>
                Aina Adventures
              </Text>
            </View>
            <View
              style={[
                styles.locationBadge,
                { backgroundColor: Colors.shared.ocean + "15" },
              ]}
            >
              <Ionicons
                name="location"
                size={14}
                color={Colors.shared.ocean}
              />
              <Text
                style={[styles.locationText, { color: Colors.shared.ocean }]}
              >
                O'ahu
              </Text>
            </View>
          </View>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Choose your island guide and start exploring
          </Text>
        </View>

        <View style={styles.guidesSection}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Your Guides
          </Text>
          {guides.map((guide, index) => (
            <GuideCard
              key={guide.id}
              guide={guide}
              index={index}
              onPress={() =>
                router.push({
                  pathname: "/chat/[guideId]",
                  params: { guideId: guide.id },
                })
              }
            />
          ))}
        </View>

      </ScrollView>
    </View>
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
    marginBottom: 28,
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
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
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
  guidesSection: {
    gap: 0,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 14,
  },
});
