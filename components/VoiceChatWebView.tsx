import { Modal, View, StyleSheet, Platform, StatusBar } from "react-native";
import { WebView } from "react-native-webview";

interface Props {
  visible: boolean;
  uri: string;
  onClose: () => void;
}

export default function VoiceChatWebView({ visible, uri, onClose }: Props) {
  if (Platform.OS === "web") return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" backgroundColor="#000" />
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
            if (event.nativeEvent.data === "close") onClose();
          }}
          onError={(e) => console.warn("VoiceChat WebView error:", e.nativeEvent.description)}
        />
      </View>
    </Modal>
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
