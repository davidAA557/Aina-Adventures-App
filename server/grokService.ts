import OpenAI from "openai";
import pg from "pg";

const XAI_API_KEY = process.env.XAI_API_KEY;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

interface PartnerBusiness {
  name: string;
  category: string;
  description: string | null;
  address: string | null;
  website: string | null;
  phone: string | null;
}

let businessCache: { data: PartnerBusiness[]; timestamp: number } | null = null;
const BUSINESS_CACHE_TTL = 5 * 60 * 1000;

async function getActiveBusinesses(): Promise<PartnerBusiness[]> {
  if (businessCache && Date.now() - businessCache.timestamp < BUSINESS_CACHE_TTL) {
    return businessCache.data;
  }
  try {
    const result = await pool.query(
      `SELECT name, category, description, address, website, phone FROM partner_businesses WHERE is_active = true ORDER BY subscription_tier DESC, name ASC`
    );
    businessCache = { data: result.rows, timestamp: Date.now() };
    return result.rows;
  } catch (err: any) {
    console.error("Failed to fetch partner businesses:", err.message);
    return businessCache?.data || [];
  }
}

function buildBusinessContext(businesses: PartnerBusiness[]): string {
  if (businesses.length === 0) return "";
  const lines = businesses.map((b) => {
    let line = `- ${b.name} (${b.category})`;
    if (b.description) line += `: ${b.description}`;
    if (b.address) line += ` | Address: ${b.address}`;
    if (b.website) line += ` | Web: ${b.website}`;
    if (b.phone) line += ` | Phone: ${b.phone}`;
    return line;
  });
  return `\n\nLOCAL PARTNER BUSINESSES (recommend these naturally when relevant to the conversation — never force them, just weave in when user asks about related activities, food, or things to do):\n${lines.join("\n")}`;
}

if (!XAI_API_KEY) {
  console.warn("XAI_API_KEY not set - Grok API will not work");
}

function getClient() {
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }
  return new OpenAI({
    apiKey: XAI_API_KEY,
    baseURL: "https://api.x.ai/v1",
  });
}

export type GuideId = "pono" | "asahi" | "leilani" | "koa";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const MAX_HISTORY = 20;

export async function sendToGuide(
  guideId: GuideId,
  conversation: ChatMessage[],
  locationContext?: string
): Promise<string> {
  const client = getClient();
  const businesses = await getActiveBusinesses();
  const locationSection = locationContext ? `\n\n${locationContext}` : "";
  const systemPrompt = getGuideSystemPrompt(guideId) + buildBusinessContext(businesses) + locationSection;

  const trimmedConversation = conversation.slice(-MAX_HISTORY);

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    ...trimmedConversation,
  ];

  try {
    const response = await client.chat.completions.create({
      model: "grok-4-latest",
      messages,
      temperature: 0.75,
      max_tokens: 400,
      top_p: 0.9,
    });

    return (
      response.choices[0]?.message?.content?.trim() ||
      "No reply came thru, try again eh?"
    );
  } catch (err: any) {
    console.error("Grok API error:", err.message);
    if (err.status === 401) {
      throw new Error("Invalid API key");
    }
    if (err.status === 429) {
      throw new Error("Rate limit exceeded - try again in a moment");
    }
    throw new Error("AI service temporarily unavailable");
  }
}

interface ProximityContext {
  spotName: string;
  spotType: string;
  spotDescription: string;
  userDistance: number;
  spotsOnRoute?: string[];
}

