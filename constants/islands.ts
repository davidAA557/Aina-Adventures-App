export interface Island {
  id: string;
  name: string;
  emoji: string;
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export const islands: Island[] = [
  {
    id: "oahu",
    name: "O'ahu",
    emoji: "🌺",
    latitude: 21.4389,
    longitude: -157.9561,
    latitudeDelta: 0.55,
    longitudeDelta: 0.55,
  },
  {
    id: "maui",
    name: "Maui",
    emoji: "🌊",
    latitude: 20.7984,
    longitude: -156.3319,
    latitudeDelta: 0.6,
    longitudeDelta: 0.6,
  },
  {
    id: "bigisland",
    name: "Big Island",
    emoji: "🌋",
    latitude: 19.5429,
    longitude: -155.6659,
    latitudeDelta: 1.4,
    longitudeDelta: 1.4,
  },
  {
    id: "kauai",
    name: "Kaua'i",
    emoji: "🌿",
    latitude: 22.0964,
    longitude: -159.5261,
    latitudeDelta: 0.5,
    longitudeDelta: 0.5,
  },
  {
    id: "molokai",
    name: "Moloka'i",
    emoji: "🦌",
    latitude: 21.1333,
    longitude: -156.9986,
    latitudeDelta: 0.35,
    longitudeDelta: 0.35,
  },
  {
    id: "lanai",
    name: "Lāna'i",
    emoji: "🍍",
    latitude: 20.8343,
    longitude: -156.9199,
    latitudeDelta: 0.25,
    longitudeDelta: 0.25,
  },
];
