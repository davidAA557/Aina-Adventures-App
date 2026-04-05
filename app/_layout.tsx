import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useCallback } from "react";
import { LogBox, StyleSheet, Text, View, Dimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { Pacifico_400Regular } from "@expo-google-fonts/pacifico";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import EnRouteOverlay from "@/components/EnRouteOverlay";
import "@/lib/backgroundLocation";
import { queryClient } from "@/lib/query-client";
import { ThemeProvider, useTheme, useThemeMode } from "@/constants/theme";
import { ItineraryProvider } from "@/contexts/ItineraryContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ProximityProvider } from "@/contexts/ProximityContext";
import { PassportProvider, usePassport } from "@/contexts/PassportContext";
import { SubscriptionProvider, initializeRevenueCat } from "@/lib/revenuecat";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withSequence,
  withDelay,
  runOnJS,
  Easing,
} from "react-native-reanimated";

initializeRevenueCat();

LogBox.ignoreLogs([
  "expo-av",
  "Expo AV has been deprecated",
  "Video component from `expo-av` is deprecated",
  "shadow*",
  "props.pointerEvents is deprecated",
]);

SplashScreen.preventAutoHideAsync();

const { width: SCREEN_W } = Dimensions.get("window");

function BadgeUnlockCelebration() {
  const { recentUnlock, clearRecentUnlock } = usePassport();
  const theme = useTheme();
  const { isDark } = useThemeMode();

  const overlayOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.5);
  const cardOpacity = useSharedValue(0);
  const iconRotation = useSharedValue(0);
  const shimmer = useSharedValue(0);

  const dismiss = useCallback(() => {
    clearRecentUnlock();
  }, [clearRecentUnlock]);

  useEffect(() => {
    if (recentUnlock) {
      overlayOpacity.value = withTiming(1, { duration: 300 });
      cardOpacity.value = withTiming(1, { duration: 300 });
      cardScale.value = withSequence(
        withSpring(1.1, { damping: 8, stiffness: 200 }),
        withSpring(1, { damping: 12, stiffness: 150 })
      );
      iconRotation.value = withSequence(
        withTiming(0, { duration: 0 }),
        withDelay(200, withSpring(360, { damping: 10, stiffness: 80 }))
      );
      shimmer.value = withDelay(
        400,
        withTiming(1, { duration: 600, easing: Easing.out(Easing.ease) })
      );

      const timer = setTimeout(() => {
        overlayOpacity.value = withTiming(0, { duration: 400 });
        cardScale.value = withTiming(0.8, { duration: 400 });
        cardOpacity.value = withTiming(0, { duration: 400 }, () => {
          runOnJS(dismiss)();
        });
        shimmer.value = 0;
        iconRotation.value = 0;
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [recentUnlock]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
    pointerEvents: overlayOpacity.value > 0 ? ("auto" as const) : ("none" as const),
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${iconRotation.value}deg` }],
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: shimmer.value * 0.4,
    transform: [{ scale: 1 + shimmer.value * 0.3 }],
  }));

  if (!recentUnlock) return null;

  const categoryColors: Record<string, string> = {
    milestone: "#FFD60A",
    category: "#48CAE4",
    fun: "#E88BA5",
  };
  const accentColor = categoryColors[recentUnlock.category] || "#FFD60A";

  return (
    <Animated.View style={[celebrationStyles.overlay, overlayStyle]}>
      <Animated.View
        style={[
          celebrationStyles.card,
          {
            backgroundColor: isDark ? "#1B263B" : "#FFFFFF",
            borderColor: accentColor + "40",
          },
          cardStyle,
        ]}
      >
        <Animated.View
          style={[
            celebrationStyles.shimmerRing,
            { borderColor: accentColor + "30" },
            shimmerStyle,
          ]}
        />
        <Animated.View
          style={[
            celebrationStyles.iconCircle,
            { backgroundColor: accentColor + "20" },
            iconStyle,
          ]}
        >
          <MaterialCommunityIcons
            name={recentUnlock.icon as any}
            size={36}
            color={accentColor}
          />
        </Animated.View>
        <Text style={[celebrationStyles.unlocked, { color: accentColor }]}>
          Achievement Unlocked!
        </Text>
        <Text style={[celebrationStyles.title, { color: theme.text }]}>
          {recentUnlock.title}
        </Text>
        <Text style={[celebrationStyles.desc, { color: theme.textSecondary }]}>
          {recentUnlock.description}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const celebrationStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
  },
  card: {
    width: SCREEN_W * 0.78,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  shimmerRing: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    top: 16,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  unlocked: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    textTransform: "uppercase" as const,
    letterSpacing: 2,
    marginBottom: 6,
  },
  title: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    marginBottom: 6,
    textAlign: "center" as const,
  },
  desc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center" as const,
  },
});

function RootLayoutNav() {
  return (
    <>
      <Stack screenOptions={{ headerBackTitle: "Back" }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="chat" options={{ headerShown: false }} />
        <Stack.Screen
          name="voice"
          options={{
            headerShown: false,
            animation: "slide_from_bottom",
            gestureEnabled: true,
            gestureDirection: "vertical",
            fullScreenGestureEnabled: true,
          }}
        />
      </Stack>
      <EnRouteOverlay />
      <BadgeUnlockCelebration />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Pacifico_400Regular,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SubscriptionProvider>
          <ThemeProvider>
            <SettingsProvider>
              <ItineraryProvider>
                <PassportProvider>
                  <ProximityProvider>
                    <GestureHandlerRootView>
                      <KeyboardProvider>
                        <RootLayoutNav />
                      </KeyboardProvider>
                    </GestureHandlerRootView>
                  </ProximityProvider>
                </PassportProvider>
              </ItineraryProvider>
            </SettingsProvider>
          </ThemeProvider>
        </SubscriptionProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
