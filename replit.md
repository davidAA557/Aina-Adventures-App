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
- Itinerary tab (placeholder for future)
- Settings tab with language toggle (EN/JA placeholder)
- Dark/light mode support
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
    itinerary.tsx      - Itinerary placeholder
    settings.tsx       - Settings with language toggle
  chat/
    _layout.tsx        - Chat stack layout
    [guideId].tsx      - Per-guide chat screen with AI integration
  spot/
    _layout.tsx        - Spot detail stack layout
    [spotId].tsx       - Spot detail with photo gallery + upload

components/
  GuideCard.tsx        - Guide card with avatar, name, tagline
  ErrorBoundary.tsx    - Error boundary wrapper
  ErrorFallback.tsx    - Error fallback UI

constants/
  colors.ts            - Hawaiian-themed color palette (light/dark)
  guides.ts            - Guide character data (avatars, echo replies)
  spots.ts             - Curated O'ahu spots data
  theme.ts             - useTheme() hook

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
- `POST /api/voice/token` - Mint ephemeral xAI voice session token (300s TTL)
  - Returns: `{ token: string, expiresAt: number }`
- `POST /api/voice/message` - Push-to-talk voice message (mobile)
  - Multipart: audio file + guideId + conversation history
  - Server converts audio to PCM via ffmpeg → transcribes via xAI Realtime WebSocket → generates guide response
  - Returns: `{ userText: string, reply: string }`
- `GET /api/chat/greeting/:guideId` - Auto-greeting when chat opens
  - Returns: `{ reply: string }` with a unique in-character greeting
- `GET /api/weather` - Get current O'ahu weather + wave conditions (10min server cache)
- `GET /api/weather/spot?lat=X&lon=Y` - Get weather for a specific spot

## Voice Integration

- Voice assignments: Pono→Ara, Asahi→Sal, Leilani→Eve, Koa→Rex
- **Auto-greeting**: Each guide greets the user when chat opens (via `/api/chat/greeting/:guideId`)
- **Web**: xAI Realtime Voice API via WebSocket (`wss://api.x.ai/v1/realtime`)
  - Server mints ephemeral tokens (keeps XAI_API_KEY safe)
  - Client uses AudioWorklet for mic capture (24kHz PCM) + AudioContext for playback
  - Handles: VAD, interruption, transcript streaming, mic level monitoring
- **Mobile (Expo native)**: Push-to-talk (walkie-talkie style) via `expo-av` recording + `expo-speech` TTS
  - Tap mic to record → tap to send → server transcribes via xAI Realtime WebSocket → guide responds → expo-speech reads response aloud
  - Server flow: upload → ffmpeg converts to 24kHz PCM → ephemeral WebSocket to xAI for transcription → sendToGuide for response
  - 30s timeout with AbortController; temp files cleaned up in `finally` block; WebSocket lifecycle fully guarded

## Dependencies

- expo-router, @tanstack/react-query, expo-image, expo-haptics
- expo-linear-gradient, expo-blur, expo-glass-effect, expo-av (recording + video)
- expo-speech (TTS for mobile voice responses)
- react-native-maps (native only, not used on web)
- @expo-google-fonts/inter, openai (server-side)
- react-native-reanimated, react-native-gesture-handler

## Future Phases

- GPS proximity triggers (expo-location)
- Multi-language (i18n-js, EN + JA)
- Offline maps
- Itinerary building from chat suggestions
