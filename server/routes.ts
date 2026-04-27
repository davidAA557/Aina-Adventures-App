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

      const voiceId = (TTS_VOICE_MAP[guideId as string] || "Ara").toLowerCase();
      const cleanText = text
        .replace(/\*\*(.*?)\*\*/g, "$1").replace(/\[[\w-]+\]/g, "").replace(/<\/?[\w-]+>/g, "")
        .slice(0, 4096);

      const xaiRes = await fetch("https://api.x.ai/v1/tts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.XAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: cleanText,
          voice_id: voiceId,
          language: "en",
          output_format: { codec: "mp3", sample_rate: 44100, bit_rate: 128000 },
        }),
      });

      if (!xaiRes.ok) {
        const errText = await xaiRes.text();
        console.error("xAI TTS error:", xaiRes.status, errText);
        return res.status(502).json({ error: "TTS service unavailable" });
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
    const language = (req.query.language as string) || "en";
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
        },
        language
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
      const { guideId, messages, locationContext, language } = req.body;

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
        },
        typeof language === "string" ? language : "en"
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

      const rawComment = await generateProximityComment(guideId as GuideId, {
        spotName,
        spotType: spotType || "attraction",
        spotDescription: spotDescription || spotName,
        userDistance,
        spotsOnRoute: Array.isArray(spotsOnRoute) ? spotsOnRoute : [],
      });
      const comment = rawComment;

      const distanceLabel = userDistance < 1000
        ? `${Math.round(userDistance)}m`
        : `${(userDistance / 1000).toFixed(1)}km`;
      console.log(`[PROXIMITY] ${new Date().toISOString()} | Guide: ${guideId} | Spot: ${spotName} | Distance: ${distanceLabel} | Said: "${comment}"`);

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

  // ── Public partner-offers endpoint (used by the Expo app) ──────────────────
  app.get("/api/spots/partner-offers", async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(
        `SELECT b.spot_id, b.promo_code, b.has_offer, b.name, b.description,
                b.hours, b.days_off, b.keywords, b.events, b.specials, b.phone, b.website
         FROM partner_businesses b
         WHERE b.approved = true AND b.has_offer = true AND b.spot_id IS NOT NULL AND b.spot_id != ''`
      );
      return res.json(result.rows);
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to fetch partner offers" });
    }
  });

  // ── Self-service partner signup (creates business + account in one step) ───
  app.post("/api/partner/signup", async (req: Request, res: Response) => {
    try {
      const { email, password, businessName, category, description, address, phone, website } = req.body;
      if (!email || !password || !businessName) {
        return res.status(400).json({ error: "email, password, and businessName are required" });
      }
      const existing = await pool.query("SELECT id FROM partner_accounts WHERE email = $1", [email]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: "An account with this email already exists" });
      }
      const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "accommodation", "activity", "other"];
      const cat = validCategories.includes(category) ? category : "other";
      const bizResult = await pool.query(
        `INSERT INTO partner_businesses (name, category, description, address, phone, website, is_active, approved, has_offer)
         VALUES ($1, $2, $3, $4, $5, $6, true, false, true) RETURNING id`,
        [businessName, cat, description || null, address || null, phone || null, website || null]
      );
      const businessId = bizResult.rows[0].id;
      const passwordHash = hashPassword(password);
      const accResult = await pool.query(
        `INSERT INTO partner_accounts (email, password_hash, business_id, approved, status)
         VALUES ($1, $2, $3, false, 'pending') RETURNING id, email, business_id`,
        [email, passwordHash, businessId]
      );
      const account = accResult.rows[0];
      const token = generateJWT({ partnerId: account.id, businessId: account.business_id, email: account.email });
      return res.status(201).json({ token, partnerId: account.id, businessId: account.business_id });
    } catch (err: any) {
      console.error("Partner signup error:", err.message);
      return res.status(500).json({ error: "Signup failed" });
    }
  });

  // ── Visit tracking ─────────────────────────────────────────────────────────
  app.post("/api/partner/visits/:spotId", async (req: Request, res: Response) => {
    try {
      const { spotId } = req.params;
      await pool.query(
        `INSERT INTO partner_visits (spot_id, visit_count, last_visited)
         VALUES ($1, 1, NOW())
         ON CONFLICT (spot_id) DO UPDATE
         SET visit_count = partner_visits.visit_count + 1, last_visited = NOW()`,
        [spotId]
      );
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to record visit" });
    }
  });

  app.post("/api/partner/change-password", async (req: Request, res: Response) => {
    try {
      const auth = req.headers.authorization?.replace("Bearer ", "");
      if (!auth) return res.status(401).json({ error: "Unauthorized" });
      const payload = verifyJWT(auth);
      if (!payload) return res.status(401).json({ error: "Invalid or expired token" });
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) return res.status(400).json({ error: "Both fields are required" });
      if (newPassword.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
      const acc = await pool.query("SELECT password_hash FROM partner_accounts WHERE id = $1", [payload.partnerId]);
      if (acc.rows.length === 0) return res.status(404).json({ error: "Account not found" });
      const currentHash = hashPassword(currentPassword);
      if (acc.rows[0].password_hash !== currentHash) return res.status(400).json({ error: "Current password is incorrect" });
      const newHash = hashPassword(newPassword);
      await pool.query("UPDATE partner_accounts SET password_hash = $1 WHERE id = $2", [newHash, payload.partnerId]);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to change password" });
    }
  });

  app.get("/api/partner/visits", async (req: Request, res: Response) => {
    try {
      const auth = req.headers.authorization?.replace("Bearer ", "");
      if (!auth) return res.status(401).json({ error: "Unauthorized" });
      const payload = verifyJWT(auth);
      if (!payload) return res.status(401).json({ error: "Invalid or expired token" });
      const biz = await pool.query("SELECT spot_id FROM partner_businesses WHERE id = $1", [payload.businessId]);
      if (biz.rows.length === 0 || !biz.rows[0].spot_id) return res.json({ visit_count: 0 });
      const visits = await pool.query(
        "SELECT visit_count, last_visited FROM partner_visits WHERE spot_id = $1",
        [biz.rows[0].spot_id]
      );
      return res.json(visits.rows[0] || { visit_count: 0 });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to fetch visits" });
    }
  });

  // ── Admin endpoints ────────────────────────────────────────────────────────
  function isAdmin(req: Request): boolean {
    const adminPass = process.env.ADMIN_PASSWORD || "ainaadmin2024";
    const authHeader = req.headers.authorization || "";
    return authHeader === `Bearer ${adminPass}`;
  }

  app.get("/api/admin/partners", async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(401).json({ error: "Unauthorized" });
    try {
      const result = await pool.query(
        `SELECT pa.id, pa.email, pa.status, pa.approved, pa.created_at,
                pb.id AS business_id, pb.name, pb.category, pb.spot_id,
                pb.approved AS biz_approved, pb.has_offer, pb.promo_code,
                pb.is_active, pb.description, pb.phone, pb.website
         FROM partner_accounts pa
         JOIN partner_businesses pb ON pa.business_id = pb.id
         ORDER BY pa.created_at DESC`
      );
      return res.json(result.rows);
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to fetch partners" });
    }
  });

  app.post("/api/admin/partners/:id/approve", async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(401).json({ error: "Unauthorized" });
    try {
      const { id } = req.params;
      const { spotId, promoCode } = req.body;
      const acc = await pool.query(
        "UPDATE partner_accounts SET approved = true, status = 'approved' WHERE id = $1 RETURNING business_id",
        [id]
      );
      if (acc.rows.length === 0) return res.status(404).json({ error: "Partner not found" });
      await pool.query(
        `UPDATE partner_businesses SET approved = true, spot_id = COALESCE($1, spot_id), promo_code = COALESCE($2, promo_code) WHERE id = $3`,
        [spotId || null, promoCode || null, acc.rows[0].business_id]
      );
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to approve partner" });
    }
  });

  app.post("/api/admin/partners/:id/reject", async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(401).json({ error: "Unauthorized" });
    try {
      const { id } = req.params;
      await pool.query("UPDATE partner_accounts SET status = 'rejected', approved = false WHERE id = $1", [id]);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to reject partner" });
    }
  });

  app.post("/api/admin/partners/:bizId/toggle-active", async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(401).json({ error: "Unauthorized" });
    try {
      const { bizId } = req.params;
      const result = await pool.query(
        "UPDATE partner_businesses SET is_active = NOT is_active WHERE id = $1 RETURNING is_active",
        [bizId]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Business not found" });
      return res.json({ is_active: result.rows[0].is_active });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to toggle active status" });
    }
  });

  app.put("/api/admin/partners/:bizId/spot", async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(401).json({ error: "Unauthorized" });
    try {
      const { bizId } = req.params;
      const { spotId, promoCode } = req.body;
      await pool.query(
        "UPDATE partner_businesses SET spot_id = $1, promo_code = $2 WHERE id = $3",
        [spotId || null, promoCode || null, bizId]
      );
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to update spot link" });
    }
  });

  app.get("/admin", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(process.cwd(), "server/templates/admin-portal.html"), "utf-8");
    res.send(html);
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
      const { name, description, category, address, phone, website, specials, hours, days_off, keywords, promo_code, has_offer, events } = req.body;
      const validCategories = ["food", "fishing", "diving", "snorkel", "tours", "shopping", "surf", "accommodation", "activity", "other"];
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
          specials = COALESCE($7, specials),
          hours = COALESCE($8, hours),
          days_off = COALESCE($9, days_off),
          keywords = COALESCE($10, keywords),
          promo_code = COALESCE($11, promo_code),
          has_offer = COALESCE($12, has_offer),
          events = COALESCE($13, events)
        WHERE id = $14
        RETURNING *`,
        [name || null, description || null, category || null, address || null, phone || null, website || null, specials ?? null, hours || null, days_off || null, keywords || null, promo_code || null, has_offer ?? null, events ? JSON.stringify(events) : null, payload.businessId]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Business not found" });
      return res.json(result.rows[0]);
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to update business" });
    }
  });

  app.get("/voice-chat", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(process.cwd(), "server/templates/voice-chat.html"), "utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.send(html);
  });

  app.get("/partner/login", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(process.cwd(), "server/templates/partner-login.html"), "utf-8");
    res.send(html);
  });

  app.get("/partner/dashboard", (_req: Request, res: Response) => {
    const html = fs.readFileSync(path.resolve(process.cwd(), "server/templates/partner-dashboard.html"), "utf-8");
    res.send(html);
  });

  const httpServer = createServer(app);
  return httpServer;
}
