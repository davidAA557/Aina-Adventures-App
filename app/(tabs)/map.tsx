import { StyleSheet, Text, View, Platform, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons, Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { spots, spotCategories, Spot } from "@/constants/spots";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, flyToSpot, resetMapView } from "@/components/MapContainer";

interface WeatherData {
  temperature: number;
  feelsLike: number;
  humidity: number;
  description: string;
  icon: string;
  windSpeed: number;
  windDeg: number;
  visibility: number;
  clouds: number;
  sunrise: number;
  sunset: number;
  waveCondition: string;
  waveAdvice: string;
}

function getWeatherIcon(icon: string): string {
  const map: Record<string, string> = {
    "01d": "sunny", "01n": "moon",
    "02d": "partly-sunny", "02n": "cloudy-night",
    "03d": "cloud", "03n": "cloud",
    "04d": "cloudy", "04n": "cloudy",
    "09d": "rainy", "09n": "rainy",
    "10d": "rainy", "10n": "rainy",
    "11d": "thunderstorm", "11n": "thunderstorm",
    "13d": "snow", "13n": "snow",
    "50d": "partly-sunny", "50n": "cloudy-night",
  };
  return map[icon] || "sunny";
}

function getWaveColor(condition: string): string {
  switch (condition) {
    case "Calm": return Colors.shared.ocean;
    case "Light Chop": return Colors.shared.palmGreen;
    case "Moderate": return Colors.shared.sunset;
    case "Rough": return Colors.shared.coral;
    case "Very Rough": return "#D32F2F";
    default: return Colors.shared.ocean;
  }
}

function getTypeColor(type: string) {
  switch (type) {
    case "Botanical Garden": return Colors.shared.palmGreen;
    case "Scenic Drive": return Colors.shared.sunset;
    case "Beach": return Colors.shared.ocean;
    case "Hike": return Colors.shared.coral;
    default: return Colors.shared.ocean;
  }
}

function getTypeEmoji(type: string) {
  switch (type) {
    case "Botanical Garden": return "🌺";
    case "Scenic Drive": return "🛣️";
    case "Beach": return "🏖️";
    case "Hike": return "🥾";
    default: return "📍";
  }
}

