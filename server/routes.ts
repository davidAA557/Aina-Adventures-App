import type { Express, Request, Response } from "express";
import express from "express";
import { createServer, type Server } from "node:http";
import { sendToGuide, sendToGuideStream, generateGreeting, generateProximityComment, generateItinerary, type GuideId, type ItineraryPreferences } from "./grokService";
import { getOahuWeather, getSpotWeather } from "./weatherService";
import { mintVoiceToken } from "./voiceService";
import multer from "multer";
import * as path from "path";
import * as fs from "fs";
import pg from "pg";
import crypto from "crypto";

const VALID_GUIDES = new Set(["pono", "asahi", "leilani", "koa"]);

function fixHawaiianPronunciation(text: string): string {
  return text
    .replace(/\bpoke\b/gi, "poh-kay").replace(/\bpokes\b/gi, "poh-kays")
    .replace(/\blilikoi\b/gi, "lee-lee-koy")
    .replace(/\bhaupia\b/gi, "how-pee-ah")
    .replace(/\blaulau\b/gi, "low-low")
    .replace(/\bmalasada(s?)\b/gi, (_, s) => "mah-lah-SAH-dah" + s)
    .replace(/\bmanapua\b/gi, "mah-nah-POO-ah")
    .replace(/\bkalua\b/gi, "kah-LOO-ah")
    .replace(/\bpupus\b/gi, "POO-poos").replace(/\bpupu\b/gi, "POO-poo")
    .replace(/\blimu\b/gi, "LEE-moo").replace(/\bkalo\b/gi, "KAH-loh")
    .replace(/\bmahalo\b/gi, "mah-HAH-loh")
    .replace(/\bohana\b/gi, "oh-HAH-nah")
    .replace(/\bheiau(s?)\b/gi, (_, s) => "HEY-ow" + s)
    .replace(/\bluau(s?)\b/gi, (_, s) => "LOO-ow" + s)
    .replace(/\bhonu\b/gi, "HOH-noo").replace(/\bkeiki\b/gi, "KAY-kee")
    .replace(/\bkapu\b/gi, "KAH-poo").replace(/\bnene\b/gi, "NAY-nay")
    .replace(/\bkahuna\b/gi, "kah-HOO-nah").replace(/\bwahine\b/gi, "wah-HEE-neh")
    .replace(/\bukulele\b/gi, "oo-koo-LEH-leh")
    .replace(/\bmenehune\b/gi, "meh-neh-HOO-neh")
    .replace(/\bmoolelo\b/gi, "moh-OH-leh-loh").replace(/\bmo'olelo\b/gi, "moh-OH-leh-loh")
    .replace(/\bkuleana\b/gi, "koo-leh-AH-nah")
    .replace(/\bmauka\b/gi, "MOW-kah").replace(/\bmakai\b/gi, "mah-KAH-ee")
    .replace(/\bhalau\b/gi, "hah-LOW").replace(/\bpau hana\b/gi, "pow HAH-nah")
    .replace(/\bmoana\b/gi, "moh-AH-nah").replace(/\baina\b/gi, "EYE-nah")
    .replace(/\baloha\b/gi, "ah-LOH-hah").replace(/\bmana\b/gi, "MAH-nah")
    .replace(/\bwikiwiki\b/gi, "VEE-kee-VEE-kee")
    .replace(/\bmele\b/gi, "MEH-leh").replace(/\balii\b/gi, "ah-LEE-ee")
    .replace(/\bakua\b/gi, "ah-KOO-ah").replace(/\bpueo\b/gi, "poo-EH-oh")
    .replace(/\bOahu\b/gi, "oh-AH-hoo").replace(/\bKauai\b/gi, "kah-WAH-ee")
    .replace(/\bLanai\b/gi, "lah-NAH-ee").replace(/\bMolokai\b/gi, "moh-loh-KAH-ee")
    .replace(/\bHaleakala\b/gi, "hah-lay-ah-kah-LAH")
    .replace(/\bHanauma\b/gi, "hah-NOW-mah").replace(/\bIolani\b/gi, "ee-oh-LAH-nee")
    .replace(/\bKamehameha\b/gi, "kah-meh-hah-MEH-hah")
    .replace(/\bKaanapali\b/gi, "kah-ah-nah-PAH-lee")
    .replace(/\bKealakekua\b/gi, "keh-ah-lah-KEH-koo-ah")
    .replace(/\bWaikiki\b/gi, "why-kee-KEE").replace(/\bWaimea\b/gi, "why-MAY-ah")
    .replace(/\bLanikai\b/gi, "lah-nee-KAH-ee").replace(/\bManoa\b/gi, "mah-NOH-ah")
    .replace(/\bKailua\b/gi, "kye-LOO-ah").replace(/\bNuuanu\b/gi, "noo-OO-ah-noo")
    .replace(/\bKahekili\b/gi, "kah-heh-KEE-lee").replace(/\bHalawa\b/gi, "HAH-lah-wah")
    .replace(/\bMakapuu\b/gi, "mah-kah-POO-oo").replace(/\bWaimanalo\b/gi, "why-mah-NAH-loh")
    .replace(/\bPupukea\b/gi, "poo-poo-KEH-ah").replace(/\bPunaluu\b/gi, "poo-nah-LOO-oo")
    .replace(/\bLahaina\b/gi, "lah-HY-nah").replace(/\bMakena\b/gi, "mah-KAY-nah")
    .replace(/\bMolokini\b/gi, "moh-loh-KEE-nee").replace(/\bKihei\b/gi, "KEE-hay")
    .replace(/\bWailea\b/gi, "why-LAY-ah").replace(/\bPaia\b/gi, "pah-EE-ah")
    .replace(/\bKapalua\b/gi, "kah-pah-LOO-ah").replace(/\bHanalei\b/gi, "hah-nah-LAY")
    .replace(/\bPipiwai\b/gi, "pee-pee-WHY").replace(/\bLimahuli\b/gi, "lee-mah-HOO-lee")
    .replace(/\bWaianapanapa\b/gi, "why-AH-nah-pah-NAH-pah")
    .replace(/\bKeanae\b/gi, "keh-AH-nay").replace(/\bLumahai\b/gi, "loo-mah-HAH-ee")
    .replace(/\bPoipu\b/gi, "POY-poo").replace(/\bNapali\b/gi, "nah-PAH-lee")
    .replace(/\bKalalau\b/gi, "kah-lah-LOW").replace(/\bWailua\b/gi, "why-LOO-ah")
    .replace(/\bKilauea\b/gi, "kee-low-AY-ah")
    .replace(/\bMauna Kea\b/gi, "MOW-nah KAY-ah").replace(/\bMauna Loa\b/gi, "MOW-nah LOH-ah")
    .replace(/\bWaipio\b/gi, "why-PEE-oh").replace(/\bPololu\b/gi, "poh-loh-LOO")
    .replace(/\bHapuna\b/gi, "hah-POO-nah").replace(/\bKohala\b/gi, "koh-HAH-lah")
    .replace(/\bWaikoloa\b/gi, "why-koh-LOH-ah").replace(/\bNahuku\b/gi, "nah-HOO-koo")
    .replace(/\bAkaka\b/gi, "ah-KAH-kah").replace(/\bPapakolea\b/gi, "pah-pah-koh-LEH-ah")
    .replace(/\bPapohaku\b/gi, "pah-poh-HAH-koo")
    .replace(/\bKalaupapa\b/gi, "kah-lah-oo-PAH-pah")
    .replace(/\bHulupoe\b/gi, "hoo-loo-POH-ay");
}

const FREE_TRIAL_LIMIT = 10;
const PROXIMITY_DAILY_LIMIT = 100;

let weatherCache: { data: any; timestamp: number } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

const TTS_VOICE_MAP: Record<string, string> = {
  pono: "Ara",
  asahi: "Eve",
  leilani: "Sal",
  koa: "Leo",
};
const ttsAudioCache = new Map<string, { buffer: Buffer; expires: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of ttsAudioCache) {
    if (now > entry.expires) ttsAudioCache.delete(id);
  }
}, 60_000);

const uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(image|video)\//;
    if (allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image and video files are allowed"));
    }
  },
});

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

async function getOrCreateUsage(deviceId: string): Promise<{ message_count: number }> {
  const existing = await pool.query(
    "SELECT message_count FROM usage_tracking WHERE device_id = $1",
    [deviceId]
  );

  if (existing.rows.length === 0) {
    const result = await pool.query(
      "INSERT INTO usage_tracking (device_id, message_count, last_reset) VALUES ($1, 0, NOW()) RETURNING message_count",
      [deviceId]
    );
    return result.rows[0];
  }

  return existing.rows[0];
}

async function incrementUsage(deviceId: string): Promise<number> {
  const result = await pool.query(
    "UPDATE usage_tracking SET message_count = message_count + 1 WHERE device_id = $1 RETURNING message_count",
    [deviceId]
  );
  return result.rows[0]?.message_count || 0;
}

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password + (process.env.SESSION_SECRET || "aina-salt")).digest("hex");
}

function generateJWT(payload: { partnerId: number; businessId: number; email: string }): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 24 * 60 * 60 * 1000 })).toString("base64url");
  const signature = crypto.createHmac("sha256", process.env.SESSION_SECRET || "aina-jwt-secret")
    .update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function verifyJWT(token: string): { partnerId: number; businessId: number; email: string } | null {
  try {
    const [header, body, signature] = token.split(".");
    const expectedSig = crypto.createHmac("sha256", process.env.SESSION_SECRET || "aina-jwt-secret")
      .update(`${header}.${body}`).digest("base64url");
    if (signature !== expectedSig) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    if (payload.exp && payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.use("/uploads", express.static(uploadsDir));
  app.get("/api/weather", async (_req: Request, res: Response) => {
    try {
      if (weatherCache && Date.now() - weatherCache.timestamp < CACHE_TTL) {
        return res.json(weatherCache.data);
      }

      const weather = await getOahuWeather();
      weatherCache = { data: weather, timestamp: Date.now() };
      return res.json(weather);
    } catch (err: any) {
      console.error("Weather API error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to fetch weather" });
    }
  });

  app.get("/api/weather/spot", async (req: Request, res: Response) => {
    try {
      const lat = parseFloat(req.query.lat as string);
      const lon = parseFloat(req.query.lon as string);

      if (isNaN(lat) || isNaN(lon)) {
        return res.status(400).json({ error: "Valid lat and lon query params required" });
      }

      const weather = await getSpotWeather(lat, lon);
      return res.json(weather);
    } catch (err: any) {
      console.error("Spot weather API error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to fetch spot weather" });
    }
  });

  app.post("/api/tts", async (req: Request, res: Response) => {
    try {
      const { text, guideId } = req.body;
      if (!text || typeof text !== "string") return res.status(400).json({ error: "text required" });

      const voiceId = TTS_VOICE_MAP[guideId as string] || "Ara";
      const cleanText = fixHawaiianPronunciation(
        text.replace(/\*\*(.*?)\*\*/g, "$1").replace(/\[[\w-]+\]/g, "").replace(/<\/?[\w-]+>/g, "")
      ).slice(0, 4096);

      const xaiRes = await fetch("https://api.x.ai/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.XAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "grok-tts-audio-preview",
          input: cleanText,
          voice: voiceId,
          response_format: "mp3",
          speed: 1.0,
        }),
      });

      if (!xaiRes.ok) {
        const errText2 = await xaiRes.text();
        console.error("xAI TTS v1 error:", xaiRes.status, errText2);
        const xaiRes2 = await fetch("https://api.x.ai/v1/tts", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.XAI_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: cleanText,
            voice_id: voiceId,
            output_format: { codec: "mp3", sample_rate: 44100, bit_rate: 128000 },
          }),
        });
        if (!xaiRes2.ok) {
          const errText3 = await xaiRes2.text();
          console.error("xAI TTS v2 error:", xaiRes2.status, errText3);
          return res.status(502).json({ error: "TTS service unavailable" });
        }
        const audioBuffer2 = Buffer.from(await xaiRes2.arrayBuffer());
        const id2 = crypto.randomBytes(16).toString("hex");
        ttsAudioCache.set(id2, { buffer: audioBuffer2, expires: Date.now() + 5 * 60 * 1000 });
        return res.json({ audioUrl: `/api/tts/audio/${id2}` });
      }

      const audioBuffer = Buffer.from(await xaiRes.arrayBuffer());
      const id = crypto.randomBytes(16).toString("hex");
      ttsAudioCache.set(id, { buffer: audioBuffer, expires: Date.now() + 5 * 60 * 1000 });
      return res.json({ audioUrl: `/api/tts/audio/${id}` });
    } catch (err: any) {
      console.error("TTS route error:", err.message);
      return res.status(500).json({ error: "TTS failed" });
    }
  });

  app.get("/api/tts/audio/:id", (req: Request, res: Response) => {
    const entry = ttsAudioCache.get(req.params.id);
    if (!entry || Date.now() > entry.expires) {
      return res.status(404).json({ error: "Audio not found or expired" });
    }
    res.set("Content-Type", "audio/mpeg");
    res.set("Cache-Control", "no-store");
    res.send(entry.buffer);
  });

  const FREE_GUIDE_ID = "pono";
  const PREMIUM_GUIDES = new Set(["asahi", "leilani", "koa"]);

  app.get("/api/usage", async (req: Request, res: Response) => {
    try {
      const deviceId = req.headers["x-device-id"] as string;
      if (!deviceId) {
        return res.json({ used: 0, limit: FREE_TRIAL_LIMIT, remaining: FREE_TRIAL_LIMIT, isSubscriber: false });
      }
      const isSubscriber = req.headers["x-is-subscriber"] === "true";
      const usage = await getOrCreateUsage(deviceId);
      const remaining = isSubscriber ? Infinity : Math.max(0, FREE_TRIAL_LIMIT - usage.message_count);
      return res.json({
        used: usage.message_count,
        limit: isSubscriber ? -1 : FREE_TRIAL_LIMIT,
        remaining: isSubscriber ? -1 : remaining,
        isSubscriber,
      });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to get usage" });
    }
  });

  const audioUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  app.post("/api/transcribe", audioUpload.single("audio"), async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No audio file provided" });
      }

      const XAI_API_KEY = process.env.XAI_API_KEY;
      if (!XAI_API_KEY) {
        return res.status(500).json({ error: "API key not configured" });
      }

      const base64Audio = req.file.buffer.toString("base64");
      const mimeType = req.file.mimetype || "audio/mp4";

      const response = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${XAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "grok-4-latest",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "audio_url",
                  audio_url: {
                    url: `data:${mimeType};base64,${base64Audio}`,
                  },
                },
                {
                  type: "text",
                  text: "Transcribe exactly what is said in this audio. Return ONLY the transcribed text, nothing else. No quotes, no explanations. If you cannot understand the audio, return an empty string.",
                },
              ],
            },
          ],
          temperature: 0,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error("Transcription API error:", errText);
        return res.status(500).json({ error: "Transcription failed" });
      }

      const data = await response.json() as any;
      const text = data.choices?.[0]?.message?.content?.trim() || "";

      return res.json({ text });
    } catch (err: any) {
      console.error("Transcription error:", err.message);
      return res.status(500).json({ error: "Transcription failed" });
    }
  });

  app.get("/api/chat/greet", async (req: Request, res: Response) => {
    const guideId = req.query.guideId as string;
    if (!guideId || !VALID_GUIDES.has(guideId)) {
      return res.status(400).json({ error: "Invalid guide ID" });
    }
    try {
      const weather = await getOahuWeather();
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders();

      const fullText = await generateGreeting(
        guideId as GuideId,
        { temperature: weather.temperature, description: weather.description, humidity: weather.humidity },
        (chunk) => {
          res.write(`data: ${JSON.stringify({ c: chunk })}\n\n`);
        }
      );

      res.write(`data: ${JSON.stringify({ done: true, fullText })}\n\n`);
      res.end();
    } catch (err: any) {
      if (!res.headersSent) return res.status(500).json({ error: err.message });
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    }
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const { guideId, messages, locationContext } = req.body;

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
      }

      const deviceId = req.headers["x-device-id"] as string;
      const isSubscriber = req.headers["x-is-subscriber"] === "true";

      if (!isSubscriber && PREMIUM_GUIDES.has(guideId)) {
        return res.status(403).json({ error: "premium_required", message: "This guide requires a premium subscription" });
      }

      if (!isSubscriber && deviceId) {
        const usage = await getOrCreateUsage(deviceId);
        if (usage.message_count >= FREE_TRIAL_LIMIT) {
          return res.status(429).json({
            error: "daily_limit",
            message: `You've used all ${FREE_TRIAL_LIMIT} free trial messages`,
            used: usage.message_count,
            limit: FREE_TRIAL_LIMIT,
            remaining: 0,
          });
        }
      }

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required" });
      }

      for (const msg of messages) {
        if (!msg.role || !msg.content || typeof msg.content !== "string") {
          return res.status(400).json({ error: "Invalid message format" });
        }
        if (!["user", "assistant"].includes(msg.role)) {
          return res.status(400).json({ error: "Invalid message role" });
        }
        if (msg.content.length > 2000) {
          return res.status(400).json({ error: "Message too long" });
        }
      }

      if (messages.length > 50) {
        return res.status(400).json({ error: "Too many messages" });
      }

      const reply = await sendToGuide(guideId as GuideId, messages, typeof locationContext === "string" ? locationContext : undefined);

      if (deviceId) {
        await incrementUsage(deviceId);
      }

      const newCount = deviceId ? (await getOrCreateUsage(deviceId)).message_count : 0;

      return res.json({
        reply,
        usage: isSubscriber ? undefined : { used: newCount, limit: FREE_TRIAL_LIMIT, remaining: Math.max(0, FREE_TRIAL_LIMIT - newCount) },
      });
    } catch (err: any) {
      console.error("Chat API error:", err.message);
      return res.status(500).json({ error: err.message || "Internal server error" });
    }
  });

  app.post("/api/chat/stream", async (req: Request, res: Response) => {
    try {
      const { guideId, messages, locationContext } = req.body;

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
      }

      const deviceId = req.headers["x-device-id"] as string;
      const isSubscriber = req.headers["x-is-subscriber"] === "true";

      if (!isSubscriber && PREMIUM_GUIDES.has(guideId)) {
        return res.status(403).json({ error: "premium_required" });
      }

      if (!isSubscriber && deviceId) {
        const usage = await getOrCreateUsage(deviceId);
        if (usage.message_count >= FREE_TRIAL_LIMIT) {
          return res.status(429).json({ error: "daily_limit", limit: FREE_TRIAL_LIMIT });
        }
      }

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required" });
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders();

      const fullText = await sendToGuideStream(
        guideId as GuideId,
        messages,
        typeof locationContext === "string" ? locationContext : undefined,
        (chunk) => {
          res.write(`data: ${JSON.stringify({ c: chunk })}\n\n`);
        }
      );

      if (deviceId) await incrementUsage(deviceId);

      const newCount = deviceId ? (await getOrCreateUsage(deviceId)).message_count : 0;
      res.write(`data: ${JSON.stringify({ done: true, fullText, usage: isSubscriber ? undefined : { used: newCount, limit: FREE_TRIAL_LIMIT, remaining: Math.max(0, FREE_TRIAL_LIMIT - newCount) } })}\n\n`);
      res.end();
    } catch (err: any) {
      console.error("Chat stream error:", err.message);
      if (!res.headersSent) {
        return res.status(500).json({ error: err.message || "Internal server error" });
      }
      res.write(`data: ${JSON.stringify({ error: err.message || "Stream failed" })}\n\n`);
      res.end();
    }
  });

  app.post("/api/chat/proximity", async (req: Request, res: Response) => {
    try {
      const { guideId, spotName, spotType, spotDescription, userDistance, spotsOnRoute } = req.body;

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
      }

      if (!spotName || typeof spotName !== "string") {
        return res.status(400).json({ error: "spotName is required" });
      }

      if (typeof userDistance !== "number" || userDistance < 0) {
        return res.status(400).json({ error: "Valid userDistance is required" });
      }

      const comment = await generateProximityComment(guideId as GuideId, {
        spotName,
        spotType: spotType || "attraction",
        spotDescription: spotDescription || spotName,
        userDistance,
        spotsOnRoute: Array.isArray(spotsOnRoute) ? spotsOnRoute : [],
      });

      return res.json({ comment });
    } catch (err: any) {
      console.error("Proximity chat error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to generate commentary" });
    }
  });

  app.post("/api/voice/token", async (_req: Request, res: Response) => {
    try {
      const { token, expiresAt } = await mintVoiceToken();
      return res.json({ token, expiresAt });
    } catch (err: any) {
      console.error("Voice token error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to create voice session" });
    }
  });

  app.get("/api/spots/:spotId/posts", async (req: Request, res: Response) => {
    try {
      const { spotId } = req.params;
      const result = await pool.query(
        `SELECT id, spot_id, image_url, caption, author_name, is_owner, media_type, created_at
         FROM spot_posts WHERE spot_id = $1
         ORDER BY is_owner DESC, created_at DESC`,
        [spotId]
      );
      return res.json(result.rows);
    } catch (err: any) {
      console.error("Get posts error:", err.message);
      return res.status(500).json({ error: "Failed to fetch posts" });
    }
  });

  app.post("/api/spots/:spotId/posts", upload.single("media"), async (req: Request, res: Response) => {
    try {
      const { spotId } = req.params;
      const { caption, authorName, isOwner } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ error: "Media file is required" });
      }

      const mediaType = file.mimetype.startsWith("video/") ? "video" : "photo";
      const imageUrl = `/uploads/${file.filename}`;

      const result = await pool.query(
        `INSERT INTO spot_posts (spot_id, image_url, caption, author_name, is_owner, media_type)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [spotId, imageUrl, caption || null, authorName || "Visitor", isOwner === "true", mediaType]
      );

      return res.json(result.rows[0]);
    } catch (err: any) {
      console.error("Create post error:", err.message);
      return res.status(500).json({ error: "Failed to create post" });
    }
  });

  app.get("/api/posts/recent", async (req: Request, res: Response) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 18, 36);
      const result = await pool.query(
        `SELECT id, spot_id, image_url, caption, author_name, media_type, created_at
         FROM spot_posts
         WHERE media_type = 'image' OR media_type IS NULL
         ORDER BY created_at DESC
         LIMIT $1`,
        [limit]
      );
      const { spots } = await import("../constants/spots");
      const spotMap = Object.fromEntries(spots.map(s => [s.id, s.name]));
      const posts = result.rows.map((row: any) => ({
        ...row,
        spot_name: spotMap[row.spot_id] || row.spot_id,
      }));
      return res.json({ posts });
    } catch (err: any) {
      console.error("Recent posts error:", err.message);
      return res.status(500).json({ posts: [] });
    }
  });

  app.delete("/api/spots/posts/:postId", async (req: Request, res: Response) => {
    try {
      const { postId } = req.params;
      const result = await pool.query(
        `DELETE FROM spot_posts WHERE id = $1 RETURNING image_url`,
        [postId]
      );
      if (result.rows.length > 0) {
        const filename = path.basename(result.rows[0].image_url);
        const filePath = path.resolve(uploadsDir, filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      return res.json({ success: true });
    } catch (err: any) {
      console.error("Delete post error:", err.message);
      return res.status(500).json({ error: "Failed to delete post" });
    }
  });

  app.post("/api/itinerary/generate", async (req: Request, res: Response) => {
    try {
      const { preferences } = req.body;

      if (!preferences || typeof preferences !== "object") {
        return res.status(400).json({ error: "preferences object is required" });
      }

      const { days, interests, pace } = preferences as ItineraryPreferences;

      if (!days || typeof days !== "number" || days < 1 || days > 7) {
        return res.status(400).json({ error: "days must be between 1 and 7" });
      }

      if (!Array.isArray(interests)) {
        return res.status(400).json({ error: "interests must be an array" });
      }

      if (!["relaxed", "moderate", "active"].includes(pace)) {
        return res.status(400).json({ error: "pace must be relaxed, moderate, or active" });
      }

      const { spots } = await import("../constants/spots");
      const availableSpots = spots.map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        description: s.description,
      }));

      const items = await generateItinerary({ days, interests, pace }, availableSpots);
      return res.json({ items });
    } catch (err: any) {
      console.error("Itinerary generation error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to generate itinerary" });
    }
  });

  app.get("/api/businesses", async (req: Request, res: Response) => {
    try {
      const { category } = req.query;
      let query = `SELECT id, name, category, description, address, latitude, longitude, website, phone, subscription_tier, created_at FROM partner_businesses WHERE is_active = true`;
      const params: any[] = [];
      if (category && typeof category === "string") {
        params.push(category);
        query += ` AND category = $${params.length}`;
      }
      query += ` ORDER BY subscription_tier DESC, name ASC`;
      const result = await pool.query(query, params);
      return res.json(result.rows);
    } catch (err: any) {
      console.error("Get businesses error:", err.message);
      return res.status(500).json({ error: "Failed to fetch businesses" });
    }
  });

  app.get("/api/admin/businesses", async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(
        `SELECT * FROM partner_businesses ORDER BY created_at DESC`
      );
      return res.json(result.rows);
    } catch (err: any) {
      console.error("Admin get businesses error:", err.message);
      return res.status(500).json({ error: "Failed to fetch businesses" });
    }
  });

  app.post("/api/admin/businesses", async (req: Request, res: Response) => {
    try {
      const { name, category, description, address, latitude, longitude, website, phone, is_active, subscription_tier } = req.body;
      if (!name || !category) {
        return res.status(400).json({ error: "name and category are required" });
      }
      const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "other"];
      if (!validCategories.includes(category)) {
        return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(", ")}` });
      }
      const result = await pool.query(
        `INSERT INTO partner_businesses (name, category, description, address, latitude, longitude, website, phone, is_active, subscription_tier)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [name, category, description || null, address || null, latitude || null, longitude || null, website || null, phone || null, is_active !== false, subscription_tier || "basic"]
      );
      return res.status(201).json(result.rows[0]);
    } catch (err: any) {
      console.error("Admin create business error:", err.message);
      return res.status(500).json({ error: "Failed to create business" });
    }
  });

  app.put("/api/admin/businesses/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { name, category, description, address, latitude, longitude, website, phone, is_active, subscription_tier } = req.body;
      if (category) {
        const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "other"];
        if (!validCategories.includes(category)) {
          return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(", ")}` });
        }
      }
      const result = await pool.query(
        `UPDATE partner_businesses SET
          name = COALESCE($1, name),
          category = COALESCE($2, category),
          description = COALESCE($3, description),
          address = COALESCE($4, address),
          latitude = COALESCE($5, latitude),
          longitude = COALESCE($6, longitude),
          website = COALESCE($7, website),
          phone = COALESCE($8, phone),
          is_active = COALESCE($9, is_active),
          subscription_tier = COALESCE($10, subscription_tier)
        WHERE id = $11
        RETURNING *`,
        [name || null, category || null, description || null, address || null, latitude || null, longitude || null, website || null, phone || null, is_active ?? null, subscription_tier || null, id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Business not found" });
      }
      return res.json(result.rows[0]);
    } catch (err: any) {
      console.error("Admin update business error:", err.message);
      return res.status(500).json({ error: "Failed to update business" });
    }
  });

  app.delete("/api/admin/businesses/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `DELETE FROM partner_businesses WHERE id = $1 RETURNING id`,
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Business not found" });
      }
      return res.json({ success: true });
    } catch (err: any) {
      console.error("Admin delete business error:", err.message);
      return res.status(500).json({ error: "Failed to delete business" });
    }
  });

  app.post("/api/partner/register", async (req: Request, res: Response) => {
    try {
      const { email, password, businessId } = req.body;
      if (!email || !password || !businessId) {
        return res.status(400).json({ error: "email, password, and businessId are required" });
      }
      const bizCheck = await pool.query("SELECT id FROM partner_businesses WHERE id = $1", [businessId]);
      if (bizCheck.rows.length === 0) {
        return res.status(404).json({ error: "Business not found" });
      }
      const existing = await pool.query("SELECT id FROM partner_accounts WHERE email = $1", [email]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: "Account already exists" });
      }
      const passwordHash = hashPassword(password);
      const result = await pool.query(
        "INSERT INTO partner_accounts (email, password_hash, business_id) VALUES ($1, $2, $3) RETURNING id, email, business_id",
        [email, passwordHash, businessId]
      );
      const account = result.rows[0];
      const token = generateJWT({ partnerId: account.id, businessId: account.business_id, email: account.email });
      return res.status(201).json({ token, partnerId: account.id, businessId: account.business_id });
    } catch (err: any) {
      console.error("Partner register error:", err.message);
      return res.status(500).json({ error: "Registration failed" });
    }
  });

  app.post("/api/partner/login", async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: "email and password are required" });
      }
      const passwordHash = hashPassword(password);
      const result = await pool.query(
        "SELECT id, email, business_id FROM partner_accounts WHERE email = $1 AND password_hash = $2",
        [email, passwordHash]
      );
      if (result.rows.length === 0) {
        return res.status(401).json({ error: "Invalid email or password" });
      }
      const account = result.rows[0];
      const token = generateJWT({ partnerId: account.id, businessId: account.business_id, email: account.email });
      return res.json({ token, partnerId: account.id, businessId: account.business_id });
    } catch (err: any) {
      console.error("Partner login error:", err.message);
      return res.status(500).json({ error: "Login failed" });
    }
  });

  app.get("/api/partner/business", async (req: Request, res: Response) => {
    try {
      const auth = req.headers.authorization?.replace("Bearer ", "");
      if (!auth) return res.status(401).json({ error: "Unauthorized" });
      const payload = verifyJWT(auth);
      if (!payload) return res.status(401).json({ error: "Invalid or expired token" });
      const result = await pool.query("SELECT * FROM partner_businesses WHERE id = $1", [payload.businessId]);
      if (result.rows.length === 0) return res.status(404).json({ error: "Business not found" });
      return res.json(result.rows[0]);
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to fetch business" });
    }
  });

  app.put("/api/partner/business", async (req: Request, res: Response) => {
    try {
      const auth = req.headers.authorization?.replace("Bearer ", "");
      if (!auth) return res.status(401).json({ error: "Unauthorized" });
      const payload = verifyJWT(auth);
      if (!payload) return res.status(401).json({ error: "Invalid or expired token" });
      const { name, description, category, address, phone, website, specials } = req.body;
      const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "other"];
      if (category && !validCategories.includes(category)) {
        return res.status(400).json({ error: `Invalid category` });
      }
      const result = await pool.query(
        `UPDATE partner_businesses SET
          name = COALESCE($1, name),
          description = COALESCE($2, description),
          category = COALESCE($3, category),
          address = COALESCE($4, address),
          phone = COALESCE($5, phone),
          website = COALESCE($6, website),
          specials = COALESCE($7, specials)
        WHERE id = $8
        RETURNING *`,
        [name || null, description || null, category || null, address || null, phone || null, website || null, specials ?? null, payload.businessId]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Business not found" });
      return res.json(result.rows[0]);
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to update business" });
    }
  });

  app.get("/voice-chat", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(__dirname, "templates/voice-chat.html"), "utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.send(html);
  });

  app.get("/partner/login", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(__dirname, "templates/partner-login.html"), "utf-8");
    res.send(html);
  });

  app.get("/partner/dashboard", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(__dirname, "templates/partner-dashboard.html"), "utf-8");
    res.send(html);
  });

  const httpServer = createServer(app);
  return httpServer;
}
