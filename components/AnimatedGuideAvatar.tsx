import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
  interpolate,
} from "react-native-reanimated";
import { useEffect } from "react";
import { Guide } from "@/constants/guides";

interface AnimatedGuideAvatarProps {
  guide: Guide;
  isSpeaking: boolean;
  isListening: boolean;
}

const AnimatedImage = Animated.createAnimatedComponent(Image);

export default function AnimatedGuideAvatar({
  guide,
  isSpeaking,
  isListening,
}: AnimatedGuideAvatarProps) {
  const breathe = useSharedValue(0);
  const sway = useSharedValue(0);
  const speakPulse = useSharedValue(0);
  const glowOpacity = useSharedValue(0);
  const floatY = useSharedValue(0);

  useEffect(() => {
    breathe.value = withRepeat(
      withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );

    sway.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: 3200, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );

    floatY.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 5000, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: 5000, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, []);

  useEffect(() => {
    if (isSpeaking) {
      speakPulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 400, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.3, { duration: 300, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.8, { duration: 350, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.1, { duration: 350, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
      glowOpacity.value = withTiming(0.6, { duration: 500 });
    } else if (isListening) {
      speakPulse.value = withRepeat(
        withSequence(
          withTiming(0.4, { duration: 800, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 800, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
      glowOpacity.value = withRepeat(
        withSequence(
          withTiming(0.4, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.15, { duration: 1200, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    } else {
      speakPulse.value = withTiming(0, { duration: 600 });
      glowOpacity.value = withTiming(0, { duration: 800 });
    }
  }, [isSpeaking, isListening]);

  const avatarStyle = useAnimatedStyle(() => {
    const scale = interpolate(breathe.value, [0, 1], [1, 1.02]);
    const speakScale = interpolate(speakPulse.value, [0, 1], [1, 1.04]);
    const translateX = interpolate(sway.value, [-1, 1], [-3, 3]);
    const translateY = interpolate(floatY.value, [-1, 1], [-6, 6]);

    return {
      transform: [
        { scale: scale * speakScale },
        { translateX },
        { translateY },
      ],
    };
  });

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const speakRingStyle = useAnimatedStyle(() => {
    const ringScale = interpolate(speakPulse.value, [0, 1], [1, 1.15]);
    const ringOpacity = interpolate(speakPulse.value, [0, 0.5, 1], [0, 0.5, 0.2]);
    return {
      transform: [{ scale: ringScale }],
      opacity: ringOpacity,
    };
  });

  const speakRingOuterStyle = useAnimatedStyle(() => {
    const s = interpolate(speakPulse.value, [0, 1], [1.05, 1.25]);
    const o = interpolate(speakPulse.value, [0, 0.5, 1], [0, 0.3, 0.05]);
    return { transform: [{ scale: s }], opacity: o };
  });

  const isActive = isSpeaking || isListening;

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.glowContainer, glowStyle]}>
        <View style={[styles.glow, { backgroundColor: guide.color }]} />
      </Animated.View>

      <Animated.View
        style={[
          styles.speakRing,
          { borderColor: guide.color, display: isActive ? "flex" : "none" },
          speakRingStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.speakRingOuter,
          { borderColor: guide.color, display: isActive ? "flex" : "none" },
          speakRingOuterStyle,
        ]}
      />

      <AnimatedImage
        source={guide.avatar}
        style={[styles.avatar, avatarStyle]}
        contentFit="contain"
        transition={300}
      />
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
  glowContainer: {
    position: "absolute",
    width: "80%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    width: "100%",
    height: "100%",
    borderRadius: 999,
    opacity: 0.3,
  },
  speakRing: {
    position: "absolute",
    width: "75%",
    aspectRatio: 1,
    borderRadius: 999,
    borderWidth: 2.5,
  },
  speakRingOuter: {
    position: "absolute",
    width: "75%",
    aspectRatio: 1,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  avatar: {
    width: "85%",
    height: "85%",
  },
});
