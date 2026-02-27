export interface Spot {
  id: string;
  name: string;
  type: string;
  difficulty?: string;
  description: string;
  latitude: number;
  longitude: number;
  icon: string;
}

export const spots: Spot[] = [
  {
    id: "diamond-head",
    name: "Diamond Head",
    type: "Hike",
    difficulty: "Moderate",
    description: "Iconic volcanic crater with 560ft elevation. Stunning panoramic views of Waikiki and the Pacific Ocean.",
    latitude: 21.2645,
    longitude: -157.805,
    icon: "terrain",
  },
  {
    id: "lanikai-beach",
    name: "Lanikai Beach",
    type: "Beach",
    difficulty: "Easy",
    description: "Pristine white sand beach perfect for snorkeling and catching the sunrise. Crystal clear turquoise waters.",
    latitude: 21.3947,
    longitude: -157.72,
    icon: "beach-access",
  },
  {
    id: "manoa-falls",
    name: "Manoa Falls",
    type: "Hike",
    difficulty: "Easy",
    description: "Beautiful 150ft waterfall at the end of a lush rainforest trail. A peaceful escape into nature.",
    latitude: 21.333,
    longitude: -157.8025,
    icon: "water",
  },
  {
    id: "pearl-harbor",
    name: "Pearl Harbor",
    type: "History",
    description: "Historic WWII site and memorial. A solemn tribute to those who served and sacrificed.",
    latitude: 21.3649,
    longitude: -157.9507,
    icon: "museum",
  },
  {
    id: "koko-head",
    name: "Koko Head Crater Trail",
    type: "Hike",
    difficulty: "Hard",
    description: "1,048 railway tie steps to the summit. Challenging but rewarding views of Hanauma Bay.",
    latitude: 21.2785,
    longitude: -157.6937,
    icon: "hiking",
  },
  {
    id: "byodo-in",
    name: "Byodo-In Temple",
    type: "Hidden Gem",
    description: "Stunning Japanese temple nestled in the Ko'olau Mountains. A serene and spiritual experience.",
    latitude: 21.4308,
    longitude: -157.8322,
    icon: "temple-buddhist",
  },
];
