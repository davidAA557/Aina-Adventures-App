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
const ANNOUNCED_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours — spots re-trigger each new day

const DEFAULT_RADIUS_KM = 0.4;    // ~0.25 miles — tighter trigger for Oahu roads
const NEARBY_RATIO = 0.65;         // inner ring = 65% of each spot's radius (for passport stamps)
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
  // Always points to the latest processLocation so GPS callbacks
  // never hold a stale closure (e.g. one captured before `loaded` was true).
  const processLocationRef = useRef<(lat: number, lon: number) => void>(() => {});

  useEffect(() => {
    AsyncStorage.getItem(ACTIVE_GUIDE_KEY).then((saved) => {
      if (saved) setActiveGuideIdState(saved);
    });
    AsyncStorage.getItem(ANNOUNCED_KEY).then((saved) => {
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          const now = Date.now();
          // Support both legacy format (string[]) and new format ({id,ts}[])
          const validIds: string[] = Array.isArray(parsed)
            ? parsed
                .filter((entry: any) =>
                  typeof entry === "string"
                    ? false // legacy entries with no timestamp — expire them
                    : now - entry.ts < ANNOUNCED_TTL_MS
                )
                .map((entry: any) => entry.id)
            : [];
          setAnnouncedSpots(new Set(validIds));
          console.log(`[Proximity] Loaded ${validIds.length} announced spots (TTL: 24h)`);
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
      // Persist with timestamp so entries expire after 24h
      AsyncStorage.getItem(ANNOUNCED_KEY).then((raw) => {
        let entries: { id: string; ts: number }[] = [];
        try { entries = JSON.parse(raw || "[]").filter((e: any) => typeof e === "object"); } catch {}
        const now = Date.now();
        const filtered = entries.filter((e) => e.id !== spotId && now - e.ts < ANNOUNCED_TTL_MS);
        filtered.push({ id: spotId, ts: now });
        AsyncStorage.setItem(ANNOUNCED_KEY, JSON.stringify(filtered));
      });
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
        const triggerR = spot.radiusKm ?? DEFAULT_RADIUS_KM;
        const nearbyR  = triggerR * NEARBY_RATIO;
        if (dist <= nearbyR) {
          nearby.push({ spot, distanceKm: dist });
        } else if (dist <= triggerR) {
          approaching.push({ spot, distanceKm: dist });
        }
      }

      nearby.sort((a, b) => a.distanceKm - b.distanceKm);
      approaching.sort((a, b) => a.distanceKm - b.distanceKm);

      setNearbySpots(nearby);
      setApproachingSpots(approaching);

      const allClose = [...nearby, ...approaching];

      for (const ps of allClose) {
        visitSpot(ps.spot.id);
      }

      if (allClose.length > 0) {
        console.log(`[Proximity] In range: ${allClose.map(ps => `${ps.spot.name} (${(ps.distanceKm * 1000).toFixed(0)}m)`).join(", ")}`);
        console.log(`[Proximity] Already announced: ${[...announcedRef.current].join(", ") || "none"}`);
      }

      const unannounced = allClose.find(
        (ps) => !announcedRef.current.has(ps.spot.id)
      );

      if (unannounced) {
        console.log(`[Proximity] Triggering announcement for: ${unannounced.spot.name}`);
        setPendingAnnouncement(unannounced);
      }
    },
    [visitSpot]
  );

  // Keep the ref current on every render so GPS callbacks never use a stale closure.
  processLocationRef.current = processLocation;

  const startTrackingWeb = useCallback(() => {
    if (!navigator.geolocation) return;
    if (watchRef.current !== null) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => processLocationRef.current(pos.coords.latitude, pos.coords.longitude),
      () => {}
    );

    const id = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (pos) => processLocationRef.current(pos.coords.latitude, pos.coords.longitude),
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
          accuracy: Location.Accuracy.High,
          timeInterval: WATCH_INTERVAL_MS,
          distanceInterval: 20, // 20 meters — catches fast-moving vehicles
        },
        (loc) => {
          console.log(`[Proximity] GPS update: ${loc.coords.latitude.toFixed(5)}, ${loc.coords.longitude.toFixed(5)}`);
          processLocationRef.current(loc.coords.latitude, loc.coords.longitude);
        }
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
