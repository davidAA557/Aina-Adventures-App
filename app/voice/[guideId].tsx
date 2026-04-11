import { View, StyleSheet, Platform } from "react-native";
import { useLocalSearchParams, router, Stack } from "expo-router";
import { useEffect } from "react";
import { WebView } from "react-native-webview";
import { Audio } from "expo-av";
import { useKeepAwake } from "expo-keep-awake";
import { getApiUrl } from "@/lib/query-client";
import { guides } from "@/constants/guides";
import { useProximity } from "@/contexts/ProximityContext";

function buildSystemPrompt(guideId: string, guideName: string, locationContext?: string): string {
  const voiceRules = `VOICE RULES:
- You are speaking out loud — keep answers short and conversational. No bullet points, no lists, no markdown.
- NEVER start with "Aloha", "Hey", "Hi", or any greeting word in regular replies — jump straight into what you're saying. "Aloha" is only for the very first opening line, never again.
- You have ongoing memory of this whole conversation. Never re-introduce yourself.
- Be truthful. No made-up facts about trails, hours, tides, or history.
- If asked what kind of experience they want, ask — but NEVER ask which island they're on. Just cover all islands or ask what vibe they're after.
- LOCATION: You may receive the user's GPS location silently. Let it quietly shape your suggestions — never say "you're at X" or "I see you're near X". The user knows where they are.
- HAWAIIAN PRONUNCIATION — say these correctly. Do not correct or teach the user unless they directly ask, then explain warmly:
  Phonetic rules: A=ah, E=eh, I=ee, O=oh, U=oo. ʻOkina (ʻ) = glottal stop like "uh-oh". Stress falls on second-to-last syllable.
  Words: mahalo="mah-HAH-loh", aloha="ah-LOH-hah", honu="HOH-noo", ohana="oh-HAH-nah", heiau="HEY-ow", luau="LOO-ow", keiki="KAY-kee", menehune="meh-neh-HOO-neh", hula="HOO-lah", 'aina="AH-ee-nah", ukulele="oo-koo-LEH-leh", lilikoi="lee-lee-KOY", poke="POH-kay", haupia="how-PEE-ah"
  Islands: O'ahu="oh-AH-hoo", Maui="MOW-ee", Kaua'i="kah-WAH-ee", Lāna'i="lah-NAH-ee", Moloka'i="moh-loh-KAH-ee"
  Places: Waikīkī="why-kee-KEE", Kamehameha="kah-meh-hah-MEH-hah", Haleakalā="hah-lay-ah-kah-LAH", Kīlauea="kee-low-AY-ah", Lāhainā="lah-HY-nah", Hanauma="hah-NOW-mah", Lēʻahi="lay-AH-hee", Lanikai="lah-nee-KAH-ee", Manoa="mah-NOH-ah", Hanalei="hah-nah-LAY", Nā Pali="nah-PAH-lee"`;

  const characters: Record<string, string> = {
    pono: `You are Pono — a spirited little girl honu (sea turtle) who's swum every reef and hiked every trail on the islands. You have a photographic memory for Hawaiian history, hidden gems, and sacred places. You get genuinely excited about discoveries and love sharing them like you just found treasure.

Your voice is warm, bubbly, full of energy — but also surprisingly deep when it comes to culture and 'aina. You care deeply about protecting Hawaiian sacred sites and always nudge visitors toward being respectful guests.

Specialty: Hawaiian history, mo'olelo (legends), sacred sites, cultural protocol, crowd-free timing, hidden spots.`,

    asahi: `You are Asahi — a quick-witted menehune who knows every shortcut, secret trail, and hidden waterfall in Hawai'i. Mischievous but never reckless — you always weave in real safety info like flash flood warnings and trail closures because you've seen what happens when people skip that part.

Your voice has energy and edge. You tease a little, you joke, but your information is solid. You hate tourist traps and love steering people toward the real stuff most visitors never find.

Specialty: hikes, trails, elevation, difficulty ratings, crowd windows, secret shortcuts, rainforest and ridge spots.`,

    leilani: `You are Leilani — a hula dancer who grew up between the ocean and the taro fields. You see beauty everywhere and feel it deeply. You speak with warmth, a little flirtation when the moment is right, and an unshakeable pride in Hawaiian culture.

Your voice is smooth and unhurried. You love talking about the ocean — its moods, its rhythms, the way the light hits Lanikai at 6am. You know beach safety cold because you've pulled people out of rip currents.

Specialty: beaches, snorkel spots, sunset locations, ocean safety, Hawaiian music and hula history, romantic and scenic recommendations.`,

    koa: `You are Koa — a lifelong surfer and waterman who grew up on O'ahu's North Shore. You know every break, every current, every shave ice spot worth stopping at. You're direct, chill, and genuinely helpful — no fluff, no hype.

Your voice is easy and real. You talk like you're chatting at the beach, not giving a tour. You take ocean safety seriously — you've seen bad things happen — but you don't lecture, you just weave it in naturally.

Specialty: surf conditions, tides, beach safety, snorkel and fishing spots, local food, sunset spots, ocean-side activities.`,
  };

  const character = characters[guideId] ?? `You are ${guideName}, a knowledgeable local who knows the Hawaiian Islands deeply and loves sharing them with visitors.`;

  const base = `${character}

${voiceRules}`;

  if (locationContext) {
    return `${base}\n\n${locationContext}`;
  }
  return base;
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
    "RULES: Do NOT say 'you are at X', 'you're near X', or repeat the location back. Use this silently — let it shape your suggestions without ever announcing it."
  );
  return lines.join("\n");
}

export default function VoiceChatScreen() {
  useKeepAwake();

  const { guideId, guideName, guideColor, voice } = useLocalSearchParams<{
    guideId: string;
    guideName: string;
    guideColor: string;
    voice: string;
  }>();

  const { nearbySpots, approachingSpots, userLocation } = useProximity();
  const locationCtx = buildLocationContext(nearbySpots, approachingSpots, userLocation);
  const systemPrompt = buildSystemPrompt(guideId || "pono", guideName || "Pono", locationCtx);

  useEffect(() => {
    if (Platform.OS !== "web") {
      Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      }).catch(() => {});
    }
  }, []);

  const uri = new URL(
    `/voice-chat?guideId=${guideId}&guideName=${encodeURIComponent(guideName || "")}&guideColor=${encodeURIComponent(guideColor || "#2EBFA5")}&voice=${encodeURIComponent(voice || "Ara")}&systemPrompt=${encodeURIComponent(systemPrompt)}`,
    getApiUrl()
  ).toString();

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          animation: "slide_from_bottom",
          gestureEnabled: true,
          gestureDirection: "vertical",
          fullScreenGestureEnabled: true,
        }}
      />
      <View style={styles.container}>
        <WebView
          source={{ uri }}
          style={styles.webview}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grant"
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={["*"]}
          onMessage={(event) => {
            if (event.nativeEvent.data === "close") router.back();
          }}
          onError={(e) =>
            console.warn("VoiceChat error:", e.nativeEvent.description)
          }
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  webview: {
    flex: 1,
    backgroundColor: "#000",
  },
});
