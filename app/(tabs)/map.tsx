import { StyleSheet, Text, View, Platform, Pressable, ScrollView, FlatList, Linking, Modal, Image, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons, Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { spots, spotCategories, Spot } from "@/constants/spots";
import { useState, useEffect } from "react";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, flyToSpot, resetMapView, flyToUserLocation, flyToIsland } from "@/components/MapContainer";
import { islands, Island } from "@/constants/islands";
import { getApiUrl } from "@/lib/query-client";
import { useItinerary } from "@/contexts/ItineraryContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useProximity } from "@/contexts/ProximityContext";
import { usePassport } from "@/contexts/PassportContext";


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
    case "Historical": return "#8B6914";
    default: return Colors.shared.ocean;
  }
}

function getTypeEmoji(type: string) {
  switch (type) {
    case "Botanical Garden": return "🌺";
    case "Scenic Drive": return "🛣️";
    case "Beach": return "🏖️";
    case "Hike": return "🥾";
    case "Historical": return "🏛️";
    default: return "📍";
  }
}

export default function MapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { addItem, isSpotInItinerary } = useItinerary();
  const { visitSpot, isVisited } = usePassport();
  const { temperatureUnit } = useSettings();
  const [selectedIsland, setSelectedIsland] = useState<string>("oahu");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSpot, setSelectedSpot] = useState<Spot | null>(null);
  const [showList, setShowList] = useState(false);
  const [showDirections, setShowDirections] = useState(false);
  const [listSearch, setListSearch] = useState("");

  const mapsApps = [
    {
      name: "Google Maps",
      icon: "navigate" as const,
      color: "#4285F4",
      nativeScheme: (lat: number, lng: number, name: string) =>
        Platform.OS === "ios"
          ? `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`
          : `google.navigation:q=${lat},${lng}&mode=d`,
      webFallback: (lat: number, lng: number, name: string) =>
        `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`,
      platforms: ["ios", "android", "web"] as string[],
    },
    {
      name: "Waze",
      icon: "car-sport" as const,
      color: "#33CCFF",
      nativeScheme: (lat: number, lng: number, name: string) =>
        `waze://?ll=${lat},${lng}&navigate=yes`,
      webFallback: (lat: number, lng: number, name: string) =>
        `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
      platforms: ["ios", "android", "web"] as string[],
    },
  ];

  const availableMapsApps = mapsApps.filter(
    (app) => app.platforms.includes(Platform.OS)
  );

  const { setNavigationTarget, isTracking: proximityTracking, userLocation, startTracking } = useProximity();

  useEffect(() => {
    startTracking();
  }, []);

  useEffect(() => {
    if (proximityTracking) {
      activateKeepAwakeAsync();
    } else {
      deactivateKeepAwake();
    }
    return () => { deactivateKeepAwake(); };
  }, [proximityTracking]);

  const openDirections = async (mapApp: typeof mapsApps[0]) => {
    if (!selectedSpot) return;
    const { latitude, longitude, name } = selectedSpot;
    setShowDirections(false);
    setNavigationTarget(selectedSpot);

    if (Platform.OS === "web") {
      await Linking.openURL(mapApp.webFallback(latitude, longitude, name));
      return;
    }

    const nativeUrl = mapApp.nativeScheme(latitude, longitude, name);
    try {
      const canOpen = await Linking.canOpenURL(nativeUrl);
      if (canOpen) {
        await Linking.openURL(nativeUrl);
        return;
      }
    } catch {}
    try {
      await Linking.openURL(mapApp.webFallback(latitude, longitude, name));
    } catch {}
  };

  const { data: weather, isLoading: weatherLoading } = useQuery<WeatherData>({
    queryKey: ["/api/weather"],
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  const islandSpots = spots.filter((s) => (s.island ?? "oahu") === selectedIsland);

  const filteredSpots = selectedCategory === "all"
    ? islandSpots
    : islandSpots.filter((s) => s.type === selectedCategory);

  const handleIslandSelect = (island: Island) => {
    setSelectedIsland(island.id);
    setSelectedSpot(null);
    setSelectedCategory("all");
    setListSearch("");
  };

  const handleSpotSelect = (spot: Spot) => {
    setSelectedSpot(spot);
    flyToSpot(spot.latitude, spot.longitude);
  };

  const handleRecenter = () => {
    const island = islands.find((i) => i.id === selectedIsland);
    if (island) {
      flyToIsland(island.latitude, island.longitude, island.latitudeDelta, island.longitudeDelta);
    } else {
      resetMapView();
    }
  };

  const handleListSpotPress = (spot: Spot) => {
    setSelectedSpot(spot);
    setShowList(false);
    setTimeout(() => {
      flyToSpot(spot.latitude, spot.longitude);
    }, 150);
  };

  return (
    <View style={styles.container}>
      <MapContainer
        filteredSpots={filteredSpots}
        onSpotSelect={handleSpotSelect}
        userLocation={userLocation}
        selectedIsland={selectedIsland}
        islandRegion={islands.find(i => i.id === selectedIsland)}
      />


      {proximityTracking && (
        <View style={[styles.guideModeIndicator, { bottom: bottomPadding + 72 }]}>
          <View style={[styles.guideModePill, { backgroundColor: Colors.shared.palmGreen + "DD" }]}>
            <Ionicons name="navigate" size={12} color="#fff" />
            <Text style={styles.guideModeText}>Guide Mode</Text>
          </View>
        </View>
      )}

      <View style={[styles.topOverlay, { paddingTop: topPadding + 8 }]}>
        {weather && !weatherLoading && (
          <View style={[styles.weatherPill, { backgroundColor: theme.surface + "EB" }]}>
            <Ionicons
              name={getWeatherIcon(weather.icon) as any}
              size={16}
              color={Colors.shared.sunset}
            />
            <Text style={[styles.weatherPillText, { color: theme.text }]}>{temperatureUnit === "C" ? Math.round((weather.temperature - 32) * 5 / 9) : weather.temperature}°{temperatureUnit}</Text>
            <Text style={[styles.weatherPillWave, { color: getWaveColor(weather.waveCondition) }]}>
              {weather.waveCondition}
            </Text>
          </View>
        )}

        {/* Island Selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.islandScroll}
        >
          {islands.map((island) => {
            const isActive = selectedIsland === island.id;
            return (
              <Pressable
                key={island.id}
                style={[
                  styles.islandPill,
                  { backgroundColor: theme.surface + "EB" },
                  isActive && styles.islandPillActive,
                ]}
                onPress={() => handleIslandSelect(island)}
              >
                <Text style={styles.islandEmoji}>{island.emoji}</Text>
                <Text style={[styles.islandText, { color: isActive ? "#FFFFFF" : theme.textSecondary }, isActive && styles.islandTextActive]}>
                  {island.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Category Filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          {spotCategories.map((cat) => {
            const isActive = selectedCategory === cat.key;
            const count = cat.key === "all" ? islandSpots.length : islandSpots.filter(s => s.type === cat.key).length;
            return (
              <Pressable
                key={cat.key}
                style={[
                  styles.categoryPill,
                  { backgroundColor: theme.surface + "EB" },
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
                  color={isActive ? "#FFFFFF" : theme.textSecondary}
                />
                <Text style={[styles.categoryText, { color: theme.textSecondary }, isActive && styles.categoryTextActive]}>
                  {cat.label}
                </Text>
                <View style={[styles.countBadge, isActive && styles.countBadgeActive]}>
                  <Text style={[styles.countText, { color: theme.textSecondary }, isActive && styles.countTextActive]}>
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
        onPress={() => {
          if (userLocation) {
            flyToUserLocation(userLocation.latitude, userLocation.longitude);
          } else {
            handleRecenter();
          }
        }}
      >
        <MaterialIcons name="my-location" size={20} color={userLocation ? "#4285F4" : "#FFFFFF"} />
      </Pressable>

      {selectedSpot && !showList && (
        <View style={[styles.spotCard, { bottom: bottomPadding + 16, backgroundColor: theme.surface + "F5" }]}>
          <Pressable style={[styles.spotCardClose, { backgroundColor: theme.surface + "CC" }]} onPress={() => setSelectedSpot(null)}>
            <Ionicons name="close" size={18} color={theme.textSecondary} />
          </Pressable>
          {selectedSpot.image && (
            <Image
              source={{ uri: new URL(selectedSpot.image, getApiUrl()).toString() }}
              style={styles.spotCardImage}
            />
          )}
          <View style={styles.spotCardHeader}>
            <Text style={styles.spotCardEmoji}>{getTypeEmoji(selectedSpot.type)}</Text>
            <View style={styles.spotCardInfo}>
              <Text style={[styles.spotCardName, { color: theme.text }]}>{selectedSpot.name}</Text>
              <View style={styles.spotCardMeta}>
                <Text style={[styles.spotCardType, { color: getTypeColor(selectedSpot.type) }]}>
                  {selectedSpot.type}
                </Text>
                {selectedSpot.difficulty && (
                  <Text style={[styles.spotCardDiff, { color: theme.textSecondary }]}>• {selectedSpot.difficulty}</Text>
                )}
                {selectedSpot.elevation && (
                  <Text style={[styles.spotCardDiff, { color: theme.textSecondary }]}>• {selectedSpot.elevation}</Text>
                )}
              </View>
              {(() => {
                const isl = islands.find((i) => i.id === (selectedSpot.island ?? "oahu"));
                return isl ? (
                  <Text style={[styles.spotIslandLabel, { color: Colors.shared.ocean }]}>{isl.emoji} {isl.name}</Text>
                ) : null;
              })()}
            </View>
          </View>
          <Text style={[styles.spotCardDesc, { color: theme.textSecondary }]}>{selectedSpot.description}</Text>
          {selectedSpot.note && (
            <View style={styles.spotCardNote}>
              <Ionicons name="information-circle" size={14} color={Colors.shared.sunset} />
              <Text style={styles.spotCardNoteText}>{selectedSpot.note}</Text>
            </View>
          )}
          {!isSpotInItinerary(selectedSpot.id) ? (
            <Pressable
              style={styles.addItineraryBtn}
              onPress={() => { addItem(selectedSpot.id); }}
              testID="add-itinerary-button"
            >
              <Ionicons name="add-circle" size={16} color="#FFF" />
              <Text style={styles.addItineraryText}>Add to Itinerary</Text>
            </Pressable>
          ) : (
            <View style={styles.inItineraryBadge}>
              <Ionicons name="checkmark-circle" size={16} color={Colors.shared.palmGreen} />
              <Text style={styles.inItineraryText}>In your itinerary</Text>
            </View>
          )}
          {isVisited(selectedSpot.id) ? (
            <View style={styles.checkedInBadge}>
              <Ionicons name="checkmark-circle" size={16} color={Colors.shared.palmGreen} />
              <Text style={styles.checkedInText}>Stamped in Passport!</Text>
            </View>
          ) : (
            <Pressable
              style={styles.checkInBtn}
              onPress={() => visitSpot(selectedSpot.id)}
              testID="map-check-in-btn"
            >
              <Ionicons name="location" size={16} color="#FFF" />
              <Text style={styles.checkInBtnText}>Check In Here</Text>
            </Pressable>
          )}
          <View style={styles.spotCardButtons}>
            <Pressable
              style={styles.photosButton}
              onPress={() => router.push(`/spot/${selectedSpot.id}`)}
              testID="photos-button"
            >
              <Ionicons name="images" size={16} color={Colors.shared.coral} />
              <Text style={styles.photosButtonText}>Photos</Text>
            </Pressable>
            <Pressable
              style={styles.directionsButton}
              onPress={() => setShowDirections(true)}
              testID="directions-button"
            >
              <Ionicons name="navigate" size={16} color="#FFFFFF" />
              <Text style={styles.directionsButtonText}>Directions</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Modal
        visible={showDirections}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDirections(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowDirections(false)}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Open Directions In</Text>
            <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
              {selectedSpot?.name}
            </Text>
            {availableMapsApps.map((app) => (
              <Pressable
                key={app.name}
                style={[styles.mapAppRow, { backgroundColor: theme.background }]}
                onPress={() => openDirections(app)}
                testID={`directions-${app.name.toLowerCase().replace(' ', '-')}`}
              >
                <View style={[styles.mapAppIcon, { backgroundColor: app.color + "18" }]}>
                  <Ionicons name={app.icon} size={22} color={app.color} />
                </View>
                <Text style={[styles.mapAppName, { color: theme.text }]}>{app.name}</Text>
                <Ionicons name="open-outline" size={18} color={theme.textSecondary} />
              </Pressable>
            ))}
            <Text style={[styles.modalHint, { color: theme.textSecondary }]}>
              Live traffic, accidents & road closures available in each app
            </Text>
            <Pressable
              style={styles.modalCancel}
              onPress={() => setShowDirections(false)}
            >
              <Text style={[styles.modalCancelText, { color: theme.textSecondary }]}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {showList && (
        <View style={[styles.listOverlay, { paddingTop: topPadding + 100, paddingBottom: bottomPadding }]}>
          <FlatList
            data={(() => {
              const q = listSearch.trim().toLowerCase();
              if (!q) return filteredSpots;
              return filteredSpots.filter(
                (s) =>
                  s.name.toLowerCase().includes(q) ||
                  s.type.toLowerCase().includes(q) ||
                  (s.description ?? "").toLowerCase().includes(q)
              );
            })()}
            keyExtractor={(spot) => spot.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            removeClippedSubviews
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <View>
                <View style={[styles.listSearchRow, { backgroundColor: theme.surface + "CC", borderColor: theme.border }]}>
                  <Ionicons name="search" size={16} color={theme.textSecondary} />
                  <TextInput
                    style={[styles.listSearchInput, { color: theme.text }]}
                    value={listSearch}
                    onChangeText={setListSearch}
                    placeholder="Search spots..."
                    placeholderTextColor={theme.textSecondary}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                    autoCorrect={false}
                  />
                  {listSearch.length > 0 && (
                    <Pressable onPress={() => setListSearch("")} hitSlop={8}>
                      <Ionicons name="close-circle" size={16} color={theme.textSecondary} />
                    </Pressable>
                  )}
                </View>
                <Text style={styles.listTitle}>
                  {selectedCategory === "all" ? "All Spots" : selectedCategory + "s"} ({filteredSpots.length})
                </Text>
              </View>
            }
            renderItem={({ item: spot }) => (
              <Pressable
                style={styles.listItem}
                onPress={() => handleListSpotPress(spot)}
              >
                {spot.image ? (
                  <Image
                    source={{ uri: new URL(spot.image, getApiUrl()).toString() }}
                    style={styles.listItemThumb}
                  />
                ) : (
                  <View style={[styles.listItemThumb, styles.listItemThumbPlaceholder]}>
                    <Text style={{ fontSize: 22 }}>{getTypeEmoji(spot.type)}</Text>
                  </View>
                )}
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
                <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.5)" />
              </Pressable>
            )}
          />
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    marginLeft: 4,
  },
  weatherPillText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  weatherPillWave: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  islandScroll: {
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 6,
  },
  islandPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 5,
  },
  islandPillActive: {
    backgroundColor: Colors.shared.ocean,
  },
  islandEmoji: {
    fontSize: 13,
  },
  islandText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  islandTextActive: {
    color: "#FFFFFF",
  },
  categoryScroll: {
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  categoryPill: {
    flexDirection: "row",
    alignItems: "center",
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
    borderRadius: 18,
    overflow: "hidden",
    zIndex: 10,
    gap: 0,
  },
  spotCardImage: {
    width: "100%",
    height: 120,
  },
  spotCardClose: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 2,
    padding: 4,
    borderRadius: 12,
  },
  spotCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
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
  },
  spotIslandLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    marginTop: 3,
  },
  spotCardDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
    paddingHorizontal: 16,
    marginTop: 6,
  },
  spotCardNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.shared.sunset + "15",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginHorizontal: 16,
    marginTop: 6,
  },
  spotCardNoteText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.shared.sunset,
  },
  addItineraryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Colors.shared.palmGreen,
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addItineraryText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  inItineraryBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.shared.palmGreen + "15",
  },
  inItineraryText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.shared.palmGreen,
  },
  checkInBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#2EBFA5",
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 11,
    borderRadius: 12,
  },
  checkInBtnText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    color: "#FFF",
  },
  checkedInBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#2EBFA5" + "18",
    borderWidth: 1.5,
    borderColor: "#2EBFA5",
  },
  checkedInText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    color: "#2EBFA5",
  },
  spotCardButtons: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  photosButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1.5,
    borderColor: Colors.shared.coral,
    paddingVertical: 10,
    borderRadius: 12,
  },
  photosButtonText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.shared.coral,
  },
  directionsButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Colors.shared.coral,
    paddingVertical: 10,
    borderRadius: 12,
  },
  directionsButtonText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#FFFFFF",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: Platform.OS === "web" ? 34 + 24 : 34,
    gap: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    marginBottom: 2,
  },
  modalSubtitle: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    marginBottom: 12,
  },
  mapAppRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 14,
    marginBottom: 6,
  },
  mapAppIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  mapAppName: {
    flex: 1,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  modalHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 4,
  },
  modalCancel: {
    alignItems: "center",
    paddingVertical: 14,
    marginTop: 4,
  },
  modalCancelText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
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
  listSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  listSearchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    paddingVertical: 0,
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
  listItemThumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
  },
  listItemThumbPlaceholder: {
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center" as const,
    justifyContent: "center" as const,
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
  guideModeIndicator: {
    position: "absolute",
    left: 16,
    zIndex: 90,
  },
  guideModePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  guideModeText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "#FFFFFF",
  },
});
