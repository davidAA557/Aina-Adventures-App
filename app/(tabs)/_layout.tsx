import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Tabs } from "expo-router";
import { NativeTabs, Icon, Label } from "expo-router/unstable-native-tabs";
import { BlurView } from "expo-blur";
import { Platform, StyleSheet, View } from "react-native";
import { Ionicons, Feather } from "@expo/vector-icons";
import React from "react";

import Colors from "@/constants/colors";
import { useTheme, useThemeMode } from "@/constants/theme";

function TabIcon({ name, focusedName, color, focused, set }: {
  name: string;
  focusedName: string;
  color: string;
  focused: boolean;
  set: "ionicons" | "feather";
}) {
  const iconName = focused ? focusedName : name;
  const theme = useTheme();
  const tint = theme.tint;

  return (
    <View style={tabIconStyles.wrapper}>
      {focused && <View style={[tabIconStyles.underline, { backgroundColor: tint }]} />}
      {set === "feather" ? (
        <Feather name={iconName as any} size={22} color={color} />
      ) : (
        <Ionicons name={iconName as any} size={22} color={color} />
      )}
    </View>
  );
}

const tabIconStyles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    paddingTop: 6,
  },
  underline: {
    position: "absolute",
    top: 0,
    width: 20,
    height: 3,
    borderRadius: 2,
  },
});

function NativeTabLayout() {
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="map">
        <Icon sf={{ default: "map", selected: "map.fill" }} />
        <Label>MAP</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="itinerary">
        <Icon sf={{ default: "calendar", selected: "calendar" }} />
        <Label>ITINERARY</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="passport">
        <Icon sf={{ default: "trophy", selected: "trophy.fill" }} />
        <Label>PASSPORT</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="index">
        <Icon sf={{ default: "person.2", selected: "person.2.fill" }} />
        <Label>GUIDES</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <Icon sf={{ default: "gearshape", selected: "gearshape.fill" }} />
        <Label>SETTINGS</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const isWeb = Platform.OS === "web";
  const isIOS = Platform.OS === "ios";
  const colors = useTheme();
  const { isDark } = useThemeMode();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        headerShown: false,
        tabBarLabelStyle: {
          fontSize: 10,
          fontFamily: "Inter_600SemiBold",
          textTransform: "uppercase",
          letterSpacing: 1,
          marginTop: 2,
        },
        tabBarStyle: {
          position: "absolute",
          backgroundColor: isIOS ? "transparent" : (isDark ? "rgba(13,27,42,0.95)" : "rgba(255,255,255,0.95)"),
          borderTopWidth: 0,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={100}
              tint={isDark ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
          ) : isWeb ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: isDark ? "rgba(13,27,42,0.95)" : "rgba(255,255,255,0.95)" },
              ]}
            />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="map"
        options={{
          title: "MAP",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              set="feather"
              name="map"
              focusedName="map"
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="itinerary"
        options={{
          title: "ITINERARY",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              set="feather"
              name="calendar"
              focusedName="calendar"
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="passport"
        options={{
          title: "PASSPORT",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              set="feather"
              name="award"
              focusedName="award"
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: "GUIDES",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              set="feather"
              name="users"
              focusedName="users"
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "SETTINGS",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              set="feather"
              name="settings"
              focusedName="settings"
              color={color}
              focused={focused}
            />
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  if (isLiquidGlassAvailable()) {
    return <NativeTabLayout />;
  }
  return <ClassicTabLayout />;
}
