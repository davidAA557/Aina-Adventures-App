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
import { Audio } from "expo-av";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useProximity } from "@/contexts/ProximityContext";
import { useTheme } from "@/constants/theme";
import { useSettings } from "@/contexts/SettingsContext";
import { guides } from "@/constants/guides";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";

const AUTO_DISMISS_MS = 45000;

interface ConvoMessage {
  role: "user" | "assistant";
  content: string;
}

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
  const [userSpeech, setUserSpeech] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [visible, setVisible] = useState(false);
  const [currentSpotId, setCurrentSpotId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [conversation, setConversation] = useState<ConvoMessage[]>([]);
  const [currentSpotContext, setCurrentSpotContext] = useState("");

  const slideAnim = useRef(new Animated.Value(-300)).current;
  const micPulse = useRef(new Animated.Value(1)).current;
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const conversationRef = useRef<ConvoMessage[]>([]);
  conversationRef.current = conversation;

  const guide = guides.find((g) => g.id === activeGuideId) || guides[0];
  const guideColor = guide.color;

  // Mic pulse animation while recording
  useEffect(() => {
    if (isRecording) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(micPulse, { toValue: 1.4, duration: 500, useNativeDriver: true }),
          Animated.timing(micPulse, { toValue: 1.0, duration: 500, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      micPulse.setValue(1);
    }
  }, [isRecording]);

  const stopSound = useCallback(async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    } catch {}
    setIsSpeaking(false);
  }, []);

  const speakWithXAI = useCallback(async (text: string) => {
    if (isMutedRef.current) return;
    await stopSound();
    try {
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
      const res = await apiRequest("POST", "/api/tts", { text, guideId: activeGuideId });
      const data = await res.json();
      if (!data.audioUrl) return;
      const fullUrl = new URL(data.audioUrl, getApiUrl()).toString();
      const { sound } = await Audio.Sound.createAsync({ uri: fullUrl }, { shouldPlay: true });
      soundRef.current = sound;
      setIsSpeaking(true);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          setIsSpeaking(false);
          sound.unloadAsync().catch(() => {});
          soundRef.current = null;
        }
      });
    } catch {
      setIsSpeaking(false);
    }
  }, [activeGuideId, stopSound]);

  const resetDismissTimer = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => hideOverlay(), AUTO_DISMISS_MS);
  }, []);

  const showOverlay = useCallback(() => {
    setVisible(true);
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 60, friction: 12 }).start();
    resetDismissTimer();
  }, [resetDismissTimer]);

  const hideOverlay = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    stopSound();
    if (recordingRef.current) {
      recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
    Animated.timing(slideAnim, { toValue: -300, duration: 300, useNativeDriver: true }).start(() => {
      setVisible(false);
      setCommentary("");
      setUserSpeech("");
      setCurrentSpotId(null);
      setConversation([]);
      setCurrentSpotContext("");
      dismissAnnouncement();
    });
  }, [dismissAnnouncement, stopSound]);

  // Ask a follow-up question to the guide
  const askGuide = useCallback(async (userText: string) => {
    if (!userText.trim()) return;
    setIsLoading(true);
    setUserSpeech(userText);
    resetDismissTimer();

    const nextConvo: ConvoMessage[] = [
      ...conversationRef.current,
      { role: "user", content: userText },
    ];
    setConversation(nextConvo);

    try {
      const res = await apiRequest("POST", "/api/chat", {
        guideId: activeGuideId,
        messages: nextConvo,
        locationContext: currentSpotContext,
      });
      const data = await res.json();
      const reply = data.reply || data.message || "Let me think about that!";
      const updatedConvo: ConvoMessage[] = [...nextConvo, { role: "assistant", content: reply }];
      setConversation(updatedConvo);
      setCommentary(reply);
      setUserSpeech("");
      speakWithXAI(reply);
    } catch {
      setIsLoading(false);
    } finally {
      setIsLoading(false);
    }
  }, [activeGuideId, currentSpotContext, resetDismissTimer, speakWithXAI]);

  // Start recording user's voice
  const startRecording = useCallback(async () => {
    if (Platform.OS === "web") return;
    try {
      await stopSound();
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) return;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.LOW_QUALITY
      );
      recordingRef.current = recording;
      setIsRecording(true);
    } catch {}
  }, [stopSound]);

  // Stop recording and transcribe → ask guide
  const stopAndAsk = useCallback(async () => {
    if (!recordingRef.current) return;
    setIsRecording(false);
    setIsTranscribing(true);
    try {
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      if (!uri) { setIsTranscribing(false); return; }

      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });

      const formData = new FormData();
      formData.append("audio", { uri, type: "audio/m4a", name: "recording.m4a" } as any);
      const response = await fetch(new URL("/api/transcribe", getApiUrl()).toString(), {
        method: "POST",
        body: formData,
      });
      setIsTranscribing(false);
      if (response.ok) {
        const data = await response.json();
        if (data.text?.trim()) await askGuide(data.text.trim());
      }
    } catch {
      setIsTranscribing(false);
    }
  }, [askGuide]);

  const handleMicPress = useCallback(() => {
    if (Platform.OS === "web") return;
    if (isRecording) stopAndAsk();
    else startRecording();
  }, [isRecording, stopAndAsk, startRecording]);

  // Fire when a new spot approaches
  useEffect(() => {
    if (!pendingAnnouncement || currentSpotId === pendingAnnouncement.spot.id) return;
    const spot = pendingAnnouncement.spot;
    setCurrentSpotId(spot.id);
    markSpotAnnounced(spot.id);
    setIsLoading(true);
    setConversation([]);
    setUserSpeech("");
    showOverlay();

    const nearbyNames = approachingSpots
      .filter((ps) => ps.spot.id !== spot.id)
      .slice(0, 3)
      .map((ps) => ps.spot.name);

    const factsContext = spot.enRouteFacts
      ? `\n\nFun facts to reference: ${spot.enRouteFacts.join("; ")}`
      : "";

    const spotCtx = `Nearby spot: ${spot.name} (${spot.type}) — ${spot.description}${factsContext}. Also nearby: ${nearbyNames.join(", ") || "nothing else"}.`;
    setCurrentSpotContext(spotCtx);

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
        const initConvo: ConvoMessage[] = [{ role: "assistant", content: text }];
        setConversation(initConvo);
        speakWithXAI(text);
      })
      .catch(() => {
        const fallback =
          spot.enRouteFacts?.length
            ? spot.enRouteFacts[Math.floor(Math.random() * spot.enRouteFacts.length)]
            : `${spot.name} is coming up — ${spot.description.slice(0, 80)}...`;
        setCommentary(fallback);
        setConversation([{ role: "assistant", content: fallback }]);
        speakWithXAI(fallback);
      })
      .finally(() => setIsLoading(false));
  }, [pendingAnnouncement]);

  useEffect(() => {
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
      stopSound();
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
  const isBusy = isLoading || isTranscribing;

  return (
    <Animated.View style={[styles.container, { top: topOffset + 8, transform: [{ translateY: slideAnim }] }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: guideColor + "40", shadowColor: guideColor },
        ]}
      >
        <View style={[styles.accentBar, { backgroundColor: guideColor }]} />

        <View style={styles.content}>
          {/* Header row */}
          <View style={styles.topRow}>
            <Pressable
              onPress={() => {
                if (pendingAnnouncement && onSpotPress) onSpotPress(pendingAnnouncement.spot.id);
                else router.push("/(tabs)/map");
                hideOverlay();
              }}
              style={styles.avatarWrapper}
            >
              <Image source={guide.avatar} style={styles.avatar} />
              {isSpeaking && <View style={[styles.speakingRing, { borderColor: guideColor }]} />}
            </Pressable>

            <Pressable
              onPress={() => {
                if (pendingAnnouncement && onSpotPress) onSpotPress(pendingAnnouncement.spot.id);
                else router.push("/(tabs)/map");
                hideOverlay();
              }}
              style={styles.headerInfo}
            >
              <View style={styles.nameRow}>
                <Text style={[styles.guideName, { color: guideColor }]}>{guide.name}</Text>
                <View style={[styles.badge, { backgroundColor: guideColor + "20" }]}>
                  <Ionicons name="navigate" size={10} color={guideColor} />
                  <Text style={[styles.badgeText, { color: guideColor }]}>EN ROUTE</Text>
                </View>
              </View>
              <Text style={[styles.spotName, { color: theme.text }]} numberOfLines={1}>
                {pendingAnnouncement?.spot.name || ""}
              </Text>
            </Pressable>

            {/* Mute */}
            <Pressable
              onPress={() => {
                setIsMuted((m) => {
                  const next = !m;
                  if (next) stopSound();
                  else if (commentary) speakWithXAI(commentary);
                  return next;
                });
              }}
              hitSlop={12}
              style={styles.iconBtn}
            >
              <Ionicons
                name={isMuted ? "volume-mute" : isSpeaking ? "volume-high" : "volume-medium"}
                size={18}
                color={isMuted ? theme.textSecondary : guideColor}
              />
            </Pressable>

            {/* Close */}
            <Pressable onPress={hideOverlay} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          {/* Commentary / loading */}
          {isBusy ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={guideColor} />
              <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
                {isTranscribing ? "Listening..." : `${guide.name} is narrating...`}
              </Text>
            </View>
          ) : userSpeech ? (
            <View style={styles.userBubble}>
              <Ionicons name="person-circle-outline" size={14} color={theme.textSecondary} />
              <Text style={[styles.userSpeechText, { color: theme.textSecondary }]} numberOfLines={2}>
                {userSpeech}
              </Text>
            </View>
          ) : (
            <Text style={[styles.commentary, { color: theme.text }]} numberOfLines={4}>
              {commentary}
            </Text>
          )}

          {/* Bottom bar: distance + mic */}
          <View style={styles.bottomRow}>
            <View style={styles.distanceChip}>
              <Ionicons name="location" size={12} color={Colors.shared.ocean} />
              <Text style={[styles.distanceText, { color: theme.textSecondary }]}>
                {distanceStr} away
              </Text>
            </View>

            {Platform.OS !== "web" && (
              <Pressable
                onPress={handleMicPress}
                disabled={isBusy}
                style={[
                  styles.micBtn,
                  {
                    backgroundColor: isRecording
                      ? "#FF4444" + "20"
                      : guideColor + "15",
                    borderColor: isRecording ? "#FF4444" : guideColor + "60",
                  },
                ]}
              >
                <Animated.View style={{ transform: [{ scale: micPulse }] }}>
                  <Ionicons
                    name={isRecording ? "stop-circle" : "mic"}
                    size={16}
                    color={isRecording ? "#FF4444" : isBusy ? theme.textSecondary : guideColor}
                  />
                </Animated.View>
                <Text style={[styles.micLabel, { color: isRecording ? "#FF4444" : isBusy ? theme.textSecondary : guideColor }]}>
                  {isRecording ? "Done" : "Ask"}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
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
  accentBar: { width: 5 },
  content: { flex: 1, padding: 12, gap: 8 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatarWrapper: {
    position: "relative",
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  speakingRing: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    opacity: 0.6,
  },
  headerInfo: { flex: 1, gap: 2 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  guideName: { fontSize: 13, fontFamily: "Inter_700Bold" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: { fontSize: 9, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  spotName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  loadingText: { fontSize: 13, fontFamily: "Inter_400Regular", fontStyle: "italic" },
  commentary: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  userBubble: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: "rgba(128,128,128,0.08)",
    borderRadius: 10,
    padding: 8,
  },
  userSpeechText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, fontStyle: "italic" },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  distanceChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  distanceText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  iconBtn: { padding: 4 },
  micBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  micLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
});
