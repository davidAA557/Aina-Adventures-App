import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Animated,
  Platform,
} from "react-native";
import { Image } from "expo-image";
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

const AUTO_DISMISS_MS = 120000;

// Follow-up prompts keyed by spot ID, with a "default" fallback
const FOLLOW_UP_BY_SPOT: Record<string, string> = {
  "diamond-head":  "Want the hidden flat path shortcut for better sunrise views with almost no crowd, best sunset timing from the top (last entry 4:30pm), or the full 300,000-year volcano and military history?",
  "lanikai-beach": "Want secret kayak launch spots right from the beach to the Mokes, best early-morning snorkel hours before trade winds pick up, or where you're most likely to see Hawaiian green sea turtles (honu)?",
  "waimea-bay-beach": "Want winter wave safety tips and when lifeguards close the beach, hidden picnic coves on the edges, or best photo angles from the rock or Three Tables Beach?",
  "hanauma-bay":   "Want early entry tips and how to beat the reservation rush, proper reef etiquette so you don't damage coral, or which marine life you're likely to see today (turtles, tropical fish, etc.)?",
  "default":       "Want more local history, a hidden gem nearby, or current safety tips for this spot?",
};

type GuideState = "idle" | "thinking" | "narrating" | "listening" | "processing";

interface ConvoMessage {
  role: "user" | "assistant";
  content: string;
}

interface EnRouteOverlayProps {
  onSpotPress?: (spotId: string) => void;
}

// State config: label, icon, ring color (resolved at render with guideColor)
const STATE_CONFIG: Record<GuideState, { label: string; icon: string; color: string | null }> = {
  idle:       { label: "",            icon: "",               color: null },
  thinking:   { label: "Thinking...", icon: "ellipsis-horizontal", color: "#F5A623" },
  narrating:  { label: "Narrating",  icon: "volume-high",   color: null },   // uses guideColor
  listening:  { label: "Listening",  icon: "mic",            color: "#FF4444" },
  processing: { label: "Processing", icon: "sync",           color: "#4A90D9" },
};

// Animated three-dot indicator
function DotsIndicator({ color }: { color: string }) {
  const dots = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];
  useEffect(() => {
    const anims = dots.map((dot, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ])
      )
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, []);
  return (
    <View style={dotStyles.row}>
      {dots.map((dot, i) => (
        <Animated.View
          key={i}
          style={[
            dotStyles.dot,
            { backgroundColor: color, opacity: dot, transform: [{ translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] },
          ]}
        />
      ))}
    </View>
  );
}
const dotStyles = StyleSheet.create({
  row:  { flexDirection: "row", alignItems: "center", gap: 3 },
  dot:  { width: 5, height: 5, borderRadius: 3 },
});

// Animated pulsing ring around the avatar
function GuideRing({ color, active, pulse }: { color: string; active: boolean; pulse: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.7)).current;
  useEffect(() => {
    if (active && pulse) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(scale,   { toValue: 1.18, duration: 600, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1,    duration: 600, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(scale,   { toValue: 1,    duration: 600, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.4,  duration: 600, useNativeDriver: true }),
          ]),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      scale.setValue(1);
      opacity.setValue(active ? 0.7 : 0);
    }
  }, [active, pulse]);
  if (!active) return null;
  return (
    <Animated.View
      style={{
        position: "absolute",
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2.5,
        borderColor: color,
        transform: [{ scale }],
        opacity,
      }}
    />
  );
}

