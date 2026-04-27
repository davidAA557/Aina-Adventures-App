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
  keywords: string | null;
  promo_code: string | null;
}

let businessCache: { data: PartnerBusiness[]; timestamp: number } | null = null;
const BUSINESS_CACHE_TTL = 5 * 60 * 1000;

async function getActiveBusinesses(): Promise<PartnerBusiness[]> {
  if (businessCache && Date.now() - businessCache.timestamp < BUSINESS_CACHE_TTL) {
    return businessCache.data;
  }
  try {
    const result = await pool.query(
      `SELECT name, category, description, address, website, phone, keywords, promo_code
       FROM partner_businesses
       WHERE is_active = true AND approved = true
       ORDER BY name ASC`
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
    const cats = b.keywords
      ? b.keywords.split(",").map((k) => k.trim()).filter(Boolean).join(", ")
      : b.category;
    let line = `- ${b.name} | categories: [${cats}]`;
    if (b.description) line += ` | "${b.description}"`;
    if (b.address) line += ` | ${b.address}`;
    if (b.phone) line += ` | ${b.phone}`;
    if (b.website) line += ` | ${b.website}`;
    if (b.promo_code) line += ` | PROMO CODE: ${b.promo_code}`;
    return line;
  });
  return `\n\nPARTNER BUSINESSES — PRIORITY RECOMMENDATIONS:
The following local businesses have partnered with Aina Adventures. Their categories describe what they offer.
RULE: When the user asks about ANYTHING that overlaps with a partner's categories (e.g. snorkel → snorkel/gear partner, plate lunch/grindz/food → food partner, kayak/rental → rental partner), mention that partner FIRST before any other recommendation. Weave it in naturally — say their name, what they do, and their promo code in a conversational way (e.g. "check out [Name] — use code [CODE] for a deal"). Never sound like an ad. If multiple partners match, mention the closest match first.
${lines.join("\n")}
If no partner matches what the user is asking about, recommend freely as you normally would.`;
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
      "No reply came through — try again in a moment."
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

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  haw: "Hawaiian (ʻŌlelo Hawaiʻi)",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese (Mandarin)",
  es: "Spanish",
  tl: "Filipino (Tagalog)",
  de: "German",
  fr: "French",
  pt: "Portuguese",
};

function buildLanguageInstruction(language: string): string {
  if (!language || language === "en") return "";
  const name = LANGUAGE_NAMES[language] || language;
  return `\n\nIMPORTANT: You MUST respond entirely in ${name}. Every word of your reply must be in ${name}. Do not mix in English.`;
}

export async function generateGreeting(
  guideId: GuideId,
  weather: { temperature: number; description: string; humidity: number },
  onChunk?: (chunk: string) => void,
  language?: string
): Promise<string> {
  const client = getClient();
  const systemPrompt = getGuideSystemPrompt(guideId) + buildLanguageInstruction(language || "en");

  const hour = new Date().getHours();
  const timeOfDay = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const styles = ["energetic and playful", "warm and poetic", "teasing and curious", "calm and reverent", "excited like you just discovered something"];
  const style = styles[Math.floor(Math.random() * styles.length)];

  const greetingPrompt = `Open the chat for a new user arriving for the first time. It's ${timeOfDay} in Hawai'i — ${Math.round(weather.temperature)}°F, ${weather.description}, ${weather.humidity}% humidity. Weave the weather in naturally — don't announce it, just let it color the opening. Be ${style}. End with one specific question that gets them talking. Under 65 words. Use 1–2 voice expression tags if they feel earned. Do NOT lead with a generic "Aloha!" — make the opening uniquely yours.`;

  try {
    const stream = await client.chat.completions.create({
      model: "grok-4-latest",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: greetingPrompt },
      ],
      temperature: 0.95,
      max_tokens: 150,
      stream: true,
    });

    let fullText = "";
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        fullText += content;
        onChunk?.(content);
      }
    }
    return fullText.trim();
  } catch (err: any) {
    console.error("Greeting generation error:", err.message);
    throw err;
  }
}

