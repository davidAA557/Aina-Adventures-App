import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { spots } from "@/constants/spots";

export type TimeSlot = "morning" | "afternoon" | "evening";

export interface ItineraryItem {
  id: string;
  spotId: string;
  spotName: string;
  spotType: string;
  spotImage?: string;
  timeSlot: TimeSlot;
  dayIndex: number;
  order: number;
  note: string;
}

export interface AIGeneratedItem {
  dayIndex: number;
  timeSlot: TimeSlot;
  spotId: string;
  spotName: string;
  note: string;
}

interface ItineraryContextValue {
  items: ItineraryItem[];
  days: number;
  addItem: (spotId: string, timeSlot?: TimeSlot, dayIndex?: number) => void;
  removeItem: (id: string) => void;
  updateNote: (id: string, note: string) => void;
  moveItem: (id: string, timeSlot: TimeSlot, dayIndex: number) => void;
  reorderItem: (id: string, direction: "up" | "down") => void;
  addDay: () => void;
  removeDay: (dayIndex: number) => void;
  isSpotInItinerary: (spotId: string) => boolean;
  clearAll: () => void;
  bulkAddFromAI: (generated: AIGeneratedItem[], totalDays: number) => void;
}

const STORAGE_KEY = "@aina_itinerary";
const DAYS_KEY = "@aina_itinerary_days";

const ItineraryContext = createContext<ItineraryContextValue | null>(null);

export function ItineraryProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [days, setDays] = useState(1);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [storedItems, storedDays] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(DAYS_KEY),
        ]);
        if (storedItems) setItems(JSON.parse(storedItems));
        if (storedDays) setDays(JSON.parse(storedDays));
      } catch {}
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items)).catch(() => {});
  }, [items, loaded]);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(DAYS_KEY, JSON.stringify(days)).catch(() => {});
  }, [days, loaded]);

  const addItem = useCallback((spotId: string, timeSlot: TimeSlot = "morning", dayIndex: number = 0) => {
    const spot = spots.find((s) => s.id === spotId);
    if (!spot) return;
    setItems((prev) => {
      if (prev.some((i) => i.spotId === spotId)) return prev;
      const existing = prev.filter((i) => i.dayIndex === dayIndex && i.timeSlot === timeSlot);
      const newItem: ItineraryItem = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        spotId: spot.id,
        spotName: spot.name,
        spotType: spot.type,
        spotImage: spot.image,
        timeSlot,
        dayIndex,
        order: existing.length,
        note: "",
      };
      return [...prev, newItem];
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const updateNote = useCallback((id: string, note: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, note } : i)));
  }, []);

  const moveItem = useCallback((id: string, timeSlot: TimeSlot, dayIndex: number) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (!target) return prev;
      const sameSlot = prev.filter(
        (i) => i.id !== id && i.dayIndex === dayIndex && i.timeSlot === timeSlot
      );
      return prev.map((i) =>
        i.id === id ? { ...i, timeSlot, dayIndex, order: sameSlot.length } : i
      );
    });
  }, []);

  const reorderItem = useCallback((id: string, direction: "up" | "down") => {
    setItems((prev) => {
      const item = prev.find((i) => i.id === id);
      if (!item) return prev;
      const sameGroup = prev
        .filter((i) => i.dayIndex === item.dayIndex && i.timeSlot === item.timeSlot)
        .sort((a, b) => a.order - b.order);
      const idx = sameGroup.findIndex((i) => i.id === id);
      const swapIdx = direction === "up" ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= sameGroup.length) return prev;
      const swapItem = sameGroup[swapIdx];
      return prev.map((i) => {
        if (i.id === id) return { ...i, order: swapItem.order };
        if (i.id === swapItem.id) return { ...i, order: item.order };
        return i;
      });
    });
  }, []);

  const addDay = useCallback(() => {
    setDays((prev) => prev + 1);
  }, []);

  const removeDay = useCallback((dayIndex: number) => {
    setItems((prev) => prev.filter((i) => i.dayIndex !== dayIndex).map((i) =>
      i.dayIndex > dayIndex ? { ...i, dayIndex: i.dayIndex - 1 } : i
    ));
    setDays((prev) => Math.max(1, prev - 1));
  }, []);

  const isSpotInItinerary = useCallback((spotId: string) => {
    return items.some((i) => i.spotId === spotId);
  }, [items]);

  const clearAll = useCallback(() => {
    setItems([]);
    setDays(1);
  }, []);

  const bulkAddFromAI = useCallback((generated: AIGeneratedItem[], totalDays: number) => {
    const newItems: ItineraryItem[] = [];
    const orderCounters: Record<string, number> = {};

    for (const g of generated) {
      const spot = spots.find((s) => s.id === g.spotId);
      if (!spot) continue;
      if (newItems.some((i) => i.spotId === g.spotId)) continue;

      const key = `${g.dayIndex}-${g.timeSlot}`;
      orderCounters[key] = (orderCounters[key] || 0);

      newItems.push({
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9) + newItems.length,
        spotId: spot.id,
        spotName: spot.name,
        spotType: spot.type,
        spotImage: spot.image,
        timeSlot: g.timeSlot,
        dayIndex: g.dayIndex,
        order: orderCounters[key]++,
        note: g.note || "",
      });
    }

    setItems(newItems);
    setDays(Math.max(1, totalDays));
  }, []);

  const value = useMemo(
    () => ({
      items,
      days,
      addItem,
      removeItem,
      updateNote,
      moveItem,
      reorderItem,
      addDay,
      removeDay,
      isSpotInItinerary,
      clearAll,
      bulkAddFromAI,
    }),
    [items, days, addItem, removeItem, updateNote, moveItem, reorderItem, addDay, removeDay, isSpotInItinerary, clearAll, bulkAddFromAI]
  );

  return <ItineraryContext.Provider value={value}>{children}</ItineraryContext.Provider>;
}

export function useItinerary() {
  const context = useContext(ItineraryContext);
  if (!context) {
    throw new Error("useItinerary must be used within an ItineraryProvider");
  }
  return context;
}
