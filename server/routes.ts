import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import { sendToGuide, type GuideId } from "./grokService";
import { getOahuWeather, getSpotWeather } from "./weatherService";
import { mintVoiceToken } from "./voiceService";

const VALID_GUIDES = new Set(["pono", "asahi", "leilani", "koa"]);

let weatherCache: { data: any; timestamp: number } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

export async function registerRoutes(app: Express): Promise<Server> {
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

  app.post("/api/voice/token", async (_req: Request, res: Response) => {
    try {
      const { token, expiresAt } = await mintVoiceToken();
      return res.json({ token, expiresAt });
    } catch (err: any) {
      console.error("Voice token error:", err.message);
      return res.status(500).json({ error: err.message || "Failed to create voice session" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
