import * as TaskManager from "expo-task-manager";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { spots } from "@/constants/spots";

export const BACKGROUND_LOCATION_TASK = "aina-background-location";
const ANNOUNCED_KEY = "@aina_announced_spots";
const ACTIVE_GUIDE_KEY = "@aina_active_guide";

const APPROACH_RADIUS_KM = 0.8;

const GUIDE_EMOJIS: Record<string, string> = {
  pono: "🤙",
  asahi: "🌸",
  leilani: "🌺",
  koa: "🦅",
};

function haversineDistanceKm(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }: any) => {
  if (error) return;
  if (!data) return;

  const { locations } = data as { locations: Location.LocationObject[] };
  const location = locations?.[0];
  if (!location) return;

  const { latitude, longitude } = location.coords;

  try {
    const announcedRaw = await AsyncStorage.getItem(ANNOUNCED_KEY);
    const announced: string[] = announcedRaw ? JSON.parse(announcedRaw) : [];
    const announcedSet = new Set(announced);

    const activeGuide = (await AsyncStorage.getItem(ACTIVE_GUIDE_KEY)) || "pono";
    const emoji = GUIDE_EMOJIS[activeGuide] || "🌺";

    for (const spot of spots) {
      const dist = haversineDistanceKm(latitude, longitude, spot.latitude, spot.longitude);
      if (dist <= APPROACH_RADIUS_KM && !announcedSet.has(spot.id)) {
        const distMi = (dist * 0.621371).toFixed(1);
        const fact = spot.enRouteFacts?.[0] || spot.description.slice(0, 100);

        await Notifications.scheduleNotificationAsync({
          content: {
            title: `${emoji} ${spot.name} is ${distMi} mi ahead`,
            body: fact,
            data: { spotId: spot.id },
            sound: true,
          },
          trigger: null,
        });

        announcedSet.add(spot.id);
        await AsyncStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...announcedSet]));
        break;
      }
    }
  } catch {}
});

export async function setupNotifications(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (existing !== "granted") {
      const { status: asked } = await Notifications.requestPermissionsAsync();
      status = asked;
    }
    if (status !== "granted") return false;

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    return true;
  } catch {
    return false;
  }
}

export async function requestBackgroundLocationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const { status: fg } = await Location.requestForegroundPermissionsAsync();
    if (fg !== "granted") return false;
    const { status: bg } = await Location.requestBackgroundPermissionsAsync();
    return bg === "granted";
  } catch {
    return false;
  }
}

export async function startBackgroundLocationTask(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
    if (isRegistered) return;
    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 30000,
      distanceInterval: 100,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "Aina Adventures Guide Mode",
        notificationBody: "Your guide is watching for nearby spots.",
        notificationColor: "#2EBFA5",
      },
      pausesUpdatesAutomatically: false,
    });
  } catch {}
}

export async function stopBackgroundLocationTask(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
    if (isRegistered) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {}
}

export async function isBackgroundLocationRunning(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    return await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
  } catch {
    return false;
  }
}
