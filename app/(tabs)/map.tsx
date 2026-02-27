import { StyleSheet, Text, View, Platform, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { spots } from "@/constants/spots";
import { useState } from "react";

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

export default function MapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [selectedSpot, setSelectedSpot] = useState<string | null>(null);

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const selected = spots.find((s) => s.id === selectedSpot);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={[styles.title, { color: theme.text }]}>Explore O'ahu</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {spots.length} spots to discover
        </Text>
      </View>

      <View style={[styles.mapArea, { backgroundColor: theme.surfaceElevated }]}>
        <View style={styles.mapHeader}>
          <MaterialIcons name="map" size={32} color={Colors.shared.ocean} />
          <Text style={[styles.mapTitle, { color: theme.text }]}>
            O'ahu Island
          </Text>
          <Text style={[styles.mapSubtitle, { color: theme.textSecondary }]}>
            {Platform.OS === "web"
              ? "Open on mobile for interactive map"
              : "Interactive map loading..."}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.spotsList}
        showsVerticalScrollIndicator={false}
        style={styles.spotsScroll}
      >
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
              <Text style={[styles.spotItemName, { color: theme.text }]}>
                {spot.name}
              </Text>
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
                <Text
                  style={[
                    styles.spotItemDesc,
                    { color: theme.textSecondary },
                  ]}
                >
                  {spot.description}
                </Text>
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
  mapArea: {
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: "hidden",
    height: 160,
    alignItems: "center",
    justifyContent: "center",
  },
  mapHeader: {
    alignItems: "center",
    gap: 6,
  },
  mapTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  mapSubtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  spotsScroll: {
    flex: 1,
  },
  spotsList: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 10,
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
  spotItemName: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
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
});
