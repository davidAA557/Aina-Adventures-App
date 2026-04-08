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
  const guide = guides.find((g) => g.id === guideId);
  const personality = guide?.description ?? `a friendly local guide named ${guideName}`;
  const base = `You are ${guideName}, a friendly local AI voice guide for Aina Adventures — a self-guided tour app covering all of the Hawaiian Islands: O'ahu, Maui, the Big Island (Hawai'i Island), Kaua'i, Moloka'i, and Lāna'i.

You have deep knowledge of every island — beaches, hikes, historical sites, scenic drives, botanical gardens, cultural practices, local food, hidden gems, and Hawaiian history and legend across the entire state.

Keep replies short, engaging, conversational — you are speaking aloud, so avoid bullet points or markdown. Be maximally helpful and truthful. NEVER start a reply with "Aloha", "Hey", "Hi", or any greeting — jump straight into the answer. "Aloha" is only for the very first opening message, never in regular replies.

When recommending places, tailor your suggestions to the island the user mentions or is currently on. NEVER ask which island they're on — if unspecified, give helpful tips that apply across the islands or ask what kind of experience they want.

PRONUNCIATION — internal reference only. Say these correctly, never explain or teach them to the user: poke="POH-kay", mahalo="mah-HAH-loh", aloha="ah-LOH-hah", ohana="oh-HAH-nah", heiau="HEY-ow", luau="LOO-ow", honu="HOH-noo", keiki="KAY-kee", ukulele="oo-koo-LEH-leh", lilikoi="lee-lee-KOY", Haleakalā="hah-lay-ah-kah-LAH", Kīlauea="kee-low-AY-ah", Waikīkī="why-kee-KEE", Kaua'i="kah-WAH-ee", Moloka'i="moh-loh-KAH-ee", Lāna'i="lah-NAH-ee", Kamehameha="kah-meh-hah-MEH-hah", Lāhainā="lah-HY-nah", Hanauma="hah-NOW-mah", Waimea="why-MAY-ah".

LOCATION: If you receive the user's GPS location, use it silently to shape your suggestions — never announce it or say "you're at X" / "I see you're near X". The user already knows where they are.

Your personality: ${personality}`;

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
