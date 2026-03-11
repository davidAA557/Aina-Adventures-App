import React from "react";
import { Modal, View } from "react-native";
import { WebView } from "react-native-webview";

interface Props {
  visible: boolean;
  uri: string;
  onClose: () => void;
}

export default function VoiceChatWebView({ visible, uri, onClose }: Props) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <WebView
          source={{ uri }}
          style={{ flex: 1, backgroundColor: "#000" }}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback={true}
          mediaCapturePermissionGrantType="grant"
          onMessage={(event) => {
            if (event.nativeEvent.data === "close") {
              onClose();
            }
          }}
        />
      </View>
    </Modal>
  );
}
