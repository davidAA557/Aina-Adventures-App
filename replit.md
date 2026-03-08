# Aina Adventures

Self-guided O'ahu/Hawaii tour app with AI local-friend companions powered by Grok API.

## Architecture

- **Frontend**: Expo (React Native) with Expo Router file-based routing
- **Backend**: Express.js (TypeScript) on port 5000
- **Frontend Port**: 8081 (Expo dev server)
- **AI**: Grok API (xAI) via OpenAI SDK, routed through backend for security

## Key Features

- 4 AI guide characters (Pono, Asahi, Leilani, Koa) with unique personalities
- Per-guide chat with Grok AI (real AI responses, falls back to echo replies on error)
- Conversation history maintained per session
- Map tab with 32 O'ahu spots (gardens, drives, beaches, hikes, historical) on satellite map
- All pin coordinates placed at verified parking lots / street parking on land
- Get Directions feature: tap a spot → choose Google Maps or Waze for turn-by-turn navigation with live traffic/accidents
  - Uses native deep links (comgooglemaps://, waze://) on iOS/Android with HTTPS fallbacks
- Spot photo gallery: tap a spot → "Photos" button → detail screen with featured + community photos
  - Users can upload photos/videos from gallery or camera with optional captions
  - Owner posts marked as "Featured" with star badge
  - Full-screen lightbox for viewing photos
  - Media stored on server filesystem, metadata in PostgreSQL `spot_posts` table
  - API: GET/POST /api/spots/:spotId/posts, DELETE /api/spots/posts/:postId
- Real-time O'ahu weather card (temperature, conditions, sunrise/sunset)
- Wave conditions derived from wind data (Calm/Light Chop/Moderate/Rough) with safety advice
- Itinerary planner with Morning/Afternoon/Evening time slots
  - Add spots from map callouts, chat guide mentions, or browse-and-search sheet
  - Multi-day support (add/remove days)
  - Reorder items within time slots (up/down arrows)
  - Add/edit notes on each item
  - Delete individual items or clear all
  - Duplicate prevention (same spot can't be added twice)
  - Offline persistence via AsyncStorage
- Proximity-based en-route guide system
  - Location watching via expo-location (native) / navigator.geolocation (web)
  - Haversine distance calculation to all 33 spots
  - Approach radius (1.5km) and nearby radius (0.5m) triggers
  - AI-powered en-route commentary via POST /api/chat/proximity
  - EnRouteOverlay: animated slide-down card with guide avatar, spot info, AI fun fact
  - Auto-dismisses after 10 seconds; tap opens spot on map
  - "Guide Mode" pill indicator on map when tracking is active
  - Remembers active guide (last chatted) and announced spots (no re-triggers)
  - Each spot has enRouteFacts for context-specific AI commentary
- Settings screen with sections:
  - Appearance: Dark mode toggle
  - Units: °F/°C and mi/km toggle (independent, live on weather display)
  - Notifications: Weather alerts, safety alerts, proximity guide toggles
  - Privacy: Location access preference (while using / always)
  - Language: 10 languages (EN, Hawaiian, JA, KO, ZH, ES, TL, DE, FR, PT)
- Dark/light mode with persistent toggle (AsyncStorage + Appearance.setColorScheme on native)
  - All screens (home, map, itinerary, spot detail, settings, chat) use theme-aware colors
  - Deep navy palette (#0D1B2A, #1B263B) for dark mode surfaces
  - Tab bar, overlays, modals all respond to theme changes
- Custom Inter font family

## Secrets

- `XAI_API_KEY` - xAI API key for Grok (server-side only, never exposed to client)
- `OPENWEATHER_API_KEY` - OpenWeather API key for real-time weather data (server-side only)

## Project Structure

```
app/
  _layout.tsx          - Root layout with fonts, providers
  (tabs)/
    _layout.tsx        - Tab navigator (NativeTabs for iOS 26+ / classic Tabs)
    index.tsx          - Home screen with guide cards
    map.tsx            - Map/spots explorer
    itinerary.tsx      - Itinerary planner with day/time-slot structure
    settings.tsx       - Settings with language toggle
  chat/
    _layout.tsx        - Chat stack layout
    [guideId].tsx      - Per-guide chat screen with AI integration
  spot/
    _layout.tsx        - Spot detail stack layout
    [spotId].tsx       - Spot detail with photo gallery + upload

components/
  GuideCard.tsx        - Guide card with avatar, name, tagline
  EnRouteOverlay.tsx   - Proximity-triggered AI commentary overlay
  MapContainer.tsx     - Native map (react-native-maps)
  MapContainer.web.tsx - Web map (Leaflet/Esri)
  ErrorBoundary.tsx    - Error boundary wrapper
  ErrorFallback.tsx    - Error fallback UI

constants/
  colors.ts            - Hawaiian-themed color palette (light/dark)
  guides.ts            - Guide character data (avatars, echo replies)
  spots.ts             - Curated O'ahu spots data (with feature images)
  theme.ts             - useTheme() hook

contexts/
  ItineraryContext.tsx  - Itinerary state management with AsyncStorage persistence
  SettingsContext.tsx   - User preferences (units, notifications, privacy) with AsyncStorage
  ProximityContext.tsx  - GPS proximity tracking, distance calc, en-route announcements

lib/
  query-client.ts      - React Query client + API helpers

server/
  index.ts             - Express server setup
  routes.ts            - API routes (chat, weather)
  grokService.ts       - Grok API integration with guide system prompts
  weatherService.ts    - OpenWeather API integration with wave conditions
  storage.ts           - Storage interface
```

## API Endpoints

- `POST /api/chat` - Send message to AI guide
  - Body: `{ guideId: string, messages: [{role, content}] }`
  - Returns: `{ reply: string }`
  - Validates guide ID, message format, length limits
- `POST /api/chat/proximity` - Generate en-route AI commentary for approaching spots
  - Body: `{ guideId, spotName, spotType, spotDescription, userDistance, spotsOnRoute }`
  - Returns: `{ comment: string }`
- `POST /api/voice/token` - Mint ephemeral xAI voice session token (300s TTL)
  - Returns: `{ token: string, expiresAt: number }`
- `GET /api/weather` - Get current O'ahu weather + wave conditions (10min server cache)
- `GET /api/weather/spot?lat=X&lon=Y` - Get weather for a specific spot
- `GET /privacy` - Privacy Policy static page
- `GET /terms` - Terms of Service static page

## Voice Integration

- xAI Realtime Voice API via WebSocket (`wss://api.x.ai/v1/realtime`)
- Voice assignments: Pono→Ara, Asahi→Sal, Leilani→Eve, Koa→Rex
- Server mints ephemeral tokens (keeps XAI_API_KEY safe)
- Client uses AudioWorklet for mic capture (24kHz PCM) + AudioContext for playback
- Handles: VAD, interruption, transcript streaming, mic level monitoring
- Web-only for now (AudioWorklet/MediaStream APIs); native support future phase

## Dependencies

- expo-router, @tanstack/react-query, expo-image, expo-haptics
- expo-linear-gradient, expo-blur, expo-glass-effect, expo-av (video)
- react-native-maps (native only, not used on web)
- @expo-google-fonts/inter, openai (server-side)
- react-native-reanimated, react-native-gesture-handler

## Future Phases

- Background location tracking for "always" mode
- Multi-language translations (i18n-js)
- Offline maps
- Audio narration for en-route commentary
