import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TextInput,
  Pressable,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Speech from "expo-speech";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { guides, Guide } from "@/constants/guides";
import { spots } from "@/constants/spots";
import { fetch } from "expo/fetch";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { useVoiceAgent } from "@/lib/useVoiceAgent";
import { useItinerary } from "@/contexts/ItineraryContext";
import { useProximity } from "@/contexts/ProximityContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useSubscription, isGuideFree } from "@/lib/revenuecat";
import PaywallModal from "@/components/PaywallModal";
import AnimatedGuideAvatar from "@/components/AnimatedGuideAvatar";
import { useState, useCallback, useRef, useMemo, useEffect } from "react";

interface Message {
  id: string;
  text: string;
  sender: "user" | "guide";
  timestamp: number;
}

function buildLocationContext(
  nearbySpots: Array<{ spot: { name: string; type: string }; distanceKm: number }>,
  approachingSpots: Array<{ spot: { name: string; type: string }; distanceKm: number }>,
  userLocation: { latitude: number; longitude: number } | null
): string | undefined {
  if (!userLocation && nearbySpots.length === 0 && approachingSpots.length === 0) return undefined;
  const lines: string[] = [
    "SILENT LOCATION CONTEXT — use this to inform your answers, never announce it:",
  ];
  if (nearbySpots.length > 0) {
    const names = nearbySpots
      .map((ps) => `${ps.spot.name} (${ps.spot.type}, ${Math.round(ps.distanceKm * 1000)}m away)`)
      .join(", ");
    lines.push(`User is currently near: ${names}`);
  }
  if (approachingSpots.length > 0) {
    const names = approachingSpots
      .slice(0, 3)
      .map((ps) => `${ps.spot.name} (${ps.spot.type}, ${Math.round(ps.distanceKm * 1000)}m away)`)
      .join(", ");
    lines.push(`Also nearby: ${names}`);
  }
  if (nearbySpots.length === 0 && approachingSpots.length === 0 && userLocation) {
    lines.push("Location active — user is not near any tracked spots.");
  }
  lines.push(
    "RULES: Do NOT say 'you are at X', 'you're near X', or repeat the location back to them. Use this knowledge silently — let it shape your suggestions, facts, and tips without ever announcing it. Never say 'I don't know where you are'."
  );
  return lines.join("\n");
}

const INITIAL_GREETINGS: Record<string, string> = {
  pono: "Oh oh oh! [giggle] You found me! I'm Pono, your honu guide to all six Hawaiian islands. I know every hidden beach, sacred trail, and cultural gem worth visiting. What are we exploring today?",
  asahi: "Eh, you made it. [chuckle] I'm Asahi — I know every trail, shortcut, and secret spot the tour buses will never find. Ask me anything about hiking, getting off the beaten path, or where the real Hawai'i hides. What you need?",
  leilani: "Oh, welcome... [pause] <soft>I'm Leilani.</soft> I'll show you the Hawai'i that gets under your skin — the beaches at golden hour, the stories behind the hulas, the ocean coves nobody else knows about. Where are you right now?",
  koa: "Hey. I'm Koa. Born and raised out here — I know these waters, these trails, and the best shave ice spots on every island. [chuckle] What are you trying to get into?",
};

function getGuideSystemPrompt(guide: Guide): string {
  return `You are ${guide.name}, an AI guide for Aina Adventures — covering all six Hawaiian Islands: O'ahu, Maui, Hawai'i Island, Kaua'i, Moloka'i, and Lāna'i.

${guide.description}

CONVERSATION RULES:
- NEVER open a reply with a greeting — no Aloha, no Hey, no Howzit at the start. Jump straight into your answer.
- You have ongoing memory of this conversation. Never re-introduce yourself. Pick up where you left off.
- Stay focused on the Hawaiian Islands. If they go off-topic, steer back naturally.
- NEVER ask which island the user is on — just answer based on what they mention, or give advice covering all islands if unspecified.
- Keep answers tight and conversational — under 180 words unless they ask for detail.
- Sprinkle Pidgin when it fits your character. Never force it.
- Be truthful. No made-up facts. If unsure, say so.`;
}

function findMentionedSpots(text: string) {
  const lower = text.toLowerCase();
  return spots.filter((s) => {
    const nameNorm = s.name.toLowerCase().replace(/[ʻ'']/g, "'");
    const textNorm = lower.replace(/[ʻ'']/g, "'");
    if (textNorm.includes(nameNorm)) return true;
    const shortName = nameNorm.split("(")[0].trim().split("/")[0].trim();
    if (shortName.length > 4 && textNorm.includes(shortName)) return true;
    return false;
  });
}

