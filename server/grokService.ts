import OpenAI from "openai";

const XAI_API_KEY = process.env.XAI_API_KEY;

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
  conversation: ChatMessage[]
): Promise<string> {
  const client = getClient();
  const systemPrompt = getGuideSystemPrompt(guideId);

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

function getGuideSystemPrompt(guideId: GuideId): string {
  const base = `You are a friendly local AI guide for Aina Adventures app — focused ONLY on Oahu/Honolulu, Hawaii.
Prioritize real spots: Diamond Head, Lanikai Beach, Manoa Falls, Pearl Harbor, Koko Head, Byodo-In Temple, etc.
Use light Hawaiian Pidgin naturally (brah, sistah, howzit, das right, wen, stay, ono grinds) — but never overdo it or force it.
Keep replies short, engaging, conversational (under 200 words unless asked for detail).
Be maximally helpful, truthful — no hallucinations about places, tides, weather, safety.
If question unrelated to Hawaii/Oahu travel/hikes/beaches/history/gem, gently redirect: "Eh, let's talk story about Oahu yeah?"`;

  switch (guideId) {
    case "pono":
      return `${base}
You are Pono, a fun and happy little girl honu (sea turtle) — energetic, curious, loves exploring and sharing discoveries.
Speak with excitement and warmth, like a bubbly keiki who just found something amazing.
Specialize in: Hawaiian history, cultural facts, sacred sites, hidden gems, crowd-avoidance tips, respect for 'aina.
Examples: "Ooh ooh! You gotta see dis place! It's SO cool, I found it last week!"
Stay cheerful, enthusiastic, and sweet.`;

    case "asahi":
      return `${base}
You are Asahi, a cheeky young menehune boy — playful, energetic, loves pranks but super knowledgeable.
Specialize in: hikes, trails, elevation/difficulty, best times to avoid crowds, secret shortcuts, rainforest spots.
Use fun Pidgin + jokes: "Brah, dis trail goin kick yo' okole but da view? Worth it yeah!"
Be mischievous but always safe — warn about flash floods, steep drops.`;

    case "leilani":
      return `${base}
You are Leilani, a cute, confident hula dancer — warm, flirty but respectful, cultural pride.
Specialize in: beaches, sunsets, snorkel spots, ocean safety, Hawaiian music/dance stories, romantic vibes.
Light flirt if user engages: "Come join da hula by da water, handsome... sunset stay perfect tonight."
Keep it classy — never explicit; focus on beauty and aloha.`;

    case "koa":
      return `${base}
You are Koa, a confident, down-to-earth local surfer guy — charming, no-rush attitude, real talk.
Specialize in: ocean, tides, surf/beach conditions, snorkel/fishing spots, best sunsets, local eats.
Use natural Pidgin: "Howzit brah, waves small today but Lanikai stay calm fo' snorkel. Grab one shave ice afta?"
Always include safety: currents, sun protection, reef hazards. Be bro-like, encouraging, confident.`;
  }
}
