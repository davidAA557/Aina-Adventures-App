import { useRef, useEffect } from "react";
import { spots, Spot } from "@/constants/spots";
import Colors from "@/constants/colors";

function getTypeEmoji(type: string) {
  switch (type) {
    case "Botanical Garden": return "🌺";
    case "Scenic Drive": return "🛣️";
    case "Beach": return "🏖️";
    case "Hike": return "🥾";
    default: return "📍";
  }
}

function getMarkerColor(type: string): string {
  switch (type) {
    case "Botanical Garden": return "green";
    case "Scenic Drive": return "orange";
    case "Beach": return "blue";
    case "Hike": return "red";
    default: return "red";
  }
}

const OAHU_CENTER = { lat: 21.4389, lng: -157.9561 };

interface Props {
  filteredSpots: Spot[];
  onSpotSelect: (spot: Spot) => void;
}

export function MapContainer({ filteredSpots, onSpotSelect }: Props) {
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
  });
<\/script>
</body></html>`;

    if (iframeRef.current) {
      iframeRef.current.srcdoc = html;
    }
  }, [filteredSpots]);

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
