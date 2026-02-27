import { StyleSheet, Text, View, Platform, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons, Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { spots, Spot } from "@/constants/spots";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getQueryFn, apiRequest } from "@/lib/query-client";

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

function getWaveIcon(condition: string): string {
  switch (condition) {
    case "Calm": return "water";
    case "Light Chop": return "water";
    case "Moderate": return "waves";
    case "Rough": return "warning";
    case "Very Rough": return "dangerous";
    default: return "water";
  }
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

function WeatherCard({ weather, theme }: { weather: WeatherData; theme: any }) {
  const sunriseTime = new Date(weather.sunrise * 1000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Pacific/Honolulu",
  });
  const sunsetTime = new Date(weather.sunset * 1000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Pacific/Honolulu",
  });

  return (
    <View style={[styles.weatherCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.weatherMain}>
        <View style={styles.weatherLeft}>
          <Ionicons
            name={getWeatherIcon(weather.icon) as any}
            size={40}
            color={Colors.shared.sunset}
          />
          <View>
            <Text style={[styles.weatherTemp, { color: theme.text }]}>
              {weather.temperature}°F
            </Text>
            <Text style={[styles.weatherDesc, { color: theme.textSecondary }]}>
              {weather.description.charAt(0).toUpperCase() + weather.description.slice(1)}
            </Text>
          </View>
        </View>
        <View style={styles.weatherRight}>
          <Text style={[styles.weatherLabel, { color: theme.textSecondary }]}>
            Feels like {weather.feelsLike}°F
          </Text>
          <Text style={[styles.weatherLabel, { color: theme.textSecondary }]}>
            Humidity {weather.humidity}%
          </Text>
        </View>
      </View>

      <View style={[styles.weatherDivider, { backgroundColor: theme.border }]} />

      <View style={styles.waveSection}>
        <View style={styles.waveHeader}>
          <MaterialIcons
            name={getWaveIcon(weather.waveCondition) as any}
            size={22}
            color={getWaveColor(weather.waveCondition)}
          />
          <Text style={[styles.waveCondition, { color: getWaveColor(weather.waveCondition) }]}>
            {weather.waveCondition}
          </Text>
          <Text style={[styles.waveWind, { color: theme.textSecondary }]}>
            Wind {weather.windSpeed} mph
          </Text>
        </View>
        <Text style={[styles.waveAdvice, { color: theme.textSecondary }]}>
          {weather.waveAdvice}
        </Text>
      </View>

      <View style={[styles.weatherDivider, { backgroundColor: theme.border }]} />

      <View style={styles.weatherStats}>
        <View style={styles.weatherStat}>
          <Ionicons name="sunny" size={14} color={Colors.shared.sunset} />
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{sunriseTime}</Text>
        </View>
        <View style={styles.weatherStat}>
          <Ionicons name="moon" size={14} color={Colors.shared.ocean} />
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{sunsetTime}</Text>
        </View>
        <View style={styles.weatherStat}>
          <Ionicons name="eye" size={14} color={theme.textSecondary} />
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{weather.visibility} mi</Text>
        </View>
        <View style={styles.weatherStat}>
          <Ionicons name="cloud" size={14} color={theme.textSecondary} />
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{weather.clouds}%</Text>
        </View>
      </View>
    </View>
  );
}

function getTypeColor(type: string) {
  switch (type) {
    case "Hike":
      return Colors.shared.palmGreen;
    case "Beach":
      return Colors.shared.ocean;
    case "History":
      return Colors.shared.coral;
    case "Hidden Gem":
      return Colors.shared.sunset;
    default:
      return Colors.shared.ocean;
  }
}

