import type { Express, Request, Response } from "express";
import express from "express";
import { createServer, type Server } from "node:http";
import { sendToGuide, type GuideId } from "./grokService";
import { getOahuWeather, getSpotWeather } from "./weatherService";
import { mintVoiceToken } from "./voiceService";
import multer from "multer";
import * as path from "path";
import * as fs from "fs";
import pg from "pg";

const VALID_GUIDES = new Set(["pono", "asahi", "leilani", "koa"]);

let weatherCache: { data: any; timestamp: number } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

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
    const allowed = /^(image|video|audio)\//;
    if (allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image, video, and audio files are allowed"));
    }
  },
});

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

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

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const { guideId, messages } = req.body;

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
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

      const reply = await sendToGuide(guideId as GuideId, messages);
      return res.json({ reply });
    } catch (err: any) {
      console.error("Chat API error:", err.message);
      return res.status(500).json({ error: err.message || "Internal server error" });
    }
  });

  app.post("/api/voice/message", upload.single("audio"), async (req: Request, res: Response) => {
    const file = req.file;
    try {
      const { guideId, conversation } = req.body;

      if (!file) {
        return res.status(400).json({ error: "Audio file is required" });
      }

      if (!guideId || !VALID_GUIDES.has(guideId)) {
        return res.status(400).json({ error: "Invalid guide ID" });
      }

      const XAI_API_KEY = process.env.XAI_API_KEY;
      if (!XAI_API_KEY) {
        return res.status(500).json({ error: "AI service not configured" });
      }

      const audioData = await fs.promises.readFile(file.path);
      const base64Audio = audioData.toString("base64");

      const ext = path.extname(file.originalname).toLowerCase().replace(".", "");
      const formatMap: Record<string, string> = { m4a: "m4a", mp4: "m4a", wav: "wav", mp3: "mp3", webm: "webm", ogg: "ogg" };
      const audioFormat = formatMap[ext] || "wav";

      const transcribeRes = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${XAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "grok-2-audio",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "input_audio",
                  input_audio: {
                    data: base64Audio,
                    format: audioFormat,
                  },
                },
                {
                  type: "text",
                  text: "Transcribe exactly what is said in this audio. Return ONLY the transcription, nothing else.",
                },
              ],
            },
          ],
          temperature: 0,
          max_tokens: 500,
        }),
      });

      if (!transcribeRes.ok) {
        const errText = await transcribeRes.text();
        console.error("Transcription error:", errText);
        return res.status(500).json({ error: "Failed to transcribe audio" });
      }

      const transcribeData: any = await transcribeRes.json();
      const userText = transcribeData.choices?.[0]?.message?.content?.trim() || "";

      if (!userText) {
        return res.json({ userText: "", reply: "I didn't catch that — try again, yeah?" });
      }

      let prevMessages: Array<{ role: "user" | "assistant"; content: string }> = [];
      try {
        if (conversation) {
          prevMessages = JSON.parse(conversation);
        }
      } catch {}

      prevMessages.push({ role: "user", content: userText });
      const reply = await sendToGuide(guideId as GuideId, prevMessages);

      return res.json({ userText, reply });
    } catch (err: any) {
      console.error("Voice message error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to process voice message" });
    } finally {
      if (file?.path) {
        fs.promises.unlink(file.path).catch(() => {});
      }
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

  const httpServer = createServer(app);
  return httpServer;
}
