import { View, StyleSheet, Platform } from "react-native";
import { useLocalSearchParams, router, Stack } from "expo-router";
import { WebView } from "react-native-webview";
import { getApiUrl } from "@/lib/query-client";

export default function VoiceChatScreen() {
  const { guideId, guideName, guideColor, voice } = useLocalSearchParams<{
    guideId: string;
    guideName: string;
    guideColor: string;
    voice: string;
  }>();

  const uri = new URL(
    `/voice-chat?guideId=${guideId}&guideName=${encodeURIComponent(guideName || "")}&guideColor=${encodeURIComponent(guideColor || "#2EBFA5")}&voice=${encodeURIComponent(voice || "Ara")}`,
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
