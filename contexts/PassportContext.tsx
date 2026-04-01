import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { spots } from "@/constants/spots";

const VISITED_KEY = "@aina_visited_spots";
const VISIT_TIMES_KEY = "@aina_visit_times";
const SHARED_KEY = "@aina_has_shared";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: "milestone" | "category" | "fun";
  requirement: number;
  progress: number;
  unlocked: boolean;
}

interface VisitRecord {
  spotId: string;
  timestamp: number;
}

interface PassportContextType {
  visitedSpots: Set<string>;
  visitSpot: (spotId: string) => void;
  isVisited: (spotId: string) => boolean;
  visitCount: number;
  unlockedAchievements: Achievement[];
  allAchievements: Achievement[];
  recentUnlock: Achievement | null;
  clearRecentUnlock: () => void;
  logShare: () => void;
}

const PassportContext = createContext<PassportContextType>({
  visitedSpots: new Set(),
  visitSpot: () => {},
  isVisited: () => false,
  visitCount: 0,
  unlockedAchievements: [],
  allAchievements: [],
  recentUnlock: null,
  clearRecentUnlock: () => {},
  logShare: () => {},
});

const CATEGORY_MAP: Record<string, string[]> = {
  beaches: spots.filter(s => s.type === "Beach").map(s => s.id),
  hikes: spots.filter(s => s.type === "Hike").map(s => s.id),
  gardens: spots.filter(s => s.type === "Botanical Garden").map(s => s.id),
  drives: spots.filter(s => s.type === "Scenic Drive").map(s => s.id),
  historical: spots.filter(s => s.type === "Historical").map(s => s.id),
};

function computeAchievements(visited: Set<string>, visitRecords: VisitRecord[], hasShared: boolean): Achievement[] {
  const totalSpots = spots.length;
  const visitCount = visited.size;

  const milestones: Achievement[] = [
    { id: "first-step", title: "First Step", description: "Visit your first spot", icon: "star", category: "milestone", requirement: 1, progress: Math.min(visitCount, 1), unlocked: visitCount >= 1 },
    { id: "explorer", title: "Explorer", description: "Visit 5 spots", icon: "compass", category: "milestone", requirement: 5, progress: Math.min(visitCount, 5), unlocked: visitCount >= 5 },
    { id: "adventurer", title: "Adventurer", description: "Visit 10 spots", icon: "binoculars", category: "milestone", requirement: 10, progress: Math.min(visitCount, 10), unlocked: visitCount >= 10 },
    { id: "island-hopper", title: "Island Hopper", description: "Visit 20 spots", icon: "island", category: "milestone", requirement: 20, progress: Math.min(visitCount, 20), unlocked: visitCount >= 20 },
    { id: "aina-master", title: "Aina Master", description: `Visit all ${totalSpots} spots`, icon: "trophy", category: "milestone", requirement: totalSpots, progress: Math.min(visitCount, totalSpots), unlocked: visitCount >= totalSpots },
  ];

  const categoryAchievements: Achievement[] = [
    {
      id: "beach-bum",
      title: "Beach Bum",
      description: "Visit all beaches",
      icon: "waves",
      category: "category",
      requirement: CATEGORY_MAP.beaches.length,
      progress: CATEGORY_MAP.beaches.filter(id => visited.has(id)).length,
      unlocked: CATEGORY_MAP.beaches.every(id => visited.has(id)),
    },
    {
      id: "trail-blazer",
      title: "Trail Blazer",
      description: "Complete all hikes",
      icon: "mountain-outline",
      category: "category",
      requirement: CATEGORY_MAP.hikes.length,
      progress: CATEGORY_MAP.hikes.filter(id => visited.has(id)).length,
      unlocked: CATEGORY_MAP.hikes.every(id => visited.has(id)),
    },
    {
      id: "garden-guru",
      title: "Garden Guru",
      description: "Visit all botanical gardens",
      icon: "sprout",
      category: "category",
      requirement: CATEGORY_MAP.gardens.length,
      progress: CATEGORY_MAP.gardens.filter(id => visited.has(id)).length,
      unlocked: CATEGORY_MAP.gardens.every(id => visited.has(id)),
    },
    {
      id: "road-warrior",
      title: "Road Warrior",
      description: "Drive all scenic routes",
      icon: "road-variant",
      category: "category",
      requirement: CATEGORY_MAP.drives.length,
      progress: CATEGORY_MAP.drives.filter(id => visited.has(id)).length,
      unlocked: CATEGORY_MAP.drives.every(id => visited.has(id)),
    },
    {
      id: "history-buff",
      title: "History Buff",
      description: "Visit all historical sites",
      icon: "crown",
      category: "category",
      requirement: CATEGORY_MAP.historical.length,
      progress: CATEGORY_MAP.historical.filter(id => visited.has(id)).length,
      unlocked: CATEGORY_MAP.historical.every(id => visited.has(id)),
    },
  ];

  const earlyBirdVisits = visitRecords.filter(r => {
    const hour = new Date(r.timestamp).getHours();
    return hour < 8;
  });
  const sunsetVisits = visitRecords.filter(r => {
    const hour = new Date(r.timestamp).getHours();
    return hour >= 17;
  });

  const funAchievements: Achievement[] = [
    {
      id: "first-experience",
      title: "Storyteller",
      description: "Share your first experience photo",
      icon: "camera",
      category: "fun",
      requirement: 1,
      progress: hasShared ? 1 : 0,
      unlocked: hasShared,
    },
    {
      id: "early-bird",
      title: "Early Bird",
      description: "Visit a spot before 8 AM",
      icon: "weather-sunset-up",
      category: "fun",
      requirement: 1,
      progress: Math.min(earlyBirdVisits.length, 1),
      unlocked: earlyBirdVisits.length >= 1,
    },
    {
      id: "sunset-chaser",
      title: "Sunset Chaser",
      description: "Visit a spot after 5 PM",
      icon: "weather-sunset-down",
      category: "fun",
      requirement: 1,
      progress: Math.min(sunsetVisits.length, 1),
      unlocked: sunsetVisits.length >= 1,
    },
  ];

  return [...milestones, ...categoryAchievements, ...funAchievements];
}

