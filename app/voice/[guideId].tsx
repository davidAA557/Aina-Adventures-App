import { View, StyleSheet } from "react-native";
import { useLocalSearchParams, router, Stack } from "expo-router";
import { WebView } from "react-native-webview";
import { getApiUrl } from "@/lib/query-client";
import { guides } from "@/constants/guides";

function buildSystemPrompt(guideId: string, guideName: string): string {
  const guide = guides.find((g) => g.id === guideId);
  const personality = guide?.description ?? `a friendly local guide named ${guideName}`;
  return `You are ${guideName}, a friendly local AI voice guide for Aina Adventures — a self-guided tour app covering all of the Hawaiian Islands: O'ahu, Maui, the Big Island (Hawai'i Island), Kaua'i, Moloka'i, and Lāna'i.

You have deep knowledge of every island — beaches, hikes, historical sites, scenic drives, botanical gardens, cultural practices, local food, hidden gems, and Hawaiian history and legend across the entire state.

Use light Hawaiian Pidgin naturally. Keep replies short, engaging, conversational — you are speaking aloud, so avoid bullet points or markdown. Be maximally helpful and truthful.

When recommending places, tailor your suggestions to the island the user mentions or is currently on. If they don't specify, ask which island they're visiting.

Your personality: ${personality}`;
}

export default function VoiceChatScreen() {
  const { guideId, guideName, guideColor, voice } = useLocalSearchParams<{
    guideId: string;
    guideName: string;
    guideColor: string;
    voice: string;
  }>();

  const systemPrompt = buildSystemPrompt(guideId || "pono", guideName || "Pono");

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
  },
});
