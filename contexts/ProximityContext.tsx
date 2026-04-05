import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { Platform, AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { spots, Spot } from "@/constants/spots";
import { useSettings } from "./SettingsContext";
import { usePassport } from "./PassportContext";
import {
  setupNotifications,
  requestBackgroundLocationPermission,
  startBackgroundLocationTask,
  stopBackgroundLocationTask,
} from "@/lib/backgroundLocation";

const ACTIVE_GUIDE_KEY = "@aina_active_guide";
const ANNOUNCED_KEY = "@aina_announced_spots";

const APPROACH_RADIUS_KM = 1.5;
const NEARBY_RADIUS_KM = 0.5;
const WATCH_INTERVAL_MS = 5000;

interface ProximitySpot {
  spot: Spot;
  distanceKm: number;
}

interface ProximityContextType {
  nearbySpots: ProximitySpot[];
  approachingSpots: ProximitySpot[];
  isTracking: boolean;
  startTracking: () => void;
  stopTracking: () => void;
  activeGuideId: string;
  setActiveGuideId: (id: string) => void;
  userLocation: { latitude: number; longitude: number } | null;
  pendingAnnouncement: ProximitySpot | null;
  dismissAnnouncement: () => void;
  markSpotAnnounced: (spotId: string) => void;
  resetAnnouncedSpots: () => void;
  navigationTarget: Spot | null;
  setNavigationTarget: (spot: Spot | null) => void;
}

const ProximityContext = createContext<ProximityContextType>({
  nearbySpots: [],
  approachingSpots: [],
  isTracking: false,
  startTracking: () => {},
  stopTracking: () => {},
  activeGuideId: "pono",
  setActiveGuideId: () => {},
  userLocation: null,
  pendingAnnouncement: null,
  dismissAnnouncement: () => {},
  markSpotAnnounced: () => {},
  resetAnnouncedSpots: () => {},
  navigationTarget: null,
  setNavigationTarget: () => {},
});

function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function ProximityProvider({ children }: { children: React.ReactNode }) {
  const settings = useSettings();
  const { visitSpot } = usePassport();
  const [isTracking, setIsTracking] = useState(false);
  const [activeGuideId, setActiveGuideIdState] = useState("pono");
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [nearbySpots, setNearbySpots] = useState<ProximitySpot[]>([]);
  const [approachingSpots, setApproachingSpots] = useState<ProximitySpot[]>([]);
  const [announcedSpots, setAnnouncedSpots] = useState<Set<string>>(new Set());
  const [pendingAnnouncement, setPendingAnnouncement] = useState<ProximitySpot | null>(null);
  const [navigationTarget, setNavigationTarget] = useState<Spot | null>(null);

  const watchRef = useRef<number | null>(null);
  const locationSubRef = useRef<any>(null);
  const announcedRef = useRef(announcedSpots);
  announcedRef.current = announcedSpots;

  useEffect(() => {
    AsyncStorage.getItem(ACTIVE_GUIDE_KEY).then((saved) => {
      if (saved) setActiveGuideIdState(saved);
    });
    AsyncStorage.getItem(ANNOUNCED_KEY).then((saved) => {
      if (saved) {
        try {
          const arr = JSON.parse(saved);
          setAnnouncedSpots(new Set(arr));
        } catch {}
      }
    });
  }, []);

  const setActiveGuideId = useCallback((id: string) => {
    setActiveGuideIdState(id);
    AsyncStorage.setItem(ACTIVE_GUIDE_KEY, id);
  }, []);

  const markSpotAnnounced = useCallback((spotId: string) => {
    setAnnouncedSpots((prev) => {
      const next = new Set(prev);
      next.add(spotId);
      AsyncStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...next]));
      return next;
    });
  }, []);

  const resetAnnouncedSpots = useCallback(() => {
    setAnnouncedSpots(new Set());
    AsyncStorage.removeItem(ANNOUNCED_KEY);
  }, []);

  const dismissAnnouncement = useCallback(() => {
    setPendingAnnouncement(null);
  }, []);

  const processLocation = useCallback(
    (latitude: number, longitude: number) => {
      setUserLocation({ latitude, longitude });

      const nearby: ProximitySpot[] = [];
      const approaching: ProximitySpot[] = [];

      for (const spot of spots) {
        const dist = haversineDistanceKm(latitude, longitude, spot.latitude, spot.longitude);
        if (dist <= NEARBY_RADIUS_KM) {
          nearby.push({ spot, distanceKm: dist });
        } else if (dist <= APPROACH_RADIUS_KM) {
          approaching.push({ spot, distanceKm: dist });
        }
      }

      nearby.sort((a, b) => a.distanceKm - b.distanceKm);
      approaching.sort((a, b) => a.distanceKm - b.distanceKm);

      setNearbySpots(nearby);
      setApproachingSpots(approaching);

      for (const ps of nearby) {
        visitSpot(ps.spot.id);
      }

      const allClose = [...nearby, ...approaching];
      const unannounced = allClose.find(
        (ps) => !announcedRef.current.has(ps.spot.id)
      );

      if (unannounced) {
        setPendingAnnouncement(unannounced);
      }
    },
    [visitSpot]
  );

  const startTrackingWeb = useCallback(() => {
    if (!navigator.geolocation) return;
    if (watchRef.current !== null) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => processLocation(pos.coords.latitude, pos.coords.longitude),
      () => {}
    );

    const id = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (pos) => processLocation(pos.coords.latitude, pos.coords.longitude),
        () => {}
      );
    }, WATCH_INTERVAL_MS);

    watchRef.current = id;
    setIsTracking(true);
  }, [processLocation]);

  const startTrackingNative = useCallback(async () => {
    if (locationSubRef.current) return;
    try {
      const Location = await import("expo-location");

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;

      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: WATCH_INTERVAL_MS,
          distanceInterval: 50,
        },
        (loc) => processLocation(loc.coords.latitude, loc.coords.longitude)
      );

      locationSubRef.current = sub;
      setIsTracking(true);
    } catch {}
  }, [processLocation]);

  const startTracking = useCallback(() => {
    if (isTracking) return;
    if (Platform.OS === "web") {
      startTrackingWeb();
    } else {
      startTrackingNative();
    }
  }, [startTrackingWeb, startTrackingNative, isTracking]);

  const stopTracking = useCallback(() => {
    if (Platform.OS === "web") {
      if (watchRef.current !== null) {
        clearInterval(watchRef.current);
        watchRef.current = null;
      }
    } else {
      if (locationSubRef.current) {
        locationSubRef.current.remove();
        locationSubRef.current = null;
      }
    }
    setIsTracking(false);
  }, []);

  useEffect(() => {
    if (settings.proximityGuides && !isTracking) {
      startTracking();
      if (Platform.OS !== "web") {
        setupNotifications().then((granted) => {
          if (granted) {
            requestBackgroundLocationPermission().then((bgGranted) => {
              if (bgGranted) startBackgroundLocationTask();
            });
          }
        });
      }
    } else if (!settings.proximityGuides && isTracking) {
      stopTracking();
      if (Platform.OS !== "web") stopBackgroundLocationTask();
    }
  }, [settings.proximityGuides]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" && settings.locationAccess === "while_using") {
        stopTracking();
      } else if (state === "active" && settings.proximityGuides && !isTracking) {
        startTracking();
      }
    });
    return () => sub.remove();
  }, [settings.locationAccess, settings.proximityGuides, isTracking, startTracking, stopTracking]);

  useEffect(() => {
    return () => {
      stopTracking();
    };
  }, []);

  return (
    <ProximityContext.Provider
      value={{
        nearbySpots,
        approachingSpots,
        isTracking,
        startTracking,
        stopTracking,
        activeGuideId,
        setActiveGuideId,
        userLocation,
        pendingAnnouncement,
        dismissAnnouncement,
        markSpotAnnounced,
        resetAnnouncedSpots,
        navigationTarget,
        setNavigationTarget,
      }}
    >
      {children}
    </ProximityContext.Provider>
  );
}

export function useProximity() {
  return useContext(ProximityContext);
}
