import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Animated,
  Platform,
  ActivityIndicator,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as Speech from "expo-speech";
import { useProximity } from "@/contexts/ProximityContext";
import { useTheme } from "@/constants/theme";
import { useSettings } from "@/contexts/SettingsContext";
import { guides } from "@/constants/guides";
import { apiRequest } from "@/lib/query-client";
import Colors from "@/constants/colors";

const AUTO_DISMISS_MS = 25000;

const GUIDE_VOICE_OPTIONS: Record<string, { language: string; rate: number; pitch: number }> = {
  pono: { language: "en-US", rate: 1.0, pitch: 1.15 },
  asahi: { language: "en-US", rate: 1.1, pitch: 1.0 },
  leilani: { language: "en-US", rate: 0.95, pitch: 1.2 },
  koa: { language: "en-US", rate: 0.9, pitch: 0.85 },
};

interface EnRouteOverlayProps {
  onSpotPress?: (spotId: string) => void;
}

export default function EnRouteOverlay({ onSpotPress }: EnRouteOverlayProps) {
  const theme = useTheme();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const {
    pendingAnnouncement,
    dismissAnnouncement,
    markSpotAnnounced,
    activeGuideId,
    approachingSpots,
  } = useProximity();

  const [commentary, setCommentary] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [currentSpotId, setCurrentSpotId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const slideAnim = useRef(new Animated.Value(-200)).current;
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const guide = guides.find((g) => g.id === activeGuideId) || guides[0];
  const guideColor = guide.color;

  const speakCommentary = useCallback((text: string) => {
    if (isMuted) return;
    const voiceOpts = GUIDE_VOICE_OPTIONS[activeGuideId] || GUIDE_VOICE_OPTIONS.pono;
    Speech.stop();
    Speech.speak(text, {
      language: voiceOpts.language,
      rate: voiceOpts.rate,
      pitch: voiceOpts.pitch,
    });
  }, [isMuted, activeGuideId]);

  const showOverlay = useCallback(() => {
    setVisible(true);
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 60,
      friction: 12,
    }).start();

    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => {
      hideOverlay();
    }, AUTO_DISMISS_MS);
  }, []);

  const hideOverlay = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    Speech.stop();
    Animated.timing(slideAnim, {
      toValue: -200,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
      setCommentary("");
      setCurrentSpotId(null);
      dismissAnnouncement();
    });
  }, [dismissAnnouncement]);

  useEffect(() => {
    if (!pendingAnnouncement || currentSpotId === pendingAnnouncement.spot.id) return;

    const spot = pendingAnnouncement.spot;
    setCurrentSpotId(spot.id);
    markSpotAnnounced(spot.id);
    setIsLoading(true);
    showOverlay();

    const nearbyNames = approachingSpots
      .filter((ps) => ps.spot.id !== spot.id)
      .slice(0, 3)
      .map((ps) => ps.spot.name);

    const factsContext = spot.enRouteFacts
      ? `\n\nFun facts to reference: ${spot.enRouteFacts.join("; ")}`
      : "";

    apiRequest("POST", "/api/chat/proximity", {
      guideId: activeGuideId,
      spotName: spot.name,
      spotType: spot.type,
      spotDescription: spot.description + factsContext,
      userDistance: pendingAnnouncement.distanceKm * 1000,
      spotsOnRoute: nearbyNames,
    })
      .then(async (res) => {
        const data = await res.json();
        const text = data.comment || "Check it out up ahead!";
        setCommentary(text);
        speakCommentary(text);
      })
      .catch(() => {
        const fallbackFact =
          spot.enRouteFacts && spot.enRouteFacts.length > 0
            ? spot.enRouteFacts[Math.floor(Math.random() * spot.enRouteFacts.length)]
            : `${spot.name} is coming up — ${spot.description.slice(0, 80)}...`;
        setCommentary(fallbackFact);
        speakCommentary(fallbackFact);
      })
      .finally(() => setIsLoading(false));
  }, [pendingAnnouncement]);

  useEffect(() => {
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, []);

  if (!visible) return null;

  const distanceStr =
    pendingAnnouncement && settings.distanceUnit === "km"
      ? `${pendingAnnouncement.distanceKm.toFixed(1)} km`
      : pendingAnnouncement
        ? `${(pendingAnnouncement.distanceKm * 0.621371).toFixed(1)} mi`
        : "";

  const topOffset = Platform.OS === "web" ? 67 : insets.top;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: topOffset + 8,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <Pressable
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: guideColor + "40",
            shadowColor: guideColor,
          },
        ]}
        onPress={() => {
          if (pendingAnnouncement && onSpotPress) {
            onSpotPress(pendingAnnouncement.spot.id);
          } else {
            router.push("/(tabs)/map");
          }
          hideOverlay();
        }}
      >
        <View style={[styles.accentBar, { backgroundColor: guideColor }]} />

        <View style={styles.content}>
          <View style={styles.topRow}>
            <Image source={guide.avatar} style={styles.avatar} />
            <View style={styles.headerInfo}>
              <View style={styles.nameRow}>
                <Text style={[styles.guideName, { color: guideColor }]}>
                  {guide.name}
                </Text>
                <View style={[styles.badge, { backgroundColor: guideColor + "20" }]}>
                  <Ionicons name="navigate" size={10} color={guideColor} />
                  <Text style={[styles.badgeText, { color: guideColor }]}>
                    EN ROUTE
                  </Text>
                </View>
              </View>
              <Text style={[styles.spotName, { color: theme.text }]} numberOfLines={1}>
                {pendingAnnouncement?.spot.name || ""}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setIsMuted((m) => {
                  if (!m) Speech.stop();
                  return !m;
                });
              }}
              hitSlop={12}
              style={styles.muteBtn}
            >
              <Ionicons
                name={isMuted ? "volume-mute" : "volume-high"}
                size={18}
                color={isMuted ? theme.textSecondary : guideColor}
              />
            </Pressable>
            <Pressable onPress={hideOverlay} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          {isLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={guideColor} />
              <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
                {guide.name} is thinking...
              </Text>
            </View>
          ) : (
            <Text style={[styles.commentary, { color: theme.text }]} numberOfLines={3}>
              {commentary}
            </Text>
          )}

          <View style={styles.bottomRow}>
            <View style={styles.distanceChip}>
              <Ionicons name="location" size={12} color={Colors.shared.ocean} />
              <Text style={[styles.distanceText, { color: theme.textSecondary }]}>
                {distanceStr} away
              </Text>
            </View>
            <Text style={[styles.tapHint, { color: theme.textSecondary }]}>
              Tap to view on map
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 1000,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: "hidden",
    flexDirection: "row",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  accentBar: {
    width: 5,
  },
  content: {
    flex: 1,
    padding: 12,
    gap: 8,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  guideName: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  spotName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
  },
  commentary: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  distanceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  distanceText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  tapHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  muteBtn: {
    padding: 4,
  },
});