function SpotWeatherBadge({ spot, theme }: { spot: Spot; theme: any }) {
  const { data: weather, isLoading } = useQuery<WeatherData>({
    queryKey: ["/api/weather/spot", `?lat=${spot.latitude}&lon=${spot.longitude}`],
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  if (isLoading) {
    return (
      <View style={styles.spotWeatherBadge}>
        <ActivityIndicator size="small" color={theme.textSecondary} />
      </View>
    );
  }

  if (!weather) return null;

  return (
    <View style={[styles.spotWeatherBadge, { backgroundColor: theme.surfaceElevated }]}>
      <Ionicons
        name={getWeatherIcon(weather.icon) as any}
        size={14}
        color={Colors.shared.sunset}
      />
      <Text style={[styles.spotWeatherText, { color: theme.textSecondary }]}>
        {weather.temperature}°F
      </Text>
      {(spot.type === "Beach") && (
        <Text style={[styles.spotWaveText, { color: getWaveColor(weather.waveCondition) }]}>
          {weather.waveCondition}
        </Text>
      )}
    </View>
  );
}

export default function MapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [selectedSpot, setSelectedSpot] = useState<string | null>(null);

  const { data: weather, isLoading: weatherLoading, error: weatherError } = useQuery<WeatherData>({
    queryKey: ["/api/weather"],
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const topPadding = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={[styles.title, { color: theme.text }]}>Explore O'ahu</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {spots.length} spots to discover
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        style={styles.spotsScroll}
      >
        {weatherLoading ? (
          <View style={[styles.weatherCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.weatherLoading}>
              <ActivityIndicator size="small" color={Colors.shared.ocean} />
              <Text style={[styles.weatherLoadingText, { color: theme.textSecondary }]}>
                Loading O'ahu weather...
              </Text>
            </View>
          </View>
        ) : weather ? (
          <WeatherCard weather={weather} theme={theme} />
        ) : weatherError ? (
          <View style={[styles.weatherCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.weatherLoading}>
              <Ionicons name="cloud-offline" size={20} color={theme.textSecondary} />
              <Text style={[styles.weatherLoadingText, { color: theme.textSecondary }]}>
                Weather unavailable
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Spots</Text>

        {spots.map((spot) => (
          <Pressable
            key={spot.id}
            style={[
              styles.spotItem,
              {
                backgroundColor: theme.surface,
                borderColor:
                  selectedSpot === spot.id ? getTypeColor(spot.type) : theme.border,
                borderWidth: selectedSpot === spot.id ? 2 : 1,
              },
            ]}
            onPress={() =>
              setSelectedSpot(spot.id === selectedSpot ? null : spot.id)
            }
          >
            <View
              style={[
                styles.spotIconBg,
                { backgroundColor: getTypeColor(spot.type) + "18" },
              ]}
            >
              <MaterialIcons
                name={spot.icon as any}
                size={20}
                color={getTypeColor(spot.type)}
              />
            </View>
            <View style={styles.spotItemInfo}>
              <View style={styles.spotNameRow}>
                <Text style={[styles.spotItemName, { color: theme.text }]}>
                  {spot.name}
                </Text>
              </View>
              <View style={styles.spotItemMeta}>
                <Text
                  style={[
                    styles.spotItemType,
                    { color: getTypeColor(spot.type) },
                  ]}
                >
                  {spot.type}
                </Text>
                {spot.difficulty && (
                  <Text
                    style={[
                      styles.spotItemDiff,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {spot.difficulty}
                  </Text>
                )}
              </View>
              {selectedSpot === spot.id && (
                <>
                  <Text
                    style={[
                      styles.spotItemDesc,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {spot.description}
                  </Text>
                  <SpotWeatherBadge spot={spot} theme={theme} />
                </>
              )}
            </View>
            <MaterialIcons
              name={selectedSpot === spot.id ? "expand-less" : "chevron-right"}
              size={22}
              color={theme.textSecondary}
            />
          </Pressable>
        ))}
        <View style={{ height: Platform.OS === "web" ? 84 + 34 : 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginTop: 4,
  },
  spotsScroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginTop: 8,
    marginBottom: 2,
    paddingHorizontal: 4,
  },
  weatherCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  weatherMain: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  weatherLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  weatherTemp: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
  },
  weatherDesc: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  weatherRight: {
    alignItems: "flex-end",
    gap: 2,
  },
  weatherLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  weatherDivider: {
    height: 1,
  },
  waveSection: {
    gap: 6,
  },
  waveHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  waveCondition: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  waveWind: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  waveAdvice: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
  weatherStats: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  weatherStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  weatherLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 12,
  },
  weatherLoadingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  spotItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  spotIconBg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  spotItemInfo: {
    flex: 1,
  },
  spotNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  spotItemName: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
    flex: 1,
  },
  spotItemMeta: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 2,
  },
  spotItemType: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  spotItemDiff: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  spotItemDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
    marginTop: 4,
  },
  spotWeatherBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  spotWeatherText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  spotWaveText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
});
