# Aina Adventures — Full App Breakdown

---

## THE APP
**Name:** Aina Adventures
**Company:** Mana Voyage LLC
**Platform:** iOS + Android (React Native / Expo)
**Status:** Build 3 in TestFlight — BETA_UNLOCKED = true (everyone has full access until launch)

---

## THE 4 AI GUIDES

| Guide | Personality | Color | TTS Voice |
|---|---|---|---|
| Pono | Happy honu turtle girl | #2EBFA5 (teal) | Ara |
| Asahi | Mischievous menehune boy | #8B6F47 (brown) | Sal |
| Leilani | Flirty hula dancer | #E88BA5 (pink) | Eve |
| Koa | Confident local surfer | #4A90D9 (blue) | Rex |

---

## CONTENT — 77 SPOTS TOTAL

| Island | Count |
|---|---|
| O'ahu | 33 |
| Maui | 13 |
| Kaua'i | 13 |
| Big Island | 10 |
| Moloka'i | 4 |
| Lāna'i | 4 |

**By Category:** 25 Beaches · 19 Hikes · 19 Scenic Drives · 7 Historical · 6 Botanical Gardens

---

## APP SCREENS (8)

1. Home — Guide selection, featured spots
2. Map — Satellite map with all 77 location pins, tap to visit spot
3. Text Chat — Streaming word-by-word AI chat per guide, 7-day rolling memory, weather-aware greeting on fresh conversation
4. Voice Chat — Hands-free real-time WebRTC voice conversation, guide speaks first
5. Spot Detail — Info, check-in stamp, community photo/video sharing
6. Passport — Digital stamp book + 13 achievements with progress bars
7. Itinerary — AI-generated day plan by guide, island, duration, and interests
8. Settings — Dark/light mode, location access, proximity guide alerts, TTS toggle

---

## ACHIEVEMENTS (13 total)

**Milestones (5)**
- First Step — visit 1 spot
- Explorer — visit 5 spots
- Adventurer — visit 10 spots
- Island Hopper — visit 20 spots
- Aina Master — visit all 77 spots

**Category (5)**
- Beach Bum — visit all beaches
- Trail Blazer — complete all hikes
- Garden Guru — visit all botanical gardens
- Road Warrior — drive all scenic routes
- History Buff — visit all historical sites

**Fun (3)**
- Storyteller — share your first experience photo
- Early Bird — visit a spot before 8 AM
- Sunset Chaser — visit a spot after 5 PM

---

## BACKEND API ENDPOINTS (20)

| Endpoint | What it does |
|---|---|
| GET /api/weather | Live Oahu weather |
| GET /api/weather/spot | Weather at a specific spot |
| GET /api/usage | Check free trial usage for device |
| GET /api/chat/greet | SSE stream — unique AI greeting with live weather |
| POST /api/chat | Single AI message (non-streaming) |
| POST /api/chat/stream | SSE streaming AI message |
| POST /api/chat/proximity | AI commentary triggered by nearby spot |
| POST /api/tts | Text to speech audio (Grok TTS) |
| GET /api/tts/audio/:id | Serve generated audio file |
| POST /api/transcribe | Speech to text (Grok STT) |
| POST /api/voice/token | Mint 5-min WebRTC session token for voice chat |
| GET /api/spots/:id/posts | Get community photos for a spot |
| POST /api/spots/:id/posts | Upload photo or video to a spot |
| DELETE /api/spots/posts/:id | Delete a post |
| GET /api/posts/recent | Recent images across all spots (for website gallery) |
| POST /api/itinerary/generate | AI-generated itinerary |
| GET /api/businesses | Businesses near a spot |
| GET/POST/PUT/DELETE /api/admin/businesses | Admin CRUD for partner businesses |
| POST /api/partner/register | Partner portal registration |
| POST /api/partner/login | Partner portal login |
| GET/PUT /api/partner/business | Partner manage their listing |

---

## WEB PAGES (server-rendered HTML)

| URL | What it is |
|---|---|
| / | Landing page — Expo Go preview + community photo gallery |
| /voice-chat | WebRTC voice chat interface |
| /partner/login | Partner portal login |
| /partner/dashboard | Partner portal dashboard |

---

## EXTERNAL SERVICES & APIs

| Service | Used For | Key |
|---|---|---|
| xAI Grok 4 (grok-4-latest) | All AI chat — text, proximity, itinerary, greetings | XAI_API_KEY |
| xAI Grok TTS (grok-tts-audio-preview) | Text-to-speech for all 4 guides | XAI_API_KEY |
| xAI Realtime API | WebRTC hands-free voice sessions | XAI_API_KEY |
| OpenWeatherMap | Live weather for greetings and spot context | OPENWEATHER_API_KEY |
| RevenueCat | Subscription management | Built-in integration |
| PostgreSQL | App database | DATABASE_URL |

---

## DATABASE TABLES

- app_usage — Per-device message count (free trial enforcement)
- spot_posts — Community photos/videos uploaded at spots
- businesses — Partner business listings linked to spots
- Partner/session tables — Partner portal authentication

---

## MONETIZATION

- Free trial: 10 messages ever (across all guides, device-based)
- Monthly: $6.99/month
- Annual: $59.99/year
- Entitlement managed via RevenueCat
- BETA_UNLOCKED = true — change to false before public launch

---

## KEY SYSTEMS

- Hawaiian Pronunciation: 60+ words and place names corrected in all TTS audio only — never shown to user
- 7-Day Memory: Each guide stores conversation locally per device, auto-wipes after 7 days, re-greets fresh
- AI Context Window: Last 20 messages sent per request
- Proximity Engine: GPS polls every 5 seconds — 1.5km = approaching, 0.5km = nearby — triggers silent AI commentary once per spot per visit
- Streaming Chat: Word-by-word SSE response rendering
- Voice Session: WebRTC token minted server-side, expires in 5 minutes
- Community Gallery: Recent user photos auto-populate the website landing page
- Share Achievement: Storyteller badge unlocks on first photo post, persists across app restarts
