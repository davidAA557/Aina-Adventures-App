# Aina Adventures

Self-guided O'ahu/Hawaii tour app with AI local-friend companions.

## Architecture

- **Frontend**: Expo (React Native) with Expo Router file-based routing
- **Backend**: Express.js (TypeScript) on port 5000
- **Frontend Port**: 8081 (Expo dev server)

## Key Features

- 4 AI guide characters (Pono, Asahi, Leilani, Koa) with unique personalities
- Per-guide chat interface with echo replies (ready for Grok API integration)
- Map tab showing 6 curated O'ahu spots
- Itinerary tab (placeholder for future)
- Settings tab with language toggle (EN/JA placeholder)
- Dark/light mode support
- Custom Inter font family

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
    [guideId].tsx      - Per-guide chat screen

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
  routes.ts            - API routes
  storage.ts           - Storage interface
```

## Dependencies

- expo-router, @tanstack/react-query, expo-image, expo-haptics
- expo-linear-gradient, expo-crypto, expo-blur, expo-glass-effect
- react-native-maps (native only, not used on web)
- @expo-google-fonts/inter
- react-native-reanimated, react-native-gesture-handler

## Future Phases

- GPS proximity triggers (expo-location)
- Grok API chat integration
- Multi-language (i18n-js, EN + JA)
- Offline maps
- Weather/safety API
