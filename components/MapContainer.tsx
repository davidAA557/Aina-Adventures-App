import { StyleSheet, View, Platform } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import { useRef, useEffect, useState } from "react";
import Colors from "@/constants/colors";
import { Spot } from "@/constants/spots";

let mapRef: MapView | null = null;

function getTypeColor(type: string) {
  switch (type) {
    case "Botanical Garden": return Colors.shared.palmGreen;
    case "Scenic Drive": return Colors.shared.sunset;
    case "Beach": return Colors.shared.ocean;
    case "Hike": return Colors.shared.coral;
    default: return Colors.shared.ocean;
  }
}

interface IslandRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

interface Props {
  filteredSpots: Spot[];
  onSpotSelect: (spot: Spot) => void;
  userLocation?: { latitude: number; longitude: number } | null;
  selectedIsland?: string;
  islandRegion?: IslandRegion;
}

const DEFAULT_REGION: IslandRegion = {
  latitude: 21.4389,
  longitude: -157.9561,
  latitudeDelta: 0.55,
  longitudeDelta: 0.55,
};

export const MapContainer = ({ filteredSpots, onSpotSelect, userLocation, selectedIsland, islandRegion }: Props) => {
  const ref = useRef<MapView>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);

  useEffect(() => {
    mapRef = ref.current;
    return () => { mapRef = null; };
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    (async () => {
      try {
        const Location = await import("expo-location");
        const { status } = await Location.requestForegroundPermissionsAsync();
        setPermissionGranted(status === "granted");
      } catch {}
    })();
  }, []);

  const initialRegion = islandRegion ?? DEFAULT_REGION;

  return (
    <MapView
      key={selectedIsland ?? "oahu"}
      ref={ref}
      style={StyleSheet.absoluteFillObject}
      provider={PROVIDER_DEFAULT}
      initialRegion={initialRegion}
      mapType="satellite"
      showsUserLocation={permissionGranted}
      showsMyLocationButton={false}
      showsCompass={false}
    >
      {filteredSpots.map((spot) => (
        <Marker
          key={spot.id}
          coordinate={{ latitude: spot.latitude, longitude: spot.longitude }}
          title={spot.name}
          description={spot.type + (spot.difficulty ? ` · ${spot.difficulty}` : "")}
          pinColor={getTypeColor(spot.type)}
          onPress={() => onSpotSelect(spot)}
        />
      ))}

      {userLocation && (
        <Marker
          coordinate={userLocation}
          title="You are here"
          anchor={{ x: 0.5, y: 0.5 }}
          zIndex={999}
        >
          <View style={styles.userPin}>
            <View style={styles.userPinInner} />
          </View>
        </Marker>
      )}
    </MapView>
  );
};

export function flyToSpot(lat: number, lng: number) {
  mapRef?.animateToRegion({
    latitude: lat,
    longitude: lng,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  }, 800);
}

export function resetMapView() {
  mapRef?.animateToRegion({
    latitude: 21.4389,
    longitude: -157.9561,
    latitudeDelta: 0.55,
    longitudeDelta: 0.55,
  }, 800);
}

export function flyToIsland(lat: number, lng: number, latDelta: number, lngDelta: number) {
  mapRef?.animateToRegion({
    latitude: lat,
    longitude: lng,
    latitudeDelta: latDelta,
    longitudeDelta: lngDelta,
  }, 900);
}

export function flyToUserLocation(lat: number, lng: number) {
  mapRef?.animateToRegion({
    latitude: lat,
    longitude: lng,
    latitudeDelta: 0.015,
    longitudeDelta: 0.015,
  }, 800);
}

const styles = StyleSheet.create({
  userPin: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(66, 133, 244, 0.25)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(66, 133, 244, 0.4)",
  },
  userPinInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#4285F4",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
});