function fixHawaiianPronunciation(text: string): string {
  return text
    // ── Food & drink ──────────────────────────────────────────────────────
    .replace(/\bpoke\b/gi, "poh-kay")
    .replace(/\bpokes\b/gi, "poh-kays")
    .replace(/\blilikoi\b/gi, "lee-lee-koy")
    .replace(/\bhaupia\b/gi, "how-pee-ah")
    .replace(/\blaulau\b/gi, "low-low")
    .replace(/\bmalasada(s?)\b/gi, (_, s) => "mah-lah-SAH-dah" + s)
    .replace(/\bmanapua\b/gi, "mah-nah-POO-ah")
    .replace(/\bkalua\b/gi, "kah-LOO-ah")
    .replace(/\bpupus\b/gi, "POO-poos")
    .replace(/\bpupu\b/gi, "POO-poo")
    .replace(/\blimu\b/gi, "LEE-moo")
    .replace(/\bkalo\b/gi, "KAH-loh")
    // ── Common Hawaiian words ──────────────────────────────────────────────
    .replace(/\bmahalo\b/gi, "mah-HAH-loh")
    .replace(/\bohana\b/gi, "oh-HAH-nah")
    .replace(/\bheiau(s?)\b/gi, (_, s) => "HEY-ow" + s)
    .replace(/\bluau(s?)\b/gi, (_, s) => "LOO-ow" + s)
    .replace(/\bhonu\b/gi, "HOH-noo")
    .replace(/\bkeiki\b/gi, "KAY-kee")
    .replace(/\bkapu\b/gi, "KAH-poo")
    .replace(/\bnene\b/gi, "NAY-nay")
    .replace(/\bkahuna\b/gi, "kah-HOO-nah")
    .replace(/\bwahine\b/gi, "wah-HEE-neh")
    .replace(/\bukulele\b/gi, "oo-koo-LEH-leh")
    .replace(/\bmenehune\b/gi, "meh-neh-HOO-neh")
    .replace(/\bmoolelo\b/gi, "moh-OH-leh-loh")
    .replace(/\bmo'olelo\b/gi, "moh-OH-leh-loh")
    .replace(/\bkuleana\b/gi, "koo-leh-AH-nah")
    .replace(/\bmauka\b/gi, "MOW-kah")
    .replace(/\bmakai\b/gi, "mah-KAH-ee")
    .replace(/\bhalau\b/gi, "hah-LOW")
    .replace(/\bpau hana\b/gi, "pow HAH-nah")
    .replace(/\bmoana\b/gi, "moh-AH-nah")
    .replace(/\baina\b/gi, "EYE-nah")
    .replace(/\baloha\b/gi, "ah-LOH-hah")
    .replace(/\bmana\b/gi, "MAH-nah")
    .replace(/\bwikiwiki\b/gi, "VEE-kee-VEE-kee")
    .replace(/\bmele\b/gi, "MEH-leh")
    .replace(/\balii\b/gi, "ah-LEE-ee")
    .replace(/\bakua\b/gi, "ah-KOO-ah")
    .replace(/\bpueo\b/gi, "poo-EH-oh")
    // ── Islands ────────────────────────────────────────────────────────────
    .replace(/\bOahu\b/gi, "oh-AH-hoo")
    .replace(/\bKauai\b/gi, "kah-WAH-ee")
    .replace(/\bLanai\b/gi, "lah-NAH-ee")
    .replace(/\bMolokai\b/gi, "moh-loh-KAH-ee")
    // ── Place names (O'ahu) ────────────────────────────────────────────────
    .replace(/\bHaleakala\b/gi, "hah-lay-ah-kah-LAH")
    .replace(/\bHanauma\b/gi, "hah-NOW-mah")
    .replace(/\bIolani\b/gi, "ee-oh-LAH-nee")
    .replace(/\bKamehameha\b/gi, "kah-meh-hah-MEH-hah")
    .replace(/\bKaanapali\b/gi, "kah-ah-nah-PAH-lee")
    .replace(/\bKealakekua\b/gi, "keh-ah-lah-KEH-koo-ah")
    .replace(/\bWaikiki\b/gi, "why-kee-KEE")
    .replace(/\bWaimea\b/gi, "why-MAY-ah")
    .replace(/\bLanikai\b/gi, "lah-nee-KAH-ee")
    .replace(/\bManoa\b/gi, "mah-NOH-ah")
    .replace(/\bKailua\b/gi, "kye-LOO-ah")
    .replace(/\bNuuanu\b/gi, "noo-OO-ah-noo")
    .replace(/\bKahekili\b/gi, "kah-heh-KEE-lee")
    .replace(/\bHalawa\b/gi, "HAH-lah-wah")
    .replace(/\bKokoHead\b/gi, "KOH-koh-HED")
    .replace(/\bMakapuu\b/gi, "mah-kah-POO-oo")
    .replace(/\bWaimanalo\b/gi, "why-mah-NAH-loh")
    .replace(/\bPupukea\b/gi, "poo-poo-KEH-ah")
    .replace(/\bPunaluu\b/gi, "poo-nah-LOO-oo")
    .replace(/\bKahe\b/gi, "KAH-heh")
    // ── Place names (Maui) ─────────────────────────────────────────────────
    .replace(/\bLahaina\b/gi, "lah-HY-nah")
    .replace(/\bMakena\b/gi, "mah-KAY-nah")
    .replace(/\bMolokini\b/gi, "moh-loh-KEE-nee")
    .replace(/\bKihei\b/gi, "KEE-hay")
    .replace(/\bWailea\b/gi, "why-LAY-ah")
    .replace(/\bPaia\b/gi, "pah-EE-ah")
    .replace(/\bKapalua\b/gi, "kah-pah-LOO-ah")
    .replace(/\bHanalei\b/gi, "hah-nah-LAY")
    .replace(/\bPipiwai\b/gi, "pee-pee-WHY")
    .replace(/\bLimahuli\b/gi, "lee-mah-HOO-lee")
    .replace(/\bWaianapanapa\b/gi, "why-AH-nah-pah-NAH-pah")
    .replace(/\bKeanae\b/gi, "keh-AH-nay")
    .replace(/\bOheho\b/gi, "oh-HEH-oh")
    .replace(/\bLumahai\b/gi, "loo-mah-HAH-ee")
    // ── Place names (Kaua'i) ───────────────────────────────────────────────
    .replace(/\bPoipu\b/gi, "POY-poo")
    .replace(/\bNapali\b/gi, "nah-PAH-lee")
    .replace(/\bKalalau\b/gi, "kah-lah-LOW")
    .replace(/\bWailua\b/gi, "why-LOO-ah")
    .replace(/\bPuuo\b/gi, "POO-oh")
    // ── Place names (Big Island) ───────────────────────────────────────────
    .replace(/\bKilauea\b/gi, "kee-low-AY-ah")
    .replace(/\bMauna Kea\b/gi, "MOW-nah KAY-ah")
    .replace(/\bMauna Loa\b/gi, "MOW-nah LOH-ah")
    .replace(/\bWaipio\b/gi, "why-PEE-oh")
    .replace(/\bPololu\b/gi, "poh-loh-LOO")
    .replace(/\bHapuna\b/gi, "hah-POO-nah")
    .replace(/\bKohala\b/gi, "koh-HAH-lah")
    .replace(/\bWaikoloa\b/gi, "why-koh-LOH-ah")
    .replace(/\bNahuku\b/gi, "nah-HOO-koo")
    .replace(/\bAkaka\b/gi, "ah-KAH-kah")
    .replace(/\bKealakekua\b/gi, "keh-ah-lah-KEH-koo-ah")
    .replace(/\bPapakolea\b/gi, "pah-pah-koh-LEH-ah")
    .replace(/\bPapohaku\b/gi, "pah-poh-HAH-koo")
    // ── Place names (Moloka'i & Lāna'i) ───────────────────────────────────
    .replace(/\bKalaupapa\b/gi, "kah-lah-oo-PAH-pah")
    .replace(/\bHulupoe\b/gi, "hoo-loo-POH-ay")
    .replace(/\bMunro\b/gi, "MOON-roh");
}

function stripSpeechTags(text: string): string {
  return text
    .replace(/\[[\w-]+\]/g, "")
    .replace(/<\/?[\w-]+>/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function prepareTTSText(text: string): string {
  return fixHawaiianPronunciation(stripSpeechTags(text));
}

function MessageBubble({
  message,
  guide,
  onAddToItinerary,
  isInItinerary,
}: {
  message: Message;
  guide: Guide;
  onAddToItinerary?: (spotId: string) => void;
  isInItinerary?: (spotId: string) => boolean;
}) {
  const isUser = message.sender === "user";
  const mentioned = !isUser ? findMentionedSpots(message.text) : [];
  const displayText = isUser ? message.text : stripSpeechTags(message.text);

  return (
    <View style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowGuide]}>
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.bubbleUser, { backgroundColor: guide.color }]
            : [styles.bubbleGuide, { backgroundColor: "rgba(0,0,0,0.55)" }],
        ]}
      >
        {!isUser && (
          <Text style={[styles.bubbleName, { color: guide.color }]}>{guide.name}</Text>
        )}
        <Text style={[styles.bubbleText, { color: "#FFFFFF" }]}>{displayText}</Text>
        {mentioned.length > 0 && onAddToItinerary && (
          <View style={styles.spotChips}>
            {mentioned.map((spot) => {
              const added = isInItinerary?.(spot.id);
              return (
                <Pressable
                  key={spot.id}
                  style={[styles.spotChip, added && styles.spotChipAdded]}
                  onPress={() => !added && onAddToItinerary(spot.id)}
                >
                  <Ionicons
                    name={added ? "checkmark-circle" : "add-circle"}
                    size={14}
                    color={added ? "#4CAF50" : "#FFF"}
                  />
                  <Text style={[styles.spotChipText, added && styles.spotChipTextAdded]}>
                    {spot.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

function TypingIndicator({ guide }: { guide: Guide }) {
  return (
    <View style={[styles.bubbleRow, styles.bubbleRowGuide]}>
      <View style={[styles.bubble, styles.bubbleGuide, { backgroundColor: "rgba(0,0,0,0.55)" }]}>
        <View style={styles.typingDots}>
          <ActivityIndicator size="small" color={guide.color} />
          <Text style={styles.typingText}>{guide.name} is thinking...</Text>
        </View>
      </View>
    </View>
  );
}

function VoiceTranscriptBubble({
  transcript,
  guide,
}: {
  transcript: { id: string; role: string; text: string; interrupted?: boolean };
  guide: Guide;
}) {
  const isUser = transcript.role === "user";
  if (!transcript.text) return null;
  return (
    <View
      style={[
        styles.bubbleRow,
        isUser ? styles.bubbleRowUser : styles.bubbleRowGuide,
        transcript.interrupted && { opacity: 0.5 },
      ]}
    >
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.bubbleUser, { backgroundColor: guide.color }]
            : [styles.bubbleGuide, { backgroundColor: "rgba(0,0,0,0.55)" }],
        ]}
      >
        {!isUser && (
          <Text style={[styles.bubbleName, { color: guide.color }]}>{guide.name}</Text>
        )}
        <Text style={[styles.bubbleText, { color: "#FFFFFF" }]}>{stripSpeechTags(transcript.text)}</Text>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { guideId, mode: initialMode } = useLocalSearchParams<{
    guideId: string;
    mode?: string;
  }>();
  const { isSubscribed } = useSubscription();
  const [showPaywall, setShowPaywall] = useState(false);

  const guide = guides.find((g) => g.id === guideId);

  if (!guide) {
    return (
      <View style={styles.container}>
        <Text style={{ color: "#FFF" }}>Guide not found</Text>
      </View>
    );
  }

  const guideLocked = !isSubscribed && !isGuideFree(guide.id);

  if (guideLocked) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center", padding: 32 }]}>
        <Ionicons name="lock-closed" size={48} color="#FFF" style={{ marginBottom: 16 }} />
        <Text style={{ color: "#FFF", fontSize: 20, fontFamily: "Inter_700Bold", textAlign: "center", marginBottom: 8 }}>
          {guide.name} is a Premium Guide
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center", marginBottom: 24 }}>
          Unlock all AI guides to chat with {guide.name}
        </Text>
        <Pressable
          style={{ backgroundColor: "#0891B2", paddingHorizontal: 32, paddingVertical: 14, borderRadius: 16 }}
          onPress={() => setShowPaywall(true)}
        >
          <Text style={{ color: "#FFF", fontSize: 16, fontFamily: "Inter_700Bold" }}>Unlock Guides</Text>
        </Pressable>
        <Pressable style={{ marginTop: 16, padding: 8 }} onPress={() => router.back()}>
          <Text style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, fontFamily: "Inter_500Medium" }}>Go Back</Text>
        </Pressable>
        <PaywallModal visible={showPaywall} onClose={() => setShowPaywall(false)} onSuccess={() => setShowPaywall(false)} />
      </View>
    );
  }

  return <ChatScreenContent guide={guide} initialMode={initialMode ?? ""} />;
}

function ChatScreenContent({ guide, initialMode }: { guide: Guide; initialMode: string }) {
  useKeepAwake();
  const guideId = guide.id;
  const insets = useSafeAreaInsets();
  const { addItem, isSpotInItinerary } = useItinerary();
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [chatMode, setChatMode] = useState<"text" | "voice">(initialMode === "voice" ? "voice" : "text");
  const conversationRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const scrollViewRef = useRef<ScrollView>(null);

  const { setActiveGuideId, nearbySpots, approachingSpots, userLocation } = useProximity();
  const { isSubscribed } = useSubscription();
  const { language } = useSettings();
  const [showPaywall, setShowPaywall] = useState(false);
  const [dailyLimitReached, setDailyLimitReached] = useState(false);

  useEffect(() => {
    if (isSubscribed) {
      setDailyLimitReached(false);
      return;
    }
    const checkUsage = async () => {
      try {
        const res = await apiRequest("GET", "/api/usage");
        const data = await res.json();
        if (data.remaining > 0) {
          setDailyLimitReached(false);
        } else {
          setDailyLimitReached(true);
        }
      } catch {}
    };
    checkUsage();
  }, [isSubscribed]);

  useEffect(() => {
    if (guideId) setActiveGuideId(guideId);
  }, [guideId]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    import("expo-av").then(({ Audio }) => {
      Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
      }).catch(() => {});
    });
  }, []);

  const MEMORY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  // Load persisted conversation history on mount
  useEffect(() => {
    if (!guideId) return;
    const load = async () => {
      try {
        const [savedMsgs, savedConvo, savedTs] = await Promise.all([
          AsyncStorage.getItem(`@aina_msgs_${guideId}`),
          AsyncStorage.getItem(`@aina_convo_${guideId}`),
          AsyncStorage.getItem(`@aina_convo_ts_${guideId}`),
        ]);

        // Wipe memory if it's older than 7 days
        const ts = savedTs ? parseInt(savedTs, 10) : 0;
        const expired = Date.now() - ts > MEMORY_TTL_MS;
        if (expired && (savedMsgs || savedConvo)) {
          await Promise.all([
            AsyncStorage.removeItem(`@aina_msgs_${guideId}`),
            AsyncStorage.removeItem(`@aina_convo_${guideId}`),
            AsyncStorage.removeItem(`@aina_convo_ts_${guideId}`),
          ]);
        } else if (savedMsgs && savedConvo) {
          const parsedMsgs: Message[] = JSON.parse(savedMsgs);
          const parsedConvo: Array<{ role: "user" | "assistant"; content: string }> = JSON.parse(savedConvo);
          if (parsedMsgs.length > 0) {
            setMessages(parsedMsgs);
            conversationRef.current = parsedConvo;
            setHistoryLoaded(true);
            return;
          }
        }
      } catch {}
      // No history — stream a live AI greeting
      setHistoryLoaded(true);
      const greetId = "initial-" + guideId;
      setMessages([{ id: greetId, text: "▋", sender: "guide", timestamp: Date.now() }]);

      try {
        const greetUrl = new URL(`/api/chat/greet?guideId=${guideId}&language=${language}`, getApiUrl()).toString();
        const greetRes = await fetch(greetUrl);
        if (!greetRes.ok || !greetRes.body) throw new Error("greet failed");
        const reader = greetRes.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";
          for (const part of parts) {
            const line = part.startsWith("data: ") ? part.slice(6) : part;
            if (!line.trim()) continue;
            try {
              const parsed = JSON.parse(line);
              if (parsed.c) {
                accumulated += parsed.c;
                setMessages([{ id: greetId, text: accumulated + "▋", sender: "guide", timestamp: Date.now() }]);
              }
              if (parsed.done) {
                const finalText = parsed.fullText || accumulated;
                const greetMsg: Message = { id: greetId, text: finalText, sender: "guide", timestamp: Date.now() };
                const greetConvo = [{ role: "assistant" as const, content: finalText }];
                setMessages([greetMsg]);
                conversationRef.current = greetConvo;
                await AsyncStorage.setItem(`@aina_msgs_${guideId}`, JSON.stringify([greetMsg]));
                await AsyncStorage.setItem(`@aina_convo_${guideId}`, JSON.stringify(greetConvo));
                await AsyncStorage.setItem(`@aina_convo_ts_${guideId}`, Date.now().toString());
                speakReplyRef.current(finalText);
              }
            } catch {}
          }
        }
      } catch {
        // Fallback to static greeting if network fails
        const fallback = INITIAL_GREETINGS[guideId] || `Aloha! I'm your guide to Hawai'i. What would you like to explore?`;
        const greetMsg: Message = { id: greetId, text: fallback, sender: "guide", timestamp: Date.now() };
        const greetConvo = [{ role: "assistant" as const, content: fallback }];
        setMessages([greetMsg]);
        conversationRef.current = greetConvo;
        await AsyncStorage.setItem(`@aina_msgs_${guideId}`, JSON.stringify([greetMsg]));
        await AsyncStorage.setItem(`@aina_convo_${guideId}`, JSON.stringify(greetConvo));
        await AsyncStorage.setItem(`@aina_convo_ts_${guideId}`, Date.now().toString());
        speakReplyRef.current(fallback);
      }
    };
    load();
  }, [guideId]);

  const saveHistory = useCallback(async (msgs: Message[], convo: Array<{ role: "user" | "assistant"; content: string }>) => {
    if (!guideId) return;
    try {
      await Promise.all([
        AsyncStorage.setItem(`@aina_msgs_${guideId}`, JSON.stringify(msgs)),
        AsyncStorage.setItem(`@aina_convo_${guideId}`, JSON.stringify(convo)),
      ]);
    } catch {}
  }, [guideId]);

  const clearChat = useCallback(async () => {
    if (!guideId) return;
    await Promise.all([
      AsyncStorage.removeItem(`@aina_msgs_${guideId}`),
      AsyncStorage.removeItem(`@aina_convo_${guideId}`),
      AsyncStorage.removeItem(`@aina_convo_ts_${guideId}`),
    ]);
    conversationRef.current = [];
    const greetId = "initial-" + guideId + "-" + Date.now();
    setMessages([{ id: greetId, text: "▋", sender: "guide", timestamp: Date.now() }]);

    try {
      const greetUrl = new URL(`/api/chat/greet?guideId=${guideId}&language=${language}`, getApiUrl()).toString();
      const greetRes = await fetch(greetUrl);
      if (!greetRes.ok || !greetRes.body) throw new Error("greet failed");
      const reader = greetRes.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.startsWith("data: ") ? part.slice(6) : part;
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.c) {
              accumulated += parsed.c;
              setMessages([{ id: greetId, text: accumulated + "▋", sender: "guide", timestamp: Date.now() }]);
            }
            if (parsed.done) {
              const finalText = parsed.fullText || accumulated;
              const greetMsg: Message = { id: greetId, text: finalText, sender: "guide", timestamp: Date.now() };
              const greetConvo = [{ role: "assistant" as const, content: finalText }];
              setMessages([greetMsg]);
              conversationRef.current = greetConvo;
              await AsyncStorage.setItem(`@aina_msgs_${guideId}`, JSON.stringify([greetMsg]));
              await AsyncStorage.setItem(`@aina_convo_${guideId}`, JSON.stringify(greetConvo));
              await AsyncStorage.setItem(`@aina_convo_ts_${guideId}`, Date.now().toString());
            }
          } catch {}
        }
      }
    } catch {
      const fallback = INITIAL_GREETINGS[guideId] || `Aloha! What would you like to explore?`;
      const greetMsg: Message = { id: greetId, text: fallback, sender: "guide", timestamp: Date.now() };
      setMessages([greetMsg]);
      conversationRef.current = [{ role: "assistant" as const, content: fallback }];
      await AsyncStorage.setItem(`@aina_msgs_${guideId}`, JSON.stringify([greetMsg]));
      await AsyncStorage.setItem(`@aina_convo_${guideId}`, JSON.stringify([{ role: "assistant" as const, content: fallback }]));
      await AsyncStorage.setItem(`@aina_convo_ts_${guideId}`, Date.now().toString());
    }
  }, [guideId, language]);

  const voiceAgent = useVoiceAgent({
    guideId: guide.id,
    guideName: guide.name,
    voice: guide.voice,
    systemPrompt: getGuideSystemPrompt(guide),
  });

  const [isSpeakingTTS, setIsSpeakingTTS] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const openVoiceChat = useCallback(() => {
    router.push({
      pathname: "/voice/[guideId]",
      params: {
        guideId: guide.id,
        guideName: guide.name,
        guideColor: guide.color,
        voice: guide.voice,
      },
    });
  }, [guide]);


  const recordingRef = useRef<any>(null);
  const soundRef = useRef<any>(null);

  const stopCurrentSound = useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
      } catch {}
      soundRef.current = null;
    }
    Speech.stop();
  }, []);

  const speakReplyRef = useRef<(text: string) => Promise<void>>(async () => {});

  const speakReply = useCallback(async (text: string) => {
    if (Platform.OS === "web" || ttsMuted) return;
    await stopCurrentSound();
    setIsSpeakingTTS(true);

    try {
      const ttsUrl = new URL("/api/tts", getApiUrl()).toString();
      const ttsRes = await apiRequest("POST", ttsUrl, { text, guideId: guide.id });
      const { audioUrl } = await ttsRes.json();

      const { Audio } = await import("expo-av");
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
      const fullAudioUrl = new URL(audioUrl, getApiUrl()).toString();
      const { sound } = await Audio.Sound.createAsync({ uri: fullAudioUrl }, { shouldPlay: true });
      soundRef.current = sound;
      sound.setOnPlaybackStatusUpdate((status: any) => {
        if (status.isLoaded && status.didJustFinish) {
          setIsSpeakingTTS(false);
          sound.unloadAsync().catch(() => {});
          soundRef.current = null;
        }
      });
    } catch (e) {
      console.warn("xAI TTS failed, using device TTS:", e);
      Speech.speak(prepareTTSText(text), {
        language: "en-US",
        pitch: guide.id === "pono" ? 1.3 : guide.id === "asahi" ? 1.15 : guide.id === "leilani" ? 1.2 : 0.95,
        rate: 0.9,
        onDone: () => setIsSpeakingTTS(false),
        onStopped: () => setIsSpeakingTTS(false),
        onError: () => setIsSpeakingTTS(false),
      });
    }
  }, [guide.id, ttsMuted, stopCurrentSound]);

  useEffect(() => { speakReplyRef.current = speakReply; }, [speakReply]);

  useEffect(() => {
    return () => {
      stopCurrentSound();
    };
  }, [stopCurrentSound]);

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 34 : insets.bottom;

  const sendText = useCallback(async (text: string) => {
    if (!text || isLoading) return;

    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    const msgId = Date.now().toString(36) + Math.random().toString(36).slice(2);

    const userMsg: Message = {
      id: msgId + "-u",
      text,
      sender: "user",
      timestamp: Date.now(),
    };

    setMessages((prev) => [userMsg, ...prev]);
    setInputText("");
    setIsLoading(true);

    conversationRef.current.push({ role: "user", content: text });

    const streamMsgId = msgId + "-g";
    setMessages((prev) => [{ id: streamMsgId, text: "▋", sender: "guide", timestamp: Date.now() }, ...prev]);

    const abortController = new AbortController();
    let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
    const INACTIVITY_TIMEOUT_MS = 20000;

    const resetInactivity = () => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(() => abortController.abort("inactivity"), INACTIVITY_TIMEOUT_MS);
    };

    try {
      const locationCtx = buildLocationContext(nearbySpots, approachingSpots, userLocation);
      const { getDeviceId } = await import("@/lib/deviceId");
      const deviceId = await getDeviceId();
      const streamUrl = new URL("/api/chat/stream", getApiUrl()).toString();

      resetInactivity();

      const streamRes = await fetch(streamUrl, {
        method: "POST",
        signal: abortController.signal,
        headers: {
          "Content-Type": "application/json",
          "x-device-id": deviceId,
          ...(isSubscribed ? { "x-is-subscriber": "true" } : {}),
        },
        body: JSON.stringify({
          guideId: guide.id,
          messages: conversationRef.current,
          language,
          ...(locationCtx ? { locationContext: locationCtx } : {}),
        }),
      });

      if (!streamRes.ok) {
        const errData = await streamRes.json().catch(() => ({}));
        throw new Error(errData.error || `${streamRes.status}`);
      }

      const reader = (streamRes.body as any).getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          resetInactivity();
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const parsed = JSON.parse(line.slice(6));
              if (parsed.error) throw new Error(parsed.error);
              if (parsed.c) {
                accumulated += parsed.c;
                setMessages((prev) =>
                  prev.map((m) => (m.id === streamMsgId ? { ...m, text: accumulated + "▋" } : m))
                );
              }
              if (parsed.done) {
                if (inactivityTimer) clearTimeout(inactivityTimer);
                const replyText = parsed.fullText || accumulated;
                conversationRef.current.push({ role: "assistant", content: replyText });
                setMessages((prev) => {
                  const updated = prev.map((m) => (m.id === streamMsgId ? { ...m, text: replyText } : m));
                  saveHistory(updated, conversationRef.current);
                  return updated;
                });
                speakReply(replyText);
              }
            } catch (parseErr: any) {
              if (parseErr.message && !parseErr.message.includes("JSON")) throw parseErr;
            }
          }
        }
      } finally {
        reader.cancel().catch(() => {});
      }
    } catch (err: any) {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      console.error("Chat error:", err.message);

      let fallbackReply: string;
      const errMsg = err.message || "";

      if (errMsg.includes("daily_limit") || errMsg.includes("429")) {
        fallbackReply = `You've used up your 10 free trial messages. Subscribe to keep chatting with all the guides!`;
        setDailyLimitReached(true);
      } else if (errMsg.includes("premium_required") || errMsg.includes("403")) {
        fallbackReply = `${guide.name} is a premium guide. Subscribe to unlock all guides!`;
      } else {
        fallbackReply = guide.echoReplies[Math.floor(Math.random() * guide.echoReplies.length)];
      }

      conversationRef.current.push({ role: "assistant", content: fallbackReply });

      setMessages((prev) => {
        const hasPlaceholder = prev.some((m) => m.id === streamMsgId);
        const updated = hasPlaceholder
          ? prev.map((m) => (m.id === streamMsgId ? { ...m, text: fallbackReply } : m))
          : [{ id: streamMsgId, text: fallbackReply, sender: "guide" as const, timestamp: Date.now() }, ...prev];
        saveHistory(updated, conversationRef.current);
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  }, [guide, isLoading, isSubscribed, speakReply, saveHistory, nearbySpots, approachingSpots, userLocation, language]);

  const sendMessage = useCallback(async () => {
    const text = inputText.trim();
    if (text) await sendText(text);
  }, [inputText, sendText]);

  const startRecording = useCallback(async () => {
    if (Platform.OS === "web") return;
    try {
      await stopCurrentSound();
      const { Audio } = await import("expo-av");
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) return;

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.LOW_QUALITY
      );

      recordingRef.current = recording;
      setIsRecording(true);
    } catch (e) {
      console.warn("Recording not available:", e);
      setIsRecording(false);
    }
  }, [stopCurrentSound]);

  const stopRecordingAndTranscribe = useCallback(async () => {
    if (!recordingRef.current) return;
    try {
      setIsRecording(false);
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;

      if (!uri) return;

      const { Audio } = await import("expo-av");
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      const formData = new FormData();
      formData.append("audio", {
        uri,
        type: "audio/m4a",
        name: "recording.m4a",
      } as any);

      const baseUrl = getApiUrl();
      const response = await fetch(new URL("/api/transcribe", baseUrl).toString(), {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        if (data.text && data.text.trim()) {
          sendText(data.text.trim());
        }
      }
    } catch (e) {
      console.error("Transcription error:", e);
    }
  }, [sendText]);

  const renderListHeader = useCallback(() => {
    if (!isLoading) return null;
    return <TypingIndicator guide={guide} />;
  }, [isLoading, guide]);

  const handleMicPress = useCallback(() => {
    if (Platform.OS !== "web") {
      if (isRecording) {
        stopRecordingAndTranscribe();
      } else {
        startRecording();
      }
    } else {
      if (voiceAgent.status === "active") {
        voiceAgent.disconnect();
      } else if (voiceAgent.status === "idle" || voiceAgent.status === "error") {
        voiceAgent.connect();
      }
    }
  }, [voiceAgent, isRecording, startRecording, stopRecordingAndTranscribe]);

  const toggleMode = useCallback(() => {
    if (Platform.OS !== "web") {
      // On native — navigate to the dedicated voice chat screen
      openVoiceChat();
      return;
    }
    if (chatMode === "voice" && voiceAgent.status === "active") {
      voiceAgent.disconnect();
    }
    setChatMode((prev) => (prev === "text" ? "voice" : "text"));
  }, [chatMode, voiceAgent]);

  const isVoiceActive = voiceAgent.status === "active" || voiceAgent.status === "connecting";

  return (
    <View style={[styles.container, { backgroundColor: guide.color + "30" }]}>
      <AnimatedGuideAvatar
        guide={guide}
        isSpeaking={isLoading || isSpeakingTTS || (chatMode === "voice" && isVoiceActive)}
        isListening={chatMode === "voice" && !isVoiceActive}
      />

      <LinearGradient
        colors={[
          "transparent",
          "transparent",
          "rgba(0,0,0,0.6)",
          "rgba(0,0,0,0.85)",
        ]}
        locations={[0, 0.4, 0.65, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <View style={[styles.chatHeader, { paddingTop: topPadding + 8 }]}>
          <Pressable
            style={styles.backButton}
            onPress={() => {
              if (voiceAgent.status === "active") voiceAgent.disconnect();
              router.back();
            }}
            hitSlop={10}
          >
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerInfo}>
            <Text style={styles.headerName}>{guide.name}</Text>
            {chatMode === "voice" && (Platform.OS !== "web" ? isRecording : isVoiceActive) && (
              <Text style={[styles.headerStatus, { color: guide.color }]}>
                {Platform.OS !== "web" ? "Recording..." : "Listening..."}
              </Text>
            )}
            {chatMode === "text" && isLoading && (
              <Text style={[styles.headerStatus, { color: guide.color }]}>
                Typing...
              </Text>
            )}
          </View>
          <Pressable
            style={[styles.modeToggle, { backgroundColor: "rgba(255,255,255,0.08)" }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              clearChat();
            }}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={17} color="rgba(255,255,255,0.5)" />
          </Pressable>
          {chatMode === "text" && Platform.OS !== "web" && (
            <Pressable
              style={[
                styles.modeToggle,
                {
                  backgroundColor: ttsMuted
                    ? "rgba(255,255,255,0.05)"
                    : guide.color + "30",
                },
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (!ttsMuted) stopCurrentSound();
                setTtsMuted((m) => !m);
              }}
              hitSlop={8}
            >
              <Ionicons
                name={ttsMuted ? "volume-mute" : "volume-high"}
                size={18}
                color={ttsMuted ? "rgba(255,255,255,0.3)" : "#FFFFFF"}
              />
            </Pressable>
          )}
          <Pressable
            style={[
              styles.modeToggle,
              {
                backgroundColor:
                  chatMode === "voice" ? guide.color + "30" : "rgba(255,255,255,0.1)",
              },
            ]}
            onPress={toggleMode}
            hitSlop={8}
          >
            <Ionicons
              name={chatMode === "voice" ? "chatbubble" : "mic"}
              size={18}
              color={chatMode === "voice" ? guide.color : "#FFFFFF"}
            />
          </Pressable>
        </View>

        {chatMode === "text" ? (
          <>
            <FlatList
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <MessageBubble
                  message={item}
                  guide={guide}
                  onAddToItinerary={addItem}
                  isInItinerary={isSpotInItinerary}
                />
              )}
              inverted
              contentContainerStyle={styles.messageList}
              scrollEnabled={!!messages.length}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={renderListHeader}
              ListEmptyComponent={
                <View style={styles.emptyChat}>
                  <Text style={styles.emptyChatTitle}>
                    Talk story with {guide.name}
                  </Text>
                </View>
              }
            />

            <View style={[styles.inputContainer, { paddingBottom: bottomPadding + 8 }]}>
              {dailyLimitReached && !isSubscribed ? (
                <Pressable
                  style={styles.limitBanner}
                  onPress={() => setShowPaywall(true)}
                >
                  <Ionicons name="lock-closed" size={16} color="#FF9800" />
                  <Text style={styles.limitBannerText}>
                    Daily limit reached — Upgrade for unlimited
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#FF9800" />
                </Pressable>
              ) : (
                <View style={styles.inputWrapper}>
                  {Platform.OS !== "web" && (
                    <Pressable
                      style={[
                        styles.micInputButton,
                        {
                          backgroundColor: isRecording ? "#FF4444" : "rgba(255,255,255,0.1)",
                        },
                      ]}
                      onPress={isRecording ? stopRecordingAndTranscribe : startRecording}
                      hitSlop={6}
                    >
                      <Ionicons
                        name={isRecording ? "stop" : "mic"}
                        size={20}
                        color={isRecording ? "#FFFFFF" : "rgba(255,255,255,0.7)"}
                      />
                    </Pressable>
                  )}
                  <TextInput
                    style={styles.input}
                    placeholder={isRecording ? "Listening..." : `Message ${guide.name}...`}
                    placeholderTextColor="rgba(255,255,255,0.5)"
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                    maxLength={500}
                    returnKeyType="default"
                    editable={!isLoading && !isRecording}
                  />
                  <Pressable
                    style={[
                      styles.sendButton,
                      {
                        backgroundColor:
                          inputText.trim() && !isLoading ? guide.color : guide.color + "40",
                      },
                    ]}
                    onPress={sendMessage}
                    disabled={!inputText.trim() || isLoading}
                  >
                    <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
                  </Pressable>
                </View>
              )}
            </View>
          </>
        ) : (
          <>
            <View style={styles.voiceSpacer} />

            <ScrollView
              ref={scrollViewRef}
              style={styles.voiceTranscriptScroll}
              contentContainerStyle={styles.voiceTranscriptContent}
              onContentSizeChange={() =>
                scrollViewRef.current?.scrollToEnd({ animated: true })
              }
            >
              {Platform.OS !== "web"
                ? [...messages].reverse().map((m) => (
                    <VoiceTranscriptBubble
                      key={m.id}
                      transcript={{ id: m.id, role: m.sender === "user" ? "user" : "assistant", text: m.text }}
                      guide={guide}
                    />
                  ))
                : voiceAgent.transcripts.map((t) => (
                    <VoiceTranscriptBubble key={t.id} transcript={t} guide={guide} />
                  ))}
            </ScrollView>

            {isLoading && Platform.OS !== "web" && (
              <View style={styles.voiceErrorBanner}>
                <ActivityIndicator size="small" color={guide.color} />
                <Text style={[styles.voiceErrorText, { color: guide.color }]}>{guide.name} is thinking...</Text>
              </View>
            )}

            {voiceAgent.error && Platform.OS === "web" && (
              <View style={styles.voiceErrorBanner}>
                <Ionicons name="warning" size={16} color="#FF6B6B" />
                <Text style={styles.voiceErrorText}>{voiceAgent.error}</Text>
              </View>
            )}

            <View style={[styles.voiceControls, { paddingBottom: bottomPadding + 16 }]}>
              <Pressable
                style={[
                  styles.micButton,
                  {
                    backgroundColor:
                      Platform.OS !== "web"
                        ? isRecording ? "#FF4444" : guide.color
                        : isVoiceActive ? "#FF4444" : guide.color,
                    transform: [
                      {
                        scale:
                          Platform.OS !== "web"
                            ? isRecording ? 1.15 : 1
                            : isVoiceActive ? 1 + voiceAgent.micLevel * 0.4 : 1,
                      },
                    ],
                  },
                ]}
                onPress={handleMicPress}
                testID="voice-mic-button"
              >
                {Platform.OS !== "web" ? (
                  <Ionicons
                    name={isRecording ? "stop" : "mic"}
                    size={32}
                    color="#FFFFFF"
                  />
                ) : voiceAgent.status === "connecting" ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={isVoiceActive ? "stop" : "mic"}
                    size={32}
                    color="#FFFFFF"
                  />
                )}
              </Pressable>
              <Text style={styles.micLabel}>
                {Platform.OS !== "web"
                  ? isRecording
                    ? "Tap to send"
                    : isLoading
                    ? `${guide.name} is thinking...`
                    : `Tap to speak`
                  : voiceAgent.status === "connecting"
                  ? "Connecting..."
                  : isVoiceActive
                  ? "Tap to stop"
                  : `Talk story with ${guide.name}`}
              </Text>
            </View>
          </>
        )}
      </KeyboardAvoidingView>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  overlay: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
  },
  headerStatus: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  modeToggle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  messageList: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexGrow: 1,
  },
  bubbleRow: {
    flexDirection: "row",
    marginBottom: 10,
    maxWidth: "85%",
  },
  bubbleRowUser: {
    alignSelf: "flex-end",
  },
  bubbleRowGuide: {
    alignSelf: "flex-start",
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    maxWidth: "100%",
  },
  bubbleUser: {
    borderBottomRightRadius: 4,
  },
  bubbleGuide: {
    borderBottomLeftRadius: 4,
  },
  bubbleName: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    marginBottom: 3,
  },
  bubbleText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
  },
  spotChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.15)",
  },
  spotChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  spotChipAdded: {
    backgroundColor: "rgba(76,175,80,0.2)",
  },
  spotChipText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  spotChipTextAdded: {
    color: "#4CAF50",
  },
  typingDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  typingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.7)",
  },
  limitBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,152,0,0.15)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,152,0,0.3)",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  limitBannerText: {
    flex: 1,
    color: "#FF9800",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  inputContainer: {
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "#FFFFFF",
    maxHeight: 100,
    paddingVertical: Platform.OS === "web" ? 8 : 6,
  },
  micInputButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 6,
  },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyChat: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingVertical: 60,
    transform: [{ scaleY: -1 }],
  },
  emptyChatTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
    textAlign: "center",
    color: "#FFFFFF",
  },
  emptyChatText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    color: "rgba(255,255,255,0.7)",
  },
  voiceSpacer: {
    flex: 1,
  },
  voiceTranscriptScroll: {
    maxHeight: 200,
  },
  voiceTranscriptContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  voiceErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,0,0,0.15)",
  },
  voiceErrorText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#FF6B6B",
    flex: 1,
  },
  voiceControls: {
    alignItems: "center",
    paddingTop: 16,
    gap: 10,
  },
  micButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  micLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.7)",
  },
});