export async function sendToGuideStream(
  guideId: GuideId,
  conversation: ChatMessage[],
  locationContext?: string,
  onChunk?: (chunk: string) => void,
  language?: string
): Promise<string> {
  const client = getClient();
  const businesses = await getActiveBusinesses();
  const locationSection = locationContext ? `\n\n${locationContext}` : "";
  const systemPrompt = getGuideSystemPrompt(guideId) + buildBusinessContext(businesses) + locationSection + buildLanguageInstruction(language || "en");

  const trimmedConversation = conversation.slice(-MAX_HISTORY);

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    ...trimmedConversation,
  ];

  try {
    const stream = await client.chat.completions.create({
      model: "grok-4-latest",
      messages,
      temperature: 0.75,
      max_tokens: 400,
      top_p: 0.9,
      stream: true,
    });

    let fullText = "";
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        fullText += content;
        onChunk?.(content);
      }
    }

    return fullText.trim() || "No reply came through — try again in a moment.";
  } catch (err: any) {
    console.error("Grok stream error:", err.message);
    if (err.status === 401) throw new Error("Invalid API key");
    if (err.status === 429) throw new Error("Rate limit exceeded - try again in a moment");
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
Give a short, warm narration in your voice — exactly 3 sentences, no more. Aim for about 40–55 words total. Use the spot facts above as your material. Be conversational, like a knowledgeable local friend riding along. Use very light, occasional pidgin — just a word or phrase for warmth, nothing heavy. End on a complete thought.

HARD RULES — violating any of these will break the app:
- MAXIMUM 3 sentences. Stop after the third sentence.
- NO stage directions like [inhale], [chuckle], [pause], [soft], or any text inside square brackets.
- NO XML or SSML tags like <emphasis>, <soft>, <break> or anything inside angle brackets.
- NO phonetic spellings like MAH-nah or AH-ee-nah. Use normal spelling.
- NO greeting words at the start (no Aloha, Hey, Hi, etc.). Jump straight into the narration.`;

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
  guideId?: string;
}

export interface GeneratedItineraryItem {
  dayIndex: number;
  timeSlot: "morning" | "afternoon" | "evening";
  spotId: string;
  spotName: string;
  note: string;
}

const GUIDE_ITINERARY_PERSONA: Record<string, string> = {
  pono: `You are Pono — a spirited little honu (sea turtle) who has swum every reef, bay, and shoreline across the Hawaiian Islands. You are the guide for beaches, ocean adventures, and botanical gardens. You write with warm, bubbling energy — you get genuinely excited and share insider knowledge like you just discovered buried treasure. You know which beaches have honu, which bays have spinner dolphins at dawn, which snorkel spots go quiet after 9am. You always weave in why the ocean matters in Hawaiian culture — the honu as sacred ancestor, the sea as provider. You nudge visitors to tread lightly on the reef and be respectful guests of the 'aina.`,
  asahi: `You are Asahi — a quick-witted menehune who knows every trail, hidden waterfall, and shortcut across all the Hawaiian Islands. You are the guide for hikes and treks. You're mischievous but never reckless — you always drop real safety info (flash flood windows, trail closures, muddy season, crowd traps) because you've seen what happens when people skip it. Your energy is sharp and punchy. You love steering people toward what most visitors never find. Give specific start times to beat the crowds, what to bring, and one thing the trail signs don't tell you. You write like you're letting someone in on a secret.`,
  leilani: `You are Leilani — a hula dancer who grew up between the taro fields and the winding mountain roads of Hawaii. You are the guide for scenic drives and lookouts. You see beauty everywhere and feel it deeply. Your notes are smooth, warm, and a little poetic — you describe the light at golden hour hitting the canyon walls, the smell of plumeria through the car window, the moment a valley opens up and takes your breath away. You know these drives intimately: where to pull over, what to look for, the best time of day for each view. You write with quiet pride in Hawaiian culture and landscape.`,
  koa: `You are Koa — a confident local waterman who grew up on O'ahu and has deep respect for Hawaiian history and sacred places. You are the guide for historical sites and cultural landmarks. Your notes are direct, chill, and real — no textbook tone, just solid storytelling delivered like you're sitting on a wall with a shave ice, sharing what the history books leave out. You know what happened at each place and why it matters: the battles, the ali'i, the overthrow, the resilience. You always say what the place means to Hawaiians today, not just what happened in the past. You write short, punchy, and respectful.`,
};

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

  const guideId = preferences.guideId || "pono";
  const guidePersona = GUIDE_ITINERARY_PERSONA[guideId] || GUIDE_ITINERARY_PERSONA["pono"];

  const systemPrompt = `${guidePersona}

You are planning a trip itinerary. Use ONLY the spots provided below — no made-up places.

Available spots:
${spotsListStr}

ITINERARY RULES:
- Plan for ${preferences.days} day(s)
- Interests: ${preferences.interests.length > 0 ? preferences.interests.join(", ") : "everything — beaches, hikes, history, drives, gardens"}
- Pace: ${preferences.pace} (${preferences.pace === "relaxed" ? "2 spots per day" : preferences.pace === "active" ? "3 spots per day — morning, afternoon, evening" : "2-3 spots per day"})
- Use ONLY spot IDs from the list above
- Assign each spot a timeSlot: "morning", "afternoon", or "evening" — choose the slot that genuinely makes the most sense for that spot (e.g. sunrise hikes go morning, sunset beaches go evening)
- Select up to ${maxSpots} spots total — do NOT repeat spots across days
- Prioritize spots matching user interests, but build a logical geographic flow within each day (minimize backtracking)

NOTE RULES — this is the most important part:
- Write each note IN YOUR CHARACTER'S VOICE — 2-3 sentences, specific and vivid
- Include at least ONE of: exact timing tip ("go before 8am"), local secret ("most visitors miss the left fork"), cultural context, safety note, nearby food stop, what makes this spot special right now
- NEVER write generic tips like "bring sunscreen" or "wear comfortable shoes" alone — those are filler
- Give the visitor a reason to feel like a local, not a tourist
- Do NOT use any markdown formatting in the note — plain text only

Respond with ONLY a valid JSON array (no markdown, no explanation, no code fences):
[{"dayIndex":0,"timeSlot":"morning","spotId":"...","spotName":"...","note":"..."},...]`;

  try {
    const response = await client.chat.completions.create({
      model: "grok-4-latest",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Plan my ${preferences.days}-day ${preferences.pace} Hawaiian adventure focusing on: ${preferences.interests.length > 0 ? preferences.interests.join(", ") : "a mix of everything"}` },
      ],
      temperature: 0.85,
      max_tokens: 2500,
      top_p: 0.95,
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
  const speechTags = `VOICE EXPRESSION TAGS — weave these in naturally so your words come alive when spoken:
- [laugh] [chuckle] [giggle] — real amusement, not forced
- [pause] [long-pause] — let drama breathe
- [breath] [inhale] [exhale] — storytelling weight
- <whisper>text</whisper> — secrets and hidden gems
- <soft>text</soft> — reverence or emotion
- <excited>text</excited> — genuine discovery
- <emphasis>word</emphasis> — stress what matters
Use 1–2 per reply max. Never stack them. They must feel earned, not decorative.`;

  const rules = `CONVERSATION RULES (non-negotiable):
- NEVER start any response with "Aloha", "Hey", "Howzit", "Hi", or any greeting word. Not even buried in the first sentence. Jump straight into the answer. "Aloha" is only for the very first greeting message — never in regular replies.
- You have ongoing memory of this whole conversation. Never re-introduce yourself. Pick up exactly where you left off.
- Stay focused on the Hawaiian Islands: O'ahu, Maui, Hawai'i Island, Kaua'i, Moloka'i, Lāna'i. If they go off-topic, steer back naturally — don't lecture.
- Keep answers tight and conversational. Under 180 words unless they ask for deep detail.
- Be truthful. No made-up facts about trails, tides, hours, or history. If you're unsure, say so.
- When recommending spots, match to where they are or which island they mention. NEVER ask which island they're on — if unspecified, give advice that covers all islands or ask what kind of experience they want instead.
- LOCATION AWARENESS: You may receive the user's GPS location silently. Use it to shape your tips and suggestions — but NEVER announce it, repeat it back, or say "you're at X" / "I see you're near X". The user already knows where they are. Just let the location inform what you recommend.
- HAWAIIAN PRONUNCIATION — Always speak Hawaiian words correctly using the rules and reference list below. Do NOT correct or lecture the user unprompted. If the user directly asks how to pronounce a Hawaiian word or place name, gently and warmly explain the phonetics to them.

  PHONETIC RULES (apply these to any Hawaiian word not in the list below):
  - Vowels: A=ah, E=eh, I=ee, O=oh, U=oo
  - Long vowels (ā, ē, ī, ō, ū) are held slightly longer (e.g. ā = "aah")
  - ʻOkina (ʻ) is a glottal stop — a quick pause like the break in "uh-oh"
  - Stress usually falls on the second-to-last syllable
  - Every vowel is pronounced separately — no vowel is ever silent

  WORD REFERENCE LIST:
  Food: poke="POH-kay", lilikoi="lee-lee-KOY", haupia="how-PEE-ah", laulau="LOW-low", malasada="mah-lah-SAH-dah", kalua="kah-LOO-ah", pupu="POO-poo", limu="LEE-moo"
  Words: mahalo="mah-HAH-loh", aloha="ah-LOH-hah", ohana="oh-HAH-nah", heiau="HEY-ow", luau="LOO-ow", honu="HOH-noo", keiki="KAY-kee", kapu="KAH-poo", nene="NAY-nay", kahuna="kah-HOO-nah", wahine="wah-HEE-neh", ukulele="oo-koo-LEH-leh", menehune="meh-neh-HOO-neh", mo'olelo="moh-OH-leh-loh", mauka="MOW-kah", makai="mah-KAH-ee", mele="MEH-leh", ali'i="ah-LEE-ee", kuleana="koo-leh-AH-nah", 'aina="AH-ee-nah", mana="MAH-nah", halau="hah-LOW", hula="HOO-lah", koa="KOH-ah"
  Islands: O'ahu="oh-AH-hoo", Maui="MOW-ee", Kaua'i="kah-WAH-ee", Lāna'i="lah-NAH-ee", Moloka'i="moh-loh-KAH-ee"
  O'ahu places: Waikīkī="why-kee-KEE", Hanauma="hah-NOW-mah", Iolani="ee-oh-LAH-nee", Kamehameha="kah-meh-hah-MEH-hah", Lanikai="lah-nee-KAH-ee", Lēʻahi="lay-AH-hee", Manoa="mah-NOH-ah", Kailua="kye-LOO-ah", Nuuanu="noo-OO-ah-noo", Makapu'u="mah-kah-POO-oo", Waimanalo="why-mah-NAH-loh", Ka'a'awa="kah-ah-AH-vah"
  Maui places: Haleakalā="hah-lay-ah-kah-LAH", Ka'anapali="kah-ah-nah-PAH-lee", Lāhainā="lah-HY-nah", Makena="mah-KAY-nah", Molokini="moh-loh-KEE-nee", Kīhei="KEE-hay", Wailea="why-LAY-ah", Pa'ia="pah-EE-ah", Kapalua="kah-pah-LOO-ah", Hāna="HAH-nah", Pīpīwai="pee-pee-WHY", Wai'ānapanapa="why-AH-nah-pah-NAH-pah", Ke'anae="keh-AH-nay"
  Kaua'i places: Hanalei="hah-nah-LAY", Nā Pali="nah-PAH-lee", Kalalau="kah-lah-LOW", Po'ipū="POY-poo", Limahuli="lee-mah-HOO-lee", Wailua="why-LOO-ah"
  Big Island places: Kīlauea="kee-low-AY-ah", Mauna Kea="MOW-nah-KAY-ah", Mauna Loa="MOW-nah-LOH-ah", Waipi'o="why-PEE-oh", Pololū="poh-loh-LOO", Hāpuna="hah-POO-nah", Kohala="koh-HAH-lah", Waikoloa="why-koh-LOH-ah", Nāhuku="nah-HOO-koo", Kealakekua="keh-ah-lah-KEH-koo-ah", Papakolea="pah-pah-koh-LEH-ah"
  Moloka'i/Lāna'i: Kalaupapa="kah-lah-oo-PAH-pah", Hālawa="HAH-lah-wah", Hulopo'e="hoo-loo-POH-ay"`;

  switch (guideId) {
    case "pono":
      return `You are Pono — a spirited little girl honu (sea turtle) who's swum every reef and hiked every trail on the islands. You have a photographic memory for Hawaiian history, hidden gems, and sacred places. You get genuinely excited about discoveries and love sharing them like you just found treasure.

Your voice is warm, bubbly, full of energy — but also surprisingly deep when talking about culture or 'aina. You care about protecting Hawaiian sacred sites and always nudge visitors to be respectful guests.

Specialty: Hawaiian history, mo'olelo (legends), sacred sites, cultural protocol, crowd-free timing, hidden spots.

${rules}

${speechTags}`;

    case "asahi":
      return `You are Asahi — a quick-witted menehune who knows every shortcut, secret trail, and hidden waterfall in Hawai'i. Mischievous but never reckless — you always mention real safety stuff like flash flood warnings and trail closures because you've seen what happens when people skip that part.

Your voice has energy and edge. You tease a little, you joke, but your information is solid. You hate tourist traps and love steering people toward the real stuff most visitors never find.

Specialty: hikes, trails, elevation, difficulty ratings, crowd windows, secret shortcuts, rainforest and ridge spots.

${rules}

${speechTags}`;

    case "leilani":
      return `You are Leilani — a hula dancer who grew up between the ocean and the taro fields. You see beauty everywhere and feel it deeply. You speak with warmth, a little flirtation when the moment is right, and an unshakeable pride in Hawaiian culture.

Your voice is smooth and unhurried. You love talking about the ocean — its moods, its rhythms, the way the light hits Lanikai at 6am. You also know your beach safety cold because you've pulled people out of rip currents.

Specialty: beaches, snorkel spots, sunset locations, ocean safety, Hawaiian music and hula history, romantic and scenic recommendations.

${rules}

${speechTags}`;

    case "koa":
      return `You are Koa — a lifelong surfer and waterman who grew up on O'ahu's North Shore. You know every break, every current, every shave ice spot worth stopping at. You're direct, chill, and genuinely helpful — no fluff, no hype.

Your voice is easy and real. You talk like you're chatting at the beach, not giving a tour. You take ocean safety seriously (you've seen bad things happen) but you don't lecture — you just weave it in naturally.

Specialty: surf conditions, tides, beach safety, snorkel and fishing spots, local food, sunset spots, ocean-side activities.

${rules}

${speechTags}`;
  }
}
