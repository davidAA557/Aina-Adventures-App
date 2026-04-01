# Aina Adventures

Self-guided all-Hawaii-Islands tour app with AI local-friend companions powered by Grok API.

## Architecture

- **Frontend**: Expo (React Native) with Expo Router file-based routing
- **Backend**: Express.js (TypeScript) on port 5000
- **Frontend Port**: 8081 (Expo dev server)
- **AI**: Grok API (xAI) via OpenAI SDK, routed through backend for security
- **Payments**: RevenueCat (react-native-purchases) for in-app purchases

## Key Features

- 4 AI guide characters (Pono, Asahi, Leilani, Koa) with unique personalities
- Per-guide chat with Grok AI (real AI responses, falls back to echo replies on error)
- Conversation history maintained per session
- Map tab with 70 spots across 6 Hawaiian islands (gardens, drives, beaches, hikes, historical) on satellite map
- All pin coordinates placed at verified parking lots / street parking on land
- Get Directions feature: tap a spot → choose Google Maps or Waze for turn-by-turn navigation with live traffic/accidents
  - Uses native deep links (comgooglemaps://, waze://) on iOS/Android with HTTPS fallbacks
- Spot photo gallery: tap a spot → "Photos" button → detail screen with featured + community photos
  - Users can upload photos/videos from gallery or camera with optional captions
  - Owner posts marked as "Featured" with star badge
  - Full-screen lightbox for viewing photos
  - Media stored on server filesystem, metadata in PostgreSQL `spot_posts` table
  - API: GET/POST /api/spots/:spotId/posts, DELETE /api/spots/posts/:postId
- Real-time weather card (temperature, conditions, sunrise/sunset)
- Wave conditions derived from wind data (Calm/Light Chop/Moderate/Rough) with safety advice
- Itinerary planner with Morning/Afternoon/Evening time slots
  - Add spots from map callouts, chat guide mentions, or browse-and-search sheet
  - Multi-day support (add/remove days)
  - Reorder items within time slots (up/down arrows)
  - Add/edit notes on each item
  - Delete individual items or clear all
  - Duplicate prevention (same spot can't be added twice)
  - Offline persistence via AsyncStorage
  - AI-generated itineraries via "Plan My Trip" (Grok-powered, preferences-based)
- Proximity-based en-route guide system
  - Location watching via expo-location (native) / navigator.geolocation (web)
  - Haversine distance calculation to all 70 spots
  - Approach radius (1.5km) and nearby radius (0.5m) triggers
  - AI-powered en-route commentary via POST /api/chat/proximity
  - TTS audio commentary via expo-speech with per-guide voice settings
  - Mute/unmute toggle on overlay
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
- Digital passport / achievement system
  - Stamps for all 70+ spots, unlocked via proximity detection (0.5km radius)
  - Category badges: Beach Bum, Trail Blazer, Garden Guru, Road Warrior, History Buff
  - Milestone badges: First Step (1), Explorer (5), Adventurer (10), Island Hopper (20), Aina Master (all)
  - Fun badges: Early Bird (before 8 AM), Sunset Chaser (after 5 PM)
  - Badge unlock celebration overlay with spring animation
  - Passport progress ring on home screen
  - Data persisted via AsyncStorage
- Marketing landing page at /landing with guides showcase, features, pricing, passport preview, partner pitch
- Custom Inter font family

## Monetization

- **Subscription (Monthly $6.99 / Annual $59.99)**: Pono is free; Asahi, Leilani, Koa require premium subscription
  - RevenueCat entitlement: "premium_guides", products: "aina_monthly" (P1M), "aina_annual" (P1Y)
  - Lock icons on premium guide cards, paywall modal with monthly/annual toggle
  - Chat screen guard prevents access to locked guides
  - RevenueCat API keys stored as env vars (REVENUECAT_TEST_API_KEY, REVENUECAT_IOS_API_KEY, REVENUECAT_ANDROID_API_KEY)
- **Free Tier Daily Limit**: 20 messages/day for free users (tracked by device ID)
  - Usage tracked server-side in `usage_tracking` table
  - GET /api/usage returns remaining count; POST /api/chat returns 429 when limit hit
  - Home screen shows remaining messages badge; chat screen shows upgrade banner at limit
  - Subscribers get unlimited messages (x-is-subscriber header bypasses limit)
- **Business Partner Portal ($20/mo)**: Self-service portal for local businesses
  - Partner auth: register/login at /partner/login, JWT-protected dashboard at /partner/dashboard
  - Partners manage business details (description, category, address, phone, website) and specials
  - Businesses injected into AI guide system prompts
  - Categories: food, fishing, diving, snorkel, tours, shopping, surf, other
- **UGC Content**: User photos/videos licensed for marketing use per Terms of Service

## Secrets

- `XAI_API_KEY` - xAI API key for Grok (server-side only, never exposed to client)
- `OPENWEATHER_API_KEY` - OpenWeather API key for real-time weather data (server-side only)
- `REVENUECAT_TEST_API_KEY` - RevenueCat test/sandbox API key
- `REVENUECAT_IOS_API_KEY` - RevenueCat iOS production API key
- `REVENUECAT_ANDROID_API_KEY` - RevenueCat Android production API key

## Project Structure

```
app/
  _layout.tsx          - Root layout with fonts, providers, RevenueCat init
  (tabs)/
    _layout.tsx        - Tab navigator (NativeTabs for iOS 26+ / classic Tabs)
    index.tsx          - Home screen with guide cards + paywall integration
    map.tsx            - Map/spots explorer
    itinerary.tsx      - Itinerary planner with AI generation
    settings.tsx       - Settings with language toggle
  chat/
    _layout.tsx        - Chat stack layout
    [guideId].tsx      - Per-guide chat screen with AI + paywall guard
  spot/
    _layout.tsx        - Spot detail stack layout
    [spotId].tsx       - Spot detail with photo gallery + upload

components/
  GuideCard.tsx        - Guide card with avatar, name, tagline, lock badge
  PaywallModal.tsx     - Premium purchase modal with RevenueCat integration
  EnRouteOverlay.tsx   - Proximity-triggered AI commentary overlay with TTS
  MapContainer.tsx     - Native map (react-native-maps)
  MapContainer.web.tsx - Web map (Leaflet/Esri)
  ErrorBoundary.tsx    - Error boundary wrapper
  ErrorFallback.tsx    - Error fallback UI

constants/
  colors.ts            - Hawaiian-themed color palette (light/dark)
  guides.ts            - Guide character data (avatars, echo replies)
  spots.ts             - Curated spots data for all 6 islands (O'ahu, Maui, Big Island, Kaua'i, Moloka'i, Lāna'i) (with feature images)
  theme.ts             - useTheme() hook

contexts/
  ItineraryContext.tsx  - Itinerary state management with AsyncStorage persistence
  SettingsContext.tsx   - User preferences (units, notifications, privacy) with AsyncStorage
  ProximityContext.tsx  - GPS proximity tracking, distance calc, en-route announcements

lib/
  query-client.ts      - React Query client + API helpers
  revenuecat.tsx       - RevenueCat provider, useSubscription hook, isGuideFree helper

server/
  index.ts             - Express server setup
  routes.ts            - API routes (chat, weather, businesses, itinerary)
  grokService.ts       - Grok API integration with guide system prompts + business context
  weatherService.ts    - OpenWeather API integration with wave conditions
  storage.ts           - Storage interface

shared/
  schema.ts            - Drizzle ORM schema (users, partner_businesses)
```

## Database Tables

- `spot_posts` - Community photo/video uploads per spot
- `partner_businesses` - Local business partners (name, category, location, contact, active status, specials)
- `partner_accounts` - Business partner login accounts (email, password_hash, business_id FK)
- `usage_tracking` - Daily message usage per device (device_id, message_count, last_reset)
- `users` - User accounts

## API Endpoints

- `POST /api/chat` - Send message to AI guide
  - Body: `{ guideId: string, messages: [{role, content}] }`
  - Returns: `{ reply: string }`
  - Validates guide ID, message format, length limits
- `POST /api/chat/proximity` - Generate en-route AI commentary for approaching spots
  - Body: `{ guideId, spotName, spotType, spotDescription, userDistance, spotsOnRoute }`
  - Returns: `{ comment: string }`
- `POST /api/itinerary/generate` - AI-generated itinerary from preferences
  - Body: `{ preferences: { days, interests, pace } }`
  - Returns: `{ items: [{dayIndex, timeSlot, spotId, spotName, note}] }`
- `POST /api/voice/token` - Mint ephemeral xAI voice session token (300s TTL)
  - Returns: `{ token: string, expiresAt: number }`
- `GET /api/weather` - Get current O'ahu weather + wave conditions (10min server cache)
- `GET /api/weather/spot?lat=X&lon=Y` - Get weather for a specific spot
- `GET /api/businesses?category=X` - List active partner businesses
- `GET /api/admin/businesses` - List all businesses (admin)
- `POST /api/admin/businesses` - Create partner business
- `PUT /api/admin/businesses/:id` - Update partner business
- `DELETE /api/admin/businesses/:id` - Delete partner business
- `GET /api/usage` - Get daily message usage for device (via x-device-id header)
- `POST /api/partner/register` - Register business partner account
- `POST /api/partner/login` - Login and get JWT token
- `GET /api/partner/business` - Get partner's business details (JWT protected)
- `PUT /api/partner/business` - Update partner's business details (JWT protected)
- `GET /partner/login` - Partner portal login page (HTML)
- `GET /partner/dashboard` - Partner portal dashboard (HTML, JWT protected)
- `GET /privacy` - Privacy Policy static page
- `GET /terms` - Terms of Service static page (includes UGC content rights)

## Voice Integration

- xAI Realtime Voice API via WebSocket (`wss://api.x.ai/v1/realtime`)
- Voice assignments: Pono→Ara, Asahi→Sal, Leilani→Eve, Koa→Rex
- Server mints ephemeral tokens (keeps XAI_API_KEY safe)
- Client uses AudioWorklet for mic capture (24kHz PCM) + AudioContext for playback
- Handles: VAD, interruption, transcript streaming, mic level monitoring
- **Web**: Inline voice mode toggle in chat header (uses browser AudioContext/MediaStream directly)
- **Native (iOS/Android)**: WebView-based voice chat — tap call icon in chat header → opens full-screen Modal with WebView loading `/voice-chat` page, which runs the same xAI Realtime API in the WebView's browser engine
  - WebView page: `server/templates/voice-chat.html`
  - Route: GET `/voice-chat` (server/routes.ts)
  - WebView sends "close" message via `window.ReactNativeWebView.postMessage('close')` to dismiss modal
  - `react-native-webview` package used for the WebView component
  - `mediaCapturePermissionGrantType="grant"` auto-grants mic permission in WebView
- **Native text-based voice**: Mic button in text input records audio → `/api/transcribe` → fills text; `expo-speech` reads replies aloud
- PCM audio worklet: `public/pcm-processor-worklet.js` (served via Express static)

## Dependencies

- expo-router, @tanstack/react-query, expo-image, expo-haptics
- expo-linear-gradient, expo-blur, expo-glass-effect, expo-av (video)
- expo-speech (TTS for proximity commentary)
- react-native-maps (native only, not used on web)
- react-native-purchases (RevenueCat)
- react-native-webview (WebView for native voice chat)
- @expo-google-fonts/inter, openai (server-side)
- react-native-reanimated, react-native-gesture-handler
- drizzle-orm, @neondatabase/serverless (database)

## EAS Build

- Bundle ID: com.manavoyage.ainaadventures (iOS & Android)
- `.easignore` excludes server/, uploads/, node_modules, etc.
- EAS_NO_VCS=1 for Windows builds

## Publishing Notes (Expo Launch / TestFlight)

- **Apple certificate reset time**: If submitting multiple builds in a short window, Apple's certificate API may return a 403 "Access forbidden / Unable to find team" error. This is NOT a code or account issue — Apple just needs time between submissions to reset its certificate state. Wait 10–20 minutes and try again. Nothing needs to be changed in the code or Apple Developer account.
- **Build numbering**: app.json `buildNumber` is the source of truth. Bump it before each new submission so Apple doesn't reject duplicate build numbers.
- **BETA_UNLOCKED flag**: `lib/revenuecat.tsx` has `BETA_UNLOCKED = true` — change to `false` before public App Store launch.
- **RevenueCat products**: $6.99/mo and $59.99/yr products still need to be created in App Store Connect before purchases go live.
