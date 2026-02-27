import { Pressable, StyleSheet, Text, View, Platform, Dimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import { Guide } from "@/constants/guides";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const GRID_GAP = 12;
const GRID_PADDING = 20;
const CARD_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2;

interface GuideGridCardProps {
  guide: Guide;
  onChat: () => void;
}

export function GuideGridCard({ guide, onChat }: GuideGridCardProps) {
  const theme = useTheme();

  return (
    <View style={[styles.card]}>
      <Image
        source={guide.avatar}
        style={styles.cardImage}
        contentFit="cover"
        contentPosition="top"
        transition={300}
      />
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.7)"]}
        locations={[0.4, 1]}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={styles.cardContent}>
        <Text style={styles.cardName}>{guide.name}</Text>
        <Text style={styles.cardTagline} numberOfLines={1}>{guide.tagline.split("–")[1]?.trim() || guide.tagline}</Text>
        <View style={styles.actions}>
          <Pressable
            style={[styles.actionButton, { backgroundColor: guide.color }]}
            onPress={onChat}
            testID={`guide-chat-${guide.id}`}
          >
            <Ionicons name="chatbubble" size={14} color="#FFFFFF" />
            <Text style={styles.actionText}>Text</Text>
          </Pressable>
          <Pressable
            style={[styles.actionButton, { backgroundColor: "rgba(255,255,255,0.2)" }]}
            onPress={onChat}
            testID={`guide-talk-${guide.id}`}
          >
            <Ionicons name="mic" size={14} color="#FFFFFF" />
            <Text style={styles.actionText}>Talk</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export const GUIDE_CARD_SIZE = CARD_SIZE;
export const GUIDE_GRID_GAP = GRID_GAP;

const styles = StyleSheet.create({
  card: {
    width: CARD_SIZE,
    height: CARD_SIZE * 1.35,
    borderRadius: 20,
    overflow: "hidden",
  },
  cardImage: {
    ...StyleSheet.absoluteFillObject,
    transform: [{ scale: 0.85 }],
    top: 8,
  },
  cardContent: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    padding: 12,
    gap: 4,
  },
  cardName: {
    color: "#FFFFFF",
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  cardTagline: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginBottom: 6,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    gap: 5,
  },
  actionText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
});
