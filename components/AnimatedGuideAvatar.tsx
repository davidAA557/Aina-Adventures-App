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
  const floatY = useSharedValue(0);

  const talkBob = useSharedValue(0);
  const talkTilt = useSharedValue(0);
  const talkJaw = useSharedValue(0);
  const glowOpacity = useSharedValue(0);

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
      talkBob.value = withRepeat(
        withSequence(
          withTiming(-1, { duration: 180, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.6, { duration: 140, easing: Easing.inOut(Easing.quad) }),
          withTiming(-0.8, { duration: 200, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.3, { duration: 160, easing: Easing.inOut(Easing.quad) }),
          withTiming(-0.5, { duration: 220, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 180, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        false
      );

      talkTilt.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 600, easing: Easing.inOut(Easing.sin) }),
          withTiming(-0.7, { duration: 500, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.4, { duration: 700, easing: Easing.inOut(Easing.sin) }),
          withTiming(-1, { duration: 550, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );

      talkJaw.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 100, easing: Easing.in(Easing.quad) }),
          withTiming(0.7, { duration: 150, easing: Easing.out(Easing.quad) }),
          withTiming(0.2, { duration: 110, easing: Easing.in(Easing.quad) }),
          withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 200 })
        ),
        -1,
        false
      );

      glowOpacity.value = withTiming(0.5, { duration: 400 });
    } else if (isListening) {
      talkBob.value = withRepeat(
        withSequence(
          withTiming(-0.3, { duration: 600, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.3, { duration: 600, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
      talkTilt.value = withRepeat(
        withSequence(
          withTiming(0.3, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
          withTiming(-0.3, { duration: 1200, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
      talkJaw.value = withTiming(0, { duration: 300 });
      glowOpacity.value = withRepeat(
        withSequence(
          withTiming(0.35, { duration: 1000, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.1, { duration: 1000, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    } else {
      talkBob.value = withTiming(0, { duration: 400 });
      talkTilt.value = withTiming(0, { duration: 400 });
      talkJaw.value = withTiming(0, { duration: 200 });
      glowOpacity.value = withTiming(0, { duration: 600 });
    }
  }, [isSpeaking, isListening]);

  const avatarStyle = useAnimatedStyle(() => {
    const idleScale = interpolate(breathe.value, [0, 1], [1, 1.015]);
    const idleX = interpolate(sway.value, [-1, 1], [-2, 2]);
    const idleY = interpolate(floatY.value, [-1, 1], [-4, 4]);

    const bobY = interpolate(talkBob.value, [-1, 1], [-8, 5]);
    const tilt = interpolate(talkTilt.value, [-1, 1], [-2.5, 2.5]);
    const jawStretch = interpolate(talkJaw.value, [0, 1], [1, 1.025]);

    return {
      transform: [
        { scale: idleScale },
        { translateX: idleX },
        { translateY: idleY + bobY },
        { rotate: `${tilt}deg` },
        { scaleY: jawStretch },
      ],
    };
  });

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const ringStyle = useAnimatedStyle(() => {
    const jawVal = talkJaw.value;
    const ringScale = interpolate(jawVal, [0, 1], [1, 1.08]);
    const ringOpacity = interpolate(jawVal, [0, 0.5, 1], [0.1, 0.4, 0.2]);
    return {
      transform: [{ scale: ringScale }],
      opacity: ringOpacity,
    };
  });

  const ringOuterStyle = useAnimatedStyle(() => {
    const bobVal = talkBob.value;
    const s = interpolate(bobVal, [-1, 1], [1.02, 1.12]);
    const o = interpolate(bobVal, [-1, 0, 1], [0.15, 0.05, 0.15]);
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
          ringStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.speakRingOuter,
          { borderColor: guide.color, display: isActive ? "flex" : "none" },
          ringOuterStyle,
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
