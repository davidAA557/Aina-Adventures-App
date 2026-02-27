import { Pressable, StyleSheet, Text, View, Platform, Dimensions } from "react-native";
import { Image } from "expo-image";
import { Video, ResizeMode } from "expo-av";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import { Guide } from "@/constants/guides";
import { useState, useRef, useEffect } from "react";
import { useIsFocused } from "@react-navigation/native";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_WIDTH = SCREEN_WIDTH - 40;
const CARD_HEIGHT = CARD_WIDTH * 1.1;

interface GuideCardProps {
  guide: Guide;
  onPress: () => void;
  index: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function GuideCard({ guide, onPress, index }: GuideCardProps) {
  const theme = useTheme();
  const isFocused = useIsFocused();
  const scale = useSharedValue(1);
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef<Video>(null);

  useEffect(() => {
    if (!videoRef.current) return;
    if (isFocused) {
      videoRef.current.playAsync();
    } else {
      videoRef.current.pauseAsync();
    }
    return () => {
      videoRef.current?.pauseAsync();
    };
  }, [isFocused]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  return (
    <AnimatedPressable
      style={[styles.card, animatedStyle]}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      testID={`guide-card-${guide.id}`}
    >
      {!videoReady && (
        <Image
          source={guide.avatar}
          style={StyleSheet.absoluteFillObject}
          contentFit="cover"
          transition={300}
        />
      )}
      <Video
        ref={videoRef}
        source={guide.video}
        style={[StyleSheet.absoluteFillObject, { opacity: videoReady ? 1 : 0 }]}
        resizeMode={ResizeMode.COVER}
        isLooping
        shouldPlay={isFocused}
        isMuted={false}
        volume={0.3}
        onReadyForDisplay={() => setVideoReady(true)}
      />
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.3)", "rgba(0,0,0,0.75)"]}
        locations={[0.3, 0.6, 1]}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={styles.cardContent}>
        <View style={styles.cardTop}>
          <View style={[styles.onlineBadge, { backgroundColor: guide.color }]}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>Online</Text>
          </View>
        </View>
        <View style={styles.cardBottom}>
          <Text style={styles.cardName}>{guide.name}</Text>
          <Text style={styles.cardTagline}>{guide.tagline}</Text>
          <View style={[styles.chatButton, { backgroundColor: guide.color }]}>
            <Ionicons name="chatbubble-ellipses" size={16} color="#FFFFFF" />
            <Text style={styles.chatButtonText}>Talk Story</Text>
          </View>
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 24,
    overflow: "hidden",
    marginBottom: 20,
    alignSelf: "center",
  },
  cardContent: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "space-between",
    padding: 20,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  onlineBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FFFFFF",
  },
  onlineText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  cardBottom: {
    gap: 6,
  },
  cardName: {
    color: "#FFFFFF",
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  cardTagline: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
    marginBottom: 8,
  },
  chatButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    gap: 8,
  },
  chatButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
