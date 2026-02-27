import { Pressable, StyleSheet, Text, View, Platform } from "react-native";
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

interface GuideCardProps {
  guide: Guide;
  onPress: () => void;
  index: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function GuideAvatar({ guide }: { guide: Guide }) {
  const isFocused = useIsFocused();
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

  return (
    <View style={styles.avatarContainer}>
      <LinearGradient
        colors={[guide.color + "30", guide.color + "10"]}
        style={styles.avatarGradient}
      />
      {!videoReady && (
        <Image
          source={guide.avatar}
          style={[styles.avatar, StyleSheet.absoluteFillObject]}
          contentFit="cover"
        />
      )}
      <Video
        ref={videoRef}
        source={guide.video}
        style={[styles.avatar, { opacity: videoReady ? 1 : 0 }]}
        resizeMode={ResizeMode.COVER}
        isLooping
        shouldPlay={isFocused}
        isMuted
        onReadyForDisplay={() => setVideoReady(true)}
      />
    </View>
  );
}

export function GuideCard({ guide, onPress, index }: GuideCardProps) {
  const theme = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.96, { damping: 15, stiffness: 300 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  return (
    <AnimatedPressable
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          shadowColor: theme.cardShadow,
        },
        animatedStyle,
      ]}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      testID={`guide-card-${guide.id}`}
    >
      <GuideAvatar guide={guide} />
      <View style={styles.info}>
        <Text style={[styles.name, { color: theme.text }]}>{guide.name}</Text>
        <Text
          style={[styles.tagline, { color: theme.textSecondary }]}
          numberOfLines={2}
        >
          {guide.tagline}
        </Text>
      </View>
      <View style={[styles.chatBadge, { backgroundColor: guide.color + "18" }]}>
        <Ionicons name="chatbubble-ellipses" size={16} color={guide.color} />
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 1,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
      web: {
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
      },
    }),
  },
  avatarContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: "hidden",
    position: "relative",
  },
  avatarGradient: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 36,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  info: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  name: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
  },
  tagline: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
  chatBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
