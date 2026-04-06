import {
  Pressable,
  StyleSheet,
  Text,
  View,
  Dimensions,
  Animated,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { Guide } from "@/constants/guides";
import Colors from "@/constants/colors";
import { useRef, useCallback } from "react";
import { isGuideFree } from "@/lib/revenuecat";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const GRID_GAP = 12;
const GRID_PADDING = 20;
const CARD_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2;

interface GuideGridCardProps {
  guide: Guide;
  onChat: () => void;
  onTalk: () => void;
  locked?: boolean;
  onLockedPress?: () => void;
}

export function GuideGridCard({ guide, onChat, onTalk, locked, onLockedPress }: GuideGridCardProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 0.95,
      useNativeDriver: true,
      speed: 30,
      bounciness: 4,
    }).start();
  }, [scaleAnim]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  }, [scaleAnim]);

  const handlePress = locked ? (onLockedPress || (() => {})) : onChat;
  const handleChatPress = locked ? (onLockedPress || (() => {})) : onChat;
  const handleTalkPress = locked ? (onLockedPress || (() => {})) : onTalk;

  return (
    <Animated.View style={[styles.card, { transform: [{ scale: scaleAnim }] }]}>
      <Pressable
        style={StyleSheet.absoluteFillObject}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
      >
        <View style={[StyleSheet.absoluteFillObject, { backgroundColor: guide.color + "33" }]} />
        <Image
          source={guide.avatar}
          style={StyleSheet.absoluteFillObject}
          contentFit="contain"
          contentPosition="top"
          transition={300}
        />
        <LinearGradient
          colors={["transparent", "transparent", "rgba(0,0,0,0.8)"]}
          locations={[0, 0.35, 1]}
          style={StyleSheet.absoluteFillObject}
        />
        {locked && (
          <View style={styles.lockOverlay}>
            <View style={styles.lockBadge}>
              <Ionicons name="lock-closed" size={16} color="#FFF" />
              <Text style={styles.lockText}>Premium</Text>
            </View>
          </View>
        )}
        <View style={styles.cardContent}>
          <Text style={styles.cardName}>{guide.name}</Text>
          <Text style={styles.cardTagline} numberOfLines={1}>
            {guide.tagline.split("–")[1]?.trim() || guide.tagline}
          </Text>
          <View style={styles.actions}>
            <Pressable
              style={[styles.outlineButton, locked && styles.lockedButton]}
              onPress={(e) => {
                e.stopPropagation();
                handleChatPress();
              }}
              testID={`guide-chat-${guide.id}`}
            >
              <Ionicons name={locked ? "lock-closed" : "chatbubble-outline"} size={13} color="#FFFFFF" />
              <Text style={styles.outlineButtonText}>{locked ? "Unlock" : "Text"}</Text>
            </Pressable>
            {!locked && (
              <Pressable
                style={[styles.filledButton, { backgroundColor: Colors.shared.coral }]}
                onPress={(e) => {
                  e.stopPropagation();
                  handleTalkPress();
                }}
                testID={`guide-talk-${guide.id}`}
              >
                <Ionicons name="mic" size={13} color="#FFFFFF" />
                <Text style={styles.filledButtonText}>Talk</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export const GUIDE_CARD_SIZE = CARD_SIZE;
export const GUIDE_GRID_GAP = GRID_GAP;

const styles = StyleSheet.create({
  card: {
    width: CARD_SIZE,
    height: CARD_SIZE * 1.3,
    borderRadius: 24,
    overflow: "hidden",
  },
  cardContent: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    padding: 12,
    gap: 3,
  },
  cardName: {
    color: "#FFFFFF",
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  cardTagline: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginBottom: 8,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  outlineButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.5)",
    gap: 5,
  },
  outlineButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  filledButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 5,
  },
  filledButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.25)",
    alignItems: "flex-end",
    paddingTop: 12,
    paddingRight: 12,
  },
  lockBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  lockText: {
    color: "#FFF",
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  lockedButton: {
    borderColor: Colors.shared.ocean,
    backgroundColor: Colors.shared.ocean + "40",
  },
});