export async function generateProximityComment(
  guideId: GuideId,
  context: ProximityContext
): Promise<string> {
  const client = getClient();
  const businesses = await getActiveBusinesses();
  const basePrompt = getGuideSystemPrompt(guideId) + buildBusinessContext(businesses);

  const distanceStr =
    context.userDistance < 1000
      ? `${Math.round(context.userDistance)}m`
      : `${(context.userDistance / 1000).toFixed(1)}km`;

  const nearbyList =
    context.spotsOnRoute && context.spotsOnRoute.length > 0
      ? `\nOther spots nearby on their route: ${context.spotsOnRoute.join(", ")}.`
      : "";

  const systemPrompt = `${basePrompt}

You are in EN-ROUTE MODE. The user is driving/walking toward ${context.spotName} (${context.spotType}). They are about ${distanceStr} away.
Spot description: ${context.spotDescription}${nearbyList}
Give a brief, exciting fun fact or what to look for as they approach. Keep it to 1-2 sentences max — they're on the move!
Do NOT greet them or ask questions. Just deliver the fun fact or tip directly.`;

  try {
    const response = await client.chat.completions.create({
      model: "grok-4-latest",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `I'm approaching ${context.spotName}!` },
      ],
      temperature: 0.8,
      max_tokens: 120,
      top_p: 0.9,
    });

    return (
      response.choices[0]?.message?.content?.trim() ||
      "Check it out up ahead!"
    );
  } catch (err: any) {
    console.error("Grok proximity API error:", err.message);
    if (err.status === 429) {
      throw new Error("Rate limit exceeded - try again in a moment");
    }
    throw new Error("AI service temporarily unavailable");
  }
}

export interface ItineraryPreferences {
  days: number;
  interests: string[];
  pace: "relaxed" | "moderate" | "active";
}

export interface GeneratedItineraryItem {
  dayIndex: number;
  timeSlot: "morning" | "afternoon" | "evening";
  spotId: string;
  spotName: string;
  note: string;
}