export default function EnRouteOverlay({ onSpotPress }: EnRouteOverlayProps) {
  const theme = useTheme();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const { pendingAnnouncement, dismissAnnouncement, markSpotAnnounced, activeGuideId, approachingSpots } = useProximity();

  const [commentary, setCommentary] = useState("");
  const [userSpeech, setUserSpeech] = useState("");
  const [guideState, setGuideState] = useState<GuideState>("idle");
  const [visible, setVisible] = useState(false);
  const [currentSpotId, setCurrentSpotId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [conversation, setConversation] = useState<ConvoMessage[]>([]);
  const [currentSpotContext, setCurrentSpotContext] = useState("");

  const slideAnim = useRef(new Animated.Value(-300)).current;
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideOverlayRef = useRef<() => void>(() => {});
  const soundRef = useRef<Audio.Sound | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  // ref so callbacks always use the current spot's preferred guide voice
  const ttsGuideIdRef = useRef(activeGuideId);
  // follow-up state — reset per spot so we only offer one follow-up per trigger
  const followUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSpokenFollowUpRef = useRef(false);
  const currentSpotNameRef = useRef<string>("");
  const pendingAnnouncementRef = useRef(pendingAnnouncement);
  pendingAnnouncementRef.current = pendingAnnouncement;
  const conversationRef = useRef<ConvoMessage[]>([]);
  conversationRef.current = conversation;
  const commentaryRef = useRef(commentary);
  commentaryRef.current = commentary;
  const guideStateRef = useRef<GuideState>("idle");
  guideStateRef.current = guideState;

  const guide = guides.find((g) => g.id === activeGuideId) || guides[0];
  const guideColor = guide.color;

  const cfg = STATE_CONFIG[guideState];
  const ringColor = cfg.color ?? guideColor;
  const ringActive = guideState !== "idle";
  const ringPulse = guideState === "listening" || guideState === "thinking";

  // ─── Audio helpers ──────────────────────────────────────────────────────────
  const stopSound = useCallback(async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    } catch {}
  }, []);

  // Keep ref current — always points to the spot's preferred guide (or active guide as fallback)
  ttsGuideIdRef.current = pendingAnnouncement?.spot.preferredGuideId ?? activeGuideId;

  const speakWithXAI = useCallback(async (text: string, isFollowUp = false) => {
    if (isMutedRef.current) return;
    await stopSound();
    setGuideState("narrating");
    try {
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
      const res = await apiRequest("POST", "/api/tts", { text, guideId: ttsGuideIdRef.current });
      const data = await res.json();
      if (!data.audioUrl) { setGuideState("idle"); return; }
      const fullUrl = new URL(data.audioUrl, getApiUrl()).toString();
      const { sound } = await Audio.Sound.createAsync({ uri: fullUrl }, { shouldPlay: true });
      soundRef.current = sound;
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          setGuideState("idle");
          sound.unloadAsync().catch(() => {});
          soundRef.current = null;

          // After the main fact finishes, queue a single gentle follow-up after 2 seconds
          if (!isFollowUp && !hasSpokenFollowUpRef.current && !isMutedRef.current) {
            console.log(`[Tour] Spoken fact complete for ${currentSpotNameRef.current} — offering follow-up`);
            hasSpokenFollowUpRef.current = true;
            const spotName = currentSpotNameRef.current;
            const spotId = pendingAnnouncementRef.current?.spot.id ?? "";
            const followUp = FOLLOW_UP_BY_SPOT[spotId] ?? FOLLOW_UP_BY_SPOT["default"];
            followUpTimerRef.current = setTimeout(() => {
              const guideForLog = guides.find((g) => g.id === ttsGuideIdRef.current)?.name ?? ttsGuideIdRef.current;
              console.log(`[Tour] Playing follow-up for ${spotName} with ${guideForLog}`);
              setCommentary(followUp);
              speakWithXAI(followUp, true);
            }, 2000);
          }
        }
      });
    } catch {
      setGuideState("idle");
    }
  }, [stopSound]);

  // ─── Dismiss timer ───────────────────────────────────────────────────────────
  const resetDismissTimer = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => hideOverlayRef.current(), AUTO_DISMISS_MS);
  }, []);

  // ─── Show / hide ─────────────────────────────────────────────────────────────
  const showOverlay = useCallback(() => {
    setVisible(true);
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 60, friction: 12 }).start();
    resetDismissTimer();
  }, [resetDismissTimer]);

  const hideOverlay = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    if (followUpTimerRef.current) { clearTimeout(followUpTimerRef.current); followUpTimerRef.current = null; }
    hasSpokenFollowUpRef.current = false;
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
      setGuideState("idle");
      dismissAnnouncement();
    });
  }, [dismissAnnouncement, stopSound]);
  hideOverlayRef.current = hideOverlay;

  // ─── Follow-up chat ──────────────────────────────────────────────────────────
  const askGuide = useCallback(async (userText: string) => {
    if (!userText.trim()) return;
    setUserSpeech(userText);
    setGuideState("thinking");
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
      setConversation([...nextConvo, { role: "assistant", content: reply }]);
      setCommentary(reply);
      setUserSpeech("");
      speakWithXAI(reply);
    } catch {
      setGuideState("idle");
    }
  }, [activeGuideId, currentSpotContext, resetDismissTimer, speakWithXAI]);

  // ─── Recording ───────────────────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    if (Platform.OS === "web") return;
    try {
      await stopSound();
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) return;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.LOW_QUALITY);
      recordingRef.current = recording;
      setGuideState("listening");
    } catch {}
  }, [stopSound]);

  const stopAndAsk = useCallback(async () => {
    if (!recordingRef.current) return;
    setGuideState("processing");
    try {
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      if (!uri) { setGuideState("idle"); return; }

      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });

      const formData = new FormData();
      formData.append("audio", { uri, type: "audio/m4a", name: "recording.m4a" } as any);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      let response: Response | null = null;
      try {
        response = await fetch(new URL("/api/transcribe", getApiUrl()).toString(), {
          method: "POST", body: formData, signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (response?.ok) {
        const data = await response.json();
        if (data.text?.trim()) { await askGuide(data.text.trim()); return; }
      }
      setCommentary("Sorry, I didn't catch that. Try again?");
      setGuideState("idle");
    } catch {
      setCommentary("Sorry, I didn't catch that. Try again?");
      setGuideState("idle");
    }
  }, [askGuide]);

  const handleMicPress = useCallback(() => {
    if (Platform.OS === "web") return;
    if (guideState === "listening") stopAndAsk();
    else startRecording();
  }, [guideState, stopAndAsk, startRecording]);

  // ─── New spot trigger ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!pendingAnnouncement || currentSpotId === pendingAnnouncement.spot.id) return;

    // Don't interrupt a narration that is currently playing.
    // ProximityContext re-checks every 5 s and will re-set pendingAnnouncement
    // for any still-unannounced spot, so this spot will get its turn once the
    // current audio finishes.
    if (guideStateRef.current === "narrating") return;

    const spot = pendingAnnouncement.spot;
    setCurrentSpotId(spot.id);
    markSpotAnnounced(spot.id);
    setConversation([]);
    setUserSpeech("");
    hasSpokenFollowUpRef.current = false;
    currentSpotNameRef.current = spot.name;
    if (followUpTimerRef.current) { clearTimeout(followUpTimerRef.current); followUpTimerRef.current = null; }
    showOverlay();

    const nearbyNames = approachingSpots.filter((ps) => ps.spot.id !== spot.id).slice(0, 3).map((ps) => ps.spot.name);
    const factsContext = spot.enRouteFacts ? `\n\nFun facts: ${spot.enRouteFacts.join("; ")}` : "";
    const spotCtx = `Nearby: ${spot.name} (${spot.type}) — ${spot.description}${factsContext}. Also nearby: ${nearbyNames.join(", ") || "nothing else"}.`;
    setCurrentSpotContext(spotCtx);

    // Use enRouteFacts directly — skips the 11-second AI generation step.
    // This cuts total latency from ~23 s down to ~12 s (TTS only), which
    // prevents the racing-API-calls problem that caused mid-sentence cutoffs.
    // The AI is still used for follow-up Q&A when the user speaks.
    const factsArr = spot.enRouteFacts ?? [];
    const rawText = factsArr.length > 0
      ? factsArr[Math.floor(Math.random() * factsArr.length)]
      : `${spot.name} — ${spot.description.slice(0, 120)}.`;
    const text = rawText.replace(/<[^>]*>/g, "").replace(/\[[^\]]*\]/g, "").trim();

    setCommentary(text);
    setConversation([{ role: "assistant", content: text }]);
    speakWithXAI(text);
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
  const isListening = guideState === "listening";
  const canPressMic = guideState === "idle" || guideState === "listening" || guideState === "narrating";

  return (
    <Animated.View style={[styles.container, { top: topOffset + 8, transform: [{ translateY: slideAnim }] }]}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: guideColor + "40", shadowColor: guideColor }]}>
        <View style={[styles.accentBar, { backgroundColor: guideColor }]} />
        <View style={styles.content}>

          {/* ── Header ── */}
          <View style={styles.topRow}>

            {/* Avatar with animated ring */}
            <Pressable
              onPress={() => { pendingAnnouncement && onSpotPress ? onSpotPress(pendingAnnouncement.spot.id) : router.push("/(tabs)/map"); hideOverlay(); }}
              style={styles.avatarWrapper}
            >
              <GuideRing color={ringColor} active={ringActive} pulse={ringPulse} />
              <Image
                source={guide.avatar}
                style={styles.avatar}
                contentFit="cover"
                contentPosition="top"
              />
            </Pressable>

            {/* Name + status */}
            <Pressable
              onPress={() => { pendingAnnouncement && onSpotPress ? onSpotPress(pendingAnnouncement.spot.id) : router.push("/(tabs)/map"); hideOverlay(); }}
              style={styles.headerInfo}
            >
              <View style={styles.nameRow}>
                <Text style={[styles.guideName, { color: guideColor }]}>{guide.name}</Text>
                <View style={[styles.enRouteBadge, { backgroundColor: guideColor + "20" }]}>
                  <Ionicons name="navigate" size={9} color={guideColor} />
                  <Text style={[styles.enRouteBadgeText, { color: guideColor }]}>EN ROUTE</Text>
                </View>
              </View>

              {/* Animated status chip */}
              {guideState !== "idle" && (
                <View style={styles.statusRow}>
                  {(guideState === "narrating" || guideState === "thinking") ? (
                    <DotsIndicator color={ringColor} />
                  ) : (
                    <View style={[styles.statusDot, { backgroundColor: ringColor }]} />
                  )}
                  <Text style={[styles.statusLabel, { color: ringColor }]}>
                    {cfg.label || (guideState === "narrating" ? "Narrating" : "")}
                  </Text>
                </View>
              )}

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
                  else if (commentaryRef.current) speakWithXAI(commentaryRef.current);
                  return next;
                });
              }}
              hitSlop={12}
              style={styles.iconBtn}
            >
              <Ionicons
                name={isMuted ? "volume-mute" : guideState === "narrating" ? "volume-high" : "volume-medium"}
                size={18}
                color={isMuted ? theme.textSecondary : guideColor}
              />
            </Pressable>

            {/* Close */}
            <Pressable onPress={hideOverlay} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          {/* ── Body: commentary or user speech ── */}
          {userSpeech && guideState !== "idle" ? (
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

          {/* ── Partner offer ── */}
          {pendingAnnouncement?.spot.hasPartnerOffer && pendingAnnouncement?.spot.promoCode && (
            <View style={styles.partnerRow}>
              <Text style={styles.partnerTitle}>🎟️ Partner Offer</Text>
              <Text style={styles.partnerCode}>{pendingAnnouncement.spot.promoCode}</Text>
            </View>
          )}

          {/* ── Bottom bar ── */}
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
                disabled={!canPressMic}
                style={[
                  styles.micBtn,
                  {
                    backgroundColor: isListening ? "#FF4444" + "18" : guideColor + "15",
                    borderColor: isListening ? "#FF4444" : guideColor + "55",
                    opacity: canPressMic ? 1 : 0.4,
                  },
                ]}
              >
                <Ionicons
                  name={isListening ? "stop-circle" : "mic"}
                  size={15}
                  color={isListening ? "#FF4444" : guideColor}
                />
                <Text style={[styles.micLabel, { color: isListening ? "#FF4444" : guideColor }]}>
                  {isListening ? "Done" : "Ask"}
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
  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarWrapper: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 38, height: 38, borderRadius: 19 },
  headerInfo: { flex: 1, gap: 2 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  guideName: { fontSize: 13, fontFamily: "Inter_700Bold" },
  enRouteBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  enRouteBadgeText: { fontSize: 8, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 1,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  spotName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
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
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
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
  partnerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFF8E7",
    borderColor: "#F5A623",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  partnerTitle: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#B8750A" },
  partnerCode: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#B8750A", letterSpacing: 0.8 },
});
