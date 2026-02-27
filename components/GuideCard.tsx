import { Pressable, StyleSheet, Text, View, Dimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { Guide } from "@/constants/guides";
import Colors from "@/constants/colors";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const GRID_GAP = 12;
const GRID_PADDING = 20;
const CARD_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2;

interface GuideGridCardProps {
  guide: Guide;
  onChat: () => void;
  onTalk: () => void;
}

export function GuideGridCard({ guide, onChat, onTalk }: GuideGridCardProps) {
  return (
    <View style={styles.card}>
      <Image
        source={guide.avatar}
        style={StyleSheet.absoluteFillObject}
        contentFit="cover"
        transition={300}
      />
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.75)"]}
        locations={[0.35, 1]}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={styles.cardContent}>
        <Text style={styles.cardName}>{guide.name}</Text>
        <Text style={styles.cardTagline} numberOfLines={1}>
          {guide.tagline.split("–")[1]?.trim() || guide.tagline}
        </Text>
        <View style={styles.actions}>
          <Pressable
            style={[styles.actionButton, { backgroundColor: Colors.shared.coral }]}
            onPress={onChat}
            testID={`guide-chat-${guide.id}`}
          >
            <Ionicons name="chatbubble" size={13} color="#FFFFFF" />
            <Text style={styles.actionText}>Text</Text>
          </Pressable>
          <Pressable
            style={[styles.actionButton, { backgroundColor: Colors.shared.golden }]}
            onPress={onTalk}
            testID={`guide-talk-${guide.id}`}
          >
            <Ionicons name="mic" size={13} color="#1A1A1A" />
            <Text style={[styles.actionText, { color: "#1A1A1A" }]}>Talk</Text>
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
    height: CARD_SIZE * 1.25,
    borderRadius: 20,
    overflow: "hidden",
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
