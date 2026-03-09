import { useRef, useEffect } from "react";
import { spots, Spot } from "@/constants/spots";
import Colors from "@/constants/colors";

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

function getMarkerColor(type: string): string {
  switch (type) {
    case "Botanical Garden": return "green";
    case "Scenic Drive": return "orange";
    case "Beach": return "blue";
    case "Hike": return "red";
    case "Historical": return "gold";
    default: return "red";
  }
}

const OAHU_CENTER = { lat: 21.4389, lng: -157.9561 };

interface Props {
  filteredSpots: Spot[];
  onSpotSelect: (spot: Spot) => void;
  userLocation?: { latitude: number; longitude: number } | null;
}

export function MapContainer({ filteredSpots, onSpotSelect, userLocation }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const markers = filteredSpots.map(s => ({
      id: s.id,
      lat: s.latitude,
      lng: s.longitude,
      name: s.name,
      type: s.type,
      color: getMarkerColor(s.type),
      emoji: getTypeEmoji(s.type),
    }));

    const html = `
<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"><\/script>
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;}
  #map{width:100%;height:100%;}
  .custom-marker{font-size:24px;text-shadow:0 2px 4px rgba(0,0,0,0.5);}
  @keyframes pulse-ring{0%{transform:scale(1);opacity:0.6}100%{transform:scale(2.5);opacity:0}}
  .user-pin{position:relative;width:18px;height:18px;}
  .user-pin-dot{width:18px;height:18px;background:#4285F4;border:3px solid #fff;border-radius:50%;box-shadow:0 0 6px rgba(66,133,244,0.6);position:relative;z-index:2;}
  .user-pin-pulse{position:absolute;top:0;left:0;width:18px;height:18px;background:rgba(66,133,244,0.35);border-radius:50%;animation:pulse-ring 2s ease-out infinite;z-index:1;}
</style>
</head><body>
<div id="map"></div>
<script>
  var map = L.map('map',{zoomControl:false}).setView([${OAHU_CENTER.lat},${OAHU_CENTER.lng}],11);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{
    attribution:'Esri',maxZoom:19
  }).addTo(map);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{
    maxZoom:19,opacity:0.6
  }).addTo(map);

  var userMarker = null;

  var markers = ${JSON.stringify(markers)};
  markers.forEach(function(m){
    var icon = L.divIcon({
      html:'<div class="custom-marker">'+m.emoji+'</div>',
      iconSize:[28,28],
      iconAnchor:[14,14],
      className:''
    });
    L.marker([m.lat,m.lng],{icon:icon})
      .addTo(map)
      .on('click',function(){
        window.parent.postMessage({type:'spotClick',spotId:m.id},'*');
      });
  });

  window.addEventListener('message',function(e){
    if(e.data && e.data.type==='flyTo'){
      map.flyTo([e.data.lat,e.data.lng],16,{duration:1.5,easeLinearity:0.25});
    }
    if(e.data && e.data.type==='resetView'){
      map.flyTo([${OAHU_CENTER.lat},${OAHU_CENTER.lng}],11,{duration:1.5});
    }
    if(e.data && e.data.type==='flyToUser'){
      map.flyTo([e.data.lat,e.data.lng],15,{duration:1.5,easeLinearity:0.25});
    }
    if(e.data && e.data.type==='updateUserLocation'){
      var lat=e.data.lat, lng=e.data.lng;
      if(userMarker){
        userMarker.setLatLng([lat,lng]);
      } else {
        var icon = L.divIcon({
          html:'<div class="user-pin"><div class="user-pin-pulse"></div><div class="user-pin-dot"></div></div>',
          iconSize:[18,18],
          iconAnchor:[9,9],
          className:''
        });
        userMarker = L.marker([lat,lng],{icon:icon,zIndexOffset:1000}).addTo(map);
      }
    }
  });
<\/script>
</body></html>`;

    if (iframeRef.current) {
      iframeRef.current.srcdoc = html;
    }
  }, [filteredSpots]);

  useEffect(() => {
    if (userLocation) {
      const iframe = document.querySelector("iframe");
      iframe?.contentWindow?.postMessage({
        type: "updateUserLocation",
        lat: userLocation.latitude,
        lng: userLocation.longitude,
      }, "*");
    }
  }, [userLocation]);

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "spotClick") {
        const spot = spots.find(s => s.id === e.data.spotId);
        if (spot) onSpotSelect(spot);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [onSpotSelect]);

  return (
    <iframe
      ref={iframeRef as any}
      style={{ width: "100%", height: "100%", border: "none" } as any}
    />
  );
}

export function flyToSpot(lat: number, lng: number) {
  const iframe = document.querySelector("iframe");
  iframe?.contentWindow?.postMessage({ type: "flyTo", lat, lng }, "*");
}

export function resetMapView() {
  const iframe = document.querySelector("iframe");
  iframe?.contentWindow?.postMessage({ type: "resetView" }, "*");
}

export function flyToUserLocation(lat: number, lng: number) {
  const iframe = document.querySelector("iframe");
  iframe?.contentWindow?.postMessage({ type: "flyToUser", lat, lng }, "*");
}
