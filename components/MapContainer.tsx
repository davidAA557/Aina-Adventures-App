import { StyleSheet } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { forwardRef, useImperativeHandle, useRef } from "react";
import Colors from "@/constants/colors";
import { Spot } from "@/constants/spots";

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

export const MapContainer = ({ filteredSpots, onSpotSelect }: Props) => {
  return (
    <MapView
      style={StyleSheet.absoluteFillObject}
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
}

export function resetMapView() {
}

export function flyToUserLocation(lat: number, lng: number) {
}
