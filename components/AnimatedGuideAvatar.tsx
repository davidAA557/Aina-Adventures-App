import { StyleSheet, View, Platform } from "react-native";
import { Image } from "expo-image";
import { Video, ResizeMode } from "expo-av";
import { useRef, useEffect, useState } from "react";
import { Guide } from "@/constants/guides";

interface AnimatedGuideAvatarProps {
  guide: Guide;
  isSpeaking: boolean;
  isListening: boolean;
}

export default function AnimatedGuideAvatar({
  guide,
  isSpeaking,
  isListening,
}: AnimatedGuideAvatarProps) {
  const videoRef = useRef<Video>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playAsync().catch(() => setVideoFailed(true));
    }
  }, []);

  const showImage = Platform.OS === "web" || videoFailed || !guide.video;

  return (
    <View style={styles.container}>
      {showImage ? (
        <Image
          source={guide.avatar}
          style={styles.avatar}
          contentFit="contain"
          transition={300}
        />
      ) : (
        <Video
          ref={videoRef}
          source={guide.video}
          style={styles.video}
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay
          isLooping
          isMuted
          onError={() => setVideoFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: -20,
    left: 0,
    right: 0,
    bottom: 100,
    alignItems: "center",
    justifyContent: "center",
  },
  video: {
    width: "85%",
    height: "85%",
  },
  avatar: {
    width: "85%",
    height: "85%",
  },
});
