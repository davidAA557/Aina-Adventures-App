import { StyleSheet, View, Platform } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import { useRef, useEffect } from "react";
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

interface Props {
  filteredSpots: Spot[];
  onSpotSelect: (spot: Spot) => void;
  userLocation?: { latitude: number; longitude: number } | null;
}

export const MapContainer = ({ filteredSpots, onSpotSelect, userLocation }: Props) => {
  const ref = useRef<MapView>(null);

  useEffect(() => {
    mapRef = ref.current;
    return () => { mapRef = null; };
  }, []);

  return (
    <MapView
      ref={ref}
      style={StyleSheet.absoluteFillObject}
      provider={PROVIDER_DEFAULT}
      initialRegion={{
        latitude: 21.4389,
        longitude: -157.9561,
        latitudeDelta: 0.55,
        longitudeDelta: 0.55,
      }}
      mapType="satellite"
      showsUserLocation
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

export function flyToUserLocation(lat: number, lng: number) {
  mapRef?.animateToRegion({
    latitude: lat,
    longitude: lng,
    latitudeDelta: 0.015,
    longitudeDelta: 0.015,
  }, 800);
}