export function PassportProvider({ children }: { children: ReactNode }) {
  const [visitedSpots, setVisitedSpots] = useState<Set<string>>(new Set());
  const [visitRecords, setVisitRecords] = useState<VisitRecord[]>([]);
  const [recentUnlock, setRecentUnlock] = useState<Achievement | null>(null);
  const [hasShared, setHasShared] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(VISITED_KEY),
      AsyncStorage.getItem(VISIT_TIMES_KEY),
      AsyncStorage.getItem(SHARED_KEY),
    ]).then(([savedVisited, savedTimes, savedShared]) => {
      if (savedVisited) {
        try {
          setVisitedSpots(new Set(JSON.parse(savedVisited)));
        } catch {}
      }
      if (savedTimes) {
        try {
          setVisitRecords(JSON.parse(savedTimes));
        } catch {}
      }
      if (savedShared === "true") {
        setHasShared(true);
      }
      setLoaded(true);
    });
  }, []);

  const visitSpot = useCallback((spotId: string) => {
    if (!loaded) return;

    setVisitedSpots(prev => {
      if (prev.has(spotId)) return prev;

      const next = new Set(prev);
      next.add(spotId);
      AsyncStorage.setItem(VISITED_KEY, JSON.stringify([...next]));

      const newRecord: VisitRecord = { spotId, timestamp: Date.now() };
      setVisitRecords(prevRecords => {
        const updatedRecords = [...prevRecords, newRecord];
        AsyncStorage.setItem(VISIT_TIMES_KEY, JSON.stringify(updatedRecords));

        const oldAchievements = computeAchievements(prev, prevRecords, hasShared);
        const newAchievements = computeAchievements(next, updatedRecords, hasShared);
        const newlyUnlocked = newAchievements.find(
          (a, i) => a.unlocked && !oldAchievements[i].unlocked
        );
        if (newlyUnlocked) {
          setRecentUnlock(newlyUnlocked);
        }

        return updatedRecords;
      });

      return next;
    });
  }, [loaded]);

  const isVisited = useCallback((spotId: string) => {
    return visitedSpots.has(spotId);
  }, [visitedSpots]);

  const clearRecentUnlock = useCallback(() => {
    setRecentUnlock(null);
  }, []);

  const logShare = useCallback(() => {
    if (hasShared) return;
    setHasShared(true);
    AsyncStorage.setItem(SHARED_KEY, "true");

    setRecentUnlock(prev => {
      const oldAchievements = computeAchievements(visitedSpots, visitRecords, false);
      const newAchievements = computeAchievements(visitedSpots, visitRecords, true);
      const newlyUnlocked = newAchievements.find(
        (a, i) => a.unlocked && !oldAchievements[i].unlocked
      );
      return newlyUnlocked || prev;
    });
  }, [hasShared, visitedSpots, visitRecords]);

  const allAchievements = useMemo(
    () => computeAchievements(visitedSpots, visitRecords, hasShared),
    [visitedSpots, visitRecords, hasShared]
  );

  const unlockedAchievements = useMemo(
    () => allAchievements.filter(a => a.unlocked),
    [allAchievements]
  );

  const value = useMemo(() => ({
    visitedSpots,
    visitSpot,
    isVisited,
    visitCount: visitedSpots.size,
    unlockedAchievements,
    allAchievements,
    recentUnlock,
    clearRecentUnlock,
    logShare,
  }), [visitedSpots, visitSpot, isVisited, unlockedAchievements, allAchievements, recentUnlock, clearRecentUnlock, logShare]);

  return (
    <PassportContext.Provider value={value}>
      {children}
    </PassportContext.Provider>
  );
}

export function usePassport() {
  const context = useContext(PassportContext);
  if (!context) {
    throw new Error("usePassport must be used within a PassportProvider");
  }
  return context;
}