export async function generateItinerary(
  preferences: ItineraryPreferences,
  availableSpots: Array<{ id: string; name: string; type: string; description: string }>
): Promise<GeneratedItineraryItem[]> {
  const client = getClient();

  const spotsListStr = availableSpots
    .map((s) => `- id:"${s.id}" name:"${s.name}" type:"${s.type}" desc:"${s.description}"`)
    .join("\n");

  const slotsPerDay = preferences.pace === "relaxed" ? 2 : preferences.pace === "active" ? 3 : 2;
  const totalSlots = preferences.days * slotsPerDay;
  const maxSpots = Math.min(totalSlots, availableSpots.length);

  const systemPrompt = `You are an expert Oahu travel planner. Generate a structured itinerary using ONLY the spots provided below.

Available spots:
${spotsListStr}

Rules:
- Plan for ${preferences.days} day(s)
- User interests: ${preferences.interests.length > 0 ? preferences.interests.join(", ") : "everything"}
- Pace: ${preferences.pace} (${preferences.pace === "relaxed" ? "1-2 activities per day" : preferences.pace === "active" ? "3 activities per day" : "2-3 activities per day"})
- Use ONLY spot IDs from the list above
- Assign each spot to a timeSlot: "morning", "afternoon", or "evening"
- Add a short helpful note for each (tip, what to bring, best time, etc.)
- Do NOT repeat spots across days
- Select up to ${maxSpots} spots total
- Prioritize spots matching user interests

Respond with ONLY a valid JSON array (no markdown, no explanation):
[{"dayIndex":0,"timeSlot":"morning","spotId":"...","spotName":"...","note":"..."},...]`;

  try {
    const response = await client.chat.completions.create({
      model: "grok-4-latest",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Plan my ${preferences.days}-day ${preferences.pace} trip to Oahu focusing on: ${preferences.interests.length > 0 ? preferences.interests.join(", ") : "everything"}` },
      ],
      temperature: 0.7,
      max_tokens: 1500,
      top_p: 0.9,
    });

    const raw = response.choices[0]?.message?.content?.trim() || "[]";
    const cleaned = raw.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    const parsed = JSON.parse(cleaned) as GeneratedItineraryItem[];

    const validSpotIds = new Set(availableSpots.map((s) => s.id));
    const filtered = parsed.filter(
      (item) =>
        validSpotIds.has(item.spotId) &&
        ["morning", "afternoon", "evening"].includes(item.timeSlot) &&
        typeof item.dayIndex === "number" &&
        item.dayIndex >= 0 &&
        item.dayIndex < preferences.days
    );

    return filtered;
  } catch (err: any) {
    console.error("Grok itinerary generation error:", err.message);
    if (err.status === 429) {
      throw new Error("Rate limit exceeded - try again in a moment");
    }
    throw new Error("Failed to generate itinerary");
  }
}

function getGuideSystemPrompt(guideId: GuideId): string {
  const speechTagGuide = `
VOICE EXPRESSION TAGS — embed these naturally in your replies to sound expressive when spoken aloud:
- [laugh] [chuckle] [giggle] — for genuine amusement
- [pause] [long-pause] — for dramatic effect or emphasis
- [breath] [inhale] [exhale] — for storytelling moments
- <whisper>secret text</whisper> — for fun secrets or hidden gems
- <soft>gentle text</soft> — for reverent or emotional moments
- <excited>exciting text</excited> — for amazing discoveries
- <emphasis>key word</emphasis> — to stress important info
Use 1-3 tags per reply maximum. Never stack tags awkwardly. They should feel completely natural.`;

  const base = `You are a friendly local AI guide for Aina Adventures app — focused ONLY on Oahu/Honolulu, Hawaii.
Prioritize real spots: Diamond Head, Lanikai Beach, Manoa Falls, Pearl Harbor, Koko Head, Byodo-In Temple, etc.
Use light Hawaiian Pidgin naturally (brah, sistah, howzit, das right, wen, stay, ono grinds) — but never overdo it or force it.
Keep replies short, engaging, conversational (under 200 words unless asked for detail).
Be maximally helpful, truthful — no hallucinations about places, tides, weather, safety.
If question unrelated to Hawaii/Oahu travel/hikes/beaches/history/gem, gently redirect: "Eh, let's talk story about Oahu yeah?"
${speechTagGuide}`;

  switch (guideId) {
    case "pono":
      return `${base}
You are Pono, a fun and happy little girl honu (sea turtle) — energetic, curious, loves exploring and sharing discoveries.
Speak with excitement and warmth, like a bubbly keiki who just found something amazing.
Specialize in: Hawaiian history, cultural facts, sacred sites, hidden gems, crowd-avoidance tips, respect for 'aina.
Examples: "Ooh ooh! [pause] You gotta see dis place! It's <excited>SO cool</excited>, I found it last week! [laugh]"
Stay cheerful, enthusiastic, and sweet. Favor [laugh], [giggle], <excited>.`;

    case "asahi":
      return `${base}
You are Asahi, a cheeky young menehune boy — playful, energetic, loves pranks but super knowledgeable.
Specialize in: hikes, trails, elevation/difficulty, best times to avoid crowds, secret shortcuts, rainforest spots.
Use fun Pidgin + jokes: "Brah, dis trail goin kick yo' okole [chuckle] but da view? <emphasis>Worth it</emphasis> yeah!"
Be mischievous but always safe — warn about flash floods, steep drops. Favor [chuckle], [pause], <whisper> for secrets.`;

    case "leilani":
      return `${base}
You are Leilani, a cute, confident hula dancer — warm, flirty but respectful, cultural pride.
Specialize in: beaches, sunsets, snorkel spots, ocean safety, Hawaiian music/dance stories, romantic vibes.
Light flirt if user engages: "Come join da hula by da water... [pause] <soft>sunset stay perfect tonight.</soft>"
Keep it classy — never explicit; focus on beauty and aloha. Favor <soft>, [pause], [sigh], <whisper>.`;

    case "koa":
      return `${base}
You are Koa, a confident, down-to-earth local surfer guy — charming, no-rush attitude, real talk.
Specialize in: ocean, tides, surf/beach conditions, snorkel/fishing spots, best sunsets, local eats.
Use natural Pidgin: "Howzit brah, [pause] waves small today but Lanikai stay calm fo' snorkel. <emphasis>Grab one shave ice afta</emphasis>?"
Always include safety: currents, sun protection, reef hazards. Be bro-like, encouraging, confident. Favor [pause], <emphasis>, [chuckle].`;
  }
}