export default function MapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSpot, setSelectedSpot] = useState<Spot | null>(null);
  const [showList, setShowList] = useState(false);

  const { data: weather, isLoading: weatherLoading } = useQuery<WeatherData>({
    queryKey: ["/api/weather"],
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  const filteredSpots = selectedCategory === "all"
    ? spots
    : spots.filter((s) => s.type === selectedCategory);

  const handleSpotSelect = (spot: Spot) => {
    setSelectedSpot(spot);
    flyToSpot(spot.latitude, spot.longitude);
  };

  const handleRecenter = () => {
    resetMapView();
  };

  const handleListSpotPress = (spot: Spot) => {
    setSelectedSpot(spot);
    setShowList(false);
    flyToSpot(spot.latitude, spot.longitude);
  };

  return (
    <View style={styles.container}>
      <MapContainer filteredSpots={filteredSpots} onSpotSelect={handleSpotSelect} />

      <View style={[styles.topOverlay, { paddingTop: topPadding + 8 }]}>
        {weather && !weatherLoading && (
          <View style={styles.weatherPill}>
            <Ionicons
              name={getWeatherIcon(weather.icon) as any}
              size={16}
              color={Colors.shared.sunset}
            />
            <Text style={styles.weatherPillText}>{weather.temperature}°F</Text>
            <Text style={[styles.weatherPillWave, { color: getWaveColor(weather.waveCondition) }]}>
              {weather.waveCondition}
            </Text>
          </View>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          {spotCategories.map((cat) => {
            const isActive = selectedCategory === cat.key;
            const count = cat.key === "all" ? spots.length : spots.filter(s => s.type === cat.key).length;
            return (
              <Pressable
                key={cat.key}
                style={[
                  styles.categoryPill,
                  isActive && styles.categoryPillActive,
                ]}
                onPress={() => {
                  setSelectedCategory(cat.key);
                  setSelectedSpot(null);
                  if (cat.key === "all") handleRecenter();
                }}
              >
                <MaterialIcons
                  name={cat.icon as any}
                  size={16}
                  color={isActive ? "#FFFFFF" : "#333333"}
                />
                <Text style={[styles.categoryText, isActive && styles.categoryTextActive]}>
                  {cat.label}
                </Text>
                <View style={[styles.countBadge, isActive && styles.countBadgeActive]}>
                  <Text style={[styles.countText, isActive && styles.countTextActive]}>
                    {count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <Pressable
        style={[styles.listToggle, { bottom: bottomPadding + 16 }]}
        onPress={() => setShowList(!showList)}
        testID="list-toggle"
      >
        <MaterialIcons name={showList ? "map" : "list"} size={22} color="#FFFFFF" />
        <Text style={styles.fabLabel}>{showList ? "Map" : "List"}</Text>
      </Pressable>

      <Pressable
        style={[styles.recenterButton, { bottom: bottomPadding + 76 }]}
        onPress={handleRecenter}
      >
        <MaterialIcons name="my-location" size={20} color="#FFFFFF" />
      </Pressable>

      {selectedSpot && !showList && (
        <View style={[styles.spotCard, { bottom: bottomPadding + 16 }]}>
          <Pressable style={styles.spotCardClose} onPress={() => setSelectedSpot(null)}>
            <Ionicons name="close" size={18} color="#666" />
          </Pressable>
          <View style={styles.spotCardHeader}>
            <Text style={styles.spotCardEmoji}>{getTypeEmoji(selectedSpot.type)}</Text>
            <View style={styles.spotCardInfo}>
              <Text style={styles.spotCardName}>{selectedSpot.name}</Text>
              <View style={styles.spotCardMeta}>
                <Text style={[styles.spotCardType, { color: getTypeColor(selectedSpot.type) }]}>
                  {selectedSpot.type}
                </Text>
                {selectedSpot.difficulty && (
                  <Text style={styles.spotCardDiff}>• {selectedSpot.difficulty}</Text>
                )}
                {selectedSpot.elevation && (
                  <Text style={styles.spotCardDiff}>• {selectedSpot.elevation}</Text>
                )}
              </View>
            </View>
          </View>
          <Text style={styles.spotCardDesc}>{selectedSpot.description}</Text>
          {selectedSpot.note && (
            <View style={styles.spotCardNote}>
              <Ionicons name="information-circle" size={14} color={Colors.shared.sunset} />
              <Text style={styles.spotCardNoteText}>{selectedSpot.note}</Text>
            </View>
          )}
        </View>
      )}

      {showList && (
        <View style={[styles.listOverlay, { paddingTop: topPadding + 100, paddingBottom: bottomPadding }]}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
            <Text style={styles.listTitle}>
              {selectedCategory === "all" ? "All Spots" : selectedCategory + "s"} ({filteredSpots.length})
            </Text>
            {filteredSpots.map((spot) => (
              <Pressable
                key={spot.id}
                style={styles.listItem}
                onPress={() => handleListSpotPress(spot)}
              >
                <Text style={styles.listEmoji}>{getTypeEmoji(spot.type)}</Text>
                <View style={styles.listItemInfo}>
                  <Text style={styles.listItemName}>{spot.name}</Text>
                  <View style={styles.listItemMeta}>
                    <Text style={[styles.listItemType, { color: getTypeColor(spot.type) }]}>
                      {spot.type}
                    </Text>
                    {spot.difficulty && (
                      <Text style={styles.listItemDiff}>• {spot.difficulty}</Text>
                    )}
                  </View>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#999" />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  weatherPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    marginLeft: 4,
  },
  weatherPillText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#1A1A1A",
  },
  weatherPillWave: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  categoryScroll: {
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  categoryPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  categoryPillActive: {
    backgroundColor: Colors.shared.coral,
  },
  categoryText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#333333",
  },
  categoryTextActive: {
    color: "#FFFFFF",
  },
  countBadge: {
    backgroundColor: "rgba(0,0,0,0.08)",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  countBadgeActive: {
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  countText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "#666",
  },
  countTextActive: {
    color: "#FFFFFF",
  },
  listToggle: {
    position: "absolute",
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: Colors.shared.coral,
    zIndex: 30,
    elevation: 4,
  },
  fabLabel: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#FFFFFF",
  },
  recenterButton: {
    position: "absolute",
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  spotCard: {
    position: "absolute",
    left: 16,
    right: 72,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 18,
    padding: 16,
    zIndex: 10,
    gap: 8,
  },
  spotCardClose: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 1,
    padding: 4,
  },
  spotCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 24,
  },
  spotCardEmoji: {
    fontSize: 28,
  },
  spotCardInfo: {
    flex: 1,
  },
  spotCardName: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: "#1A1A1A",
    marginBottom: 2,
  },
  spotCardMeta: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  spotCardType: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  spotCardDiff: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "#666",
  },
  spotCardDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#4A4A4A",
    lineHeight: 18,
  },
  spotCardNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.shared.sunset + "15",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  spotCardNoteText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.shared.sunset,
  },
  listOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.75)",
    zIndex: 20,
  },
  listContent: {
    paddingHorizontal: 16,
    gap: 6,
  },
  listTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  listEmoji: {
    fontSize: 22,
  },
  listItemInfo: {
    flex: 1,
  },
  listItemName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#FFFFFF",
    marginBottom: 2,
  },
  listItemMeta: {
    flexDirection: "row",
    gap: 6,
  },
  listItemType: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  listItemDiff: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.6)",
  },
});
